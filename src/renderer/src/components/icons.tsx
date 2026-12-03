/**
 * Inline SVG icons in the Lucide style, with no external dependency.
 * strokeWidth="1.5", viewBox="0 0 24 24", fill="none"
 */

interface IconProps {
  size?: number
  color?: string
  className?: string
  style?: React.CSSProperties
}

function Icon({ size = 20, color = 'currentColor', children, className, style }: IconProps & { children: React.ReactNode }): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
    >
      {children}
    </svg>
  )
}

export function IconGamepad(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <rect x="2" y="6" width="20" height="12" rx="4" />
      <line x1="12" y1="9" x2="12" y2="15" />
      <line x1="9" y1="12" x2="15" y2="12" />
      <circle cx="17.5" cy="10.5" r="0.75" fill="currentColor" stroke="none" />
      <circle cx="17.5" cy="13.5" r="0.75" fill="currentColor" stroke="none" />
    </Icon>
  )
}

export function IconZap(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </Icon>
  )
}

export function IconLayers(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" />
      <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" />
      <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />
    </Icon>
  )
}

export function IconMonitor(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </Icon>
  )
}

export function IconShield(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </Icon>
  )
}

export function IconCheck(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M20 6 9 17l-5-5" />
    </Icon>
  )
}

export function IconX(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </Icon>
  )
}

export function IconAlertTriangle(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </Icon>
  )
}

export function IconLoader(props: IconProps): JSX.Element {
  return (
    <Icon {...props} className={`icon-spin${props.className ? ` ${props.className}` : ''}`}>
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </Icon>
  )
}

export function IconRefresh(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </Icon>
  )
}

export function IconArrowRight(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </Icon>
  )
}

export function IconUser(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </Icon>
  )
}

export function IconSettings(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </Icon>
  )
}

export function IconKeyboard(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10" />
    </Icon>
  )
}

export function IconBug(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <rect x="8" y="6" width="8" height="14" rx="4" />
      <path d="M19 7l-3 2M5 7l3 2M19 13h-3M5 13h3M19 19l-3-2M5 19l3-2M12 2v4" />
    </Icon>
  )
}

export function IconGithub(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
    </Icon>
  )
}

export function IconExternalLink(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
    </Icon>
  )
}

export function IconLock(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </Icon>
  )
}

export function IconInfo(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4M12 8h.01" />
    </Icon>
  )
}

export function IconBell(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </Icon>
  )
}

export function IconFileText(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <path d="M16 13H8M16 17H8M10 9H8" />
    </Icon>
  )
}

export function IconScale(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M16 16l3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1z" />
      <path d="M2 16l3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1z" />
      <path d="M7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
    </Icon>
  )
}

export function IconHome(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </Icon>
  )
}

export function IconStar(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </Icon>
  )
}

export function IconGrid(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
    </Icon>
  )
}

export function IconPlus(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  )
}

export function IconEdit(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </Icon>
  )
}

export function IconCopy(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
    </Icon>
  )
}

export function IconCoffee(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M4 9h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" />
      <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16" />
      <path d="M8 3v3M12 3v3" />
    </Icon>
  )
}

export function IconImport(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
    </Icon>
  )
}

export function IconExport(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M12 15V4M7 9l5-5 5 5M5 20h14" />
    </Icon>
  )
}

export function IconTrash(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13" />
    </Icon>
  )
}

export function IconArrowLeft(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M15 5l-7 7 7 7" />
    </Icon>
  )
}

export function IconHeart(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </Icon>
  )
}

export function IconChevronRight(props: IconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M9 5l7 7-7 7" />
    </Icon>
  )
}

export function FlagUS({ size = 28 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size * 0.65} viewBox="0 0 60 39" style={{ borderRadius: 3, display: 'block' }}>
      <rect width="60" height="39" fill="#B22234" />
      <g fill="#fff">
        <rect y="3" width="60" height="3" />
        <rect y="9" width="60" height="3" />
        <rect y="15" width="60" height="3" />
        <rect y="21" width="60" height="3" />
        <rect y="27" width="60" height="3" />
        <rect y="33" width="60" height="3" />
      </g>
      <rect width="24" height="21" fill="#3C3B6E" />
      <g fill="#fff" fontSize="3" textAnchor="middle">
        {[...Array(5)].map((_, r) =>
          [...Array(6)].map((_, c) => (
            <circle key={`a-${r}-${c}`} cx={2 + c * 4} cy={2 + r * 4} r="0.7" />
          ))
        )}
        {[...Array(4)].map((_, r) =>
          [...Array(5)].map((_, c) => (
            <circle key={`b-${r}-${c}`} cx={4 + c * 4} cy={4 + r * 4} r="0.7" />
          ))
        )}
      </g>
    </svg>
  )
}

export function FlagES({ size = 28 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size * 0.65} viewBox="0 0 60 39" style={{ borderRadius: 3, display: 'block' }}>
      <rect width="60" height="39" fill="#AA151B" />
      <rect y="9.75" width="60" height="19.5" fill="#F1BF00" />
      <g transform="translate(15, 19.5)">
        <ellipse cx="0" cy="0" rx="3.2" ry="4" fill="#AA151B" stroke="#000" strokeWidth="0.2" />
        <rect x="-3.5" y="-0.6" width="7" height="1.2" fill="#F1BF00" stroke="#000" strokeWidth="0.15" />
      </g>
    </svg>
  )
}
