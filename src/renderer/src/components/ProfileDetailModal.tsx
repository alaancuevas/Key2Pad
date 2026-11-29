import React, { useEffect, useState } from 'react'
import type { K2PProfile } from '@shared/types'
import { useI18n } from '../i18n/I18nProvider'

interface ProfileDetailModalProps {
  profileId: string
  onClose: () => void
  onActivate: () => void
  isActive: boolean
}

function vkToLabel(vk: number): string {
  if (!vk) return '-'
  // VK codes for letters and digits equal their ASCII codes
  if ((vk >= 0x30 && vk <= 0x39) || (vk >= 0x41 && vk <= 0x5A)) {
    return String.fromCharCode(vk)
  }
  
  const map: Record<number, string> = {
    0x08: 'Backspace',
    0x09: 'Tab',
    0x0D: 'Enter',
    0x10: 'Shift',
    0x11: 'Ctrl',
    0x12: 'Alt',
    0x1B: 'Escape',
    0x20: 'Space',
    0x25: 'Left',
    0x26: 'Up',
    0x27: 'Right',
    0x28: 'Down',
    0xA0: 'LShift',
    0xA1: 'RShift',
    0xA2: 'LCtrl',
    0xA3: 'RCtrl',
    0xA4: 'LAlt',
    0xA5: 'RAlt'
  }
  
  return map[vk] || `VK(0x${vk.toString(16).toUpperCase()})`
}

export function ProfileDetailModal({ profileId, onClose, onActivate, isActive }: ProfileDetailModalProps): JSX.Element {
  const { t } = useI18n()
  const [profile, setProfile] = useState<K2PProfile | null>(null)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    setLoadError(false)
    window.key2pad.getProfile(profileId).then((p: K2PProfile | null) => {
      // A null profile (deleted or missing) must not leave the modal loading forever.
      if (p) {
        setProfile(p)
      } else {
        setLoadError(true)
      }
    }).catch(() => setLoadError(true))
  }, [profileId])

  if (loadError) {
    return (
      <div className="profile-modal-backdrop" onClick={onClose}>
        <div className="profile-modal-card profile-modal-error" onClick={(e) => e.stopPropagation()}>
          <div className="profile-modal-error-text">{t('profileModal.notFound')}</div>
          <button className="btn-ghost" onClick={onClose}>{t('profileModal.close')}</button>
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="profile-modal-backdrop">
        <div className="profile-modal-card profile-modal-loading">
          {t('profileModal.loading')}
        </div>
      </div>
    )
  }

  const { metadata, mapping, sticks, triggers } = profile

  return (
    <div className="wizard-backdrop" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }} onClick={onClose}>
      <div className="profile-modal-card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          aria-label={t('profileModal.close')}
          onClick={onClose}
          className="profile-modal-close"
        >
          ✕
        </button>

        <header className="profile-modal-header">
          <h2 className="h-2">{metadata.name}</h2>
          <div className="profile-modal-meta caption">
            {metadata.genre} · {t('profileModal.author')}: {metadata.author}
          </div>
        </header>

        {metadata.description && (
          <p className="profile-modal-desc body-sm">
            {metadata.description}
          </p>
        )}

        <div className="profile-modal-section">
          <h3 className="profile-modal-section-title caption">{t('profileModal.mappings')}</h3>
          
          <table style={{ width: '100%', fontSize: 13, textAlign: 'left', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '8px 4px' }}>{t('profileModal.col.gamepad')}</th>
                <th style={{ padding: '8px 4px' }}>{t('profileModal.col.key')}</th>
              </tr>
            </thead>
            <tbody>
              {mapping.buttons.map(b => (
                <tr key={`btn-${b.button}`} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ padding: '8px 4px', fontWeight: 600 }}>{t('profileModal.button')} {b.button}</td>
                  <td style={{ padding: '8px 4px' }}>
                    <span className="badge badge-key">{b.label || vkToLabel(b.vkCode)}</span>
                  </td>
                </tr>
              ))}
              
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <td style={{ padding: '8px 4px', fontWeight: 600 }}>{t('profileModal.dpad')}</td>
                <td style={{ padding: '8px 4px', color: 'var(--text-secondary)' }}>
                  <span className="badge badge-key">↑ {vkToLabel(mapping.dpad.up)}</span>{' '}
                  <span className="badge badge-key">↓ {vkToLabel(mapping.dpad.down)}</span>{' '}
                  <span className="badge badge-key">← {vkToLabel(mapping.dpad.left)}</span>{' '}
                  <span className="badge badge-key">→ {vkToLabel(mapping.dpad.right)}</span>
                </td>
              </tr>
              
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <td style={{ padding: '8px 4px', fontWeight: 600 }}>{t('profileModal.leftStick')}</td>
                <td style={{ padding: '8px 4px', color: 'var(--text-secondary)' }}>
                  <span className="badge badge-key">↑ {vkToLabel(sticks.left.up)}</span>{' '}
                  <span className="badge badge-key">↓ {vkToLabel(sticks.left.down)}</span>{' '}
                  <span className="badge badge-key">← {vkToLabel(sticks.left.left)}</span>{' '}
                  <span className="badge badge-key">→ {vkToLabel(sticks.left.right)}</span>
                </td>
              </tr>
              
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <td style={{ padding: '8px 4px', fontWeight: 600 }}>{t('profileModal.rightStick')}</td>
                <td style={{ padding: '8px 4px', color: 'var(--text-secondary)' }}>
                  <span className="badge badge-key">↑ {vkToLabel(sticks.right.up)}</span>{' '}
                  <span className="badge badge-key">↓ {vkToLabel(sticks.right.down)}</span>{' '}
                  <span className="badge badge-key">← {vkToLabel(sticks.right.left)}</span>{' '}
                  <span className="badge badge-key">→ {vkToLabel(sticks.right.right)}</span>
                </td>
              </tr>
              
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <td style={{ padding: '8px 4px', fontWeight: 600 }}>{t('profileModal.triggers')}</td>
                <td style={{ padding: '8px 4px', color: 'var(--text-secondary)' }}>
                  <span className="badge badge-key">{vkToLabel(triggers.left.vkCode)}</span>
                  {' / '}
                  <span className="badge badge-key">{vkToLabel(triggers.right.vkCode)}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="profile-modal-actions">
          <button className="btn-ghost" onClick={onClose}>
            {t('profileModal.close')}
          </button>
          {!isActive && (
            <button className="btn btn-primary" onClick={() => {
              onActivate()
              onClose()
            }}>
              {t('profileModal.activate')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
