import type { ProfileMetadata } from '@shared/types'
import { useI18n } from '../i18n/I18nProvider'

// A save within this window counts as part of creating the profile, not as a later change.
const SAME_SAVE_MS = 60_000

function parse(iso: string | undefined): Date | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * When a profile was created and last changed. For built-in profiles the stored creation is the
 * install on this PC, so it reads "Installed".
 */
export function ProfileDates({
  metadata,
  isFactory,
  withTime,
  className
}: {
  metadata: Pick<ProfileMetadata, 'createdAt' | 'updatedAt'>
  isFactory: boolean
  withTime: boolean
  className?: string
}): JSX.Element | null {
  const { t, lang } = useI18n()
  const created = parse(metadata.createdAt)
  if (!created) return null
  const updated = parse(metadata.updatedAt)

  const format = new Intl.DateTimeFormat(
    lang === 'en' ? 'en-US' : 'es-AR',
    withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }
  ).format
  const showUpdated = withTime && updated !== null && updated.getTime() - created.getTime() >= SAME_SAVE_MS

  return (
    <div className={className}>
      <span>
        {t(isFactory ? 'profiles.date.installed' : 'profiles.date.created')} {format(created)}
      </span>
      {showUpdated && (
        <span>
          {t('profiles.date.updated')} {format(updated)}
        </span>
      )}
    </div>
  )
}
