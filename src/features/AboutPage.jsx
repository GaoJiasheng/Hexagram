import { Link } from 'react-router-dom'
import { usePageTitle } from './yijing/hooks/usePageTitle.js'

// 关于本站 / 帮助(#3)——定位 + 各组研读铁律 + 用法 + 数据隐私。全站共用一份。
// 标点:本页正文用半角「, ; : ( )」,与隐私页、应用页、时间轴 / 人物志页头等手写页面同一文风(2026-12-07 用字订正时核过:
// 没有单独的决定记录,是手写页面的通行写法,故不单改本页;要改须各页一并改。数据文件里的显示文字——时间轴、人物志——已归全角)。
export default function AboutPage() {
  usePageTitle('关于本站')
  return (
    <div className="basics-page about-page">
      <div className="page-header">
        <h1 className="page-title">关于本站</h1>
        <p className="page-subtitle text-soft">观象 · 一个人做的古籍研读站</p>
      </div>

      <section className="about-section">
        <h2 className="about-section__title">这是什么</h2>
        <p>收易经、道藏、儒、佛、阳明心学、法墨兵纵横诸子、中医、谋略杂纂、命理、唐诗宋词元曲与古文的原文、白话译注与每章延伸,多数章节另有一篇白话长文。<strong>不登录即可完整阅读</strong>;iOS App 把内容打包在内,不联网也能读。登录是可选的,只为换设备接着读与查看章末讨论。</p>
        <p>网页版与 iOS App 是同一个站:<a href="https://hexa.gavin.pub" target="_blank" rel="noreferrer">hexa.gavin.pub</a>。另有一个只摆几本书、专门精读的原生 App「观象 · 书桌」,两个 App 的介绍见 <Link to="/apps">App 页</Link>。</p>
        <p>译文、注疏、延伸与白话<strong>主要由大模型起草</strong>,经程序校验引文、站主审校,难免有错,<strong>仅供研习参考</strong>,非权威定本,亦非宗教、医疗、命理或处世指导。原文取自维基文库等公开底本。</p>
      </section>

      <section className="about-section">
        <h2 className="about-section__title">各组的研读铁律</h2>
        <ul className="about-list">
          <li><strong>道藏</strong>:研习不宣化,不演内丹工法,不下成仙、福报一类断语。</li>
          <li><strong>释典(佛)</strong>:研习不宣化,不下吉凶 / 果报断语。</li>
          <li><strong>中医</strong>:<strong>研习不诊疗</strong>——原文方剂照原典录,但注疏 / 延伸不述功效、用法、用量,不下病症 / 疗效断语,不教自疗。<em>⚠ 本站内容非医疗建议,身体不适请就医。</em></li>
          <li><strong>谋略杂纂</strong>:书架含两类——《天下无谋》五部学界多判为<strong>托名伪书</strong>,本站显著标「托名 · 真伪存疑」,取文献批判视角,不为伪书张目;另收长短经、菜根谭等<strong>真实</strong>权谋处世古籍,取思想史研习视角。两类均不作处世权术教程,真伪见各书题解。</li>
          <li><strong>诸子(法 / 墨 / 兵 / 纵横)</strong>:思想史视角,如实呈现其面目,不作现代政治影射、不作权术施用教程。</li>
          <li><strong>命理</strong>:<strong>研习不断命</strong>——原典里的断语照录照译、不删不讳,但注疏与白话只讲书里怎么说、为什么这么说,不为之背书。组内的<strong>八字排盘台</strong>与<strong>紫微十二宫安星</strong>,以及易经组的推演工作台,都是照书中规则排出结构给人看的研习工具,<strong>不预测吉凶</strong>;排盘台与安星页的输入不保存、不上传。</li>
        </ul>
      </section>

      <section className="about-section">
        <h2 className="about-section__title">底本与凡例</h2>
        <p>原文一般取<strong>流传最广的通行本</strong>,多数自维基文库抓取,少数另有公开底本(见下),繁体转简体,标点从通行排印本;每部书的撰人、版本源流见各书<strong>题解的「撰人小传」</strong>。择本要点:</p>
        <ul className="about-list">
          <li><strong>道德经</strong>取王弼注本(注文于管线清洗时剔除,故分段多于通行排印本);<strong>庄子</strong>郭象本;<strong>列子</strong>张湛注本、<strong>文子</strong>今本(定州汉简证有古本而今本多异)、<strong>黄庭</strong>内景经、<strong>阴符经</strong>——四者成书存疑,本站作文献存疑研读。</li>
          <li><strong>心经</strong>取玄奘略本(大正藏 No.251);<strong>金刚经</strong>罗什译(维基文库题江味农校定本,实与江本有近四十处出入,文字大体同通行流通本);<strong>坛经</strong>宗宝本;<strong>阿弥陀经</strong>罗什译(往生咒附录非原译,不录)。</li>
          <li><strong>大学 / 中庸</strong>取《礼记》古本(非朱熹章句本);<strong>孝经</strong>今文十八章;<strong>荀子</strong>《成相》《赋》存其弹词、隐语体例。</li>
          <li><strong>系辞</strong>从孔颖达九章分法(非十二章);<strong>周易参同契</strong>从维基文库三十五章分法;<strong>谋略</strong>五部为《天下无谋》托名伪书,显著框注。</li>
          <li><strong>古文观止</strong>取维基文库通行本,二吴的夹注与篇末总评于管线剔除、只存原文,长篇按句末分段,篇题旁的出处/作者取自目录页;<strong>课本古文补编</strong>为本站按现行统编版初高中语文课本选目、非传世选本,从各书通行本摘出。两书凡现行课本收录的篇目,字句、标点与分段依课本。<strong>凡现行统编版语文课本收录的篇目</strong>(两本书共 44 篇,如出师表、岳阳楼记、诫子书),正文的字句、标点、分段与节选范围一律依课本——据国家中小学智慧教育平台公开的电子课本逐字对校改定,阅读页题下注明所依册次,与原底本的异文记在各篇延伸里;课本未收的篇目(如滕王阁序)仍照原底本。</li>
          <li><strong>命理</strong>:多取维基文库(含四库本);<strong>穷通宝鉴</strong>与<strong>子平真诠</strong>文库未收,取公开电子古籍库的本子,来历不详,<strong>真诠</strong>已剔除后人增入的评注;<strong>命理探原</strong>取一九三七年订正本,据国家图书馆藏扫描本转录。</li>
        </ul>
        <p className="text-faint" style={{ fontSize: '0.85rem' }}>经文为只读生成物,发现问题改抓取 / 解析逻辑后重跑,不直接手改;校验脚本核对结构与抽样内容。</p>
      </section>

      <section className="about-section">
        <h2 className="about-section__title">怎么用</h2>
        <ul className="about-list">
          <li><strong>读经</strong>:经文字词可悬停看注疏;工具条可开译文 / 上下 ⇄ 左右对照、调字号;每段右侧可 ★收藏、✎批注、🔗复制本段链接。</li>
          <li><strong>详注</strong>:部分典籍另有一层更密的详注,一句释义之下另有一段展开。详注由模型起草,机器逐条核对是否为原文所有、字数是否合规,再经人工抽查,难免疏失,欢迎指正。设置里可单独关掉详注,或把注释整个关掉。</li>
          <li><strong>划线与札记</strong>:选中原文或译文即可划线、写批注,四种颜色;都收在 <Link to="/zhaji">札记</Link> 里,可筛选、可搜索,点一条回到原处。</li>
          <li><strong>搜索</strong>:顶栏放大镜或按 <kbd>/</kbd> 键,可搜经名、正文、译文、注疏、延伸;<strong>一次横跨诸组</strong>,可直接搜跨派概念(如「无为 / 格物 / 致良知」)。</li>
          <li><strong>设置</strong>:顶栏齿轮——主题(观火 / 观水 / 跟随系统)、字号、行宽、译文开关、数据导出导入。</li>
          <li><strong>我的书房</strong>:顶栏屋檐下一本书的图标(手机在底栏)——<Link to="/shufang">书单、读到哪里、读了多久、收藏与批注</Link>都在一处。</li>
          <li><strong>易经</strong>另有推演工作台、学堂十二篇、卦画闪卡、春秋筮例等。</li>
        </ul>
      </section>

      <section className="about-section">
        <h2 className="about-section__title">你的数据</h2>
        <p><strong>不登录</strong>时,收藏、划线、批注、推演历史、研习进度<strong>只存于此浏览器的 localStorage,不上传任何服务器</strong>;清缓存或换设备会丢失,请在<strong>设置 → 数据管理</strong>里定期「导出全部数据」做备份。</p>
        <p><strong>登录后</strong>,这些足迹会同步到服务器,以便换设备接着读;账号本身只登记邮箱、昵称与头像编号。随时可以退出登录,导出/清空本地数据的按钮照常可用。登录后还会默认记录<strong>阅读时长</strong>(读了哪本书哪一章、读了多久),仅用作网站优化,可在设置里关闭,自己的记录可在 <Link to="/shufang">我的书房</Link> 查看。详见 <Link to="/privacy">隐私政策</Link>。</p>
      </section>

      <section className="about-section" id="community">
        <h2 className="about-section__title">评论与联系</h2>
        <p>章末评论区供研读交流。请<strong>就文本说话</strong>——不同读法尽可以争,但不做人身攻击、不发广告、不发与经义无关的内容。</p>
        <ul className="about-list">
          <li><strong>看到不妥的内容</strong>:点该条评论的「举报」。同一条被若干人举报会<strong>先自动隐藏</strong>,再由我人工复核。</li>
          <li><strong>不想再看到某个人</strong>:点「屏蔽此人」。这只影响你自己的浏览——对方不会收到通知,内容也不会被删除;随时可在<strong>设置</strong>里解除。</li>
          <li><strong>发布时会过一道自动过滤</strong>。它只拦最露骨的一层,难免有误判——若你的正常发言被拦,请直接来信告诉我。</li>
          <li><strong>iOS App 内暂不支持发表评论</strong>,可在网页版参与;App 里仍可阅读、举报与屏蔽。</li>
        </ul>
        <p>读者来信指出的错处,改正后都记在 <Link to="/kanwu">勘误</Link>。任何问题、申诉、侵权或纠错,来信:<a href="mailto:hexa@gavin.pub">hexa@gavin.pub</a>;网页版 <a href="https://hexa.gavin.pub" target="_blank" rel="noreferrer">hexa.gavin.pub</a>。这是个人学习站,我会尽快回复,但不保证即时。</p>
      </section>

      <div className="about-back">
        <Link to="/" className="btn btn--secondary">← 诸学门户</Link>
      </div>
    </div>
  )
}
