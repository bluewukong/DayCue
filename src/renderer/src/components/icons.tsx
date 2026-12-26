import type { CSSProperties, JSX, ReactNode } from 'react'

export interface IconProps {
  size?: number
  className?: string
  style?: CSSProperties
}

function Svg({
  size = 20,
  className,
  style,
  children
}: IconProps & { children: ReactNode }): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      style={style}
    >
      {children}
    </svg>
  )
}

export function MicIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
      <path d="M12 18v3" />
      <path d="M8.5 21h7" />
    </Svg>
  )
}

export function ArrowUpIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M12 19V5" />
      <path d="M6 11l6-6 6 6" />
    </Svg>
  )
}

export function PinIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M9 4h6l-1 6 3.2 3.2H6.8L10 10 9 4z" />
      <path d="M12 13.2V21" />
    </Svg>
  )
}

export function MinusIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M5 12h14" />
    </Svg>
  )
}

export function XIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </Svg>
  )
}

export function BellIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M18 9a6 6 0 0 0-12 0c0 6-2.4 6.4-2.4 8.2h16.8C20.4 15.4 18 15 18 9z" />
      <path d="M10 20.2a2.1 2.1 0 0 0 4 0" />
    </Svg>
  )
}

export function CheckIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M5 12.5l4.2 4.2L19 6.8" />
    </Svg>
  )
}

export function TimerResetIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.7-6.2L3.5 8.3" />
      <path d="M3.5 3.8v4.5H8" />
      <path d="M12 8v4.4l2.8 1.7" />
    </Svg>
  )
}

export function CircleAlertIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.2" />
      <circle cx="12" cy="16.4" r="1" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function SparkIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9L12 3.5z" />
    </Svg>
  )
}

export function BrandMark({ size = 26 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="14" fill="#EB5737" />
      <circle cx="16" cy="16" r="9.2" fill="none" stroke="#FBF8F1" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="43.3 57.8" transform="rotate(-90 16 16)" />
      <circle cx="16" cy="16" r="2.1" fill="#FBF8F1" />
      <circle cx="7.8" cy="20.6" r="2.3" fill="#FBF8F1" />
    </svg>
  )
}
