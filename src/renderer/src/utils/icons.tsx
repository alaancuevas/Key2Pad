import React, { useState } from 'react'
import { GenreGlyph } from '../components/GenreGlyph'

export const GAME_STEAM_IDS: Record<string, string> = {
  'Elden Ring': '1245620',
  'Rocket League': '252950',
  'It Takes Two': '1426210',
  'The Binding of Isaac': '250900',
  'Hollow Knight': '367520',
  'Vampire Survivors': '1794680',
  'Street Fighter 6': '1364780',
  'Overcooked! 2': '728880',
  'Hades': '1145360',
  'Cuphead': '268910',
  'Celeste': '504230',
  'Tekken 8': '1778820',
  'Dead Cells': '588650',
  "Baldur's Gate 3": '1086940',
  'Gang Beasts': '285900',
  'Stardew Valley': '413150',
  "TMNT: Shredder's Revenge": '1361510',
  'Spiritfarer': '972660',
  'Castle Crashers': '204360',
  'A Way Out': '1222700',
  'Mortal Kombat 1': '1971870',
  'Dragon Ball Sparking! Zero': '1790600',
  'Brotato': '1942280',
  'Forza Horizon 4': '1293830',
  'Forza Horizon 5': '1551360',
  'Assetto Corsa': '244210',
  'Escape Simulator': '1435790',
  'Beyond: Two Souls': '960990'
}

interface ProfileIconProps {
  game?: string
  genre?: string
  size?: number
  style?: React.CSSProperties
  /** 'thumb' is the small capsule (default, 184x69); 'cover' is the landscape header image. */
  variant?: 'thumb' | 'cover'
  /** Overrides the glyph size when no image is available */
  fallbackEmojiSize?: number
}

export function ProfileIcon({
  game,
  genre,
  size = 40,
  style,
  variant = 'thumb',
  fallbackEmojiSize
}: ProfileIconProps): JSX.Element {
  const [imgFailed, setImgFailed] = useState(false)
  const appId = game ? GAME_STEAM_IDS[game] : null

  if (appId && !imgFailed) {
    const url = variant === 'cover'
      ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`
      : `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/capsule_184x69.jpg`
    return (
      <img
        src={url}
        alt={game}
        onError={() => setImgFailed(true)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
          ...style
        }}
      />
    )
  }

  const glyphPx = fallbackEmojiSize ?? size * 0.5

  return (
    <div style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--text-secondary)',
      ...style
    }}>
      <GenreGlyph genre={genre} size={glyphPx} />
    </div>
  )
}
