import { useEffect } from 'react'
import {
  getTermsOfUse,
  getPrivacyPolicy,
  EULA_VERSION,
  type LegalSection
} from '../legal/eula'
import { useI18n } from '../i18n/I18nProvider'

export type LegalDoc = 'terms' | 'privacy'

interface LegalModalProps {
  doc: LegalDoc
  onClose: () => void
}

export function LegalModal({ doc, onClose }: LegalModalProps): JSX.Element {
  const { t, lang } = useI18n()

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const sections = doc === 'terms' ? getTermsOfUse(lang) : getPrivacyPolicy(lang)
  const title = doc === 'terms' ? t('eula.section.terms') : t('eula.section.privacy')

  return (
    <div className="legal-modal-backdrop" onClick={onClose}>
      <div className="legal-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="legal-modal-header">
          <h2 className="legal-modal-title">{title}</h2>
          <button className="legal-modal-close" onClick={onClose} aria-label="Cerrar">×</button>
        </div>
        <div className="legal-modal-body">
          {sections.map((s, i) => (
            <Section key={i} section={s} />
          ))}
          <div className="legal-modal-version">{t('eula.version')} {EULA_VERSION}</div>
        </div>
      </div>
    </div>
  )
}

function Section({ section }: { section: LegalSection }): JSX.Element {
  return (
    <section className={`eula-section ${section.highlight === 'warning' ? 'eula-section-warning' : ''}`}>
      <h3 className="eula-section-title">{section.title}</h3>
      <p className="eula-section-body">{section.body}</p>
    </section>
  )
}
