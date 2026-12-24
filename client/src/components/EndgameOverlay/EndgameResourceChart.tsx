import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Player } from '../../types/GameTypes'
import { playerColorHex } from '../../utils/playerColors'
import type {
  EndgameAnalyticsPoint,
  EndgameResourceMetric,
} from '../../utils/endgameAnalytics'
import { EndgameLeaderAvatar } from './EndgameStandings'

interface EndgameResourceChartProps {
  points: EndgameAnalyticsPoint[]
  players: Player[]
  metric: EndgameResourceMetric
  metricLabel: string
  /** Jump to the matching row in turn history. */
  onSelectTurn?: (turnIndex: number) => void
  /** Turn currently being viewed/active; shown as the default hover state. */
  activeTurnIndex?: number | null
}

const VIEW_H = 320
const PAD = { left: 46, right: 16, top: 20, bottom: 38 }
/** Above this many snapshots the x-axis labels switch from turns to rounds. */
const ROUND_LABEL_THRESHOLD = 32

function niceStep(maxValue: number): number {
  if (maxValue <= 4) return 1
  const rough = maxValue / 4
  const exp = Math.floor(Math.log10(rough))
  const base = Math.pow(10, exp)
  const n = rough / base
  const factor = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10
  return Math.max(1, factor * base)
}

function shortLabel(point: EndgameAnalyticsPoint, roundLabelsOnly: boolean): string {
  if (point.kind === 'setup') return 'Setup'
  if (point.kind === 'endgame') return 'End'
  if (point.kind === 'current') return point.label === 'Final' ? 'Final' : 'Now'
  if (point.label === 'Conflict rewards') return 'Rewards'
  if (point.label === 'Final standing') return 'Final'
  if (point.label === 'Combat intrigue') return 'Intrigue'
  if (roundLabelsOnly || point.label.startsWith('Round ')) return `R${point.round}`
  if (point.kind === 'combat') return `Combat ${point.round}`
  return point.playerTurnNumber != null ? `Turn ${point.playerTurnNumber}` : `T${point.index}`
}

