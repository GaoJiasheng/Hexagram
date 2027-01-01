// 书房页头的四幅书斋:同一间屋子,按打开时的钟点换天光;深色主题一律用夜里那幅,免得白晃晃一块。
export function sceneOf(hour, dark) {
  if (dark || hour >= 19 || hour < 5) return 'ye'
  if (hour < 9) return 'chen'
  return hour < 16 ? 'zhou' : 'mu'
}
export const SCENE_ALT = { chen: '清晨的书斋，窗外山间有雾', zhou: '白日的书斋，窗外青山', mu: '傍晚的书斋，窗外落日', ye: '夜里的书斋，案上一盏灯，窗外满月' }

// 案头一句:从书单里的书挑,一天一句;书单里没有入选的就从全部里挑
export function lineOfDay(all, keys, day) {
  const mine = all.filter((m) => keys.has(`${m.corpus}:${m.slug}`) && m.q.length <= 28)
  const m = mine.length ? mine[day % mine.length] : null
  return m && { ...m, q: m.q.replace(/([，。；：、]) +/g, '$1') }   // 个别底本标点后带空格,摆出来时去掉
}
