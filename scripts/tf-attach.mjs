// 把刚上传的 build 自动加进 TestFlight 内部测试组(否则 build VALID 但列表里看不到、装不了)。
// 轮询等 App Store Connect 处理完(VALID)再加组。凭据从 .ios-ship.env + ~/.appstoreconnect 读。
// 用法:node scripts/tf-attach.mjs [buildNumber]  (省略则读 ios 工程的 CURRENT_PROJECT_VERSION)
import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// BUNDLE_ID 环境变量可换成别的 App(观象 · 书桌:BUNDLE_ID=pub.gavin.hexa.desk,此时构建号必须由命令行给)
const BUNDLE_ID = process.env.BUNDLE_ID || 'pub.gavin.hexa'
const env = fs.readFileSync(path.join(ROOT, '.ios-ship.env'), 'utf8')
const get = (k) => (env.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]?.trim()
const KID = get('ASC_KEY_ID'), ISS = get('ASC_ISSUER_ID')
const PEM = fs.readFileSync(`${process.env.HOME}/.appstoreconnect/private_keys/AuthKey_${KID}.p8`, 'utf8')

// 目标 build 号:命令行参数,或从 pbxproj 读首个 CURRENT_PROJECT_VERSION
const want = process.argv[2]
  || (process.env.BUNDLE_ID ? (console.error('指定了 BUNDLE_ID 时要给构建号'), process.exit(1)) : null)
  || (fs.readFileSync(path.join(ROOT, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8').match(/CURRENT_PROJECT_VERSION = (\d+)/) || [])[1]

const b64 = (b) => Buffer.from(b).toString('base64url')
function jwt() {
  const now = Math.floor(Date.now() / 1000)
  const h = b64(JSON.stringify({ alg: 'ES256', kid: KID, typ: 'JWT' }))
  const p = b64(JSON.stringify({ iss: ISS, iat: now, exp: now + 1100, aud: 'appstoreconnect-v1' }))
  const sig = crypto.sign('SHA256', Buffer.from(`${h}.${p}`), { key: PEM, dsaEncoding: 'ieee-p1363' }).toString('base64url')
  return `${h}.${p}.${sig}`
}
const api = (p, opt = {}) => fetch('https://api.appstoreconnect.apple.com' + p, {
  ...opt, headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json', ...(opt.headers || {}) },
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const app = await (await api(`/v1/apps?filter[bundleId]=${BUNDLE_ID}`)).json()
// filter[bundleId] 是前缀匹配(pub.gavin.hexa 也会命中 pub.gavin.hexa.desk),必须按 bundleId 精确挑
const appId = (app.data || []).find((a) => a.attributes?.bundleId === BUNDLE_ID)?.id
if (!appId) { console.error('找不到 app:', BUNDLE_ID); process.exit(1) }

const groups = await (await api(`/v1/betaGroups?filter[app]=${appId}&fields[betaGroups]=name,isInternalGroup,hasAccessToAllBuilds`)).json()
const ig = (groups.data || []).find((g) => g.attributes.isInternalGroup)
if (!ig) { console.error('没有内部测试组,先在 TestFlight 建一个'); process.exit(1) }

// 轮询等 build VALID(上传后处理 ~5–20 分钟)
let buildId = null
for (let i = 0; i < 40; i++) {
  const b = await (await api(`/v1/builds?filter[app]=${appId}&limit=20&fields[builds]=version,processingState`)).json()
  const hit = (b.data || []).find((x) => x.attributes.version === String(want))
  if (hit && hit.attributes.processingState === 'VALID') { buildId = hit.id; break }
  console.error(`  build ${want} 状态 ${hit?.attributes.processingState || '未出现'} … 等 30s (${i + 1}/40)`)
  await sleep(30000)
}
if (!buildId) { console.error(`build ${want} 超时未 VALID,稍后手动加组`); process.exit(1) }

// 「自动包含全部构建」的内部组:VALID 即在组里,不必(也不能)再显式加
if (ig.attributes.hasAccessToAllBuilds) {
  console.error(`✅ build ${want} 已 VALID;内部测试组「${ig.attributes.name}」自动包含全部构建,TestFlight 里可装`)
  process.exit(0)
}

const res = await api(`/v1/betaGroups/${ig.id}/relationships/builds`, {
  method: 'POST', body: JSON.stringify({ data: [{ type: 'builds', id: buildId }] }),
})
if (res.status === 204) console.error(`✅ build ${want} 已加入内部测试组「${ig.attributes.name}」`)
else { console.error(`加组失败 HTTP ${res.status}:`, await res.text()); process.exit(1) }
