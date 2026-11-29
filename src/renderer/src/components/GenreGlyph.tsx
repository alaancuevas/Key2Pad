// Line icon for a profile genre, shown when a profile has no game cover.

interface GenreGlyphProps {
  genre?: string
  size?: number
}

const PATHS: Record<string, JSX.Element> = {
  general: (
    <>
      <rect x="2.5" y="7" width="19" height="10.5" rx="5" />
      <path d="M7.5 10.5v4M5.5 12.5h4" />
      <circle cx="15.5" cy="11.2" r="0.6" fill="currentColor" />
      <circle cx="18" cy="13.6" r="0.6" fill="currentColor" />
    </>
  ),
  platformer: <path d="M3 19h5v-4.5h5V10h5V5.5h3" />,
  rpg: <path d="M5 19 18.5 5.5M18.5 5.5H14M18.5 5.5V10M7.5 12.5l4 4M3.5 20.5l2.5-2.5" />,
  racing: <path d="M5 21V4M5 4.5h13l-2.5 4 2.5 4H5" />,
  fighting: <path d="M13 2.5 4.5 13.5h6l-1.5 8 9-11.5h-6z" />,
  fps: (
    <>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5" />
    </>
  ),
  sports: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3.5 9.5c5 2 12 2 17 0M3.5 14.5c5-2 12-2 17 0" />
    </>
  ),
  roguelike: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.5" />
      <circle cx="8.8" cy="8.8" r="0.7" fill="currentColor" />
      <circle cx="15.2" cy="15.2" r="0.7" fill="currentColor" />
      <circle cx="12" cy="12" r="0.7" fill="currentColor" />
    </>
  )
}

export function GenreGlyph({ genre, size = 40 }: GenreGlyphProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[genre ?? 'general'] ?? PATHS.general}
    </svg>
  )
}
