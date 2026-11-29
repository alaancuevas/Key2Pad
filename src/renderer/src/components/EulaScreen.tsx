import { useState, useRef, useEffect } from 'react'
import {
  getTermsOfUse,
  getPrivacyPolicy,
  EULA_VERSION,
  type LegalSection
} from '../legal/eula'
import { IconShield, IconCheck, IconArrowRight } from './icons'
import { useI18n } from '../i18n/I18nProvider'

interface EulaScreenProps {
  onAccept: () => void
  variant?: 'wizard-step' | 'standalone'
  reAcceptance?: boolean
}

export function EulaScreen({
  onAccept,
  variant = 'wizard-step',
  reAcceptance = false
}: EulaScreenProps): JSX.Element {
  const { t, lang } = useI18n()
  const [scrolledToEnd, setScrolledToEnd] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [acceptedAntiCheat, setAcceptedAntiCheat] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onScroll = (): void => {
      const reachedEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 8
      if (reachedEnd) setScrolledToEnd(true)
    }
    el.addEventListener('scroll', onScroll)
    if (el.scrollHeight <= el.clientHeight + 8) setScrolledToEnd(true)
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  const canAccept = scrolledToEnd && acceptedTerms && acceptedAntiCheat

  const Wrapper = variant === 'standalone' ? 'div' : 'div'
  const wrapperClass = variant === 'standalone' ? 'wizard-backdrop' : ''

  return (
    <Wrapper className={wrapperClass}>
      <div className={variant === 'standalone' ? 'wizard-container' : ''}>
        <div className="wizard-content">
          <div className="wizard-icon-wrap">
            <IconShield size={36} color="var(--accent)" />
          </div>
          <h1 className="wizard-title">
            {reAcceptance ? t('eula.title.reaccept') : t('eula.title')}
          </h1>
          <p className="wizard-subtitle">
            {reAcceptance ? t('eula.subtitle.reaccept') : t('eula.subtitle')}
          </p>

          <div ref={scrollRef} className="eula-scroll" tabIndex={0}>
            <LegalGroup heading={t('eula.section.terms')} sections={getTermsOfUse(lang)} />
            <LegalGroup heading={t('eula.section.privacy')} sections={getPrivacyPolicy(lang)} />
            <div className="eula-version">{t('eula.version')} {EULA_VERSION}</div>
          </div>

          {!scrolledToEnd && (
            <div className="eula-scroll-hint">{t('eula.scrollHint')}</div>
          )}

          <div className="eula-checks">
            <label className={`eula-check ${!scrolledToEnd ? 'eula-check-disabled' : ''}`}>
              <input
                type="checkbox"
                checked={acceptedTerms}
                disabled={!scrolledToEnd}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
              />
              <span className="eula-check-box">
                {acceptedTerms && <IconCheck size={12} color="#fff" />}
              </span>
              <span className="eula-check-label">{t('eula.accept.terms')}</span>
            </label>

            <label className={`eula-check ${!scrolledToEnd ? 'eula-check-disabled' : ''}`}>
              <input
                type="checkbox"
                checked={acceptedAntiCheat}
                disabled={!scrolledToEnd}
                onChange={(e) => setAcceptedAntiCheat(e.target.checked)}
              />
              <span className="eula-check-box">
                {acceptedAntiCheat && <IconCheck size={12} color="#fff" />}
              </span>
              <span className="eula-check-label">{t('eula.accept.antiCheat')}</span>
            </label>
          </div>

          <button
            className="wizard-btn-primary"
            onClick={onAccept}
            disabled={!canAccept}
          >
            {reAcceptance ? t('eula.btn.acceptContinue') : t('eula.btn.accept')}
            <IconArrowRight size={16} />
          </button>
        </div>
      </div>
    </Wrapper>
  )
}

function LegalGroup({
  heading,
  sections
}: {
  heading: string
  sections: LegalSection[]
}): JSX.Element {
  return (
    <div className="eula-group">
      <h2 className="eula-group-title">{heading}</h2>
      {sections.map((s, i) => (
        <section
          key={i}
          className={`eula-section ${s.highlight === 'warning' ? 'eula-section-warning' : ''}`}
        >
          <h3 className="eula-section-title">{s.title}</h3>
          <p className="eula-section-body">{s.body}</p>
        </section>
      ))}
    </div>
  )
}
