import { useEffect, useId, useMemo, useRef, useState, useCallback } from 'react'
import type { ProfileMetadata } from '@shared/types'
import { ProfileIcon } from '../utils/icons'
import { useI18n } from '../i18n/I18nProvider'

interface ProfileComboboxProps {
  profiles: ProfileMetadata[]
  selectedProfileId: string | null
  onChange: (id: string) => void
  favorites: string[]
}

interface Group {
  labelKey: 'home.profile.group.favorites' | 'home.profile.group.generic' | 'home.profile.group.coop' | 'home.profile.group.single'
  items: ProfileMetadata[]
}

function buildGroups(profiles: ProfileMetadata[], favorites: string[]): Group[] {
  const fav = profiles.filter(p => favorites.includes(p.id))
  const generic = profiles.filter(p => !p.game && !favorites.includes(p.id))
  const coop = profiles.filter(p => p.game && (p.tags?.includes('coop') || p.tags?.includes('rpt')) && !favorites.includes(p.id))
  const single = profiles.filter(p => p.game && !(p.tags?.includes('coop') || p.tags?.includes('rpt')) && !favorites.includes(p.id))

  const groups: Group[] = []
  if (fav.length)     groups.push({ labelKey: 'home.profile.group.favorites', items: fav })
  if (generic.length) groups.push({ labelKey: 'home.profile.group.generic',   items: generic })
  if (coop.length)    groups.push({ labelKey: 'home.profile.group.coop',      items: coop })
  if (single.length)  groups.push({ labelKey: 'home.profile.group.single',    items: single })
  return groups
}

/**
 * Custom combobox instead of a native <select>, so each option can show
 * the game's cover thumbnail.
 */
export function ProfileCombobox({
  profiles,
  selectedProfileId,
  onChange,
  favorites
}: ProfileComboboxProps): JSX.Element {
  const { t } = useI18n()
  const id = useId()
  const listboxId = `combobox-list-${id.replace(/:/g, '')}`
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState<number>(-1)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLUListElement | null>(null)
  // scrollIntoView only when navigation comes from the keyboard, not from mouseEnter.
  const isKeyboardNavRef = useRef(false)

  const groups = useMemo(() => buildGroups(profiles, favorites), [profiles, favorites])
  const flat = useMemo(() => groups.flatMap(g => g.items), [groups])
  const selected = useMemo(
    () => profiles.find(p => p.id === selectedProfileId) ?? null,
    [profiles, selectedProfileId]
  )

  // Sync activeIndex only when `open` turns true.
  useEffect(() => {
    if (!open) return
    const idx = flat.findIndex(p => p.id === selectedProfileId)
    isKeyboardNavRef.current = true
    setActiveIndex(idx >= 0 ? idx : 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDocClick = (e: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  // Scroll the active option into view only for keyboard navigation:
  // doing it on mouseEnter during a wheel scroll would fight the user's scroll.
  useEffect(() => {
    if (!open || activeIndex < 0 || !listRef.current) return
    if (!isKeyboardNavRef.current) return
    const el = listRef.current.querySelector(`[data-idx="${activeIndex}"]`) as HTMLElement | null
    if (el) el.scrollIntoView({ block: 'nearest' })
    isKeyboardNavRef.current = false
  }, [open, activeIndex])

  const commit = useCallback((profileId: string): void => {
    onChange(profileId)
    setOpen(false)
  }, [onChange])

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>): void => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setOpen(true)
      }
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      isKeyboardNavRef.current = true
      setActiveIndex(prev => Math.min(prev + 1, flat.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      isKeyboardNavRef.current = true
      setActiveIndex(prev => Math.max(prev - 1, 0))
    } else if (e.key === 'Home') {
      e.preventDefault()
      isKeyboardNavRef.current = true
      setActiveIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      isKeyboardNavRef.current = true
      setActiveIndex(flat.length - 1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const target = flat[activeIndex]
      if (target) commit(target.id)
    }
  }

  return (
    <div className="profile-combo" ref={rootRef}>
      <button
        type="button"
        className="home-profile-chip"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen(v => !v)}
        onKeyDown={onKeyDown}
      >
        <div className="home-profile-chip-cover">
          <ProfileIcon
            game={selected?.game}
            genre={selected?.genre}
            variant="thumb"
            fallbackEmojiSize={20}
          />
        </div>
        <span className="profile-combo-name">
          {selected?.name ?? t('home.profile.label')}
        </span>
        <svg
          className={`home-profile-chevron ${open ? 'is-open' : ''}`}
          width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div
          className="profile-combo-panel card-glass"
          role="presentation"
          ref={(node) => {
            // React registers wheel listeners as passive, so preventDefault has no effect there.
            // A non-passive DOM listener makes the wheel scroll the panel
            // without propagating to the parent .content.
            if (!node) return
            const onWheel = (ev: WheelEvent): void => {
              ev.preventDefault()
              ev.stopPropagation()
              node.scrollTop += ev.deltaY
            }
            const existing = (node as unknown as { __k2pWheel?: (e: WheelEvent) => void }).__k2pWheel
            if (existing) node.removeEventListener('wheel', existing as EventListener)
            ;(node as unknown as { __k2pWheel?: (e: WheelEvent) => void }).__k2pWheel = onWheel
            node.addEventListener('wheel', onWheel, { passive: false })
          }}
        >
          <ul
            id={listboxId}
            ref={listRef}
            role="listbox"
            className="profile-combo-list"
            tabIndex={-1}
          >
            {groups.map((group, gi) => (
              <li key={group.labelKey} className="profile-combo-group">
                <div className="profile-combo-group-label caption">{t(group.labelKey)}</div>
                <ul className="profile-combo-sublist">
                  {group.items.map((p) => {
                    const flatIdx = flat.findIndex(fp => fp.id === p.id)
                    const isActive = flatIdx === activeIndex
                    const isSelected = p.id === selectedProfileId
                    return (
                      <li
                        key={p.id}
                        data-idx={flatIdx}
                        role="option"
                        aria-selected={isSelected}
                        className={`profile-combo-option ${isActive ? 'is-active' : ''} ${isSelected ? 'is-selected' : ''}`}
                        onMouseEnter={() => setActiveIndex(flatIdx)}
                        onMouseDown={(e) => {
                          e.preventDefault()
                          commit(p.id)
                        }}
                      >
                        <div className="profile-combo-option-cover">
                          <ProfileIcon
                            game={p.game}
                            genre={p.genre}
                            variant="thumb"
                            fallbackEmojiSize={16}
                          />
                        </div>
                        <div className="profile-combo-option-text">
                          <div className="profile-combo-option-name">{p.name}</div>
                          {p.genre && (
                            <div className="profile-combo-option-genre">{p.genre}</div>
                          )}
                        </div>
                        {isSelected && (
                          <svg
                            className="profile-combo-option-check"
                            width="14" height="14" viewBox="0 0 24 24" fill="none"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                      </li>
                    )
                  })}
                </ul>
                {gi < groups.length - 1 && <div className="profile-combo-divider" />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
