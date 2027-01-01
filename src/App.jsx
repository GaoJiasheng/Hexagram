import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ErrataNote, ErrataLink } from './features/errata/ErrataNote.jsx'
import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react'
import { SettingsProvider } from './features/yijing/SettingsContext.jsx'
import { AuthProvider } from './features/auth/AuthContext.jsx'
import { useAuth } from './features/auth/AuthContext.jsx'
import SchoolAvatar from './features/auth/SchoolAvatar.jsx'
import ErrorBoundary from './features/ErrorBoundary.jsx'
import { SITES, siteForPath, activeGroup, sitesInGroup, HOST_GROUPS, MASTER_PORTAL_PATH } from './sites/registry.js'
import { registerBookShortcut } from './native/appShortcuts.js'
import { setupBackButton } from './native/backButton.js'
import { setupDeepLinks } from './native/deepLink.js'
import { useTelemetry } from './features/telemetry.js'
import { ensureSerifFont } from './features/fonts.js'
import { useReadClock } from './features/reading/readClock.js'
import { useSearchFlash } from './features/search/searchFlash.js'
import BaseDrawerHost from './features/base/BaseDrawerHost.jsx'
import { useBooksSecretTap } from './features/books/booksSecretTap.js'
import { useShell } from './shell/shell.js'
import AppTabs from './shell/AppTabs.jsx'
import { useRouteTransition, useScrollMemory, useAppKeys, TAB_ROOTS } from './shell/appNav.js'
import './shell/shell.css'

// 全站搜索面板按需加载:搜索页面、经典、正文、白话、注疏、专题。
const GlobalSearchPalette = lazy(() => import('./features/search/GlobalSearchPalette.jsx'))
// 组包回流(概念卡 / 典故 / 入门十课,docs/desk-reading-spec.md §7):阅读页气泡开卡的抽屉挂在这里,本体懒加载
const BaseCardsPage = lazy(() => import('./features/base/BaseCardsPage.jsx'))
const DianguPage = lazy(() => import('./features/base/DianguPage.jsx'))
const BaseCoursePage = lazy(() => import('./features/base/CoursePage.jsx'))
// 读法页(书桌读法包回流,docs/desk-reading-spec.md §7.1):/<站>/<slug>/dufa,周易 /yijing/zhouyi/dufa
const DufaPage = lazy(() => import('./features/study/DufaPage.jsx'))

