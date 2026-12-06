// 云同步增量回传(2026-12-07,走查 P-8;设计见 docs/sync-delta.md)。
//
// 老协议:客户端 POST /api/sync {data},服务端把每个键合并后的整张表回传。
// 新协议:请求体多带 `since`(上一轮回包里的 `cursor`,或 null = 我这边没有游标),
// 回包多带 `delta: true`、`cursor`、`keys`,`data` 里只放「客户端需要知道的」:
//   - 客户端这一轮交上来的条目:合并结果与它交的不同才回(云端更新、或它的时间被夹过);相同就不回。
//   - 客户端没交的条目:since 为 null(或过旧 / 不合法)→ 全回;否则只回服务端在 since 之后改过的。
// MAP 类键按条挑(value 是「部分表」,客户端逐条并入);SCALAR 与两个整值合并的集合键(divinations / progress)按整值挑。
// 不带 since 的老客户端:回包与改动前逐字相同。
//
// 「服务端在什么时候改过」记在 user_data.sync_meta(迁移 0009):
//   { u: 写入时的 updated_at, c: 整值最后一次变化的服务端时刻, b: MAP 各条的基线时刻, r: { 条目键: 该条最后变化的服务端时刻 } }
// u 是护栏:只有新代码会同时写 sync_meta;若这一行后来被旧代码(回滚)写过,updated_at 对不上 u,sync_meta 就不可信,
// 退回保守估计——MAP / 集合键旧代码写的 updated_at 本是服务端时刻,全表按它算;SCALAR 的 updated_at 是客户端时刻,一律当「刚改过」。

export const SYNC_CURSOR_OVERLAP_MS = 2 * 60 * 1000          // 回看两分钟:盖住并发请求「先读后写」与各边缘节点的时钟差
export const SYNC_CURSOR_MAX_AGE_MS = 60 * 24 * 60 * 60 * 1000 // 游标超过 60 天当作没有,整表重来(日后若清墓碑,只清比这更老的)
const FUTURE_SKEW_MS = 5 * 60 * 1000

