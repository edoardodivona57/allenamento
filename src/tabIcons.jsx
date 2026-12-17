// Icone piene della barra di navigazione (disegnate per l'app)
const P = { viewBox: '0 0 24 24', width: 26, height: 26, fill: 'currentColor', 'aria-hidden': true }

export function TrainIcon() {
  return (
    <svg {...P}>
      <rect x=".6" y="8.6" width="2.8" height="6.8" rx="1.2" />
      <rect x="3.6" y="4.2" width="4.4" height="15.6" rx="1.9" />
      <rect x="7.6" y="10.3" width="8.8" height="3.4" rx="1.3" />
      <rect x="16" y="4.2" width="4.4" height="15.6" rx="1.9" />
      <rect x="20.6" y="8.6" width="2.8" height="6.8" rx="1.2" />
    </svg>
  )
}

export function ProgramsIcon() {
  return (
    <svg {...P}>
      <path
        fillRule="evenodd"
        d="M9 2.5h6a1.5 1.5 0 0 1 1.5 1.5v.5H18a2.5 2.5 0 0 1 2.5 2.5v12.5A2.5 2.5 0 0 1 18 22H6a2.5 2.5 0 0 1-2.5-2.5V7A2.5 2.5 0 0 1 6 4.5h1.5V4A1.5 1.5 0 0 1 9 2.5ZM7.5 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm3 .2a.8.8 0 0 0 0 1.6h6a.8.8 0 0 0 0-1.6h-6Zm-3 3.8a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm3 .2a.8.8 0 0 0 0 1.6h6a.8.8 0 0 0 0-1.6h-6Z"
      />
      <rect x="9" y="3.8" width="6" height="2.4" rx=".9" opacity=".55" />
    </svg>
  )
}

export function HistoryIcon() {
  return (
    <svg {...P}>
      <path
        fillRule="evenodd"
        d="M7.5 2a1 1 0 0 1 1 1v1h7V3a1 1 0 1 1 2 0v1h.5A3 3 0 0 1 21 7v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h.5V3a1 1 0 0 1 1-1ZM5 9.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5H5Zm2.5 2.5h2.5v2.5H7.5V12Zm0 4h2.5v2.5H7.5V16Zm4-4H14v2.5h-2.5V12Zm0 4H14v2.5h-2.5V16Zm4-4H18v2.5h-2.5V12Z"
      />
    </svg>
  )
}

export function ProfileIcon() {
  return (
    <svg {...P}>
      <circle cx="12" cy="7.5" r="4.5" />
      <path d="M3.5 20.2C3.5 15.9 7.3 13.5 12 13.5s8.5 2.4 8.5 6.7c0 .8-.6 1.3-1.3 1.3H4.8c-.7 0-1.3-.5-1.3-1.3Z" />
    </svg>
  )
}