/** Multi-player line chart for one resource metric, coloured by seat. */
const EndgameResourceChart: React.FC<EndgameResourceChartProps> = ({
  points,
  players,
  metric,
  metricLabel,
  onSelectTurn,
  activeTurnIndex,
}) => {
  const [hoveredTurnIndex, setHoveredTurnIndex] = useState<number | null>(null)
  const [plotWidth, setPlotWidth] = useState(800)
  const plotRef = useRef<HTMLDivElement>(null)
  const roundLabelsOnly = points.length > ROUND_LABEL_THRESHOLD

  useLayoutEffect(() => {
    const el = plotRef.current
    if (!el) return
    const update = () => setPlotWidth(Math.max(160, el.clientWidth))
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const plotW = Math.max(1, plotWidth - PAD.left - PAD.right)
  const plotH = VIEW_H - PAD.top - PAD.bottom

  const maxValue = useMemo(() => {
    let max = 0
    for (const point of points) {
      for (const snapshot of point.players) {
        max = Math.max(max, snapshot[metric])
      }
    }
    return max
  }, [points, metric])

  const step = niceStep(maxValue)
  const axisMax = Math.max(step, Math.ceil(maxValue / step) * step)
  const ticks: number[] = []
  for (let value = 0; value <= axisMax + 1e-9; value += step) {
    ticks.push(value)
  }

  const xFor = (index: number) =>
    points.length <= 1 ? PAD.left + plotW / 2 : PAD.left + (index / (points.length - 1)) * plotW
  const yFor = (value: number) => PAD.top + plotH - (value / axisMax) * plotH

  const series = players.map((player, index) => ({
    player,
    color: playerColorHex(player.color),
    /** Small vertical dodge so overlapping player lines stay visible. */
    offset: players.length <= 1 ? 0 : (index - (players.length - 1) / 2) * 2.4,
    values: points.map(
      point => point.players.find(snapshot => snapshot.playerId === player.id)?.[metric] ?? 0
    ),
  }))

  const labelIndices = useMemo(() => {
    const indices = new Set<number>()
    const isEndgameBeforeFinal = (index: number) => {
      if (points[index]?.kind !== 'endgame') return false
      const next = points[index + 1]
      return next?.kind === 'current' || next?.label === 'Final standing'
    }
    const isFinalStandingBeforeCurrent = (index: number) => {
      if (points[index]?.label !== 'Final standing') return false
      return points[index + 1]?.kind === 'current'
    }

    if (!roundLabelsOnly) {
      const maxLabels = Math.max(3, Math.floor(plotW / 36))
      const step = Math.max(1, Math.ceil(points.length / maxLabels))
      points.forEach((_, index) => {
        if (isEndgameBeforeFinal(index) || isFinalStandingBeforeCurrent(index)) return
        if (index % step === 0 || index === points.length - 1) indices.add(index)
      })
      return indices
    }

    let lastRound: number | null = null
    points.forEach((point, index) => {
      if (isFinalStandingBeforeCurrent(index)) return
      if (point.kind === 'setup') {
        const next = points[index + 1]
        if (!next || next.round !== point.round) indices.add(index)
        return
      }
      if (point.kind === 'endgame') {
        if (!isEndgameBeforeFinal(index)) indices.add(index)
        return
      }
      if (point.kind === 'current') {
        indices.add(index)
        return
      }
      if (point.round !== lastRound) {
        indices.add(index)
        lastRound = point.round
      }
    })
    return indices
  }, [points, roundLabelsOnly, plotW])

  /** Full-height vertical band for one turn, so the whole column is clickable. */
  const columnBounds = (index: number) => {
    const center = xFor(index)
    const half = points.length > 1 ? plotW / (points.length - 1) / 2 : plotW / 2
    const left = Math.max(PAD.left, center - half)
    const right = Math.min(PAD.left + plotW, center + half)
    return { left, width: Math.max(1, right - left) }
  }

  const activePointIndex = useMemo(() => {
    if (activeTurnIndex == null) return points.length - 1
    const found = points.findIndex(point => point.index === activeTurnIndex)
    return found >= 0 ? found : points.length - 1
  }, [activeTurnIndex, points])

  const displayTurnIndex = hoveredTurnIndex ?? activePointIndex
  const displayTurn = displayTurnIndex != null ? points[displayTurnIndex] : null

  const tooltip = displayTurnIndex != null && displayTurn
    ? (() => {
        const x = xFor(displayTurnIndex)
        return {
          left: (x / plotWidth) * 100,
          top: (PAD.top / VIEW_H) * 100,
          translateX: x / plotWidth > 0.7 ? '-100%' : x / plotWidth < 0.3 ? '0' : '-50%',
        }
      })()
    : null

  return (
    <div className="endgame-resource-chart">
      <div className="endgame-resource-chart__legend">
        {players.map(player => (
          <span key={player.id} className="endgame-resource-chart__legend-item">
            <EndgameLeaderAvatar
              player={player}
              variant="icon"
              className="endgame-resource-chart__legend-avatar"
            />
            {player.leader.name}
          </span>
        ))}
      </div>

      <div
        className="endgame-resource-chart__plot"
        ref={plotRef}
        onMouseLeave={() => setHoveredTurnIndex(null)}
      >
        <svg
          className="endgame-resource-chart__svg"
          viewBox={`0 0 ${plotWidth} ${VIEW_H}`}
          width="100%"
          height={VIEW_H}
          role="img"
          aria-label={`${metricLabel} over the course of the game`}
        >
          {ticks.map(tick => (
            <g key={`tick-${tick}`}>
              <line
                x1={PAD.left}
                x2={plotWidth - PAD.right}
                y1={yFor(tick)}
                y2={yFor(tick)}
                className="endgame-resource-chart__grid"
              />
              <text
                x={PAD.left - 10}
                y={yFor(tick) + 4}
                textAnchor="end"
                className="endgame-resource-chart__axis-label"
              >
                {Math.round(tick)}
              </text>
            </g>
          ))}

          {points.map((point, index) => {
            if (!labelIndices.has(index)) return null
            return (
              <text
                key={`x-${point.index}`}
                x={xFor(index)}
                y={VIEW_H - PAD.bottom + 22}
                textAnchor="middle"
                className="endgame-resource-chart__axis-label"
              >
                {shortLabel(point, roundLabelsOnly)}
              </text>
            )
          })}

          {points.map((point, index) => {
            const { left, width } = columnBounds(index)
            return (
              <rect
                key={`column-${point.index}`}
                x={left}
                y={PAD.top}
                width={width}
                height={plotH}
                fill="transparent"
                className={[
                  'endgame-resource-chart__column',
                  onSelectTurn ? 'endgame-resource-chart__column--clickable' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onMouseEnter={() => setHoveredTurnIndex(index)}
                onMouseLeave={() => setHoveredTurnIndex(null)}
                onClick={() => onSelectTurn?.(point.index)}
              />
            )
          })}

          {displayTurnIndex != null ? (
            <line
              x1={xFor(displayTurnIndex)}
              x2={xFor(displayTurnIndex)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              className="endgame-resource-chart__guide"
            />
          ) : null}

          {series.map(({ player, color, offset, values }) => {
            const polyline = values
              .map((value, index) => `${xFor(index)},${yFor(value) + offset}`)
              .join(' ')
            return (
              <g key={`series-${player.id}`}>
                {points.length > 1 ? (
                  <>
                    <polyline
                      points={polyline}
                      fill="none"
                      stroke={color}
                      strokeWidth={8}
                      strokeOpacity={0.16}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      pointerEvents="none"
                    />
                    <polyline
                      points={polyline}
                      fill="none"
                      stroke={color}
                      strokeWidth={2.4}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      pointerEvents="none"
                    />
                  </>
                ) : null}
              </g>
            )
          })}
        </svg>

        {tooltip && displayTurn && displayTurnIndex != null ? (
          <div
            className="endgame-resource-chart__tooltip"
            style={{
              left: `${tooltip.left}%`,
              top: `${tooltip.top}%`,
              transform: `translate(${tooltip.translateX}, 14px)`,
            }}
          >
            <span className="endgame-resource-chart__tooltip-turn">
              {displayTurn.label}
            </span>
            {series.map(({ player, color, values }) => (
              <span key={player.id} className="endgame-resource-chart__tooltip-player">
                <span
                  className="endgame-resource-chart__swatch"
                  style={{ background: color }}
                  aria-hidden="true"
                />
                <strong>{values[displayTurnIndex]}</strong>
              </span>
            ))}
            
          </div>
        ) : null}
      </div>

      <p className="endgame-resource-chart__note">
        {'Press on a turn to jump to it!'}
      </p>
    </div>
  )
}

export default EndgameResourceChart
