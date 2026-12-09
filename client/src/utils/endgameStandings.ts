import type { GameState, Player } from '../types/GameTypes'
import { getTotalVictoryPoints } from './influenceVictoryPoints'

export interface PlayerStanding {
  player: Player
  rank: number
  vp: number
  spice: number
  solari: number
  water: number
  troops: number
  isWinner: boolean
}

/** Final standings ordered by VP, then spice, solari, water, and garrison troops. */
export function buildEndgameStandings(gameState: GameState): PlayerStanding[] {
  const withVp = gameState.players.map(player => ({
    player,
    vp: getTotalVictoryPoints(player, gameState),
    spice: player.spice + (gameState.endgameTiebreakerSpice?.[player.id] ?? 0),
    solari: player.solari,
    water: player.water,
    troops: player.troops,
  }))
  withVp.sort((a, b) => {
    if (b.vp !== a.vp) return b.vp - a.vp
    if (b.spice !== a.spice) return b.spice - a.spice
    if (b.solari !== a.solari) return b.solari - a.solari
    if (b.water !== a.water) return b.water - a.water
    return b.troops - a.troops
  })

  const winners = new Set(gameState.endgameWinners ?? [])
  return withVp.map((entry, index) => ({
    ...entry,
    rank: index + 1,
    isWinner: winners.has(entry.player.id),
  }))
}
