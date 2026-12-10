import { Card, GameState } from '../types/GameTypes'

type ReservePool = 'foldspace' | 'arrakisLiaison' | 'spiceMustFlow'

const RESERVE_CARD_MARKERS: Array<{
  pool: ReservePool
  name: string
  image: string
}> = [
  { pool: 'foldspace', name: 'Foldspace', image: 'imperium_row/foldspace.avif' },
  { pool: 'arrakisLiaison', name: 'Arrakis Liaison', image: 'imperium_row/arrakis_liaison.avif' },
  { pool: 'spiceMustFlow', name: 'Spice Must Flow', image: 'imperium_row/spice_must_flow.avif' },
]

/** Which reserve deck a card belongs to (name/image match), or null for normal cards. */
export function reservePoolForCard(c: Card): ReservePool | null {
  for (const marker of RESERVE_CARD_MARKERS) {
    if (c.name === marker.name || c.image === marker.image) return marker.pool
  }
  return null
}

/**
 * Reserve cards (Foldspace, Arrakis Liaison, The Spice Must Flow) never stay in a
 * player's trash: trashing one returns it to its reserve deck. Runs after every
 * reducer action so all trash paths (trashThisCard, pick-a-card trash, paid costs,
 * CULL, etc.) share the rule.
 */
export function returnTrashedReserveCards(state: GameState): GameState {
  let foldspaceDeck = state.foldspaceDeck
  let arrakisLiaisonDeck = state.arrakisLiaisonDeck
  let spiceMustFlowDeck = state.spiceMustFlowDeck
  let changed = false

  const players = state.players.map(player => {
    const returning: Record<ReservePool, Card[]> = {
      foldspace: [],
      arrakisLiaison: [],
      spiceMustFlow: [],
    }
    const kept: Card[] = []
    for (const card of player.trash) {
      const pool = reservePoolForCard(card)
      if (pool) returning[pool].push(card)
      else kept.push(card)
    }
    if (
      returning.foldspace.length === 0 &&
      returning.arrakisLiaison.length === 0 &&
      returning.spiceMustFlow.length === 0
    ) {
      return player
    }
    changed = true
    foldspaceDeck = [...foldspaceDeck, ...returning.foldspace]
    arrakisLiaisonDeck = [...arrakisLiaisonDeck, ...returning.arrakisLiaison]
    spiceMustFlowDeck = [...spiceMustFlowDeck, ...returning.spiceMustFlow]
    return { ...player, trash: kept }
  })

  if (!changed) return state
  return { ...state, players, foldspaceDeck, arrakisLiaisonDeck, spiceMustFlowDeck }
}
