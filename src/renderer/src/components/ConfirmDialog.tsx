import { useEffect, useRef, type ReactNode } from 'react'

interface ConfirmDialogProps {
  title: string
  detail: string
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
  /** Extra content between the detail and the buttons, such as a preview or a field. */
  children?: ReactNode
  confirmDisabled?: boolean
  /** False when the content focuses one of its own fields. */
  focusCancel?: boolean
  /** danger (default) for deleting and leaving; primary for actions that lose nothing. */
  tone?: 'danger' | 'primary'
}

/** Confirmation built on the close-modal styles; Escape and the backdrop cancel. */
export function ConfirmDialog({
  title,
  detail,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  children,
  confirmDisabled = false,
  focusCancel = true,
  tone = 'danger'
}: ConfirmDialogProps): JSX.Element {
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (focusCancel) cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onCancel, focusCancel])

  return (
    <div className="close-modal-backdrop" onClick={onCancel}>
      <div
        className="close-modal-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-detail"
        onClick={(e) => e.stopPropagation()}
      >
        <div id="confirm-dialog-title" className="close-modal-title">{title}</div>
        <div id="confirm-dialog-detail" className="close-modal-detail">{detail}</div>
        {children}
        <div className="close-modal-actions">
          <button ref={cancelRef} type="button" className="close-modal-cancel" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={tone === 'primary' ? 'close-modal-confirm is-primary' : 'close-modal-confirm'}
            onClick={onConfirm}
            disabled={confirmDisabled}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
