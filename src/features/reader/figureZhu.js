// 白话图的主色跟着分站走(--cinnabar 在心学站是紫、道藏是青……),可不少图的图注 / 图内文字写着「朱色」「红框」。
// 文字点了红色的图就用真朱红画(--cinnabar-pure),别的图照旧跟站色。网站(BaihuaBlock)与书桌打包(build-desk-packs)共用这一份判断。
const RED = /朱红|朱色|朱砂色|朱[框线字笔圈点格条块环]|红[框线字圈点格条块环]|红色|[描标涂]红|(?<![眼脸鲜淡嫩桃女])红的/
const textOf = (svg) => (svg || '').replace(/<[^<>]*>/g, ' ')
export const namesRed = (b) => RED.test(b?.caption || '') || RED.test(textOf(b?.svg))
export const zhuSvg = (b) => (namesRed(b) ? b.svg.replaceAll('var(--cinnabar)', 'var(--cinnabar-pure)') : b.svg)
