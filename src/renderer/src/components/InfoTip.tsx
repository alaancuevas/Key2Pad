import { useEffect, useId, useRef, useState } from 'react'
import { IconInfo } from './icons'

interface InfoTipProps {
  /** Accessible name of the button, e.g. "What smoothness does". */
  label: string
  title: string
  text: string
}

// Width of .info-tip-pop plus a margin from the window's edge.
const POP_ROOM = 292

/**
 * An info button that shows a short explanation under its row. Opens on click, Enter or Space;
 * closes on a second click, Escape while the button has focus, or a click outside.
 */
export function InfoTip({ label, title, text }: InfoTipProps): JSX.Element {
  const [open, setOpen] = useState(false)
  // Near the right edge the explanation opens toward the left so it stays inside the window.
  const [alignEnd, setAlignEnd] = useState(false)
  const rootRef = useRef<HTMLSpanElement | null>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  return (
    <span className="info-tip" ref={rootRef}>
      <button
        type="button"
        className={`info-tip-btn ${open ? 'is-open' : ''}`}
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={(e) => {
          setAlignEnd(e.currentTarget.getBoundingClientRect().left + POP_ROOM > window.innerWidth)
          setOpen((v) => !v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            e.stopPropagation()
            setOpen(false)
          }
        }}
      >
        <IconInfo size={14} />
      </button>
      {open && (
        <span id={id} className={`info-tip-pop ${alignEnd ? 'is-end' : ''}`} role="note">
          <span className="info-tip-title">{title}</span>
          {text}
        </span>
      )}
    </span>
  )
}
