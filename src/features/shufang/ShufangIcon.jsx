// 「我的书房」的图标:屋檐下一本摊开的书。顶栏与手机底栏共用。
export default function ShufangIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 10.5 12 3l9 7.500M5 9v12h14V9" />
      <path d="M12 12.500v5.500M12 12.500c-1.200-.8-2.600-1-4.200-1V17c1.600 0 3 .2 4.200 1 1.200-.8 2.600-1 4.200-1v-5.500c-1.600 0-3 .2-4.200 1z" />
    </svg>
  )
}
