import { useTime } from '../../hooks/useGame'

import { useMemo } from 'react'

// Number of in-game units per turn (one full rotation of hand)
export const UNITS_IN_TURN = 30000 // e.g. 60,000ms = 1 minute = one revolution

export const Clock = () => {
  const time = useTime()

  // Calculate fraction of unit turn
  const fraction = (time % UNITS_IN_TURN) / UNITS_IN_TURN
  const angle = useMemo(() => 2 * Math.PI * fraction, [fraction])

  // Analog clock minimal style, only one clock hand
  return (
    <div className="absolute top-0 right-0 p-2 bg-stone-900 flex items-center justify-center">
      <svg width={40} height={40} viewBox="0 0 40 40">
        {/* Clock face */}
        <circle cx={20} cy={20} r={18} stroke="#fff" strokeWidth={2} fill="none" opacity={0.5} />
        {/* Single clock hand */}
        <line
          x1={20}
          y1={20}
          x2={20 + 14 * Math.sin(angle)}
          y2={20 - 14 * Math.cos(angle)}
          stroke="#fff"
          strokeWidth={3}
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}
