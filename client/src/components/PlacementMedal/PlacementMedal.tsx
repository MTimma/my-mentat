import React from 'react'
import './PlacementMedal.css'

type PlacementMedalTier = 'gold' | 'silver' | 'bronze'

/** Gold/silver/bronze for the podium; null for 4th and beyond (no medal). */
function placementMedalTier(rank: number): PlacementMedalTier | null {
  if (rank === 1) return 'gold'
  if (rank === 2) return 'silver'
  if (rank === 3) return 'bronze'
  return null
}

export interface PlacementMedalProps {
  rank: number
  className?: string
  title?: string
}

/**
 * Beveled square medal (same face as the board tracker cubes) with a ribbon and
 * an embossed star. Colored gold/silver/bronze by placement; 4th and beyond get
 * no medal.
 */
const PlacementMedal: React.FC<PlacementMedalProps> = ({ rank, className = '', title }) => {
  const tier = placementMedalTier(rank)
  if (!tier) return null
  return (
    <span
      className={['placement-medal', `placement-medal--${tier}`, className].filter(Boolean).join(' ')}
      role="img"
      aria-label={title ?? `${rank} place`}
      title={title}
    >
      <svg className="placement-medal__svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path className="placement-medal__ribbon" d="M7 1 L11 1 L12.5 7 L9.5 7 Z" />
        <path className="placement-medal__ribbon" d="M13 1 L17 1 L14.5 7 L12.5 7 Z" />
        <rect className="placement-medal__body" x="4" y="6" width="16" height="16" rx="2.5" />
        <path className="placement-medal__bevel-light" d="M5 7 H19 M5 7 V21" />
        <path className="placement-medal__bevel-dark" d="M5 21 H19 M19 7 V21" />
        <path
          className="placement-medal__star"
          d="M12 9 L13.23 12.3 L16.76 12.46 L14 14.65 L14.94 18.05 L12 16.1 L9.06 18.05 L10 14.65 L7.24 12.46 L10.77 12.3 Z"
        />
      </svg>
    </span>
  )
}

export default PlacementMedal
