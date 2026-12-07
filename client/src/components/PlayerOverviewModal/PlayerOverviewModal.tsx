import React, { useState } from 'react'
import { ControlMarkerType, FactionType, GameState, Player } from '../../types/GameTypes'
import { getTotalVictoryPoints } from '../../utils/influenceVictoryPoints'
import { playerHasUnitsInCombat } from '../../utils/dreadnoughts'
import { getLeaderImage } from '../../data/leaders'
import { listedPlayerName } from '../../utils/playerName'
import { BoardScopedModal } from '../BoardScopedModal'
import LeaderImageModal from '../LeaderImageModal/LeaderImageModal'
import CardPileGrid from '../CardPileGrid/CardPileGrid'
import './PlayerOverviewModal.css'

interface PlayerOverviewModalProps {
  players: Player[]
  factionInfluence: Record<FactionType, Record<number, number>>
  factionAlliances: Record<FactionType, number | null>
  gameState?: GameState
  controlMarkers: Record<ControlMarkerType, number | null>
  combatTroops: Record<number, number>
  combatStrength: Record<number, number>
  combatPasses: Set<number>
  activePlayerId: number
  firstPlayerMarker: number
  mentatOwner: number | null
  isCombatPhase: boolean
  onClose: () => void
}

type NumericRow = {
  key: string
  label: string
  icon?: string
  value: (player: Player) => number
  highlightBest?: boolean
}

const factions: Array<{ type: FactionType; label: string; icon: string }> = [
  { type: FactionType.EMPEROR, label: 'Emperor', icon: 'emperor' },
  { type: FactionType.SPACING_GUILD, label: 'Guild', icon: 'spacing-guild' },
  { type: FactionType.BENE_GESSERIT, label: 'Bene G.', icon: 'bene-gesserit' },
  { type: FactionType.FREMEN, label: 'Fremen', icon: 'fremen' }
]

const controlRows: Array<{ type: ControlMarkerType; label: string }> = [
  { type: ControlMarkerType.ARRAKIN, label: 'Arrakeen' },
  { type: ControlMarkerType.CARTHAG, label: 'Carthag' },
  { type: ControlMarkerType.IMPERIAL_BASIN, label: 'Imp. Basin' }
]

const getTotalAgents = (player: Player): number => (player.hasSwordmaster ? 3 : 2)