// 页面全部按路由懒加载(v11 §2),首包只留壳与搜索
// Pages — 易经研习模块
const HomePage = lazy(() => import('./features/yijing/pages/HomePage.jsx'))
const HexagramsPage = lazy(() => import('./features/yijing/pages/HexagramsPage.jsx'))
const HexagramDetailPage = lazy(() => import('./features/yijing/pages/HexagramDetailPage.jsx'))
const WorkbenchPage = lazy(() => import('./features/yijing/pages/WorkbenchPage.jsx'))
const ClassicsListPage = lazy(() => import('./features/yijing/pages/ClassicsListPage.jsx'))
const ClassicsReadPage = lazy(() => import('./features/yijing/pages/ClassicsReadPage.jsx'))
const BasicsPage = lazy(() => import('./features/yijing/pages/BasicsPage.jsx'))
const YinYangPage = lazy(() => import('./features/yijing/pages/YinYangPage.jsx'))
const HetuLuoshuPage = lazy(() => import('./features/yijing/pages/HetuLuoshuPage.jsx'))
const XiaoxiPage = lazy(() => import('./features/yijing/pages/XiaoxiPage.jsx'))
const ShicaoPage = lazy(() => import('./features/yijing/pages/ShicaoPage.jsx'))
const MeihuaBasicsPage = lazy(() => import('./features/yijing/pages/MeihuaBasicsPage.jsx'))
const JinqianBasicsPage = lazy(() => import('./features/yijing/pages/JinqianBasicsPage.jsx'))
const YuanliuPage = lazy(() => import('./features/yijing/pages/YuanliuPage.jsx'))
const ShiliListPage = lazy(() => import('./features/yijing/pages/ShiliListPage.jsx'))
const ShiliDetailPage = lazy(() => import('./features/yijing/pages/ShiliDetailPage.jsx'))
const ShishiPage = lazy(() => import('./features/yijing/pages/ShishiPage.jsx'))
const GuahuaQuizPage = lazy(() => import('./features/yijing/pages/GuahuaQuizPage.jsx'))
const TuiyanIntroPage = lazy(() => import('./features/yijing/pages/TuiyanIntroPage.jsx'))
const GlossaryPage = lazy(() => import('./features/yijing/pages/GlossaryPage.jsx'))
const MePage = lazy(() => import('./features/yijing/pages/MePage.jsx'))
// Pages — 道藏研读模块
const DaoHomePage = lazy(() => import('./features/dao/pages/DaoHomePage.jsx'))
const BookPage = lazy(() => import('./features/reader/BookPage.jsx'))
const DaoReadPage = lazy(() => import('./features/dao/pages/DaoReadPage.jsx'))
// Pages — 释典 / 儒典(v15 脚手架)
const FoHomePage = lazy(() => import('./features/fo/pages/FoHomePage.jsx'))
const RuHomePage = lazy(() => import('./features/ru/pages/RuHomePage.jsx'))
const XinHomePage = lazy(() => import('./features/xin/pages/XinHomePage.jsx'))
// Pages — 诸子百家:法/墨/兵/纵横(v18 脚手架)
const FaHomePage = lazy(() => import('./features/fa/pages/FaHomePage.jsx'))
const MoHomePage = lazy(() => import('./features/mo/pages/MoHomePage.jsx'))
const BingHomePage = lazy(() => import('./features/bing/pages/BingHomePage.jsx'))
const ZongHomePage = lazy(() => import('./features/zong/pages/ZongHomePage.jsx'))
const ZhongyiHomePage = lazy(() => import('./features/zhongyi/pages/ZhongyiHomePage.jsx'))
const MoulueHomePage = lazy(() => import('./features/moulue/pages/MoulueHomePage.jsx'))
const TangshiHomePage = lazy(() => import('./features/tangshi/pages/TangshiHomePage.jsx'))
const SongciHomePage = lazy(() => import('./features/songci/pages/SongciHomePage.jsx'))
const YuanquHomePage = lazy(() => import('./features/yuanqu/pages/YuanquHomePage.jsx'))
const GuwenHomePage = lazy(() => import('./features/guwen/pages/GuwenHomePage.jsx'))
const MengHomePage = lazy(() => import('./features/meng/pages/MengHomePage.jsx'))
const ShiHomePage = lazy(() => import('./features/shi/pages/ShiHomePage.jsx'))
// Pages — 观数(命理学,二十五期骨架)
const MingliHomePage = lazy(() => import('./features/mingli/MingliHomePage.jsx'))
const MingliLearnIndexPage = lazy(() => import('./features/mingli/learn/MingliLearnIndexPage.jsx'))
const MingliLearnTopicPage = lazy(() => import('./features/mingli/learn/MingliLearnTopicPage.jsx'))
const PaipanPage = lazy(() => import('./features/mingli/PaipanPage.jsx'))
const PrivateBookPage = lazy(() => import('./features/private/PrivateBookPage.jsx'))
const QiongtongMatrixPage = lazy(() => import('./features/mingli/QiongtongMatrixPage.jsx'))
// 中医三件(design-v24 §13,2026-10-01 owner 定做):本草矩阵 / 素问藏象图 / 伤寒六经目录
const BencaoMatrixPage = lazy(() => import('./features/zhongyi/BencaoMatrixPage.jsx'))
const SuwenZangxiangPage = lazy(() => import('./features/zhongyi/SuwenZangxiangPage.jsx'))
const ShanghanLiujingPage = lazy(() => import('./features/zhongyi/ShanghanLiujingPage.jsx'))
// 可选件三件(design-v24 §13,2026-10-01 owner 定做):孟子 / 传习录人物索引、禅宗传灯图、唐诗体裁×诗人矩阵
const MengziPeoplePage = lazy(() => import('./features/ru/MengziPeoplePage.jsx'))
const ChuanxiluPeoplePage = lazy(() => import('./features/xin/ChuanxiluPeoplePage.jsx'))
const FoLineagePage = lazy(() => import('./features/fo/FoLineagePage.jsx'))
const TangshiMatrixPage = lazy(() => import('./features/tangshi/TangshiMatrixPage.jsx'))
const ZhenquanGejuPage = lazy(() => import('./features/mingli/ZhenquanGejuPage.jsx'))
const DitiansuiCasesPage = lazy(() => import('./features/mingli/DitiansuiCasesPage.jsx'))
const MingliConceptsPage = lazy(() => import('./features/mingli/MingliConceptsPage.jsx'))
const YuanhaiGejuePage = lazy(() => import('./features/mingli/YuanhaiGejuePage.jsx'))
const SanmingRishiPage = lazy(() => import('./features/mingli/SanmingRishiPage.jsx'))
const ZiweiAnxingPage = lazy(() => import('./features/mingli/ZiweiAnxingPage.jsx'))
const CorpusReadPage = lazy(() => import('./features/reader/CorpusReadPage.jsx'))
const BaihuaPage = lazy(() => import('./features/reader/BaihuaPage.jsx'))
const CorpusMePage = lazy(() => import('./features/reader/CorpusMePage.jsx'))
const MasterPortalPage = lazy(() => import('./features/MasterPortalPage.jsx'))
const AboutPage = lazy(() => import('./features/AboutPage.jsx'))
const PrivacyPage = lazy(() => import('./features/PrivacyPage.jsx'))
const ConceptsPage = lazy(() => import('./features/ConceptsPage.jsx'))
const TimelinePage = lazy(() => import('./features/TimelinePage.jsx'))
const RenwuPage = lazy(() => import('./features/RenwuPage.jsx'))
const ErrataPage = lazy(() => import('./features/errata/ErrataPage.jsx'))
const MingjuPage = lazy(() => import('./features/MingjuPage.jsx'))
const DebateListPage = lazy(() => import('./features/debates/DebateListPage.jsx'))
const DebatePage = lazy(() => import('./features/debates/DebatePage.jsx'))
const DebateArticlePage = lazy(() => import('./features/debates/DebateArticlePage.jsx'))
const ZhuziTopologyPage = lazy(() => import('./features/zhuzi/ZhuziTopologyPage.jsx'))
const SchoolPage = lazy(() => import('./features/reader/SchoolPage.jsx'))
// 二十四期 · 交互化改造(design-v24):具体路径须排在各组 /:slug、/:slug/:chapter 之前
const ShijingMapPage = lazy(() => import('./features/ru/ShijingMapPage.jsx'))
const LunyuPeoplePage = lazy(() => import('./features/ru/LunyuPeoplePage.jsx'))
const FoConceptsPage = lazy(() => import('./features/fo/FoConceptsPage.jsx'))
const ZhuangziFablesPage = lazy(() => import('./features/dao/pages/ZhuangziFablesPage.jsx'))
const CantongqiMoonPage = lazy(() => import('./features/dao/pages/CantongqiMoonPage.jsx'))
const ZhanguoceMapPage = lazy(() => import('./features/zong/ZhanguoceMapPage.jsx'))
const RuLineagePage = lazy(() => import('./features/ru/RuLineagePage.jsx'))
const RhymeBooksPage = lazy(() => import('./features/reader/RhymeBooksPage.jsx'))
const DaoduPage = lazy(() => import('./features/reader/DaoduPage.jsx'))
const BooksIndexPage = lazy(() => import('./features/books/BooksIndexPage.jsx'))
const BookHomePage = lazy(() => import('./features/books/BookHomePage.jsx'))
const BookArticlePage = lazy(() => import('./features/books/BookArticlePage.jsx'))
const ShelfPage = lazy(() => import('./features/books/ShelfPage.jsx'))   // 书房 · 书包上传(管理员)
const ColophonPage = lazy(() => import('./features/Colophon.jsx').then((module) => ({ default: module.ColophonPage })))
const LicensePage = lazy(() => import('./features/LicensePage.jsx'))
const AdminStatsPage = lazy(() => import('./features/admin/AdminStatsPage.jsx'))
// App 外壳固定导航的三个落点页(接着读 / 索引 / 我的),见 shell/AppPages.jsx
const AppContinuePage = lazy(() => import('./shell/AppPages.jsx').then((m) => ({ default: m.ContinuePage })))
const AppIndexPage = lazy(() => import('./shell/AppPages.jsx').then((m) => ({ default: m.IndexPage })))
const AppMePage = lazy(() => import('./shell/AppPages.jsx').then((m) => ({ default: m.MePage })))

