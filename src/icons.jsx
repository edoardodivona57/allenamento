import { ArrowUp, ArrowDown, Equal, Zap, ThumbsUp, Meh, BatteryLow, TriangleAlert } from 'lucide-react'

// Icone lineari per i feedback (al posto delle emoji)
const MAP = {
  light: { Icon: ArrowUp, color: '#34d399' },
  ok: { Icon: Equal, color: '#60a5fa' },
  heavy: { Icon: ArrowDown, color: '#ff9a3d' },
  great: { Icon: Zap, color: '#34d399' },
  good: { Icon: ThumbsUp, color: '#a3e635' },
  meh: { Icon: Meh, color: '#f5c542' },
  hard: { Icon: BatteryLow, color: '#ff9a3d' },
  pain: { Icon: TriangleAlert, color: '#ff6b7a' },
}

export function FbIcon({ id, size = 18, colored = true, strokeWidth = 2.2 }) {
  const m = MAP[id]
  if (!m) return null
  const { Icon } = m
  return <Icon size={size} strokeWidth={strokeWidth} color={colored ? m.color : 'currentColor'} aria-hidden="true" />
}

export const fbColor = (id) => MAP[id]?.color
