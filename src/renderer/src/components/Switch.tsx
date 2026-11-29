import { useId } from 'react'

interface SwitchProps {
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  ariaLabel?: string
  /** Visual size: "md" is 44x24 (default), "sm" is 36x20 */
  size?: 'sm' | 'md'
}

/**
 * Shared toggle: every switch in the app renders through it.
 */
export function Switch({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  size = 'md'
}: SwitchProps): JSX.Element {
  const id = useId()
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-disabled={disabled}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`k2p-switch k2p-switch-${size} ${checked ? 'is-on' : ''} ${disabled ? 'is-disabled' : ''}`}
    >
      <span className="k2p-switch-track" />
      <span className="k2p-switch-thumb" />
    </button>
  )
}
