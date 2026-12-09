export interface LogoProps {
  /** 1 = 34×26 mark with 20px wordmark */
  scale?: number
  /** White wordmark for dark backgrounds */
  inverse?: boolean
  /** Only the heart-link mark */
  markOnly?: boolean
}

const BRAND_RED = '#dd2026'

export function LogoMark({ width, height }: { width: number; height: number }) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 34 26"
      aria-hidden="true"
      style={{ display: 'block', flex: 'none', overflow: 'visible' }}
    >
      <defs>
        <mask
          id="hiklink-gap"
          maskUnits="userSpaceOnUse"
          x="-2"
          y="-2"
          width="38"
          height="30"
        >
          <rect x="-2" y="-2" width="38" height="30" fill="#fff" />
          <rect
            x="12"
            y="8"
            width="18"
            height="10"
            rx="5"
            transform="rotate(-45 21 13)"
            fill="none"
            stroke="#000"
            stroke-width="6.2"
          />
        </mask>
      </defs>
      <rect
        x="4"
        y="8"
        width="18"
        height="10"
        rx="5"
        transform="rotate(45 13 13)"
        fill="none"
        stroke={BRAND_RED}
        stroke-width="3.2"
        mask="url(#hiklink-gap)"
      />
      <rect
        x="12"
        y="8"
        width="18"
        height="10"
        rx="5"
        transform="rotate(-45 21 13)"
        fill="none"
        stroke={BRAND_RED}
        stroke-width="3.2"
      />
    </svg>
  )
}

export function Logo({
  scale = 1,
  inverse = false,
  markOnly = false,
}: LogoProps) {
  return (
    <span
      role="img"
      aria-label="HIKLINK.CV"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: `${8 * scale}px`,
        lineHeight: 1,
      }}
    >
      <LogoMark
        width={Math.round(34 * scale)}
        height={Math.round(26 * scale)}
      />
      {!markOnly && (
        <span
          aria-hidden="true"
          style={{
            fontFamily:
              '"Helvetica Neue", Helvetica, "PingFang SC", "Microsoft YaHei", Arial, sans-serif',
            fontSize: `${20 * scale}px`,
            fontWeight: 800,
            fontStyle: 'italic',
            letterSpacing: '0.01em',
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{ color: BRAND_RED }}>HIK</span>
          <span style={{ color: inverse ? '#ffffff' : '#646a73' }}>LINK</span>
          <span
            style={{ color: inverse ? '#c9ced9' : '#8f959e', fontWeight: 600 }}
          >
            .CV
          </span>
        </span>
      )}
    </span>
  )
}
