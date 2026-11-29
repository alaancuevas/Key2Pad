import { useId } from 'react'

type LogoSize = 'sm' | 'md' | 'lg' | 'xl'

interface LogoProps {
  size?: LogoSize
  className?: string
  /** Disable gradient and use a single solid color (e.g. for monochrome contexts) */
  mono?: boolean
}

const SIZE_PX: Record<LogoSize, number> = {
  sm: 14,
  md: 22,
  lg: 36,
  xl: 56
}

/**
 * Brand wordmark as SVG, so the gradient stays clean across all letters.
 */
export function Logo({ size = 'md', className, mono = false }: LogoProps): JSX.Element {
  const id = useId()
  const gradId = `k2p-grad-${id.replace(/:/g, '')}`
  const fs = SIZE_PX[size]
  const height = Math.round(fs * 1.25)
  // Heuristic width based on "KEY2PAD" at the chosen font-size + letter-spacing
  const width = Math.round(fs * 4.55)

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Key2Pad"
      className={className}
      style={{ display: 'inline-block', verticalAlign: 'middle' }}
    >
      {!mono && (
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#7B2FBE" />
            <stop offset="55%" stopColor="#9d4fd6" />
            <stop offset="100%" stopColor="#00E5FF" />
          </linearGradient>
        </defs>
      )}
      <text
        x="0"
        y={Math.round(fs * 0.95)}
        fontFamily="'Space Grotesk', 'Inter', system-ui, sans-serif"
        fontSize={fs}
        fontWeight={700}
        letterSpacing={fs * -0.02}
        fill={mono ? 'currentColor' : `url(#${gradId})`}
      >
        KEY2PAD
      </text>
    </svg>
  )
}
