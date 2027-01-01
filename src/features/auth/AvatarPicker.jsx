import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import SchoolAvatar, { AVATAR_PAINTINGS } from './SchoolAvatar.jsx'
import { deal, shuffle } from './avatarDeck.js'
import { useAuth } from './AuthContext.jsx'
import { apiFetch } from './apiClient.js'

// 换头像(2026-10-06,owner):**不许上传**,只从站内画好的小品里选,一次十二张,可「换一批」;点一下即选中,「用这个」才保存。
// 2027-01-01 换成 Codex 画的近百张(原来的随机几何图案与流派印记 owner 嫌丑,不再给选,已在用的照常显示)。
const CHOICES = AVATAR_PAINTINGS.filter((p) => !p.off)

export default function AvatarPicker({ onClose }) {
  const { user, refresh } = useAuth()
  const [dealt, setDealt] = useState(() => deal(shuffle(CHOICES), 0))
  const [picked, setPicked] = useState(user?.avatarSeed || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  async function save() {
    if (!picked || picked === user?.avatarSeed) { onClose(); return }
    setSaving(true); setError('')
    try {
      const response = await apiFetch('/api/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatarSeed: picked }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error || '保存失败,请稍后重试')
      await refresh()
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const cell = (seed, label) => (
    <button
      key={seed}
      type="button"
      className={`avatar-picker__cell ${picked === seed ? 'is-picked' : ''}`}
      aria-pressed={picked === seed}
      aria-label={label}
      title={label}
      onClick={() => setPicked(seed)}
    >
      <SchoolAvatar seed={seed} size={76} />
    </button>
  )

  return createPortal(
    <div className="settings-overlay avatar-picker-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="settings-sheet avatar-picker" role="dialog" aria-modal="true" aria-label="换头像">
        <div className="settings-sheet__head">
          <span className="settings-sheet__title">换头像</span>
          <button className="search-palette__close" onClick={onClose} aria-label="关闭">Esc</button>
        </div>

        <div className="avatar-picker__preview">
          <SchoolAvatar seed={picked || user?.avatarSeed} size={88} />
          <span>{user?.displayName}</span>
        </div>

        <div className="avatar-picker__group">
          <div className="avatar-picker__head">
            <h3 className="settings-section__title">选一张</h3>
            <button type="button" className="btn-text" onClick={() => setDealt((s) => deal(s.deck, s.at))}>换一批</button>
          </div>
          <div className="avatar-picker__grid">
            {dealt.hand.map((p) => cell(`p:${p.key}`, p.label))}
          </div>
        </div>

        {error && <p className="auth-sheet__error" role="alert">{error}</p>}
        <div className="avatar-picker__actions">
          <button type="button" className="btn-text" onClick={onClose} disabled={saving}>取消</button>
          <button type="button" className="auth-sheet__submit" onClick={save} disabled={saving}>
            {saving ? '保存中…' : '用这个'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
