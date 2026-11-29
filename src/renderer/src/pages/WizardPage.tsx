import { useState, useEffect } from 'react'
import type { ProfileMetadata, DriverStatus } from '@shared/types'
import {
  IconGamepad,
  IconZap,
  IconLayers,
  IconMonitor,
  IconShield,
  IconCheck,
  IconX,
  IconLoader,
  IconRefresh,
  IconArrowRight,
  IconAlertTriangle,
  FlagUS,
  FlagES
} from '../components/icons'
import { EulaScreen } from '../components/EulaScreen'
import { EULA_VERSION } from '../legal/eula'
import { useI18n } from '../i18n/I18nProvider'
import { LANGUAGES } from '../i18n/translations'

interface WizardPageProps {
  onComplete: (selectedProfileId: string) => void
}

type WizardStep = 'language' | 'eula' | 'welcome' | 'driver' | 'profile'

const TOTAL_STEPS = 5

export function WizardPage({ onComplete }: WizardPageProps): JSX.Element {
  const { t, lang, setLang } = useI18n()
  const [step, setStep] = useState<WizardStep>('language')
  const [driverStatus, setDriverStatus] = useState<DriverStatus | null>(null)
  const [driverChecking, setDriverChecking] = useState(false)
  const [driverBundled, setDriverBundled] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [installError, setInstallError] = useState<string | null>(null)
  const [hidHideStatus, setHidHideStatus] = useState<{ installed: boolean } | null>(null)
  const [hidHideChecking, setHidHideChecking] = useState(false)
  const [hidHideInstalling, setHidHideInstalling] = useState(false)
  const [hidHideInstallError, setHidHideInstallError] = useState<string | null>(null)
  const [profiles, setProfiles] = useState<ProfileMetadata[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const goNext = (): void => {
    if (step === 'language') setStep('eula')
    else if (step === 'eula') setStep('welcome')
    else if (step === 'welcome') setStep('driver')
    else if (step === 'driver') setStep('profile')
  }

  const handleEulaAccept = async (): Promise<void> => {
    await window.key2pad.setConfig('eulaAcceptedVersion', EULA_VERSION)
    await window.key2pad.setConfig('eulaAcceptedAt', new Date().toISOString())
    goNext()
  }

  const checkDriver = async (): Promise<void> => {
    setDriverChecking(true)
    setHidHideChecking(true)
    setInstallError(null)
    setHidHideInstallError(null)
    try {
      const [status, bundled, hh] = await Promise.all([
        window.key2pad.getDriverStatus(),
        window.key2pad.isDriverBundled(),
        window.key2pad.getHidHideStatus()
      ])
      setDriverStatus(status)
      setDriverBundled(bundled)
      setHidHideStatus(hh)
    } catch {
      setDriverStatus({ installed: false })
      setHidHideStatus({ installed: false })
    }
    setDriverChecking(false)
    setHidHideChecking(false)
  }

  const handleInstallHidHide = async (): Promise<void> => {
    setHidHideInstalling(true)
    setHidHideInstallError(null)
    try {
      const result = await window.key2pad.installHidHide()
      if (result.success) {
        const hh = await window.key2pad.getHidHideStatus()
        setHidHideStatus(hh)
      } else {
        setHidHideInstallError(result.error ?? 'Installation failed or was cancelled')
      }
    } catch (err) {
      setHidHideInstallError(err instanceof Error ? err.message : 'Failed to launch HidHide installer')
    }
    setHidHideInstalling(false)
  }

  useEffect(() => {
    if (step === 'driver') checkDriver()
  }, [step])

  useEffect(() => {
    if (step === 'profile') {
      window.key2pad.listProfiles().then((list: ProfileMetadata[]) => {
        setProfiles(list)
        if (list.length > 0) setSelectedId(list[0].id)
      }).catch(console.error)
    }
  }, [step])

  const handleInstallDriver = async (): Promise<void> => {
    setInstalling(true)
    setInstallError(null)
    try {
      const result = await window.key2pad.installDriver()
      if (result.success) {
        await checkDriver()
      } else {
        setInstallError(result.error ?? 'Installation failed or was cancelled')
      }
    } catch {
      setInstallError('Failed to launch installer')
    }
    setInstalling(false)
  }

  const handleFinish = (): void => {
    if (selectedId) onComplete(selectedId)
  }

  const stepNumber =
    step === 'language' ? 1
    : step === 'eula' ? 2
    : step === 'welcome' ? 3
    : step === 'driver' ? 4
    : 5

  return (
    <div className="wizard-backdrop">
      <div className="wizard-container">
        <div className="wizard-progress">
          <div className="wizard-progress-bar" style={{ width: `${(stepNumber / TOTAL_STEPS) * 100}%` }} />
        </div>
        <div className="wizard-step-label">{t('wizard.step')} {stepNumber} {t('wizard.of')} {TOTAL_STEPS}</div>

        {/* Step 1: language */}
        {step === 'language' && (
          <div className="wizard-content">
            <h1 className="wizard-title">{t('wizard.language.title')}</h1>
            <p className="wizard-subtitle">{t('wizard.language.subtitle')}</p>

            <div className="wizard-language-grid">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  className={`wizard-language-card ${lang === l.code ? 'wizard-language-selected' : ''}`}
                  onClick={() => setLang(l.code)}
                >
                  <span className="wizard-language-flag-svg">
                    {l.code === 'es' ? <FlagES size={36} /> : <FlagUS size={36} />}
                  </span>
                  <span className="wizard-language-label">{l.label}</span>
                  {lang === l.code && (
                    <span className="wizard-language-check">
                      <IconCheck size={13} color="var(--primary)" />
                    </span>
                  )}
                </button>
              ))}
            </div>

            <button className="wizard-btn-primary" onClick={goNext}>
              {t('wizard.continue')}
              <IconArrowRight size={16} />
            </button>
          </div>
        )}

        {/* Step 2: EULA and privacy */}
        {step === 'eula' && (
          <EulaScreen onAccept={handleEulaAccept} variant="wizard-step" />
        )}

        {/* Step 3: welcome */}
        {step === 'welcome' && (
          <div className="wizard-content">
            <div className="wizard-icon-wrap">
              <IconGamepad size={36} color="var(--accent)" />
            </div>
            <h1 className="wizard-title">{t('wizard.welcome.title')}</h1>
            <p className="wizard-subtitle">{t('wizard.welcome.subtitle')}</p>

            <div className="wizard-feature-list">
              <div className="wizard-feature">
                <span className="wizard-feature-icon">
                  <IconZap size={18} color="var(--accent)" />
                </span>
                <div>
                  <div className="wizard-feature-title">{t('wizard.welcome.feature.latency.title')}</div>
                  <div className="wizard-feature-desc">{t('wizard.welcome.feature.latency.desc')}</div>
                </div>
              </div>
              <div className="wizard-feature">
                <span className="wizard-feature-icon">
                  <IconLayers size={18} color="var(--accent)" />
                </span>
                <div>
                  <div className="wizard-feature-title">{t('wizard.welcome.feature.profiles.title')}</div>
                  <div className="wizard-feature-desc">{t('wizard.welcome.feature.profiles.desc')}</div>
                </div>
              </div>
              <div className="wizard-feature">
                <span className="wizard-feature-icon">
                  <IconMonitor size={18} color="var(--accent)" />
                </span>
                <div>
                  <div className="wizard-feature-title">{t('wizard.welcome.feature.overlay.title')}</div>
                  <div className="wizard-feature-desc">{t('wizard.welcome.feature.overlay.desc')}</div>
                </div>
              </div>
            </div>

            <button className="wizard-btn-primary" onClick={goNext}>
              {t('wizard.welcome.start')}
              <IconArrowRight size={16} />
            </button>
          </div>
        )}

        {/* Step 4: driver check */}
        {step === 'driver' && (
          <div className="wizard-content">
            <h1 className="wizard-title">{t('wizard.driver.title')}</h1>
            <p className="wizard-subtitle">{t('wizard.driver.subtitle')}</p>

            <div className="wizard-checks">
              {driverChecking ? (
                <div className="wizard-check">
                  <span className="wizard-check-icon wizard-check-loading">
                    <IconLoader size={15} />
                  </span>
                  <div>
                    <div className="wizard-check-label">{t('wizard.driver.checking')}</div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="wizard-check">
                    <span className={`wizard-check-icon ${driverStatus?.installed ? 'wizard-check-ok' : 'wizard-check-fail'}`}>
                      {driverStatus?.installed
                        ? <IconCheck size={14} />
                        : <IconX size={14} />
                      }
                    </span>
                    <div>
                      <div className="wizard-check-label">{t('wizard.driver.label.vigem')}</div>
                      <div className="wizard-check-detail">
                        {driverStatus?.installed
                          ? `${t('wizard.driver.installed')}${driverStatus.version ? ` · v${driverStatus.version}` : ''}`
                          : t('wizard.driver.notFound')}
                      </div>
                    </div>
                  </div>
                  <div className="wizard-check">
                    <span className={`wizard-check-icon ${driverStatus?.installed ? 'wizard-check-ok' : 'wizard-check-fail'}`}>
                      {driverStatus?.installed
                        ? <IconCheck size={14} />
                        : <IconX size={14} />
                      }
                    </span>
                    <div>
                      <div className="wizard-check-label">{t('wizard.driver.label.controller')}</div>
                      <div className="wizard-check-detail">
                        {driverStatus?.installed ? t('wizard.driver.controller.ready') : t('wizard.driver.controller.missing')}
                      </div>
                    </div>
                  </div>
                  <div className="wizard-check">
                    <span className={`wizard-check-icon ${hidHideStatus?.installed ? 'wizard-check-ok' : 'wizard-check-fail'}`}>
                      {hidHideStatus?.installed
                        ? <IconCheck size={14} />
                        : <IconX size={14} />
                      }
                    </span>
                    <div>
                      <div className="wizard-check-label">{t('wizard.driver.label.hidhide')}</div>
                      <div className="wizard-check-detail">
                        {hidHideStatus?.installed ? t('wizard.driver.installed') : t('wizard.driver.notFound.hidhide')}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {!driverChecking && !hidHideChecking && (
              <>
                {!driverStatus?.installed ? (
                  <div className="wizard-install-section">
                    <div className="wizard-trust-card">
                      <div className="wizard-trust-header">
                        <IconShield size={15} color="var(--success)" />
                        <span>{t('wizard.driver.about.header')}</span>
                      </div>
                      <p className="wizard-trust-body">{t('wizard.driver.about.body')}</p>
                    </div>

                    {driverBundled ? (
                      <>
                        <button
                          className="wizard-btn-install"
                          onClick={handleInstallDriver}
                          disabled={installing}
                        >
                          {installing
                            ? <><IconLoader size={15} /> {t('wizard.driver.installing')}</>
                            : t('wizard.driver.install')
                          }
                        </button>
                        <div className="wizard-install-hint">{t('wizard.driver.installHint')}</div>
                      </>
                    ) : (
                      <div className="wizard-warning">
                        <IconAlertTriangle size={15} />
                        <span>{t('wizard.driver.notBundled')}</span>
                      </div>
                    )}

                    {installError && (
                      <div className="wizard-warning" style={{ marginTop: 8 }}>
                        <IconX size={15} />
                        <span>{installError}</span>
                      </div>
                    )}

                    <button
                      className="wizard-btn-secondary"
                      onClick={checkDriver}
                      style={{ marginTop: 12 }}
                    >
                      <IconRefresh size={14} />
                      {t('wizard.driver.recheck')}
                    </button>
                  </div>
                ) : !hidHideStatus?.installed ? (
                  <div className="wizard-install-section">
                    <div className="wizard-trust-card">
                      <div className="wizard-trust-header">
                        <IconShield size={15} color="var(--success)" />
                        <span>{t('wizard.driver.about.header.hidhide')}</span>
                      </div>
                      <p className="wizard-trust-body">{t('wizard.driver.about.hidhide')}</p>
                    </div>

                    <button
                      className="wizard-btn-install"
                      onClick={handleInstallHidHide}
                      disabled={hidHideInstalling}
                    >
                      {hidHideInstalling
                        ? <><IconLoader size={15} /> {t('wizard.driver.installing.hidhide')}</>
                        : t('wizard.driver.install.hidhide')
                      }
                    </button>
                    <div className="wizard-install-hint">{t('wizard.driver.installHint.hidhide')}</div>

                    {hidHideInstallError && (
                      <div className="wizard-warning" style={{ marginTop: 8 }}>
                        <IconX size={15} />
                        <span>{hidHideInstallError}</span>
                      </div>
                    )}

                    <button
                      className="wizard-btn-secondary"
                      onClick={checkDriver}
                      style={{ marginTop: 12 }}
                    >
                      <IconRefresh size={14} />
                      {t('wizard.driver.recheck')}
                    </button>
                  </div>
                ) : null}
              </>
            )}

            <button
              className="wizard-btn-primary"
              onClick={goNext}
              disabled={driverChecking || hidHideChecking || !driverStatus?.installed || !hidHideStatus?.installed}
              style={{ marginTop: 16 }}
            >
              {t('wizard.continue')}
              <IconArrowRight size={16} />
            </button>
          </div>
        )}

        {/* Step 5: profile selection */}
        {step === 'profile' && (
          <div className="wizard-content">
            <h1 className="wizard-title">{t('wizard.profile.title')}</h1>
            <p className="wizard-subtitle">{t('wizard.profile.subtitle')}</p>

            <div className="wizard-profiles">
              {profiles.map((p) => (
                <button
                  key={p.id}
                  className={`wizard-profile-card ${selectedId === p.id ? 'wizard-profile-selected' : ''}`}
                  onClick={() => setSelectedId(p.id)}
                >
                  <div className="wizard-profile-name">{p.name}</div>
                  <div className="wizard-profile-desc">{p.description}</div>
                  {selectedId === p.id && (
                    <div className="wizard-profile-check">
                      <IconCheck size={13} color="var(--primary)" />
                    </div>
                  )}
                </button>
              ))}
            </div>

            <button
              className="wizard-btn-primary wizard-btn-launch"
              onClick={handleFinish}
              disabled={!selectedId}
            >
              {t('wizard.profile.start')}
              <IconArrowRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
