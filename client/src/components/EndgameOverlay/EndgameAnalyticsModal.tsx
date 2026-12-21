import React, { useMemo, useState } from 'react'
import type { Card, GameState, Player } from '../../types/GameTypes'
import {
  buildEndgameAnalytics,
  buildEndgameGameStatistics,
  collectBoardVisitRows,
  ENDGAME_ANALYTICS_SECTIONS,
  ENDGAME_RESOURCE_METRICS,
  type EndgameAnalyticsSection,
  type EndgameResourceMetric,
  type NamedCardStat,
  type PlayerGameStatistics,
} from '../../utils/endgameAnalytics'
import { playerColorHex } from '../../utils/playerColors'
import { withImageZoomHint } from '../AltImagePreview/imageZoomHint'
import { EndgameLeaderAvatar } from './EndgameStandings'
import EndgameResourceChart from './EndgameResourceChart'
import './EndgameOverlay.css'

export interface EndgameAnalyticsModalProps {
  gameState: GameState
  /** Full live state for analytics when replaying a history snapshot. */
  analyticsSourceState?: GameState
  gameName?: string
  isVisible: boolean
  onClose: () => void
  /** Jump to the matching row in turn history. */
  onSelectTurn?: (turnIndex: number) => void
  /** Controlled analytics section (so the board can react to Board Visits). */
  section?: EndgameAnalyticsSection
  onSectionChange?: (section: EndgameAnalyticsSection) => void
}

function CardThumbGrid({ cards, intrigue = false }: { cards: NamedCardStat[] | Card[]; intrigue?: boolean }) {
  if (cards.length === 0) {
    return <p className="endgame-empty-stat">None</p>
  }

  return (
    <div className="endgame-card-thumb-grid">
      {cards.map(card => {
        const count = 'count' in card ? card.count : 1
        const id = 'count' in card ? card.cardId : card.id
        const name = 'count' in card ? card.cardName : card.name
        const key = `${id}-${name}`
        return (
          <figure
            key={key}
            className="endgame-card-thumb"
            title={card.image ? withImageZoomHint(name) : name}
          >
            {card.image ? (
              <img
                src={card.image}
                alt=""
                className="endgame-card-thumb-img"
                draggable={false}
                data-preview-src={card.image}
              />
            ) : (
              <span className="endgame-card-thumb-fallback">{name}</span>
            )}
            {count > 1 ? <figcaption className="endgame-card-thumb-count">×{count}</figcaption> : null}
            {intrigue ? <span className="endgame-card-thumb-badge">Intrigue</span> : null}
          </figure>
        )
      })}
    </div>
  )
}

function PlayerStatBlock({
  player,
  children,
  summary,
}: {
  player: Player
  summary?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className={`endgame-player-stat-block endgame-player-stat-block--${player.color}`}>
      <header className="endgame-player-stat-header">
        <EndgameLeaderAvatar player={player}  />
        <div className="endgame-player-stat-heading">
          <h4 className="endgame-player-stat-name">
            {player.leader.name}
          </h4>
          {summary ? <div className="endgame-player-stat-summary">{summary}</div> : null}
        </div>
      </header>
      {children}
    </section>
  )
}

function renderDecksSection(players: Player[], gameStats: Record<number, PlayerGameStatistics>) {
  return players.map(player => {
    const snapshot = gameStats[player.id]?.deckSnapshot
    if (!snapshot) return null
    return (
      <PlayerStatBlock
        key={player.id}
        player={player}
        summary={
          <>
            <span>Hand {snapshot.handCount}</span>
            <span>Deck {snapshot.deck.length}</span>
            <span>Discard {snapshot.discard.length}</span>
            <span>Trash {snapshot.trash.length}</span>
          </>
        }
      >
        {snapshot.deck.length > 0 ? (
          <>
            <h5 className="endgame-pile-title">Deck</h5>
            <CardThumbGrid cards={snapshot.deck} />
          </>
        ) : null}
        {snapshot.discard.length > 0 ? (
          <>
            <h5 className="endgame-pile-title">Discard</h5>
            <CardThumbGrid cards={snapshot.discard} />
          </>
        ) : null}
        {snapshot.trash.length > 0 ? (
          <>
            <h5 className="endgame-pile-title">Trash</h5>
            <CardThumbGrid cards={snapshot.trash} />
          </>
        ) : null}
      </PlayerStatBlock>
    )
  })
}

