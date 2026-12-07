import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  IPC_CHANNELS,
  PROFILE_GENRES,
  type GamepadButton,
  type IPCChannel,
  type GamepadState,
  type K2PProfile,
  type KeyboardEventPayload,
  type PipelineStatus
} from '@shared/types'
import { keyRejection, vkFromBrowserKey, vkToLabel } from '@shared/keys'
import { usePauseKey } from '../app/usePauseKey'
import {
  newPreviewRamps,
  previewEmit,
  previewSetTargets,
  previewState,
  previewStep
} from '@shared/preview-state'
import { highlightSlot, slotPreview, type Dir, type EditorTab, type Side, type Slot } from '@shared/slot-preview'
import { triggerSettings } from '@shared/trigger-settings'
import { GamepadVisual } from '../overlay/GamepadVisual'
import { IconArrowLeft, IconX, IconLock } from '../components/icons'
import { ProfileDates } from '../components/ProfileDates'
import { InfoTip } from '../components/InfoTip'
import { useI18n } from '../i18n/I18nProvider'
import type { TranslationKey } from '../i18n/translations'


const DIRS: Dir[] = ['up', 'down', 'left', 'right']
const SIDES: Side[] = ['left', 'right']
const EDIT_BUTTONS: GamepadButton[] = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'BACK', 'START', 'LS', 'RS']

// Smoothness levels: milliseconds to reach full travel or full press.
const SMOOTH_LEVELS: Array<{ ms: number; key: TranslationKey }> = [
  { ms: 0, key: 'editor.smooth.instant' },
  { ms: 150, key: 'editor.smooth.soft' },
  { ms: 300, key: 'editor.smooth.verySoft' }
]

const ALL_SLOTS: Slot[] = [
  ...EDIT_BUTTONS.map((button): Slot => ({ kind: 'button', button })),
  ...DIRS.map((dir): Slot => ({ kind: 'dpad', dir })),
  ...SIDES.flatMap((side) => DIRS.map((dir): Slot => ({ kind: 'stick', side, dir }))),
  ...SIDES.map((side): Slot => ({ kind: 'trigger', side })),
  ...SIDES.map((side): Slot => ({ kind: 'triggerLevel', side }))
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
    case 'triggerLevel':
      return p.triggers[slot.side].level?.vkCode ?? 0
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
    case 'triggerLevel': {
      const t = next.triggers[slot.side]
      if (!vk) {
        delete t.level
        break
      }
      // A new level starts at half, kept between the start and the cap.
      const s = triggerSettings(t)
      const value = t.level?.value ?? Math.min(s.maxValue, Math.max(0.5, s.startValue + 0.05))
      t.level = { vkCode: vk, value }
      break
    }
  }
  return next
}

// Percent sliders store fractions; whole percents avoid 0.30000000000000004 in the file.
const pct = (fraction: number): number => Math.round(fraction * 100)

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