function isObjectMap(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * 读请求体里的 since。
 * @returns {{ delta: boolean, since: number | null }} delta=false 即老客户端;since=null 即整表基线
 */
export function readSince(body, serverNow) {
  if (!body || !Object.hasOwn(body, 'since')) return { delta: false, since: null }
  const raw = body.since
  if (
    typeof raw !== 'number'
    || !Number.isFinite(raw)
    || raw <= 0
    || raw > serverNow + FUTURE_SKEW_MS
    || raw < serverNow - SYNC_CURSOR_MAX_AGE_MS
  ) return { delta: true, since: null }
  return { delta: true, since: raw }
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (isObjectMap(value)) {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/** 两个 JSON 值是否相同(键序不计;书桌发来的字典键序是乱的)。 */
export function sameJson(left, right) {
  if (left === right) return true
  if (isObjectMap(left) && isObjectMap(right) && typeof left.at === 'string' && typeof right.at === 'string' && left.at !== right.at) {
    return false   // 快路:记录时间不同,必不同
  }
  const a = JSON.stringify(left)
  const b = JSON.stringify(right)
  if (a === b) return true
  return stableStringify(left) === stableStringify(right)
}

/**
 * 解析一行的 sync_meta。没有这一行时 row 传 undefined。
 * @param {'map'|'scalar'|'collection'} kind
 */
export function readMeta(kind, row) {
  if (!row) return { trusted: true, fresh: true, c: Number.NEGATIVE_INFINITY, b: Number.NEGATIVE_INFINITY, r: {} }
  const updatedAt = Number(row.updated_at)
  let meta = null
  if (typeof row.sync_meta === 'string') {
    try { meta = JSON.parse(row.sync_meta) } catch { meta = null }
  }
  if (isObjectMap(meta) && meta.u === updatedAt && Number.isFinite(meta.c)) {
    return {
      trusted: true,
      fresh: false,
      c: meta.c,
      b: Number.isFinite(meta.b) ? meta.b : meta.c,
      r: isObjectMap(meta.r) ? meta.r : {},
    }
  }
  if (kind === 'scalar') return { trusted: false, fresh: false, c: Number.POSITIVE_INFINITY, b: Number.POSITIVE_INFINITY, r: {} }
  return { trusted: false, fresh: false, c: updatedAt, b: updatedAt, r: {} }
}

/**
 * 合并之后的 sync_meta(写库与挑增量都用它)。
 * @param cloudEntry 合并前云端那份 {value, at} 或 undefined
 * @param mergedEntry 合并结果 {value, at} 或 undefined
 */
export function nextMeta(kind, meta, cloudEntry, mergedEntry, serverNow) {
  if (!mergedEntry) return meta
  if (kind === 'map') {
    const cloud = isObjectMap(cloudEntry?.value) ? cloudEntry.value : {}
    const merged = isObjectMap(mergedEntry.value) ? mergedEntry.value : {}
    const r = { ...meta.r }
    let changed = false
    if (meta.fresh) {
      // 新行:全部条目都是这一刻来的,只记基线,不逐条记
      return { ...meta, trusted: true, fresh: false, b: serverNow, c: serverNow, r }
    }
    for (const recordKey of Object.keys(merged)) {
      if (!Object.hasOwn(cloud, recordKey) || cloud[recordKey] !== merged[recordKey]) {
        r[recordKey] = serverNow
        changed = true
      }
    }
    return { ...meta, trusted: true, c: changed ? serverNow : meta.c, r }
  }
  if (kind === 'scalar') {
    if (mergedEntry === cloudEntry) {
      // 不可信的 SCALAR 行这一轮补记:改动时刻不知道,记成「回看窗口之前一点」——本轮已回给这个客户端,
      // 游标早于本轮的别的客户端仍会拿到,本客户端下一轮不再重复收
      if (meta.trusted) return meta
      const healed = serverNow - SYNC_CURSOR_OVERLAP_MS
      return { ...meta, trusted: true, c: healed, b: healed }
    }
    return { ...meta, trusted: true, fresh: false, c: serverNow, b: serverNow }
  }
  // collection(divinations / progress):整值合并,旧逻辑每次提交都写;值真变了才算变
  const changed = !cloudEntry || !sameJson(cloudEntry.value, mergedEntry.value)
  return { ...meta, trusted: true, fresh: false, c: changed ? serverNow : meta.c, b: changed ? serverNow : meta.b }
}

/** 序列化成 sync_meta 列的文本。u 必须是这次写进 updated_at 的值。 */
export function serializeMeta(kind, meta, updatedAt) {
  const out = { u: updatedAt, c: Number.isFinite(meta.c) ? meta.c : 0 }
  if (kind === 'map') {
    out.b = Number.isFinite(meta.b) ? meta.b : out.c
    out.r = meta.r
  }
  return JSON.stringify(out)
}

/**
 * 给新客户端挑这一键要回的内容;不用回时返回 null。
 * @param clientEntry 客户端这一轮交的 {value, at} 或 undefined
 * @param meta nextMeta 的结果
 * @param since readSince 的 since
 */
export function selectDelta(kind, mergedEntry, clientEntry, meta, since) {
  if (!mergedEntry) return null
  const threshold = since === null ? Number.NEGATIVE_INFINITY : since - SYNC_CURSOR_OVERLAP_MS
  if (kind === 'map') {
    const merged = isObjectMap(mergedEntry.value) ? mergedEntry.value : {}
    const client = clientEntry && isObjectMap(clientEntry.value) ? clientEntry.value : null
    const out = {}
    let any = false
    for (const recordKey of Object.keys(merged)) {
      const record = merged[recordKey]
      if (client && Object.hasOwn(client, recordKey)) {
        if (client[recordKey] === record || sameJson(client[recordKey], record)) continue
      } else {
        const stamp = Object.hasOwn(meta.r, recordKey) ? meta.r[recordKey] : meta.b
        if (!(stamp > threshold)) continue
      }
      out[recordKey] = record
      any = true
    }
    return any ? { value: out, at: mergedEntry.at } : null
  }
  if (clientEntry) {
    const sameValue = mergedEntry === clientEntry || sameJson(clientEntry.value, mergedEntry.value)
    // SCALAR 连时间一起比(客户端要记下云端的 at,下一轮才比得对);集合键的 at 是服务端时刻,只比值
    if (sameValue && (kind !== 'scalar' || clientEntry.at === mergedEntry.at)) return null
    return mergedEntry
  }
  return meta.c > threshold ? mergedEntry : null
}