function renderIntrigueSection(players: Player[], gameStats: Record<number, PlayerGameStatistics>) {
  return players.map(player => {
    const stats = gameStats[player.id]
    if (!stats) return null
    return (
      <PlayerStatBlock
        key={player.id}
        player={player}
        summary={<span>{stats.intriguePlayed.length} played during game</span>}
      >
        <h5 className="endgame-pile-title">Played intrigue</h5>
        <CardThumbGrid cards={stats.intriguePlayed} intrigue />
        {stats.intrigueRevealed.length > 0 ? (
          <>
            <h5 className="endgame-pile-title">Revealed at endgame</h5>
            <CardThumbGrid cards={stats.intrigueRevealed} intrigue />
          </>
        ) : null}
      </PlayerStatBlock>
    )
  })
}

function renderCardPlaysSection(players: Player[], gameStats: Record<number, PlayerGameStatistics>) {
  return players.map(player => {
    const stats = gameStats[player.id]
    if (!stats) return null
    return (
      <PlayerStatBlock
        key={player.id}
        player={player}
        summary={
          <>
            <span>{stats.agentTurns} agent turns</span>
            <span>{stats.cardsPlayed.length} unique cards</span>
          </>
        }
      >
        <CardThumbGrid cards={stats.cardsPlayed} />
      </PlayerStatBlock>
    )
  })
}

function renderAcquireRevealSection(players: Player[], gameStats: Record<number, PlayerGameStatistics>) {
  return players.map(player => {
    const stats = gameStats[player.id]
    if (!stats) return null
    return (
      <PlayerStatBlock
        key={player.id}
        player={player}
        summary={
          <>
            <span>{stats.revealTurns} reveal turns</span>
            <span>{stats.cardsAcquired.length} acquisitions</span>
          </>
        }
      >
        <h5 className="endgame-pile-title">Acquired</h5>
        <CardThumbGrid cards={stats.cardsAcquired} />
        <h5 className="endgame-pile-title">Revealed from hand</h5>
        <CardThumbGrid cards={stats.cardsRevealed} />
      </PlayerStatBlock>
    )
  })
}