type Tab = EditorTab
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
  // Rows under the mouse and with the keyboard focus, which the live test lights up.
  const [hoverSlot, setHoverSlot] = useState<Slot | null>(null)
  const [focusSlot, setFocusSlot] = useState<Slot | null>(null)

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
        case 'triggerLevel':
          return `${slot.side === 'left' ? 'LT' : 'RT'} · ${t('editor.trigger.levelKey')}`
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
      // One key may be the level of both triggers: a single modifier for LT and RT.
      const bothLevels = (s: Slot): boolean => s.kind === 'triggerLevel' && slot.kind === 'triggerLevel'
      const other = ALL_SLOTS.find((s) => !sameSlot(s, slot) && !bothLevels(s) && getKey(draft, s) === vk)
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
      const unsubscribe = window.key2pad.on(IPC_CHANNELS.KEYBOARD_EVENT as IPCChannel, onHookKey)
      window.addEventListener('keydown', swallow, true)
      return () => {
        void window.key2pad.setKeyCapture(false)
        unsubscribe()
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
    // Paused while a key is captured and while the "key already used" notice is open.
    if (!testOn || capturing || conflict) {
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
  }, [testOn, capturing, conflict])

  // The live test ramps like the translator; a frame loop runs only while a ramp is moving.
  const rampsRef = useRef(newPreviewRamps())
  const [preview, setPreview] = useState<GamepadState>(() => previewState(draft, held))
  useEffect(() => {
    const ramps = rampsRef.current
    previewSetTargets(ramps, draft, held, performance.now())
    setPreview(previewEmit(ramps, draft, held))
    let frame = 0
    const tick = (now: number): void => {
      const running = previewStep(ramps, now)
      setPreview(previewEmit(ramps, draft, held))
      if (running) frame = requestAnimationFrame(tick)
    }
    if (Object.values(ramps).some((axis) => axis.ramping)) frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [draft, held])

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

  // The control the test lights up instead of the live state (slot-preview.ts decides which).
  const assigning = capturing ?? conflict?.slot ?? null
  const highlight = highlightSlot({
    capturing,
    conflict: conflict?.slot ?? null,
    testing: testOn && held.size > 0,
    hover: hoverSlot,
    focus: focusSlot,
    running,
    tab
  })

  const renderRow = (slot: Slot, label: string): JSX.Element => {
    const vk = getKey(draft, slot)
    const isCapturing = capturing !== null && sameSlot(capturing, slot)
    const isPending = conflict !== null && sameSlot(conflict.slot, slot)
    const isConflicting = conflict !== null && sameSlot(conflict.other, slot)
    const rowState = isCapturing || isPending ? 'is-capturing' : isConflicting ? 'is-conflicting' : ''
    return (
      <div
        key={slotKey(slot)}
        className={`editor-row ${rowState} ${running ? 'is-disabled' : ''}`}
        onMouseEnter={() => setHoverSlot(slot)}
        onMouseLeave={() => setHoverSlot((h) => (h && sameSlot(h, slot) ? null : h))}
        onFocus={() => setFocusSlot(slot)}
        onBlur={(e) => {
          // Moving between the row's own buttons keeps it pointed.
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
          setFocusSlot((f) => (f && sameSlot(f, slot) ? null : f))
        }}
      >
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

  const setStickRelease = (side: Side, ms: number): void =>
    setDraft((d) => {
      const n = structuredClone(d)
      n.sticks[side].releaseTimeMs = ms
      return n
    })

  const setStickRamp = (side: Side, ms: number): void =>
    setDraft((d) => {
      const n = structuredClone(d)
      n.sticks[side].rampTimeMs = ms
      return n
    })
  const setTrigger = (side: Side, change: (t: K2PProfile['triggers']['left']) => void): void =>
    setDraft((d) => {
      const n = structuredClone(d)
      change(n.triggers[side])
      return n
    })
  // Cap, start and level stay ordered: start < level <= cap (the validator asks the same).
  const setCap = (side: Side, p: number): void =>
    setTrigger(side, (t) => {
      t.maxValue = p / 100
      if (t.level && t.level.value > t.maxValue) t.level.value = t.maxValue
    })
  const setStart = (side: Side, p: number): void => setTrigger(side, (t) => (t.startValue = p / 100))
  const setLevel = (side: Side, p: number): void =>
    setTrigger(side, (t) => {
      if (t.level) t.level.value = p / 100
    })

  const renderPercent = (label: string, value: number, min: number, max: number, onPick: (p: number) => void, hint?: string): JSX.Element => (
    <label className="editor-range">
      <span className="editor-range-head">
        <span>{label}</span>
        <span className="editor-range-value">{value} %</span>
      </span>
      <input type="range" min={min} max={max} step={5} value={value} onChange={(e) => onPick(Number(e.target.value))} />
      {hint && <span className="editor-hint">{hint}</span>}
    </label>
  )

  const renderTrigger = (side: Side): JSX.Element => {
    const config = draft.triggers[side]
    const s = triggerSettings(config)
    const cap = pct(s.maxValue)
    const start = pct(s.startValue)
    const level = pct(s.levelValue)
    // The start stays below the level and the cap; the cap and the level stay above the start.
    const startMax = Math.min(30, (config.level ? Math.min(cap, level) : cap) - 5)
    return (
      <div key={side} className="editor-group">
        <h2 className="editor-group-title editor-group-title-row">
          {t(side === 'left' ? 'editor.trigger.lt' : 'editor.trigger.rt')}
          <InfoTip label={t('editor.trigger.infoLabel')} title={side === 'left' ? 'LT' : 'RT'} text={t('editor.trigger.info')} />
        </h2>
        {renderRow({ kind: 'trigger', side }, t('editor.trigger.key'))}
        {renderSmooth(t('editor.trigger.press'), config.rampTimeMs, (ms) => setTrigger(side, (c) => (c.rampTimeMs = ms)))}
        {renderSmooth(t('editor.trigger.release'), config.releaseTimeMs ?? 0, (ms) => setTrigger(side, (c) => (c.releaseTimeMs = ms)))}
        {renderPercent(t('editor.trigger.cap'), cap, Math.max(50, start + 5), 100, (p) => setCap(side, p))}
        {renderPercent(t('editor.trigger.start'), start, 0, Math.max(0, startMax), (p) => setStart(side, p))}
        {renderRow({ kind: 'triggerLevel', side }, t('editor.trigger.levelKey'))}
        {config.level &&
          renderPercent(t('editor.trigger.level'), level, Math.max(20, start + 5), cap, (p) => setLevel(side, p), t('editor.trigger.levelHint'))}
      </div>
    )
  }

  // A value that is not one of the levels (a factory 200 ms, or a file edited by hand) marks no
  // level and shows as custom; it stays as it is until a level is picked.
  const renderSmooth = (label: string, ms: number, onPick: (ms: number) => void): JSX.Element => {
    const custom = !SMOOTH_LEVELS.some((l) => l.ms === ms)
    return (
      <div className="editor-smooth">
        <span className="editor-range-head">
          <span>{label}</span>
          {custom && (
            <span className="editor-range-value">{t('editor.smooth.custom').split('{ms}').join(String(ms))}</span>
          )}
        </span>
        <div className="settings-segmented editor-smooth-levels" role="radiogroup" aria-label={label}>
          {SMOOTH_LEVELS.map((level) => (
            <button
              key={level.ms}
              type="button"
              role="radio"
              aria-checked={!custom && ms === level.ms}
              className={`settings-segmented-btn ${!custom && ms === level.ms ? 'is-active' : ''}`}
              onClick={() => onPick(level.ms)}
            >
              {t(level.key)}
            </button>
          ))}
        </div>
      </div>
    )
  }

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
        {(['mappings', 'sticks', 'triggers', 'details'] as Tab[]).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`editor-tab ${tab === id ? 'is-active' : ''}`}
            onClick={() => {
              setHoverSlot(null)
              setFocusSlot(null)
              setTab(id)
            }}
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
              </div>
            </div>
          )}

          {tab === 'triggers' && (
            // RT first: in driving it is the throttle.
            <div className="editor-columns">{(['right', 'left'] as Side[]).map((side) => renderTrigger(side))}</div>
          )}

          {tab === 'sticks' && (
            <div className="editor-columns">
              {SIDES.map((side) => (
                <div key={side} className="editor-group">
                  <h2 className="editor-group-title editor-group-title-row">
                    {t(side === 'left' ? 'editor.group.leftStick' : 'editor.group.rightStick')}
                    <InfoTip label={t('editor.smoothInfoLabel')} title={t('editor.smooth')} text={t('editor.stickSmoothInfo')} />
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
                  {renderSmooth(t('editor.smooth'), draft.sticks[side].rampTimeMs ?? 0, (ms) => setStickRamp(side, ms))}
                  {renderSmooth(t('editor.stickRelease'), draft.sticks[side].releaseTimeMs ?? 0, (ms) => setStickRelease(side, ms))}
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
            <GamepadVisual state={highlight ? slotPreview(highlight, draft) : preview} stickRange={13} />
          </div>
          <div className="editor-test-pointed">{highlight ? slotName(highlight) : ''}</div>
          <div className="sr-only" aria-live="polite">
            {assigning ? slotName(assigning) : ''}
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
