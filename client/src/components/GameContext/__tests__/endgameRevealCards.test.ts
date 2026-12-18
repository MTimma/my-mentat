import { describe, expect, it } from 'vitest'
import { intrigueCards } from '../../../services/IntrigueDeckService'
import { GamePhase, type GameState, type Player } from '../../../types/GameTypes'
import { applyGameAction } from '../GameContext'
import { getBaseTestState, makePlayer } from './_helpers'

function endgameState(players: Player[], deck = [...intrigueCards]): GameState {
  return {
    ...getBaseTestState(undefined, { players: players.length }),
    phase: GamePhase.END_GAME,
    players,
    intrigueDeck: deck,
    endgameRevealedIntrigue: {},
    endgameApplyQueue: [],
    endgameWinners: null,
    endgameRevealDonePlayers: new Set(),
    endgameDonePlayers: new Set(),
    gains: [],
    history: [],
  }
}

describe('endgame per-card reveal', () => {
  it('reveals a single card for any player in any order', () => {
    const plot = intrigueCards.find(c => c.id === 7)!
    let s = endgameState(
      [makePlayer(0, { intrigueCount: 1 }), makePlayer(1, { intrigueCount: 1 })],
      [...intrigueCards.filter(c => c.id !== 7), plot]
    )

    s = applyGameAction(s, { type: 'REVEAL_ENDGAME_INTRIGUE_CARD', playerId: 1, cardId: 7 })

    expect(s.players[1].intrigueCount).toBe(0)
    expect(s.players[0].intrigueCount).toBe(1)
    expect(s.endgameRevealedIntrigue?.[1]?.map(c => c.id)).toEqual([7])
    expect(s.intrigueDeck.map(c => c.id)).not.toContain(7)
    expect(s.endgameWinners).toBeNull()
  })

  it('finalizes with unrevealed slots left empty', () => {
    const plot = intrigueCards.find(c => c.id === 7)!
    let s = endgameState(
      [
        makePlayer(0, { intrigueCount: 2, victoryPoints: 5 }),
        makePlayer(1, { intrigueCount: 1 }),
      ],
      [...intrigueCards.filter(c => c.id !== 7), plot]
    )

    s = applyGameAction(s, { type: 'REVEAL_ENDGAME_INTRIGUE_CARD', playerId: 0, cardId: 7 })
    expect(s.players[0].intrigueCount).toBe(1)

    s = applyGameAction(s, { type: 'FINALIZE_ENDGAME' })

    expect(s.endgameWinners).toEqual([0])
    // Endgame resolution row first, then the auto-calculated final standings turn.
    expect(s.history[s.history.length - 2].historyEntryKind).toBe('endgame')
    expect(s.history[s.history.length - 1].historyEntryKind).toBe('final-standings')
  })

  it('resolves once every leader confirms their reveal', () => {
    const plot = intrigueCards.find(c => c.id === 7)!
    let s = endgameState(
      [
        makePlayer(0, { intrigueCount: 1, victoryPoints: 5 }),
        makePlayer(1, { intrigueCount: 0 }),
      ],
      [...intrigueCards.filter(c => c.id !== 7), plot]
    )

    s = applyGameAction(s, { type: 'REVEAL_ENDGAME_INTRIGUE_CARD', playerId: 0, cardId: 7 })
    expect(s.endgameWinners).toBeNull()

    s = applyGameAction(s, { type: 'CONFIRM_ENDGAME_REVEAL', playerId: 0 })
    expect(s.endgameWinners).toBeNull()

    s = applyGameAction(s, { type: 'CONFIRM_ENDGAME_REVEAL', playerId: 1 })
    expect(s.endgameWinners).toEqual([0])
  })

  it('applies endgame effects immediately (Tiebreaker spice)', () => {
    const tiebreaker = intrigueCards.find(c => c.id === 27)!
    let s = endgameState(
      [makePlayer(0, { intrigueCount: 1 }), makePlayer(1, { intrigueCount: 0 })],
      [...intrigueCards.filter(c => c.id !== 27), tiebreaker]
    )

    s = applyGameAction(s, { type: 'REVEAL_ENDGAME_INTRIGUE_CARD', playerId: 0, cardId: 27 })

    expect(s.endgameTiebreakerSpice[0]).toBe(10)
  })

  it('keeps intrigueCount decremented after applying an endgame effect', () => {
    const corner = intrigueCards.find(c => c.id === 9)!
    let s = endgameState(
      [makePlayer(0, { intrigueCount: 1 }), makePlayer(1, { intrigueCount: 0 })],
      [...intrigueCards.filter(c => c.id !== 9), corner]
    )

    s = applyGameAction(s, { type: 'REVEAL_ENDGAME_INTRIGUE_CARD', playerId: 0, cardId: 9 })

    expect(s.players[0].intrigueCount).toBe(0)
    expect(s.endgameRevealedIntrigue?.[0]?.map(c => c.id)).toEqual([9])
  })
})
