import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  IPC_CHANNELS,
  PROFILE_GENRES,
  type GamepadButton,
  type IPCChannel,
  type K2PProfile,
  type KeyboardEventPayload,
  type PipelineStatus
} from '@shared/types'
import { keyRejection, vkFromBrowserKey, vkToLabel } from '@shared/keys'
import { usePauseKey } from '../app/usePauseKey'
import { previewState } from '@shared/preview-state'
import { GamepadVisual } from '../overlay/GamepadVisual'
import { IconArrowLeft, IconX, IconLock } from '../components/icons'
import { ProfileDates } from '../components/ProfileDates'
import { useI18n } from '../i18n/I18nProvider'
import type { TranslationKey } from '../i18n/translations'

type Dir = 'up' | 'down' | 'left' | 'right'
type Side = 'left' | 'right'
type Slot =
  | { kind: 'button'; button: GamepadButton }
  | { kind: 'dpad'; dir: Dir }
  | { kind: 'stick'; side: Side; dir: Dir }
  | { kind: 'trigger'; side: Side }

const DIRS: Dir[] = ['up', 'down', 'left', 'right']
const SIDES: Side[] = ['left', 'right']
const EDIT_BUTTONS: GamepadButton[] = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'BACK', 'START', 'LS', 'RS']

const ALL_SLOTS: Slot[] = [
  ...EDIT_BUTTONS.map((button): Slot => ({ kind: 'button', button })),
  ...DIRS.map((dir): Slot => ({ kind: 'dpad', dir })),
  ...SIDES.flatMap((side) => DIRS.map((dir): Slot => ({ kind: 'stick', side, dir }))),
  ...SIDES.map((side): Slot => ({ kind: 'trigger', side }))
]

const GENRE_KEYS: Record<string, TranslationKey> = {
  general: 'profiles.genre.general',
  platformer: 'profiles.genre.platformer',
  rpg: 'profiles.genre.rpg',
  racing: 'profiles.genre.racing',
  fighting: 'profiles.genre.fighting',
  fps: 'profiles.genre.fps',
  sports: 'profiles.genre.sports',
  roguelike: 'profiles.genre.roguelike'
}

const sameSlot = (a: Slot, b: Slot): boolean => JSON.stringify(a) === JSON.stringify(b)
const slotKey = (s: Slot): string => JSON.stringify(s)

function getKey(p: K2PProfile, slot: Slot): number {
  switch (slot.kind) {
    case 'button':
      return p.mapping.buttons.find((b) => b.button === slot.button)?.vkCode ?? 0
    case 'dpad':
      return p.mapping.dpad[slot.dir]
    case 'stick':
      return p.sticks[slot.side][slot.dir]
    case 'trigger':
      return p.triggers[slot.side].vkCode
  }
}

function setKey(p: K2PProfile, slot: Slot, vk: number): K2PProfile {
  const next = structuredClone(p)
  switch (slot.kind) {
    case 'button': {
      const rest = next.mapping.buttons.filter((b) => b.button !== slot.button)
      next.mapping.buttons = vk ? [...rest, { button: slot.button, vkCode: vk, label: vkToLabel(vk) }] : rest
      break
    }
    case 'dpad':
      next.mapping.dpad[slot.dir] = vk
      break
    case 'stick':
      next.sticks[slot.side][slot.dir] = vk
      break
    case 'trigger':
      next.triggers[slot.side].vkCode = vk
      break
  }
  return next
}

const fill = (template: string, values: Record<string, string>): string =>
  Object.entries(values).reduce((s, [k, v]) => s.split(`{${k}}`).join(v), template)

const isTextField = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)

interface ProfileEditorPageProps {
  initial: K2PProfile
  isFactory: boolean
  /** Imported from another author: name and details are read-only, the main process keeps them anyway. */
  isForeign: boolean
  pipelineStatus: PipelineStatus
  onClose: () => void
  onSaved: (id: string) => void
  onDirtyChange: (dirty: boolean) => void
}