const PlayerOverviewModal = ({
  players,
  factionInfluence,
  factionAlliances,
  controlMarkers,
  combatTroops,
  combatStrength,
  combatPasses,
  activePlayerId,
  firstPlayerMarker,
  mentatOwner,
  isCombatPhase,
  onClose,
  gameState
}: PlayerOverviewModalProps) => {
  const [leaderImagePlayer, setLeaderImagePlayer] = useState<Player | null>(null)
  const [playAreaPlayerId, setPlayAreaPlayerId] = useState<number | null>(null)
  const playAreaPlayer =
    playAreaPlayerId == null ? null : players.find(player => player.id === playAreaPlayerId) ?? null

  const getBestValue = (valueSelector: (player: Player) => number): number => {
    return Math.max(...players.map(valueSelector), 0)
  }

  const vpValue = (player: Player) =>
    gameState ? getTotalVictoryPoints(player, gameState) : player.victoryPoints

  const riseOfIx = gameState?.expansions?.riseOfIx === true

  // Swords live in the combat total even with no units in the Conflict, but strength is 0
  // until at least one unit is deployed.
  const hasUnitsInCombat = (player: Player) =>
    gameState
      ? playerHasUnitsInCombat(gameState, player.id)
      : (combatTroops[player.id] || 0) > 0

  const baseRows: NumericRow[] = [
    { key: 'vp', label: 'VP', icon: 'vp', value: vpValue, highlightBest: true },
    { key: 'spice', label: 'Spice', icon: 'spice', value: player => player.spice, highlightBest: true },
    { key: 'water', label: 'Water', icon: 'water', value: player => player.water, highlightBest: true },
    { key: 'solari', label: 'Solari', icon: 'solari', value: player => player.solari, highlightBest: true },
    { key: 'garrison', label: 'Garrison', value: player => player.troops, highlightBest: true },
    ...(riseOfIx
      ? ([
          {
            key: 'dread-supply',
            label: 'Dread supply',
            value: (player: Player) => player.dreadnoughts?.supply ?? 0,
          },
          {
            key: 'dread-garrison',
            label: 'Dread garrison',
            value: (player: Player) => player.dreadnoughts?.garrison ?? 0,
          },
          {
            key: 'dread-conflict',
            label: 'Dread conflict',
            value: (player: Player) => player.dreadnoughts?.conflict ?? 0,
          },
          {
            key: 'dread-control',
            label: 'Dread control',
            value: (player: Player) => player.dreadnoughts?.control?.length ?? 0,
          },
        ] as NumericRow[])
      : []),
    { key: 'deployed', label: 'Deployed', value: player => combatTroops[player.id] || 0, highlightBest: true },
    { key: 'strength', label: 'Strength', value: player => (hasUnitsInCombat(player) ? combatStrength[player.id] || 0 : 0), highlightBest: true },
    { key: 'hand', label: 'Hand', value: player => player.handCount, highlightBest: true },
    { key: 'playArea', label: 'Play Area', value: player => (player.playArea?.length ?? 0), highlightBest: true },
    { key: 'deck', label: 'Hand & Deck', value: player => player.deck.length, highlightBest: true },
    { key: 'discard', label: 'Discard', value: player => player.discardPile.length, highlightBest: true },
    { key: 'trash', label: 'Trash', icon: 'trash', value: player => player.trash.length, highlightBest: true },
    { key: 'intrigue', label: 'Intrigue', value: player => player.intrigueCount, highlightBest: true }
  ]

  return (
    <BoardScopedModal isOpen overlayClassName="player-overview-overlay" onClose={onClose} closeOnOverlayClick>
      <div className="player-overview-modal" onClick={event => event.stopPropagation()}>
        <div className="player-overview-header">
          <h3>Player Overview</h3>
          <button className="player-overview-close player-overview-close-top" onClick={onClose} aria-label="Close player overview">
            ×
          </button>
        </div>

        <div className="player-overview-body">
        <div className="player-overview-table-wrap">
          <table className="player-overview-table">
            <thead>
              <tr>
                <th className="stat-col" />
                {players.map(player => (
                  <th key={player.id} className={`player-col player-${player.color}`}>
                    <div className="player-name">{player.leader.name}</div>
                    <div className="player-overview-buttons">
                      {getLeaderImage(player.leader.name) && (
                        <button
                          type="button"
                          className="see-leader-button"
                          onClick={() =>
                            setLeaderImagePlayer(current =>
                              current?.id === player.id ? null : player
                            )
                          }
                          title="See Leader"
                          aria-label={`View ${player.leader.name}`}
                          aria-pressed={leaderImagePlayer?.id === player.id}
                        >
                          See Leader
                        </button>
                      )}
                      <button
                        type="button"
                        className="see-play-area-button"
                        onClick={() =>
                          setPlayAreaPlayerId(current => (current === player.id ? null : player.id))
                        }
                        title="See Play Area"
                        aria-label={`View ${player.leader.name} play area`}
                        aria-pressed={playAreaPlayerId === player.id}
                      >
                        See Play Area
                      </button>
                    </div>
                    <div className="player-badges">
                      {player.id === activePlayerId && <span className="player-badge">active</span>}
                      {player.id === firstPlayerMarker && (
                        <img
                          src="/icon/first_player.png"
                          alt=""
                          className="player-badge player-badge--first-player"
                          title="First player"
                          aria-hidden="true"
                        />
                      )}
                      {player.hasSwordmaster && <span className="player-badge">SM</span>}
                      {player.hasHighCouncilSeat && <span className="player-badge">HC</span>}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {baseRows.slice(0, 4).map(row => {
                const best = row.highlightBest ? getBestValue(row.value) : 0
                const bestCount = row.highlightBest && best > 0 ? players.filter(p => row.value(p) === best).length : 0
                return (
                  <tr key={row.key}>
                    <td className="stat-label">
                      {row.icon && <img src={`/icon/${row.icon}.png`} alt="" aria-hidden="true" className="stat-icon" />}
                      <span>{row.label}</span>
                    </td>
                    {players.map(player => {
                      const value = row.value(player)
                      const isBest = row.highlightBest && best > 0 && value === best && bestCount === 1
                      return (
                        <td key={player.id} className={isBest ? 'best-value' : ''}>
                          {value}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}

              <tr>
                <td className="stat-label">
                  <span>Agents</span>
                </td>
                {players.map(player => (
                  <td key={player.id}>
                    {player.agents}/{getTotalAgents(player)}
                    {mentatOwner === player.id && <span className="inline-badge">M</span>}
                  </td>
                ))}
              </tr>

              {factions.map(({ type, label, icon }) => {
                const best = Math.max(...players.map(player => factionInfluence[type]?.[player.id] || 0), 0)
                const bestCount = best > 0 ? players.filter(p => (factionInfluence[type]?.[p.id] || 0) === best).length : 0
                return (
                  <tr key={type}>
                    <td className="stat-label">
                      <img src={`/icon/${icon}.png`} alt="" aria-hidden="true" className="stat-icon" />
                      <span>{label}</span>
                    </td>
                    {players.map(player => {
                      const influence = factionInfluence[type]?.[player.id] || 0
                      const isBest = best > 0 && influence === best && bestCount === 1
                      return (
                        <td key={player.id} className={isBest ? 'best-value' : ''}>
                          {influence}
                          {factionAlliances[type] === player.id && <span className="inline-badge">*</span>}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}

              {baseRows.slice(4).map(row => {
                const best = row.highlightBest ? getBestValue(row.value) : 0
                const bestCount = row.highlightBest && best > 0 ? players.filter(p => row.value(p) === best).length : 0
                const isCombatRow = row.key === 'garrison' || row.key === 'deployed' || row.key === 'strength'
                return (
                  <tr key={row.key} className={isCombatRow ? 'row-combat' : undefined}>
                    <td className="stat-label">
                      {row.icon && <img src={`/icon/${row.icon}.png`} alt="" aria-hidden="true" className="stat-icon" />}
                      <span>{row.label}</span>
                    </td>
                    {players.map(player => {
                      const value = row.value(player)
                      const isBest = row.highlightBest && best > 0 && value === best && bestCount === 1
                      return (
                        <td key={player.id} className={isBest ? 'best-value' : ''}>
                          {value}
                          {row.key === 'strength' && isCombatPhase && combatPasses.has(player.id) && (
                            <span className="inline-badge">P</span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}

              {controlRows.map(({ type, label }) => (
                <tr key={type}>
                  <td className="stat-label">{label}</td>
                  {players.map(player => (
                    <td key={player.id}>{controlMarkers[type] === player.id ? 'X' : ''}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {playAreaPlayer ? (
          <section className="player-overview-play-area" aria-label={`${listedPlayerName(playAreaPlayer)} play area`}>
            <div className="player-overview-play-area__bar">
              <span>{listedPlayerName(playAreaPlayer)} — Play area</span>
              <button
                type="button"
                className="player-overview-play-area__hide"
                onClick={() => setPlayAreaPlayerId(null)}
              >
                Hide
              </button>
            </div>
            <div className="player-overview-play-area__cards">
              <CardPileGrid
                cards={playAreaPlayer.playArea ?? []}
                emptyLabel="No cards in play area"
              />
            </div>
          </section>
        ) : null}

        </div>

        <div className="player-overview-footer">
          <button className="player-overview-close player-overview-close-bottom" onClick={onClose} aria-label="Close player overview">
            ×
          </button>
        </div>
      </div>
      {leaderImagePlayer && (
        <LeaderImageModal
          leader={leaderImagePlayer.leader}
          isOpen={true}
          onClose={() => setLeaderImagePlayer(null)}
        />
      )}
    </BoardScopedModal>
  )
}

export default PlayerOverviewModal