/** Endgame analytics panel — covers the right side (turn history + play areas). */
const EndgameAnalyticsModal: React.FC<EndgameAnalyticsModalProps> = ({
  gameState,
  analyticsSourceState,
  gameName,
  isVisible,
  onClose,
  onSelectTurn,
  section,
  onSectionChange,
}) => {
  const [internalSection, setInternalSection] = useState<EndgameAnalyticsSection>('resources')
  const analyticsSection = section ?? internalSection
  const setAnalyticsSection = onSectionChange ?? setInternalSection
  const [analyticsMetric, setAnalyticsMetric] = useState<EndgameResourceMetric>('vp')

  const analyticsState = analyticsSourceState ?? gameState
  const analytics = useMemo(
    () => buildEndgameAnalytics(analyticsState.history, analyticsState),
    [analyticsState.history, analyticsState]
  )
  const gameStats = useMemo(
    () => buildEndgameGameStatistics(analyticsState.history, analyticsState),
    [analyticsState.history, analyticsState]
  )
  const boardVisitRows = useMemo(() => collectBoardVisitRows(gameStats), [gameStats])
  const boardVisitTotals = useMemo(() => {
    const totals = new Map<number, number>()
    for (const row of boardVisitRows) {
      let total = 0
      for (const player of gameState.players) {
        total +=
          gameStats[player.id]?.boardVisits.find(visit => visit.spaceId === row.spaceId)?.count ?? 0
      }
      totals.set(row.spaceId, total)
    }
    return totals
  }, [boardVisitRows, gameStats, gameState.players])
  const maxBoardVisitTotal = useMemo(
    () => Math.max(0, ...boardVisitTotals.values()),
    [boardVisitTotals]
  )
  const maxBoardVisitsPerPlayer = useMemo(() => {
    const max = new Map<number, number>()
    for (const player of gameState.players) {
      const visits = gameStats[player.id]?.boardVisits ?? []
      max.set(player.id, visits.reduce((value, visit) => Math.max(value, visit.count), 0))
    }
    return max
  }, [gameStats, gameState.players])
  const metricLabel =
    ENDGAME_RESOURCE_METRICS.find(metric => metric.key === analyticsMetric)?.label ?? 'Value'

  if (!isVisible) return null

  return (
    <div
      className="endgame-analytics-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Game analytics"
    >
      <div className="endgame-analytics-panel">
        <div className="endgame-modal-header">
          <h2 className="endgame-modal-title">
            
            {gameName ? <span className="endgame-modal-title-game"> {gameName}</span> : null}
          </h2>
          <button
            type="button"
            className="endgame-hide-button"
            onClick={onClose}
            aria-label="Close analytics"
          >
            Close
          </button>
        </div>

        <div className="endgame-analytics" role="tabpanel">
          <div className="endgame-analytics-section-tabs">
            {ENDGAME_ANALYTICS_SECTIONS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                className={[
                  'endgame-analytics-section-tab',
                  analyticsSection === key ? 'endgame-analytics-section-tab--active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setAnalyticsSection(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {analyticsSection === 'resources' ? (
            <>
              <div className="endgame-analytics-metric-tabs">
                {ENDGAME_RESOURCE_METRICS.map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    className={[
                      'endgame-analytics-metric-tab',
                      analyticsMetric === key ? 'endgame-analytics-metric-tab--active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => setAnalyticsMetric(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <EndgameResourceChart
                points={analytics}
                players={gameState.players}
                metric={analyticsMetric}
                metricLabel={metricLabel}
                onSelectTurn={onSelectTurn}
              />
            </>
          ) : null}

          {analyticsSection === 'decks' ? (
            <div className="endgame-analytics-player-sections">
              {renderDecksSection(gameState.players, gameStats)}
            </div>
          ) : null}

          {analyticsSection === 'intrigues' ? (
            <div className="endgame-analytics-player-sections">
              {renderIntrigueSection(gameState.players, gameStats)}
            </div>
          ) : null}

          {analyticsSection === 'card-plays' ? (
            <div className="endgame-analytics-player-sections">
              {renderCardPlaysSection(gameState.players, gameStats)}
            </div>
          ) : null}

          {analyticsSection === 'acquire-reveal' ? (
            <div className="endgame-analytics-player-sections">
              {renderAcquireRevealSection(gameState.players, gameStats)}
            </div>
          ) : null}

          {analyticsSection === 'board-visits' ? (
            <div className="endgame-analytics-table-wrap">
              <table className="endgame-analytics-table endgame-analytics-table--board">
                <thead>
                  <tr>
                    <th scope="col">Board space</th>
                    {gameState.players.map(player => (
                      <th key={player.id} scope="col">
                        <span className="endgame-analytics-player-head">
                          <EndgameLeaderAvatar player={player} variant="icon" />
                          {player.leader.name}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {boardVisitRows.length === 0 ? (
                    <tr>
                      <td colSpan={gameState.players.length + 1} className="endgame-empty-stat">
                        No agent placements recorded.
                      </td>
                    </tr>
                  ) : (
                    boardVisitRows.map(row => {
                      const rowTotal = boardVisitTotals.get(row.spaceId) ?? 0
                      const isTopTotal = rowTotal > 0 && rowTotal === maxBoardVisitTotal
                      return (
                        <tr
                          key={row.spaceId}
                          className={
                            isTopTotal ? 'endgame-analytics-table__row--top-total' : undefined
                          }
                        >
                          <th scope="row">{row.spaceName}</th>
                          {gameState.players.map(player => {
                            const count =
                              gameStats[player.id]?.boardVisits.find(
                                v => v.spaceId === row.spaceId
                              )?.count ?? 0
                            const isTopPlayer =
                              count > 0 && count === maxBoardVisitsPerPlayer.get(player.id)
                            return (
                              <td
                                key={player.id}
                                className={
                                  isTopPlayer
                                    ? 'endgame-analytics-table__cell--top-player'
                                    : undefined
                                }
                                style={
                                  isTopPlayer
                                    ? ({
                                        '--top-player-color': playerColorHex(player.color),
                                      } as React.CSSProperties)
                                    : undefined
                                }
                              >
                                {count > 0 ? count : '—'}
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export default EndgameAnalyticsModal
