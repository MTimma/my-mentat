import { describe, expect, it } from 'vitest'
import { getBaseTestState, stubDeckCard } from '../../components/GameContext/__tests__/_helpers'
import { returnTrashedReserveCards } from '../reserveCards'

describe('returnTrashedReserveCards', () => {
  it('does not mutate the input state and is stable across Strict Mode double-runs', () => {
    const foldspace = stubDeckCard(404, { name: 'Foldspace' })
    const base = getBaseTestState()
    const state = {
      ...base,
      players: base.players.map(p => (p.id === 0 ? { ...p, trash: [foldspace] } : p)),
    }
    const initialDeck = state.foldspaceDeck.map(c => c.id)

    // React Strict Mode runs the reducer twice on the same `prev`. An in-place
    // push would append the card twice in the live game but once in replay.
    const first = returnTrashedReserveCards(state)
    const second = returnTrashedReserveCards(state)

    expect(state.foldspaceDeck.map(c => c.id)).toEqual(initialDeck)
    // Returned cards go to the front so the next draw (from the end) is unaffected.
    expect(first.foldspaceDeck.map(c => c.id)).toEqual([404, ...initialDeck])
    expect(second.foldspaceDeck.map(c => c.id)).toEqual([404, ...initialDeck])
    expect(first.players[0].trash).toEqual([])
  })
})
