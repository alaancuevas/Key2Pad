import { useState } from 'react'
import type { ImportPreview } from '@shared/types'
import { ConfirmDialog } from './ConfirmDialog'
import { useI18n } from '../i18n/I18nProvider'

const MAX_AUTHOR_NAME = 64

interface ImportConfirmProps {
  preview: ImportPreview
  onConfirm: () => void
  onCancel: () => void
}

/** Shows what the file holds before it is saved; empty fields are left out, and a foreign profile says what stays locked. */
export function ImportConfirm({ preview, onConfirm, onCancel }: ImportConfirmProps): JSX.Element {
  const { t } = useI18n()
  return (
    <ConfirmDialog
      title={t('profiles.import.title')}
      detail={t('profiles.import.detail')}
      confirmLabel={t('profiles.import.confirm')}
      cancelLabel={t('profiles.import.cancel')}
      tone="primary"
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <dl className="transfer-preview">
        <dt>{t('profiles.import.name')}</dt>
        <dd>{preview.name}</dd>
        {preview.author && (
          <>
            <dt>{t('profileModal.author')}</dt>
            <dd>{preview.author}</dd>
          </>
        )}
        {preview.game && (
          <>
            <dt>{t('profiles.import.game')}</dt>
            <dd>{preview.game}</dd>
          </>
        )}
        <dt>{t('profiles.import.keys')}</dt>
        <dd>{preview.keyCount}</dd>
        {preview.description && (
          <>
            <dt>{t('profiles.import.description')}</dt>
            <dd>{preview.description}</dd>
          </>
        )}
      </dl>
      <p className="transfer-note">{t(preview.foreign ? 'profiles.import.lockedNote' : 'profiles.import.ownNote')}</p>
    </ConfirmDialog>
  )
}

interface ExportConfirmProps {
  profileName: string
  initialAuthor: string
  onConfirm: (authorName: string) => void
  onCancel: () => void
}

/** Asks for the author name that goes in the file; the last one used comes filled in. */
export function ExportConfirm({ profileName, initialAuthor, onConfirm, onCancel }: ExportConfirmProps): JSX.Element {
  const { t } = useI18n()
  const [author, setAuthor] = useState(initialAuthor)
  const trimmed = author.trim()
  const valid = trimmed.length > 0 && trimmed.length <= MAX_AUTHOR_NAME
  const submit = (): void => {
    if (valid) onConfirm(trimmed)
  }
  return (
    <ConfirmDialog
      title={t('profiles.export.title').split('{name}').join(profileName)}
      detail={t('profiles.export.detail')}
      confirmLabel={t('profiles.export.confirm')}
      cancelLabel={t('profiles.export.cancel')}
      tone="primary"
      focusCancel={false}
      confirmDisabled={!valid}
      onConfirm={submit}
      onCancel={onCancel}
    >
      <label className="transfer-author">
        {t('profiles.export.author')}
        <input
          type="text"
          value={author}
          maxLength={MAX_AUTHOR_NAME}
          autoFocus
          placeholder={t('profiles.export.authorPlaceholder')}
          onChange={(e) => setAuthor(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
          }}
        />
      </label>
    </ConfirmDialog>
  )
}
