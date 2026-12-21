import type { GameState, Player } from '../../types/GameTypes'
import { getLeaderIconPath, getLeaderImage } from '../../data/leaders'
import { buildEndgameStandings } from '../../utils/endgameStandings'
import { playerColorHex } from '../../utils/playerColors'
import { withImageZoomHint } from '../AltImagePreview/imageZoomHint'
import './EndgameOverlay.css'

export { buildEndgameStandings }
export type { PlayerStanding } from '../../utils/endgameStandings'

export function EndgameLeaderAvatar({
  player,
  variant = 'icon',
  className = '',
}: {
  player: Player
  variant?: 'icon' | 'portrait'
  className?: string
}) {
  const portrait = getLeaderImage(player.leader.name)
  const icon = getLeaderIconPath(player.leader.name)
  const previewSrc = portrait ?? icon

  if (variant === 'portrait' && portrait) {
    return (
      <img
        src={portrait}
        alt={player.leader.name}
        className={`endgame-leader-portrait ${className}`.trim()}
        draggable={false}
        title={withImageZoomHint(player.leader.name)}
        data-preview-src={previewSrc}
      />
    )
  }

  if (icon) {
    return (
      <img
        src={icon}
        alt=""
        className={`endgame-leader-icon ${className}`.trim()}
        draggable={false}
        title={withImageZoomHint(player.leader.name)}
        data-preview-src={previewSrc}
        style={{ borderColor: playerColorHex(player.color) }}
      />
    )
  }

  return (
    <span className={`endgame-leader-fallback ${className}`.trim()} aria-hidden="true">
      {player.leader.name.charAt(0)}
    </span>
  )
}

/** Final standings shown in the turn-history endgame box. */
export function EndgameStandings({ gameState }: { gameState: GameState }) {
  const standings = buildEndgameStandings(gameState)
  const showIntrigue = !gameState.endgameWinners

  return (
    <div className="endgame-standings" aria-label="Final standings">
      {standings.map(({ player, rank, vp, spice, solari, water, troops, isWinner }) => {
        const revealed = gameState.endgameRevealedIntrigue?.[player.id] ?? []
        const totalSlots = player.intrigueCount + revealed.length
        return (
          <div
            key={player.id}
            className={['endgame-standing', isWinner ? 'endgame-standing--winner' : '']
              .filter(Boolean)
              .join(' ')}
          >
            <div className="endgame-standing-main">
              <span className="endgame-standing-rank">{rank}.</span>
              <EndgameLeaderAvatar player={player} variant="portrait" />
              <span className="endgame-standing-name">{player.leader.name}</span>
              <span className="endgame-standing-vp" title="Victory points">
                <img src="/icon/vp.png" alt="" className="endgame-resource-icon" aria-hidden="true" />
                {vp}
              </span>
              <div className="endgame-standing-resources" aria-label="Tiebreaker resources">
                <span title="Spice (incl. tiebreaker bonus)">
                  <img src="/icon/spice.png" alt="" className="endgame-resource-icon" aria-hidden="true" />
                  {spice}
                </span>
                <span title="Solari">
                  <img src="/icon/solari.png" alt="" className="endgame-resource-icon" aria-hidden="true" />
                  {solari}
                </span>
                <span title="Water">
                  <img src="/icon/water.png" alt="" className="endgame-resource-icon" aria-hidden="true" />
                  {water}
                </span>
                <span title="Garrison troops">
                  <img src="/icon/troop.png" alt="" className="endgame-resource-icon" aria-hidden="true" />
                  {troops}
                </span>
                {showIntrigue ? (
                  <span title="Intrigue cards">
                    <img src="/icon/intrigue.png" alt="" className="endgame-resource-icon" aria-hidden="true" />
                    {totalSlots}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default EndgameStandings
