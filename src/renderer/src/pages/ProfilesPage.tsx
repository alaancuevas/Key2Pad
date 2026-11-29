import { useMemo, useState, useCallback } from 'react'
import type { ProfileMetadata } from '@shared/types'
import { ProfileDetailModal } from '../components/ProfileDetailModal'
import { ProfileIcon, GAME_STEAM_IDS } from '../utils/icons'
import { GenreGlyph } from '../components/GenreGlyph'
import { useI18n } from '../i18n/I18nProvider'
import type { TranslationKey } from '../i18n/translations'

interface ProfilesPageProps {
  profiles: ProfileMetadata[]
  activeProfileId: string | null
  onActivate: (id: string) => void
  pipelineRunning: boolean
  favorites?: string[]
  onToggleFavorite?: (id: string) => void
}

type FilterMode = 'all' | 'favorites' | 'generic' | 'coop' | 'single'

const FILTERS: { id: FilterMode; label: TranslationKey }[] = [
  { id: 'all',       label: 'profiles.filter.all' },
  { id: 'favorites', label: 'profiles.filter.favorites' },
  { id: 'generic',   label: 'profiles.filter.generic' },
  { id: 'coop',      label: 'profiles.filter.coop' },
  { id: 'single',    label: 'profiles.filter.single' }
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

function ProfileCard({
  profile,
  isActive,
  isFavorite,
  onActivate,
  onToggleFavorite,
  pipelineRunning,
  onSelectDetail
}: {
  profile: ProfileMetadata
  isActive: boolean
  isFavorite: boolean
  onActivate: (id: string) => void
  onToggleFavorite?: (id: string) => void
  pipelineRunning: boolean
  onSelectDetail: (id: string) => void
}) {
  const { t } = useI18n()
  const hasSteamCover = profile.game ? Boolean(GAME_STEAM_IDS[profile.game]) : false

  return (
    <div
      className={`profile-card-v2 ${isActive ? 'is-active' : ''}`}
      onClick={() => onSelectDetail(profile.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSelectDetail(profile.id) }}
    >
      <div className={`profile-card-cover ${!hasSteamCover ? `profile-card-cover-fallback genre-${profile.genre ?? 'general'}` : ''}`}>
        {hasSteamCover ? (
          <ProfileIcon game={profile.game} variant="cover" />
        ) : (
          <span className="profile-card-cover-glyph">
            <GenreGlyph genre={profile.genre} size={44} />
          </span>
        )}
        <div className="profile-card-cover-shade" />

        {isActive && <span className="profile-card-active-badge">{t('profiles.active')}</span>}

        {onToggleFavorite && (
          <button
            type="button"
            className={`profile-card-fav ${isFavorite ? 'is-on' : ''}`}
            onClick={(e) => { e.stopPropagation(); onToggleFavorite(profile.id) }}
            aria-label={isFavorite ? t('profiles.fav.remove') : t('profiles.fav.add')}
            title={isFavorite ? t('profiles.fav.remove') : t('profiles.fav.add')}
          >
            {isFavorite ? '★' : '☆'}
          </button>
        )}
      </div>

      <div className="profile-card-body">
        <div className="profile-card-titles">
          <div className="profile-card-name h-3">{profile.name}</div>
          <div className="profile-card-genre caption">{t(GENRE_KEYS[profile.genre ?? 'general'] ?? 'profiles.genre.general')}</div>
        </div>

        {profile.description && (
          <p className="profile-card-desc body-sm">{profile.description}</p>
        )}

        {profile.tags && profile.tags.length > 0 && (
          <div className="profile-card-tags">
            {profile.tags.slice(0, 4).map(tag => (
              <span key={tag} className="profile-card-tag">{tag}</span>
            ))}
          </div>
        )}

        {!isActive && pipelineRunning && (
          <button
            className="btn btn-secondary profile-card-switch"
            onClick={(e) => { e.stopPropagation(); onActivate(profile.id) }}
          >
            {t('profiles.switch')}
          </button>
        )}
      </div>
    </div>
  )
}

export function ProfilesPage({
  profiles,
  activeProfileId,
  onActivate,
  pipelineRunning,
  favorites = [],
  onToggleFavorite
}: ProfilesPageProps): JSX.Element {
  const { t } = useI18n()
  const [filter, setFilter] = useState<FilterMode>('all')
  const [search, setSearch] = useState('')
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null)

  const handleSelectDetail = useCallback((id: string) => {
    setSelectedDetailId(id)
  }, [])

  const filteredProfiles = useMemo(() => {
    let list = profiles
    if (filter === 'favorites') list = list.filter(p => favorites.includes(p.id))
    else if (filter === 'generic') list = list.filter(p => !p.game)
    else if (filter === 'coop') list = list.filter(p => p.game && (p.tags?.includes('coop') || p.tags?.includes('rpt')))
    else if (filter === 'single') list = list.filter(p => p.game && !(p.tags?.includes('coop') || p.tags?.includes('rpt')))
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      list = list.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.genre?.toLowerCase().includes(q) ||
        p.game?.toLowerCase().includes(q) ||
        p.tags?.some(tag => tag.toLowerCase().includes(q))
      )
    }
    return list
  }, [profiles, filter, search, favorites])

  return (
    <div className="profiles-page">
      <header className="profiles-header">
        <div className="profiles-header-titles">
          <h1 className="profiles-title">{t('profiles.title')}</h1>
          <div className="profiles-count">
            <span className="profiles-count-number">{filteredProfiles.length}</span>
            <span className="profiles-count-label">{t('profiles.count')}</span>
          </div>
        </div>

        <div className="profiles-header-controls">
          <div className="profiles-search">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.35-4.35" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('profiles.search')}
              aria-label={t('profiles.search')}
            />
            {search && (
              <button
                type="button"
                className="profiles-search-clear"
                onClick={() => setSearch('')}
                aria-label={t('profiles.search.clear')}
              >×</button>
            )}
          </div>

          <div className="profiles-filters" role="tablist">
            {FILTERS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={filter === id}
                className={`profiles-filter-chip ${filter === id ? 'is-active' : ''}`}
                onClick={() => setFilter(id)}
              >
                {t(label)}
              </button>
            ))}
          </div>
        </div>
      </header>

      {filteredProfiles.length > 0 ? (
        <div className="profiles-grid">
          {filteredProfiles.map((profile) => (
            <ProfileCard
              key={profile.id}
              profile={profile}
              isActive={profile.id === activeProfileId}
              isFavorite={favorites.includes(profile.id)}
              onActivate={onActivate}
              onToggleFavorite={onToggleFavorite}
              pipelineRunning={pipelineRunning}
              onSelectDetail={handleSelectDetail}
            />
          ))}
        </div>
      ) : (
        <div className="profiles-empty">
          <div className="h-2">{t('profiles.empty.title')}</div>
          <p className="body-sm">{t('profiles.empty.desc')}</p>
        </div>
      )}

      {selectedDetailId && (
        <ProfileDetailModal
          profileId={selectedDetailId}
          onClose={() => setSelectedDetailId(null)}
          onActivate={() => onActivate(selectedDetailId)}
          isActive={selectedDetailId === activeProfileId}
        />
      )}
    </div>
  )
}