// 中立外壳路径(总门户 / 义理专题 / 百家争鸣):不套分站 nav/搜索/底栏,域名着陆豁免
function isNeutralPath(p) {
  return p === '/' || p === MASTER_PORTAL_PATH || p === '/concepts' || p === '/stats' || p === '/shufang' || p === '/zhaji' || p === '/timeline' || p === '/renwu' || p === '/kanwu' || p === '/mingju' || p === '/rhyme' || p === '/privacy' || p === '/apps' || p === '/ba' || p === '/legal' || p === '/admin/stats' || p === '/debates' || p.startsWith('/debates/') || p === '/zhuzi' || p === '/books' || p.startsWith('/books/') || p.startsWith('/app/')
}
// 全站设置浮层(Tier 0):任何站 nav 齿轮就地打开(主题/字号/译文 + 数据导出导入)
const SettingsSheet = lazy(() => import('./features/SettingsSheet.jsx'))
const Colophon = lazy(() => import('./features/Colophon.jsx'))
const StatsPage = lazy(() => import('./features/StatsPage.jsx'))
const ShufangPage = lazy(() => import('./features/shufang/ShufangPage.jsx'))
const ZhajiPage = lazy(() => import('./features/highlights/ZhajiPage.jsx'))
const AppsPage = lazy(() => import('./features/AppsPage.jsx'))

// 站点注册迁至 src/sites/registry.js(v14):平台读 manifest,加站零改平台代码

// 整屏门户 — 「网站之间切换」的体感(v4 §3.2);v15:只列当前组的站,跨组零可见链接
function ModulePortal({ current, group, onClose }) {
  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="module-portal" role="dialog" aria-modal="true" aria-label="切换站点" onClick={onClose}>
      <div className="module-portal__inner" onClick={e => e.stopPropagation()}>
        <p className="module-portal__hint">观象 · 个人学习站</p>
        <div className="module-portal__cards">
          {sitesInGroup(group).map(m => (
            <NavLink
              key={m.key}
              to={m.home}
              className={`module-portal__card ${current === m.key ? 'module-portal__card--current' : ''}`}
              onClick={onClose}
            >
              <span className="module-portal__seal">{m.brand}</span>
              <span className="module-portal__title">{m.portalTitle}</span>
              <span className="module-portal__desc">{m.portalDesc}</span>
              {current === m.key && <span className="module-portal__badge">当前</span>}
            </NavLink>
          ))}
        </div>
        <button className="module-portal__close" onClick={onClose} aria-label="关闭">关闭 Esc</button>
      </div>
    </div>
  )
}

// 站名去「研读/研习」尾 → 切换钮显的目标站名(道藏研读→道藏、易经研习→易经)
const switchTargetName = (site) => site.portalTitle.replace(/(研读|研习)$/, '')

// 窄屏下(#157,与抽屉同款)随滚动方向收起主导航,给阅读腾地方:下滑收起、上滑立即展开。
// 只在窄屏生效——CSS 媒体查询兜底,宽屏即使算出 hidden 也不会有视觉变化。
const NAV_HIDE_THRESHOLD = 8, NAV_TOP_SAFE = 12, NAV_BOTTOM_SAFE = 24

function Nav({ module, canSwitch, otherSite, onSearch, onPortal, onSettings, onColophon, onBack = null, neutral = false }) {
  const { user } = useAuth()
  const [scrolled, setScrolled] = useState(false)
  const [navHidden, setNavHidden] = useState(false)
  const lastY = useRef(0)
  const accum = useRef(0)

  useEffect(() => {
    function handler() {
      const y = window.scrollY
      setScrolled(y > 10)
      const dy = y - lastY.current
      lastY.current = y
      // 触底那一段冻结:iOS 橡皮筋回弹让 scrollY 来回跳,方向忽正忽负,导航会疯狂开合
      if (y + window.innerHeight >= document.documentElement.scrollHeight - NAV_BOTTOM_SAFE) { accum.current = 0; return }
      if (y <= NAV_TOP_SAFE) { setNavHidden(false); accum.current = 0; return }
      accum.current = (accum.current === 0 || (dy > 0) === (accum.current > 0)) ? accum.current + dy : dy
      if (accum.current > NAV_HIDE_THRESHOLD) { setNavHidden(true); accum.current = 0 }
      else if (accum.current < -NAV_HIDE_THRESHOLD) { setNavHidden(false); accum.current = 0 }
    }
    window.addEventListener('scroll', handler, { passive: true })
    return () => window.removeEventListener('scroll', handler)
  }, [])

  return (
    <nav className={`app-nav ${neutral ? 'app-nav--neutral' : ''} ${scrolled ? 'app-nav--scrolled' : ''} ${navHidden ? 'app-nav--hidden' : ''}`} role="navigation" aria-label="主导航">
      {/* App 外壳(平板 / 宽屏)里进了下一层才出:返回上一页。网页端不出——浏览器自己有返回键 */}
      {onBack && (
        <button className="nav-icon-btn nav-back-btn" onClick={onBack} aria-label="返回" title="返回">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
      )}
      {/* 左上角 logo → 首页(即诸学门户;/hexagram 已并入首页) */}
      <NavLink
        to="/"
        className="app-nav__brand"
        aria-label="观象 · 首页 · 诸学门户"
        title="观象 · 首页 · 诸学门户"
      >
        <span className="brand-seal" aria-hidden="true">{neutral ? '观象' : module.brand}</span>
      </NavLink>
      <div className="app-nav__links">
        {!neutral && module.nav.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === module.home}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            {label}
          </NavLink>
        ))}
      </div>
      <div className="app-nav__actions">
        <button
          className="nav-icon-btn nav-search-btn"
          onClick={onSearch}
          aria-label="全站搜索（/ 或 ⌘K）"
          title="全站搜索（/ 或 ⌘K）"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <circle cx="7.5" cy="7.5" r="5" />
            <line x1="11.5" y1="11.5" x2="16" y2="16" />
          </svg>
        </button>
        {/* 「跋」文字入口(2026-10-01「老师首次打开」T5):桌面顶栏给一个字;手机靠页脚那枚印(首页缘起块的「全文 → 跋」10-03 按 owner 意见去掉) */}
        <button className="nav-icon-btn nav-text-btn nav-colophon-btn" onClick={onColophon} aria-label="跋 · 落款" title="跋 · 落款">跋</button>
        <button className="nav-icon-btn" onClick={onSettings} aria-label="设置" title="设置">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
        {/* 登录后单独出头像:切换账户/退出不必先猜「它在设置里」。未登录只有齿轮(内含登录) */}
        {user && (
          <button
            className="nav-icon-btn nav-avatar-btn"
            onClick={onSettings}
            aria-label={`账户 · ${user.displayName}`}
            title={`${user.displayName} · 账户与设置`}
          >
            <SchoolAvatar seed={user.avatarSeed} size={22} />
          </button>
        )}
        {!neutral && module.hasSearch && (
          <NavLink
            to={module.key === 'yijing' ? '/me' : `${module.home}/me`}
            className={({ isActive }) => `nav-icon-btn nav-me-btn ${isActive ? 'active' : ''}`}
            aria-label="我的"
            style={{ textDecoration: 'none', fontSize: '1.1rem' }}
          >
            ☯
          </NavLink>
        )}
        {/* 桌面右上角的组内互切钮(易经 ⇄ / 道藏 ⇄)2026-10-01 按 owner 意见去掉:首页门户与易经首页的「道藏研读」格已够用。
            手机底栏的同款项仍在(MobileNav),要一起去掉删 registry 里 mobileSwitch 即可。 */}
      </div>
    </nav>
  )
}

