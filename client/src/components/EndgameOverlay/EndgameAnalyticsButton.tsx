/** Analytics icon: horizontal zigzag inside X/Y chart axes. */
export function AnalyticsIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      className={['turn-history-action-icon', className].filter(Boolean).join(' ')}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3 4 V21 H21"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3 16 8 14l4 1.5 4-3.5 5-1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="3" cy="16" r="1.8" fill="currentColor" fillOpacity="0.8" />
      <circle cx="8" cy="14" r="1.8" fill="currentColor" fillOpacity="0.8" />
      <circle cx="12" cy="15.5" r="1.8" fill="currentColor" fillOpacity="0.8" />
      <circle cx="16" cy="12" r="1.8" fill="currentColor" fillOpacity="0.8" />
      <circle cx="21" cy="10.5" r="1.8" fill="currentColor" fillOpacity="0.8" />
    </svg>
  )
}

export function EndgameAnalyticsButton({
  onClick,
  className,
}: {
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      className={['turn-history-icon-btn', 'turn-history-icon-btn--analytics', className]
        .filter(Boolean)
        .join(' ')}
      onClick={onClick}
      title="Open game analytics"
      aria-label="Open game analytics"
    >
      <AnalyticsIcon />
    </button>
  )
}
