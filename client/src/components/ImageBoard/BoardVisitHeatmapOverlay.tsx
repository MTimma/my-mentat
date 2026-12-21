import { useMemo } from 'react'
import type { GameState, Player } from '../../types/GameTypes'
import { markerAnchorsForExpansions } from '../../data/boardHotspots'
import { buildEndgameGameStatistics } from '../../utils/endgameAnalytics'
import { playerColorHex } from '../../utils/playerColors'
import AgentIcon from '../AgentIcon/AgentIcon'
import './BoardVisitHeatmapOverlay.css'

interface HeatEntry {
  player: Player
  count: number
}

interface HeatCluster {
  spaceId: number
  spaceName: string
  x: number
  y: number
  total: number
  entries: HeatEntry[]
}

/** Vertical offset (px) for the agent chips so they sit below the space icon. */
const ICON_Y_OFFSET = -35 // to AI - do not change this 

/** Board-visit heatmap drawn directly over the live image board. */
export function BoardVisitHeatmapOverlay({ gameState }: { gameState: GameState }) {
  const { clusters, maxTotal, maxPerPlayer } = useMemo(() => {
    const stats = buildEndgameGameStatistics(gameState.history, gameState)
    const anchors = markerAnchorsForExpansions(gameState.expansions)
    const anchorById = new Map(anchors.map(anchor => [anchor.spaceId, anchor]))
    const bySpace = new Map<number, HeatCluster>()
    const perPlayerMax = new Map<number, number>()

    for (const player of gameState.players) {
      perPlayerMax.set(player.id, 0)
    }

    for (const player of gameState.players) {
      for (const visit of stats[player.id]?.boardVisits ?? []) {
        const anchor = anchorById.get(visit.spaceId)
        if (!anchor) continue

        let cluster = bySpace.get(visit.spaceId)
        if (!cluster) {
          cluster = {
            spaceId: visit.spaceId,
            spaceName: visit.spaceName,
            x: anchor.x,
            y: anchor.y,
            total: 0,
            entries: [],
          }
          bySpace.set(visit.spaceId, cluster)
        }
        cluster.total += visit.count
        cluster.entries.push({ player, count: visit.count })
        perPlayerMax.set(
          player.id,
          Math.max(perPlayerMax.get(player.id) ?? 0, visit.count)
        )
      }
    }

    const nextClusters = [...bySpace.values()].sort((a, b) => b.total - a.total)
    return {
      clusters: nextClusters,
      maxTotal: nextClusters.reduce((max, cluster) => Math.max(max, cluster.total), 0),
      maxPerPlayer: perPlayerMax,
    }
  }, [gameState])

  if (clusters.length === 0) return null

  return (
    <div className="board-visit-heatmap" aria-hidden="true">
      {clusters.map(cluster => {
        const isTopTotal = cluster.total > 0 && cluster.total === maxTotal

        const clusterContent = (
          <div className="board-visit-heatmap__cluster">
            {cluster.entries.map(({ player, count }) => {
              const isTopPlayer = count > 0 && count === maxPerPlayer.get(player.id)
              const chip = (
                <span
                  key={player.id}
                  className="board-visit-heatmap__chip"
                  title={`${cluster.spaceName} — ${player.leader.name}: ${count} visit${
                    count === 1 ? '' : 's'
                  }`}
                >
                  <AgentIcon
                    playerId={player.id}
                    color={player.color}
                    className="board-visit-heatmap__agent"
                  />
                  <span className="board-visit-heatmap__count">×{count}</span>
                </span>
              )

              return isTopPlayer ? (
                <span
                  key={player.id}
                  className="board-visit-heatmap__ring board-visit-heatmap__ring--player"
                  style={{
                    borderColor: playerColorHex(player.color),
                    backgroundColor: playerColorHex(player.color),
                  }}
                >
                  {chip}
                </span>
              ) : (
                chip
              )
            })}
          </div>
        )

        return (
          <div
            key={cluster.spaceId}
            className="board-visit-heatmap__anchor"
            style={{
              left: `${cluster.x}%`,
              top: `calc(${cluster.y}% + ${ICON_Y_OFFSET}px)`,
            }}
          >
            {isTopTotal ? (
              <div
                className="board-visit-heatmap__ring"
                style={{ borderColor: '#ffffff', backgroundColor: '#ffffff' }}
              >
                {clusterContent}
              </div>
            ) : (
              clusterContent
            )}
          </div>
        )
      })}
    </div>
  )
}

export default BoardVisitHeatmapOverlay
