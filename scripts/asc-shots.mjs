// 换掉 App Store 可编辑版本的截图:BUNDLE_ID=… node scripts/asc-shots.mjs <版本号> <iphone 目录> <ipad 目录> [--dry-run]
// 先跑 asc-release.mjs --prepare-only 建好版本。只动「准备提交 / 被拒」状态的版本;每种尺寸 ≤10 张,按文件名排序。
// 先传新的、确认处理完,再删旧的——中途断了旧截图还在。
import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BUNDLE_ID = process.env.BUNDLE_ID || 'pub.gavin.hexa'
const env = fs.readFileSync(path.join(ROOT, '.ios-ship.env'), 'utf8')
const get = (k) => (env.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]?.trim()
const KID = get('ASC_KEY_ID'), ISS = get('ASC_ISSUER_ID')
const PEM = fs.readFileSync(`${process.env.HOME}/.appstoreconnect/private_keys/AuthKey_${KID}.p8`, 'utf8')
const b64 = (b) => Buffer.from(b).toString('base64url')
const jwt = () => {
  const now = Math.floor(Date.now() / 1000)
  const h = b64(JSON.stringify({ alg: 'ES256', kid: KID, typ: 'JWT' })), p = b64(JSON.stringify({ iss: ISS, iat: now, exp: now + 1100, aud: 'appstoreconnect-v1' }))
  return `${h}.${p}.${crypto.sign('SHA256', Buffer.from(`${h}.${p}`), { key: PEM, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`
}
const die = (...m) => { console.error('❌', ...m); process.exit(1) }
const api = async (p, method = 'GET', body) => {
  const r = await fetch('https://api.appstoreconnect.apple.com' + p, { method, body: body && JSON.stringify(body), headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json' } })
  const t = await r.text()
  if (!r.ok) die(method, p, r.status, t.slice(0, 600))
  return t ? JSON.parse(t).data : null
}
const args = process.argv.slice(2), DRY = args.includes('--dry-run')
const [version, iphone, ipad] = args.filter((a) => !a.startsWith('--'))
if (!version || !iphone || !ipad) die('用法见文件头')
const app = (await api(`/v1/apps?filter[bundleId]=${BUNDLE_ID}`)).find((a) => a.attributes.bundleId === BUNDLE_ID)
const ver = (await api(`/v1/apps/${app.id}/appStoreVersions?limit=5`)).find((v) => v.attributes.versionString === version)
if (!ver && !DRY) die('没有这个版本', version)
if (ver && !['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED'].includes(ver.attributes.appStoreState)) die('版本不可编辑', ver.attributes.appStoreState)
const loc = ver && (await api(`/v1/appStoreVersions/${ver.id}/appStoreVersionLocalizations`)).find((l) => l.attributes.locale === 'zh-Hans')
const sets = loc ? await api(`/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets`) : []
for (const [type, dir] of [['APP_IPHONE_67', iphone], ['APP_IPAD_PRO_3GEN_129', ipad]]) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort()
  if (!files.length || files.length > 10) die(dir, `有 ${files.length} 张,要 1–10 张`)
  const old = sets.find((s) => s.attributes.screenshotDisplayType === type)
  const oldShots = old ? await api(`/v1/appScreenshotSets/${old.id}/appScreenshots`) : []
  console.log(`${type}:旧 ${oldShots.length} 张 → 新 ${files.length} 张(${files.join(' ')})`)
  if (DRY) continue
  const set = old || await api('/v1/appScreenshotSets', 'POST', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: type }, relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } } } } })
  // 一组最多 10 张:新旧放不下时先删掉必须腾的几张
  const drop = [...oldShots]
  let room = 10 - oldShots.length
  const ids = []
  for (const f of files) {
    if (room <= 0) { await api(`/v1/appScreenshots/${drop.shift().id}`, 'DELETE'); room++ }
    const buf = fs.readFileSync(path.join(dir, f))
    const s = await api('/v1/appScreenshots', 'POST', { data: { type: 'appScreenshots', attributes: { fileName: f, fileSize: buf.length }, relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } } } })
    room--
    for (const op of s.attributes.uploadOperations) {
      const r = await fetch(op.url, { method: op.method, headers: Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value])), body: buf.subarray(op.offset, op.offset + op.length) })
      if (!r.ok) die('上传失败', f, r.status)
    }
    await api(`/v1/appScreenshots/${s.id}`, 'PATCH', { data: { type: 'appScreenshots', id: s.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') } } })
    ids.push(s.id)
  }
  for (let i = 0; ; i++) {
    const st = (await api(`/v1/appScreenshotSets/${set.id}/appScreenshots`)).filter((x) => ids.includes(x.id)).map((x) => x.attributes.assetDeliveryState?.state)
    if (st.includes('FAILED')) die('苹果处理截图失败', st.join(' '))
    if (st.length === ids.length && st.every((x) => x === 'COMPLETE')) break
    if (i > 40) die('截图处理超时', st.join(' '))
    await new Promise((r) => setTimeout(r, 5000))
  }
  for (const o of drop) await api(`/v1/appScreenshots/${o.id}`, 'DELETE')
  await api(`/v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, 'PATCH', { data: ids.map((id) => ({ type: 'appScreenshots', id })) })
  console.log(`  ✅ ${type} 已换`)
}