function MobileNav({ module, canSwitch, otherSite, onPortal, onSearch }) {
  const location = useLocation()
  const booksTap = useBooksSecretTap()   // 第一项连点 3 次 → 观书(仅管理员;见 booksSecretTap.js)

  return (
    <div className="mobile-nav" role="navigation" aria-label="底部导航">
      <div className="mobile-nav__inner">
        {/* 底栏若没列「我的」(诗词曲/古文等只列了「经典」),自动补一项——手机顶栏的 ☯ 已隐藏(T8),入口统一在底栏 */}
        {[...module.mobileNav, ...(module.hasSearch && !module.mobileNav.some((m) => m.label === '我的')
          ? [{ to: module.key === 'yijing' ? '/me' : `${module.home}/me`, label: '我的', icon: '☯', exact: false }] : [])].map(({ to, label, icon, exact, match }, idx) => {
          const isActive = match
            ? match.some((p) => location.pathname === p || location.pathname.startsWith(p))
            : exact ? location.pathname === to : location.pathname.startsWith(to)
          return (
            <NavLink
              key={to}
              to={to}
              className={`mobile-nav__item ${isActive ? 'active' : ''}`}
              aria-label={label}
              onClick={idx === 0 ? booksTap : undefined}
            >
              <span className="mobile-nav__icon" aria-hidden="true">{icon}</span>
              <span>{label}</span>
            </NavLink>
          )
        })}
        <button className="mobile-nav__item" onClick={onSearch} aria-label="全站搜索">
          <span className="mobile-nav__icon" aria-hidden="true">⌕</span>
          <span>搜索</span>
        </button>
        {module.mobileSwitch && (otherSite ? (
          <NavLink to={otherSite.home} className="mobile-nav__item" aria-label={`切到${switchTargetName(otherSite)}`}>
            <span className="mobile-nav__icon" aria-hidden="true">⇄</span>
            <span>{switchTargetName(otherSite)}</span>
          </NavLink>
        ) : canSwitch && (
          <button className="mobile-nav__item" onClick={onPortal} aria-label="切换站点">
            <span className="mobile-nav__icon" aria-hidden="true">⇄</span>
            <span>切换</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function AppContent() {
  const [searchOpen, setSearchOpen] = useState(false)
  const [portalOpen, setPortalOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [colophonOpen, setColophonOpen] = useState(false)
  const openSearch = useCallback(() => setSearchOpen(true), [])
  const openPortal = useCallback(() => setPortalOpen(true), [])
  const openSettings = useCallback(() => setSettingsOpen(true), [])
  const openColophon = useCallback(() => setColophonOpen(true), [])
  const location = useLocation()
  const navigate = useNavigate()
  const [backHint, setBackHint] = useState('')   // 安卓「再按一次退出」的提示
  useReadClock(location)   // 活跃时长时钟(研读统计);匿名埋点订阅它的事件
  useSearchFlash(location) // 搜索结果点进来:高亮并闪几下命中处(?hl=)
  const booksTap = useBooksSecretTap()   // 页脚空白处连点 3 次 → 观书(桌面网页无底栏;仅管理员)
  const { shell, appLayout } = useShell()   // App 外壳的平板 / 宽屏形态:固定导航 + 书房首页,不出版权页脚
  // 第二、三档(docs/ipad-app-plan.md §4.2–4.3):转场方向、返回回到原位置、外接键盘——App 外壳里才开
  const routeAnim = useRouteTransition(shell === 'app')
  useScrollMemory(shell === 'app')
  useTelemetry()
  // 正文衬线字体按需加载(T2 方案 A):首页、门户与各组首页不下 Noto,进任何别的页才载
  useEffect(() => {
    const p = location.pathname
    if (isNeutralPath(p) || SITES.some((s) => s.home === p)) return
    ensureSerifFont()
  }, [location.pathname])

  const module = siteForPath(location.pathname)
  const group = activeGroup(location.pathname, typeof window !== 'undefined' ? window.location.hostname : '')
  const groupSites = sitesInGroup(group)
  const canSwitch = groupSites.length > 1
  // 恰两站的组(易道):切换钮直接互切到另一站并显其名;>2 站才弹切换层(C)
  const otherSite = groupSites.length === 2 ? groupSites.find(s => s.key !== module.key) : null
  // 中立枢纽(总门户 / 义理专题 / 百家争鸣):不套任一分站外壳(无 module nav / 搜索 / 底栏 / 主色偏向)
  const isPortal = isNeutralPath(location.pathname)
  // 路由切换关闭搜索/切站/设置/落款浮层,避免状态在跨站导航后残留
  useEffect(() => { setSearchOpen(false); setPortalOpen(false); setSettingsOpen(false); setColophonOpen(false) }, [location.pathname])

  // 「我的」页等处要开设置浮层:派发 gx:open-settings(浮层状态在这里,页面够不着)
  useEffect(() => {
    window.addEventListener('gx:open-settings', openSettings)
    return () => window.removeEventListener('gx:open-settings', openSettings)
  }, [openSettings])

  // App 外壳里的返回键:站内有上一页、且不在固定导航的根页时才出
  const canBack = appLayout && !TAB_ROOTS.includes(location.pathname) && (window.history.state?.idx ?? 0) > 0
  const goBack = useCallback(() => navigate(-1), [navigate])
  useAppKeys(shell === 'app', { navigate, onSearch: openSearch, onSettings: openSettings })

  // iOS「App 图标长按 → 书房」快捷入口 → 观书隐藏入口 /books(web/Android 无操作)
  useEffect(() => {
    let dispose
    registerBookShortcut(() => navigate('/books')).then((d) => { dispose = d })
    return () => { dispose?.() }
  }, [navigate])

  // 安卓硬件返回键(web/iOS 无操作)。不接管的话按一下就是**直接退出 App**。
  // 三层:有浮层先关浮层 → 有历史回上一页 → 栈底「再按一次退出」。
  useEffect(() => {
    let dispose
    setupBackButton(navigate, setBackHint).then((d) => { dispose = d })
    return () => { dispose?.() }
  }, [navigate])

  // 深链:外部打开的 hexa.gavin.pub 链接落到对应章节(web 无操作 —— 浏览器自己会路由)。
  // 不接这个的话,原生壳里点分享出去的链接只会停在首页、路径被丢掉。
  useEffect(() => {
    let dispose
    setupDeepLinks((path) => navigate(path)).then((d) => { dispose = d })
    return () => { dispose?.() }
  }, [navigate])

  // 全站搜索快捷键: / 或 Cmd/Ctrl+K。输入框/可编辑区内不截获。
  useEffect(() => {
    function onKey(e) {
      const t = e.target
      const editable = t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || t?.tagName === 'SELECT' || t?.isContentEditable
      if (editable || e.isComposing) return
      const slash = e.key === '/'
      const commandK = e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)
      if (!slash && !commandK) return
      e.preventDefault()
      setSearchOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 域名着陆(v15 §1):配了 HOST_GROUPS 的域名访问别组路径时,落回本组首页。
  // HOST_GROUPS 为空(dev/主域名)时不触发,按路径分组即可。
  useEffect(() => {
    if (isNeutralPath(location.pathname)) return  // 中立枢纽(总门户/义理专题/百家争鸣)豁免域名着陆
    const host = typeof window !== 'undefined' ? window.location.hostname : ''
    const hostGroup = HOST_GROUPS[host]
    if (hostGroup && module.group !== hostGroup) {
      const dest = sitesInGroup(hostGroup)[0]
      if (dest) navigate(dest.home, { replace: true })
    }
  }, [location.pathname, module.group, navigate])

  // 「再按一次退出」两秒后自动消失
  useEffect(() => {
    if (!backHint) return undefined
    const t = setTimeout(() => setBackHint(''), 2000)
    return () => clearTimeout(t)
  }, [backHint])

  return (
    <div className="app-shell" data-site={isPortal ? 'portal' : module.key}>
      {backHint && <div className="back-hint" role="status">{backHint}</div>}
      {/* 中立枢纽也要能改主题/登录/搜索——这些本就是全局功能,不属于任何分站,故给一条精简顶栏(印+搜索+设置+头像) */}
      <Nav module={module} canSwitch={canSwitch} otherSite={otherSite} onSearch={openSearch} onPortal={openPortal} onSettings={openSettings} onColophon={openColophon} onBack={canBack ? goBack : null} neutral={isPortal} />
      <main className={`app-main page-fade-in ${location.pathname === '/books' ? 'app-main--wide' : ''}`}>
        <div key={location.pathname} className={routeAnim}>
        <ErrorBoundary key={location.pathname}>
        <Suspense fallback={<div className="route-loading" aria-label="加载中">⋯</div>}>
        <Routes>
          {/* 网站入口 = 诸学门户(owner:/ 不再直接进易经);易经首页挪到 /yijing */}
          <Route path="/" element={<MasterPortalPage />} />
          {/* 易经研习 */}
          <Route path="/yijing" element={<HomePage />} />
          {/* 易经两层导读(2026-10-01):家级「易学的来路」+ 书级「《周易》的前世今生」,与各读经站同款页 */}
          <Route path="/yijing/school" element={<SchoolPage corpus="yijing" back={{ to: '/yijing', label: '← 易经首页' }} />} />
          <Route path="/yijing/zhouyi/daodu" element={<DaoduPage corpus="yijing" slug="zhouyi" back={{ to: '/hexagrams', label: '← 六十四卦' }} />} />
          <Route path="/hexagrams" element={<HexagramsPage />} />
          <Route path="/hexagram/:id" element={<HexagramDetailPage />} />
          {/* 易经白话整页研读(design-v22:一卦一厚文)——3 段路由,更具体于 /hexagram/:id */}
          <Route path="/hexagram/:id/baihua" element={<BaihuaPage corpus="yijing" />} />
          <Route path="/workbench" element={<WorkbenchPage />} />
          <Route path="/classics" element={<ClassicsListPage />} />
          <Route path="/classics/:book/:chapter" element={<ClassicsReadPage />} />
          {/* 易经经传白话整页研读(design-v22)——4 段,更具体于 /classics/:book/:chapter */}
          <Route path="/classics/:book/:chapter/baihua" element={<BaihuaPage corpus="yijing" />} />
          <Route path="/basics" element={<BasicsPage />} />
          <Route path="/basics/yinyang" element={<YinYangPage />} />
          <Route path="/basics/hetu-luoshu" element={<HetuLuoshuPage />} />
          <Route path="/basics/xiaoxi" element={<XiaoxiPage />} />
          <Route path="/basics/shicao" element={<ShicaoPage />} />
          <Route path="/basics/meihua" element={<MeihuaBasicsPage />} />
          <Route path="/basics/jinqian" element={<JinqianBasicsPage />} />
          <Route path="/basics/yuanliu" element={<YuanliuPage />} />
          <Route path="/shili" element={<ShiliListPage />} />
          <Route path="/shili/:id" element={<ShiliDetailPage />} />
          <Route path="/basics/shishi" element={<ShishiPage />} />
          <Route path="/basics/guahua" element={<GuahuaQuizPage />} />
          <Route path="/basics/tuiyan" element={<TuiyanIntroPage />} />
          <Route path="/basics/glossary" element={<GlossaryPage />} />
          <Route path="/me" element={<MePage />} />
          {/* 道藏研读 */}
          <Route path="/dao" element={<DaoHomePage />} />
          <Route path="/dao/zhuangzi/fables" element={<ZhuangziFablesPage />} />
          <Route path="/dao/cantongqi/moon" element={<CantongqiMoonPage />} />
          <Route path="/dao/:slug" element={<BookPage corpus="dao" />} />
          <Route path="/dao/school" element={<SchoolPage corpus="dao" />} />
          <Route path="/dao/:slug/daodu" element={<DaoduPage corpus="dao" />} />
          <Route path="/dao/:slug/:chapter" element={<DaoReadPage />} />
          {/* 释典 / 儒典(v15:经文阅读路由待内容期接 ClassicReader) */}
          <Route path="/fo" element={<FoHomePage />} />
          <Route path="/fo/concepts" element={<FoConceptsPage />} />
          <Route path="/fo/:slug" element={<BookPage corpus="fo" />} />
          <Route path="/fo/school" element={<SchoolPage corpus="fo" />} />
          <Route path="/fo/:slug/daodu" element={<DaoduPage corpus="fo" />} />
          <Route path="/fo/:slug/:chapter" element={<CorpusReadPage corpus="fo" />} />
          <Route path="/ru" element={<RuHomePage />} />
          <Route path="/ru/shijing/map" element={<ShijingMapPage />} />
          <Route path="/ru/lunyu/renwu" element={<LunyuPeoplePage />} />
          <Route path="/ru/lineage" element={<RuLineagePage />} />
          <Route path="/ru/mengzi/renwu" element={<MengziPeoplePage />} />
          <Route path="/xin/chuanxilu/renwu" element={<ChuanxiluPeoplePage />} />
          <Route path="/fo/lineage" element={<FoLineagePage />} />
          <Route path="/tangshi/tangshi300/matrix" element={<TangshiMatrixPage />} />
          <Route path="/ru/:slug" element={<BookPage corpus="ru" />} />
          <Route path="/ru/school" element={<SchoolPage corpus="ru" />} />
          <Route path="/ru/:slug/daodu" element={<DaoduPage corpus="ru" />} />
          <Route path="/ru/:slug/:chapter" element={<CorpusReadPage corpus="ru" />} />
          <Route path="/xin" element={<XinHomePage />} />
          <Route path="/xin/:slug" element={<BookPage corpus="xin" />} />
          <Route path="/xin/school" element={<SchoolPage corpus="xin" />} />
          <Route path="/xin/:slug/daodu" element={<DaoduPage corpus="xin" />} />
          <Route path="/xin/:slug/:chapter" element={<CorpusReadPage corpus="xin" />} />
          <Route path="/fa" element={<FaHomePage />} />
          <Route path="/fa/:slug" element={<BookPage corpus="fa" />} />
          <Route path="/fa/school" element={<SchoolPage corpus="fa" />} />
          <Route path="/fa/:slug/daodu" element={<DaoduPage corpus="fa" />} />
          <Route path="/fa/:slug/:chapter" element={<CorpusReadPage corpus="fa" />} />
          <Route path="/mo" element={<MoHomePage />} />
          <Route path="/mo/:slug" element={<BookPage corpus="mo" />} />
          <Route path="/mo/school" element={<SchoolPage corpus="mo" />} />
          <Route path="/mo/:slug/daodu" element={<DaoduPage corpus="mo" />} />
          <Route path="/mo/:slug/:chapter" element={<CorpusReadPage corpus="mo" />} />
          <Route path="/bing" element={<BingHomePage />} />
          <Route path="/bing/:slug" element={<BookPage corpus="bing" />} />
          <Route path="/bing/school" element={<SchoolPage corpus="bing" />} />
          <Route path="/bing/:slug/daodu" element={<DaoduPage corpus="bing" />} />
          <Route path="/bing/:slug/:chapter" element={<CorpusReadPage corpus="bing" />} />
          <Route path="/zong" element={<ZongHomePage />} />
          <Route path="/zong/zhanguoce/map" element={<ZhanguoceMapPage />} />
          <Route path="/zong/:slug" element={<BookPage corpus="zong" />} />
          <Route path="/zong/school" element={<SchoolPage corpus="zong" />} />
          <Route path="/zong/:slug/daodu" element={<DaoduPage corpus="zong" />} />
          <Route path="/zong/:slug/:chapter" element={<CorpusReadPage corpus="zong" />} />
          <Route path="/zhongyi" element={<ZhongyiHomePage />} />
          <Route path="/zhongyi/:slug" element={<BookPage corpus="zhongyi" />} />
          <Route path="/zhongyi/school" element={<SchoolPage corpus="zhongyi" />} />
          <Route path="/zhongyi/:slug/daodu" element={<DaoduPage corpus="zhongyi" />} />
          <Route path="/zhongyi/:slug/:chapter" element={<CorpusReadPage corpus="zhongyi" />} />
          <Route path="/moulue" element={<MoulueHomePage />} />
          <Route path="/moulue/:slug" element={<BookPage corpus="moulue" />} />
          <Route path="/moulue/school" element={<SchoolPage corpus="moulue" />} />
          <Route path="/moulue/:slug/daodu" element={<DaoduPage corpus="moulue" />} />
          <Route path="/moulue/:slug/:chapter" element={<CorpusReadPage corpus="moulue" />} />
          <Route path="/tangshi" element={<TangshiHomePage />} />
          <Route path="/tangshi/:slug" element={<BookPage corpus="tangshi" />} />
          <Route path="/tangshi/school" element={<SchoolPage corpus="tangshi" />} />
          <Route path="/tangshi/:slug/daodu" element={<DaoduPage corpus="tangshi" />} />
          <Route path="/tangshi/:slug/:chapter" element={<CorpusReadPage corpus="tangshi" />} />
          {/* 古文研读(集部第四组,T6):一组一本《古文观止》 */}
          <Route path="/guwen" element={<GuwenHomePage />} />
          <Route path="/guwen/:slug" element={<BookPage corpus="guwen" />} />
          <Route path="/guwen/school" element={<SchoolPage corpus="guwen" />} />
          <Route path="/guwen/:slug/daodu" element={<DaoduPage corpus="guwen" />} />
          <Route path="/guwen/:slug/:chapter" element={<CorpusReadPage corpus="guwen" />} />
          {/* 蒙学(meng):registry 标 portalHidden,未放出前只能直连 */}
          <Route path="/meng" element={<MengHomePage />} />
          <Route path="/meng/:slug" element={<BookPage corpus="meng" />} />
          <Route path="/meng/school" element={<SchoolPage corpus="meng" />} />
          <Route path="/meng/:slug/daodu" element={<DaoduPage corpus="meng" />} />
          <Route path="/meng/:slug/:chapter" element={<CorpusReadPage corpus="meng" />} />
          <Route path="/shi" element={<ShiHomePage />} />
          <Route path="/shi/:slug" element={<BookPage corpus="shi" />} />
          <Route path="/shi/school" element={<SchoolPage corpus="shi" />} />
          <Route path="/shi/:slug/daodu" element={<DaoduPage corpus="shi" />} />
          <Route path="/shi/:slug/:chapter" element={<CorpusReadPage corpus="shi" />} />
          <Route path="/songci" element={<SongciHomePage />} />
          <Route path="/songci/:slug" element={<BookPage corpus="songci" />} />
          <Route path="/songci/school" element={<SchoolPage corpus="songci" />} />
          <Route path="/songci/:slug/daodu" element={<DaoduPage corpus="songci" />} />
          <Route path="/songci/:slug/:chapter" element={<CorpusReadPage corpus="songci" />} />
          <Route path="/yuanqu" element={<YuanquHomePage />} />
          <Route path="/yuanqu/:slug" element={<BookPage corpus="yuanqu" />} />
          <Route path="/yuanqu/school" element={<SchoolPage corpus="yuanqu" />} />
          <Route path="/yuanqu/:slug/daodu" element={<DaoduPage corpus="yuanqu" />} />
          <Route path="/yuanqu/:slug/:chapter" element={<CorpusReadPage corpus="yuanqu" />} />
          {/* 观数(命理学,骨架期):学堂两条路由排在 /mingli/:slug 之前(与 school 同一道理,免被当书名去查 texts.json) */}
          <Route path="/mingli" element={<MingliHomePage />} />
          <Route path="/mingli/qiongtong/matrix" element={<QiongtongMatrixPage />} />
          <Route path="/zhongyi/bencaojing/matrix" element={<BencaoMatrixPage />} />
          <Route path="/zhongyi/suwen/zangxiang" element={<SuwenZangxiangPage />} />
          <Route path="/zhongyi/shanghanlun/liujing" element={<ShanghanLiujingPage />} />
          <Route path="/mingli/zhenquan/geju" element={<ZhenquanGejuPage />} />
          <Route path="/mingli/concepts" element={<MingliConceptsPage />} />
          <Route path="/mingli/yuanhai/gejue" element={<YuanhaiGejuePage />} />
          <Route path="/mingli/sanming/rishi" element={<SanmingRishiPage />} />
          <Route path="/mingli/ziwei/anxing" element={<ZiweiAnxingPage />} />
          <Route path="/mingli/ditiansui/cases" element={<DitiansuiCasesPage />} />
          <Route path="/mingli/ditiansui/cases/:id" element={<DitiansuiCasesPage />} />
          <Route path="/mingli/paipan" element={<PaipanPage />} />
          {/* 私藏书(只给管理员,边缘鉴权;正文不在仓库):静态段压过 /mingli/:slug */}
          <Route path="/mingli/qianli" element={<PrivateBookPage group="mingli" slug="qianli" back="/mingli" />} />
          <Route path="/mingli/qianli/:chapter" element={<PrivateBookPage group="mingli" slug="qianli" back="/mingli" />} />
          <Route path="/mingli/learn" element={<MingliLearnIndexPage />} />
          <Route path="/mingli/learn/:topic" element={<MingliLearnTopicPage />} />
          <Route path="/mingli/:slug" element={<BookPage corpus="mingli" />} />
          <Route path="/mingli/school" element={<SchoolPage corpus="mingli" />} />
          <Route path="/mingli/school/:sub" element={<SchoolPage corpus="mingli" />} />
          <Route path="/mingli/:slug/daodu" element={<DaoduPage corpus="mingli" />} />
          <Route path="/mingli/:slug/:chapter" element={<CorpusReadPage corpus="mingli" />} />
          {/* 读经站「我的」(Tier 2):续读 + 收藏 + 批注;静态段优先于 /:slug,顺序无关 */}
          {['fo', 'ru', 'xin', 'fa', 'mo', 'bing', 'zong', 'zhongyi', 'moulue', 'dao', 'tangshi', 'songci', 'yuanqu', 'guwen', 'mingli', 'meng', 'shi'].map((c) => (
            <Route key={c} path={`/${c}/me`} element={<CorpusMePage corpus={c} />} />
          ))}
          {/* 白话「整页研读」(design-v22 A2):/<corpus>/:slug/baihua/:chapter,4 段路由不与逐章 :chapter(3 段)冲突 */}
          {['dao', 'fo', 'ru', 'xin', 'fa', 'mo', 'bing', 'zong', 'zhongyi', 'moulue', 'tangshi', 'songci', 'yuanqu', 'guwen', 'mingli', 'meng', 'shi'].map((c) => (
            <Route key={`${c}-baihua`} path={`/${c}/:slug/baihua/:chapter`} element={<BaihuaPage corpus={c} />} />
          ))}
          {/* 组包回流(docs/desk-reading-spec.md §7):概念卡页、带读十课、各书典故页。静态段压过 /:slug,顺序无关。
              路径规则在 base/baseSites.js:一站一组 /<站>/cards、/<站>/course;一站几组时这两条是汇总页,各组在 /<站>/cards/<slug>、/<站>/course/<slug> */}
          {['mingli', 'zhongyi', 'fo', 'xin', 'ru', 'dao', 'yijing', 'fa', 'bing', 'mo', 'zong', 'moulue', 'tangshi', 'guwen'].map((c) => (
            <Route key={`${c}-cards`} path={`/${c}/cards`} element={<BaseCardsPage site={c} />} />
          ))}
          {['mingli', 'zhongyi', 'fo', 'xin', 'ru', 'dao', 'yijing', 'fa', 'bing', 'mo', 'zong', 'moulue', 'tangshi', 'guwen'].map((c) => (
            <Route key={`${c}-course`} path={`/${c}/course`} element={<BaseCoursePage site={c} />} />
          ))}
          <Route path="/ru/cards/lixue" element={<BaseCardsPage group="lixue" />} />
          <Route path="/ru/cards/rujia" element={<BaseCardsPage group="rujia" />} />
          <Route path="/dao/cards/neidan" element={<BaseCardsPage group="dao" />} />
          <Route path="/dao/cards/laozhuang" element={<BaseCardsPage group="laozhuang" />} />
          <Route path="/ru/course/lixue" element={<BaseCoursePage group="lixue" />} />
          <Route path="/ru/course/rujia" element={<BaseCoursePage group="rujia" />} />
          <Route path="/dao/course/neidan" element={<BaseCoursePage group="dao" />} />
          <Route path="/dao/course/laozhuang" element={<BaseCoursePage group="laozhuang" />} />
          {['dao', 'fo', 'ru', 'xin', 'fa', 'mo', 'bing', 'zong', 'zhongyi', 'moulue', 'tangshi', 'songci', 'yuanqu', 'guwen', 'mingli', 'meng', 'shi'].map((c) => (
            <Route key={`${c}-diangu`} path={`/${c}/:slug/diangu`} element={<DianguPage corpus={c} />} />
          ))}
          {/* 读法页(docs/desk-reading-spec.md §7.1):有没有这本书的读法由 study/index.json 定,页里取不到就说一句;静态段压过 /:slug/:chapter */}
          <Route path="/yijing/zhouyi/dufa" element={<DufaPage />} />
          {['dao', 'fo', 'ru', 'xin', 'fa', 'mo', 'bing', 'zong', 'zhongyi', 'moulue', 'tangshi', 'songci', 'yuanqu', 'guwen', 'mingli', 'meng', 'shi'].map((c) => (
            <Route key={`${c}-dufa`} path={`/${c}/:slug/dufa`} element={<DufaPage />} />
          ))}
          {/* 诸学总门户(v15):左上角 logo 全站可达的公开总入口,列全部分组 */}
          {/* 2026-09-30 owner:「/hexagram 直接指向首页即可」——总门户与首页合一;老链接 / 已分享地址仍通 */}
          <Route path={MASTER_PORTAL_PATH} element={<Navigate to="/" replace />} />
          <Route path="/concepts" element={<ConceptsPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/shufang" element={<ShufangPage />} />
          <Route path="/zhaji" element={<ZhajiPage />} />
          <Route path="/rhyme" element={<RhymeBooksPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/renwu" element={<RenwuPage />} />
          <Route path="/kanwu" element={<ErrataPage />} />
          <Route path="/mingju" element={<MingjuPage />} />
          <Route path="/debates" element={<DebateListPage />} />
          <Route path="/debates/map" element={<ZhuziTopologyPage />} />
          {/* 旧路径:拓扑图曾独立于 /zhuzi,并入争鸣后保留重定向(已部署过,可能被点过) */}
          <Route path="/zhuzi" element={<Navigate to="/debates/map" replace />} />
          <Route path="/debates/:id" element={<DebatePage />} />
          <Route path="/debates/:id/article" element={<DebateArticlePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/apps" element={<AppsPage />} />
          <Route path="/ba" element={<ColophonPage />} />
          <Route path="/legal" element={<LicensePage />} />
          {/* Owner 阅读统计工具(隐藏入口,不挂任一分站导航)。 */}
          <Route path="/admin/stats" element={<AdminStatsPage />} />
          {/* App 外壳固定导航的落点(网页端不链到这里,但直接访问也无妨) */}
          <Route path="/app/continue" element={<AppContinuePage />} />
          <Route path="/app/index" element={<AppIndexPage />} />
          <Route path="/app/me" element={<AppMePage />} />
          {/* 私人书房「观书」(隐藏入口,不外链,中性外壳):all-in-one 书架 + 书主页放射脑图 + 逐章详读 */}
          <Route path="/books" element={<BooksIndexPage />} />
          <Route path="/books/shelf" element={<ShelfPage />} />
          <Route path="/books/:slug" element={<BookHomePage />} />
          <Route path="/books/:slug/overview" element={<BookArticlePage kind="overview" />} />
          <Route path="/books/:slug/:chapter" element={<BookArticlePage />} />
          <Route path="*" element={
            <div style={{ textAlign: 'center', paddingTop: '80px' }}>
              <p style={{ color: 'var(--ink-faint)' }}>页面不存在</p>
              <NavLink to="/" className="btn btn--secondary">返回首页</NavLink>
            </div>
          } />
        </Routes>
        </Suspense>
        </ErrorBoundary>
        <ErrataNote />
        </div>
      </main>
      {appLayout && <AppTabs onSearch={openSearch} />}
      {!appLayout && <footer className={`app-footer ${isPortal ? 'app-footer--neutral' : ''}`} onClick={(e) => { if (!e.target.closest('a, button')) booksTap(e) }}>
        {!isPortal && (
          <div className="app-footer__copy">
            <span>观象 · 个人学习站</span>
            <span>本站为个人学习用途，解读内容仅供研习参考 · <NavLink to="/about" className="app-footer__link">关于本站</NavLink> · <ErrataLink className="app-footer__link" /> · <NavLink to="/apps" className="app-footer__link">App</NavLink></span>
          </div>
        )}
        <button className="colophon-trigger" onClick={openColophon} aria-label="落款" title="落款">
          <span className="colophon-trigger__seal" aria-hidden="true">跋</span>
          <span className="colophon-trigger__label" aria-hidden="true">落款</span>
        </button>
      </footer>}
      {!isPortal && <MobileNav module={module} canSwitch={canSwitch} otherSite={otherSite} onPortal={openPortal} onSearch={openSearch} />}
      <BaseDrawerHost />
      {searchOpen && (
        <Suspense fallback={null}>
          <GlobalSearchPalette open onClose={() => setSearchOpen(false)} />
        </Suspense>
      )}
      {!isPortal && portalOpen && <ModulePortal current={module.key} group={group} onClose={() => setPortalOpen(false)} />}
      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsSheet open onClose={() => setSettingsOpen(false)} />
        </Suspense>
      )}
      {colophonOpen && (
        <Suspense fallback={null}>
          <Colophon open onClose={() => setColophonOpen(false)} />
        </Suspense>
      )}
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <SettingsProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </SettingsProvider>
    </BrowserRouter>
  )
}