type Tab = 'mappings' | 'sticks' | 'details'
type Notice = { tone: 'warn' | 'error'; text: string }

export function ProfileEditorPage({ initial, isFactory, isForeign, pipelineStatus, onClose, onSaved, onDirtyChange }: ProfileEditorPageProps): JSX.Element {
  const { t } = useI18n()
  const lockedNote = t('editor.lockedNote').split('{author}').join(initial.metadata.author || t('editor.lockedUnknown'))
  const [base, setBase] = useState<K2PProfile>(initial)
  const [draft, setDraft] = useState<K2PProfile>(initial)
  const [tab, setTab] = useState<Tab>('mappings')
  const [capturing, setCapturing] = useState<Slot | null>(null)
  const [conflict, setConflict] = useState<{ slot: Slot; vk: number; other: Slot } | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [saving, setSaving] = useState(false)
  const [testOn, setTestOn] = useState(true)
  const [held, setHeld] = useState<Set<number>>(new Set())

  const running = pipelineStatus === 'running'
  const pauseVk = usePauseKey()
  const pauseLabel = vkToLabel(pauseVk)
  // A profile that was never saved (new or duplicated) counts as unsaved from the start.
  const dirty = useMemo(
    () => draft.metadata.id === '' || JSON.stringify(draft) !== JSON.stringify(base),
    [draft, base]
  )

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])

  const slotName = useCallback(
    (slot: Slot): string => {
      switch (slot.kind) {
        case 'button':
          return slot.button === 'LS' || slot.button === 'RS' ? t(`editor.button.${slot.button}`) : slot.button
        case 'dpad':
          return `${t('editor.group.dpad')} · ${t(`editor.dir.${slot.dir}`)}`
        case 'stick':
          return `${t(slot.side === 'left' ? 'editor.group.leftStick' : 'editor.group.rightStick')} · ${t(`editor.dir.${slot.dir}`)}`
        case 'trigger':
          return slot.side === 'left' ? 'LT' : 'RT'
      }
    },
    [t]
  )

  const applyKey = useCallback((slot: Slot, vk: number, clearOther?: Slot) => {
    setDraft((d) => setKey(clearOther ? setKey(d, clearOther, 0) : d, slot, vk))
    setCapturing(null)
    setConflict(null)
    setNotice(null)
  }, [])

  const assign = useCallback(
    (slot: Slot, vk: number) => {
      const reason = keyRejection(vk, pauseVk)
      if (reason) {
        setNotice({ tone: 'error', text: t(`editor.reject.${reason}`).split('{key}').join(pauseLabel) })
        return
      }
      const other = ALL_SLOTS.find((s) => !sameSlot(s, slot) && getKey(draft, s) === vk)
      if (other) {
        if (other.kind === 'button' && draft.mapping.buttons.length === 1 && slot.kind !== 'button') {
          setNotice({ tone: 'error', text: t('editor.reject.lastButton') })
          return
        }
        setCapturing(null)
        setConflict({ slot, vk, other })
        return
      }
      applyKey(slot, vk)
    },
    [draft, applyKey, t, pauseVk, pauseLabel]
  )

  // Key capture: from the native hook while paused (exact VK), from the browser while stopped.
  useEffect(() => {
    if (!capturing || running) return
    const slot = capturing
    if (pipelineStatus === 'paused') {
      void window.key2pad.setKeyCapture(true)
      const onHookKey = (...args: unknown[]): void => {
        const ev = args[0] as KeyboardEventPayload
        if (!ev || !ev.isDown || ev.isPauseToggle) return
        assign(slot, ev.vkCode)
      }
      const swallow = (e: KeyboardEvent): void => {
        e.preventDefault()
        e.stopPropagation()
      }
      window.key2pad.on(IPC_CHANNELS.KEYBOARD_EVENT as IPCChannel, onHookKey)
      window.addEventListener('keydown', swallow, true)
      return () => {
        void window.key2pad.setKeyCapture(false)
        window.key2pad.off(IPC_CHANNELS.KEYBOARD_EVENT as IPCChannel, onHookKey)
        window.removeEventListener('keydown', swallow, true)
      }
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat) return
      if (e.key === 'Escape') {
        setCapturing(null)
        return
      }
      assign(slot, vkFromBrowserKey(e.keyCode, e.location))
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [capturing, pipelineStatus, running, assign])

  useEffect(() => {
    if (running) setCapturing(null)
  }, [running])

  // Live test: browser key events only, never sent to the game.
  useEffect(() => {
    if (!testOn || capturing) {
      setHeld(new Set())
      return
    }
    // While testing, keys only drive the drawing: Space, Tab and the arrows must not scroll the
    // page, move focus or press the focused button.
    const swallow = (e: KeyboardEvent): boolean => {
      if (isTextField(e.target)) return false
      e.preventDefault()
      return true
    }
    const onDown = (e: KeyboardEvent): void => {
      if (!swallow(e)) return
      const vk = vkFromBrowserKey(e.keyCode, e.location)
      setHeld((h) => (h.has(vk) ? h : new Set(h).add(vk)))
    }
    const onUp = (e: KeyboardEvent): void => {
      swallow(e)
      const vk = vkFromBrowserKey(e.keyCode, e.location)
      setHeld((h) => {
        if (!h.has(vk)) return h
        const n = new Set(h)
        n.delete(vk)
        return n
      })
    }
    const onBlur = (): void => setHeld(new Set())
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [testOn, capturing])

  const preview = useMemo(() => previewState(draft, held), [draft, held])

  const save = async (): Promise<void> => {
    setSaving(true)
    setNotice(null)
    try {
      const res = await window.key2pad.saveProfile(draft)
      if (res.success && res.id) {
        const saved = structuredClone(draft)
        saved.metadata.id = res.id
        // The main process stamps the dates on save; read them back so Details shows them.
        const stored = (await window.key2pad.getProfile(res.id).catch(() => null)) as K2PProfile | null
        if (stored) {
          saved.metadata.createdAt = stored.metadata.createdAt
          saved.metadata.updatedAt = stored.metadata.updatedAt
        }
        setBase(saved)
        setDraft(saved)
        onSaved(res.id)
      } else {
        setNotice({ tone: 'error', text: (res.errors ?? []).join(' · ') || t('profiles.error.generic') })
      }
    } catch {
      setNotice({ tone: 'error', text: t('profiles.error.generic') })
    } finally {
      setSaving(false)
    }
  }

  const removeKey = (slot: Slot): void => {
    if (slot.kind === 'button' && draft.mapping.buttons.length === 1 && getKey(draft, slot) !== 0) {
      setNotice({ tone: 'error', text: t('editor.reject.lastButton') })
      return
    }
    setDraft((d) => setKey(d, slot, 0))
  }

  const renderRow = (slot: Slot, label: string): JSX.Element => {
    const vk = getKey(draft, slot)
    const isCapturing = capturing !== null && sameSlot(capturing, slot)
    const isPending = conflict !== null && sameSlot(conflict.slot, slot)
    const isConflicting = conflict !== null && sameSlot(conflict.other, slot)
    const rowState = isCapturing || isPending ? 'is-capturing' : isConflicting ? 'is-conflicting' : ''
    return (
      <div key={slotKey(slot)} className={`editor-row ${rowState} ${running ? 'is-disabled' : ''}`}>
        <button
          type="button"
          className="editor-row-main"
          disabled={running}
          aria-pressed={isCapturing}
          onClick={() => {
            setNotice(null)
            setConflict(null)
            setCapturing(isCapturing ? null : slot)
          }}
        >
          <span className="editor-row-label">{label}</span>
          {isCapturing ? (
            <span className="editor-row-waiting">{t('editor.pressKey')}</span>
          ) : (
            <span className="editor-row-keys">
              {vk !== 0 && vk === pauseVk && (
                <span className="editor-pause-tag" title={t('editor.pauseTag.title')}>
                  {t('editor.pauseTag')}
                </span>
              )}
              <span className={`editor-kbd ${vk ? '' : 'is-empty'}`}>{vk ? vkToLabel(vk) : t('editor.noKey')}</span>
            </span>
          )}
        </button>
        {(vk === 0 || isCapturing) && <span className="editor-row-clear" aria-hidden="true" />}
        {vk !== 0 && !isCapturing && (
          <button
            type="button"
            className="editor-row-clear"
            disabled={running}
            onClick={() => removeKey(slot)}
            aria-label={`${t('editor.clearKey')}: ${label}`}
            title={t('editor.clearKey')}
          >
            <IconX size={14} />
          </button>
        )}
      </div>
    )
  }

  const travel = (side: Side): number => Math.round(Math.min(draft.sticks[side].sensitivity, 1) * 100)
  const setTravel = (side: Side, pct: number): void =>
    setDraft((d) => {
      const n = structuredClone(d)
      n.sticks[side].sensitivity = Math.min(Math.max(pct, 10), 100) / 100
      return n
    })

  const setMeta = (patch: Partial<K2PProfile['metadata']>): void =>
    setDraft((d) => ({ ...d, metadata: { ...d.metadata, ...patch } }))

  return (
    <div className="editor-page">
      <header className="editor-header">
        <button type="button" className="editor-back" onClick={onClose}>
          <IconArrowLeft size={16} />
          {t('editor.back')}
        </button>
        <label className="editor-name">
          <span className="editor-name-label">{t('editor.name')}</span>
          <input
            type="text"
            value={draft.metadata.name}
            maxLength={64}
            readOnly={isForeign}
            title={isForeign ? lockedNote : undefined}
            onChange={(e) => setMeta({ name: e.target.value })}
          />
        </label>
        {dirty && (
          <span className="editor-dirty">
            <span className="editor-dirty-dot" aria-hidden="true" />
            {t('editor.unsaved')}
          </span>
        )}
        <div className="editor-header-actions">
          <button type="button" className="btn btn-secondary" disabled={!dirty || saving} onClick={() => setDraft(base)}>
            {t('editor.discard')}
          </button>
          <button type="button" className="btn btn-primary" disabled={!dirty || saving} onClick={save}>
            {t('editor.save')}
          </button>
        </div>
      </header>

      <nav className="editor-tabs" role="tablist" aria-label={t('editor.name')}>
        {(['mappings', 'sticks', 'details'] as Tab[]).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`editor-tab ${tab === id ? 'is-active' : ''}`}
            onClick={() => setTab(id)}
          >
            {t(`editor.tab.${id}`)}
          </button>
        ))}
      </nav>

      {running && <div className="editor-banner" role="status">{t('editor.runningBanner').split('{key}').join(pauseLabel)}</div>}

      {notice && (
        <div className={`editor-notice is-${notice.tone}`} role="alert">
          {notice.text}
        </div>
      )}

      {conflict && (
        <div className="editor-notice is-warn" role="alert">
          <span>
            {fill(t('editor.conflict'), { key: vkToLabel(conflict.vk), slot: slotName(conflict.other) })}
          </span>
          <span className="editor-notice-actions">
            <button type="button" className="btn btn-sm btn-primary" onClick={() => applyKey(conflict.slot, conflict.vk, conflict.other)}>
              {t('editor.conflict.use')}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => {
                setCapturing(conflict.slot)
                setConflict(null)
              }}
            >
              {t('editor.conflict.other')}
            </button>
          </span>
        </div>
      )}

      <div className="editor-body">
        <section className="editor-main" aria-label={t(`editor.tab.${tab}`)}>
          {tab === 'mappings' && (
            <div className="editor-columns">
              <div className="editor-group">
                <h2 className="editor-group-title">{t('editor.group.buttons')}</h2>
                {EDIT_BUTTONS.map((button) => renderRow({ kind: 'button', button }, slotName({ kind: 'button', button })))}
              </div>
              <div className="editor-group">
                <h2 className="editor-group-title">{t('editor.group.dpad')}</h2>
                {DIRS.map((dir) => renderRow({ kind: 'dpad', dir }, t(`editor.dir.${dir}`)))}
                <h2 className="editor-group-title">{t('editor.group.triggers')}</h2>
                {SIDES.map((side) => renderRow({ kind: 'trigger', side }, side === 'left' ? 'LT' : 'RT'))}
                <p className="editor-hint">{t('editor.sticksHint')}</p>
              </div>
            </div>
          )}

          {tab === 'sticks' && (
            <div className="editor-columns">
              {SIDES.map((side) => (
                <div key={side} className="editor-group">
                  <h2 className="editor-group-title">
                    {t(side === 'left' ? 'editor.group.leftStick' : 'editor.group.rightStick')}
                  </h2>
                  {DIRS.map((dir) => renderRow({ kind: 'stick', side, dir }, t(`editor.dir.${dir}`)))}
                  <label className="editor-range">
                    <span className="editor-range-head">
                      <span>{t('editor.travel')}</span>
                      <span className="editor-range-value">{travel(side)} %</span>
                    </span>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={travel(side)}
                      onChange={(e) => setTravel(side, Number(e.target.value))}
                    />
                    <span className="editor-hint">{t('editor.travelHint')}</span>
                  </label>
                </div>
              ))}
            </div>
          )}

          {tab === 'details' && (
            <div className="editor-details">
              <ProfileDates metadata={base.metadata} isFactory={isFactory} withTime className="profile-dates" />
              {isForeign && (
                <p className="editor-locked-note">
                  <IconLock size={16} />
                  {lockedNote}
                </p>
              )}
              <fieldset className="editor-details-fields" disabled={isForeign}>
                <label className="editor-field">
                  <span>{t('editor.details.description')}</span>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={draft.metadata.description}
                    onChange={(e) => setMeta({ description: e.target.value })}
                  />
                </label>
                <label className="editor-field">
                  <span>{t('editor.details.genre')}</span>
                  <select
                    value={draft.metadata.genre}
                    onChange={(e) => setMeta({ genre: e.target.value as K2PProfile['metadata']['genre'] })}
                  >
                    {PROFILE_GENRES.map((g) => (
                      <option key={g} value={g}>
                        {t(GENRE_KEYS[g])}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="editor-field">
                  <span>{t('editor.details.tags')}</span>
                  <input
                    type="text"
                    value={draft.metadata.tags.join(', ')}
                    onChange={(e) =>
                      setMeta({
                        tags: e.target.value
                          .split(',')
                          .map((s) => s.trim().slice(0, 24))
                          .filter(Boolean)
                          .slice(0, 10)
                      })
                    }
                  />
                </label>
              </fieldset>
            </div>
          )}
        </section>

        <aside className="editor-test" aria-label={t('editor.test')}>
          <div className="editor-test-head">
            <h2 className="editor-group-title">{t('editor.test')}</h2>
            <label className="editor-test-toggle">
              <input type="checkbox" checked={testOn} onChange={(e) => setTestOn(e.target.checked)} />
              {t('editor.test.show')}
            </label>
          </div>
          <div className="editor-test-visual">
            <GamepadVisual state={preview} stickRange={13} />
          </div>
          <div className="editor-test-held" aria-live="polite">
            {[...held].map((vk) => (
              <span key={vk} className="editor-kbd">
                {vkToLabel(vk)}
              </span>
            ))}
          </div>
          <p className="editor-hint">{t('editor.test.note')}</p>
        </aside>
      </div>
    </div>
  )
}
