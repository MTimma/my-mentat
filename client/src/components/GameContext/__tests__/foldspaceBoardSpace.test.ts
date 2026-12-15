import { describe, expect, it } from 'vitest'
import { FOLDSPACE_BOARD_SPACE_ID } from '../../../data/boardSpaces'
import { AgentIcon, TurnType } from '../../../types/GameTypes'
import { applyGameAction } from '../GameContext'
import { getBaseTestState, stubDeckCard, withCardOnTop } from './_helpers'

function stateWithAgentOnFoldspace() {
  const card = stubDeckCard(7001, { agentIcons: [AgentIcon.SPACING_GUILD] })
  let s = getBaseTestState()
  s = withCardOnTop(s, 0, card)
  s = { ...s, currTurn: { playerId: 0, type: TurnType.ACTION } }
  s = applyGameAction(s, { type: 'PLAY_CARD', playerId: 0, cardId: card.id })
  return s
}

describe('Foldspace board space', () => {
  it('pops one Foldspace card per placement', () => {
    const before = stateWithAgentOnFoldspace()
    const initialDeck = before.foldspaceDeck.map(c => c.id)

    const after = applyGameAction(before, {
      type: 'PLACE_AGENT',
      playerId: 0,
      spaceId: FOLDSPACE_BOARD_SPACE_ID,
    })

    expect(after.foldspaceDeck).toHaveLength(initialDeck.length - 1)
    expect(after.players[0].discardPile.map(c => c.id)).toContain(initialDeck[initialDeck.length - 1])
  })

  it('does not mutate the previous state when the reducer runs twice on the same input (Strict Mode)', () => {
    const before = stateWithAgentOnFoldspace()
    const initialDeck = before.foldspaceDeck.map(c => c.id)

    // React Strict Mode invokes the reducer twice with the same `prev`. A direct
    // `.pop()` on the shared array would pop two cards and lose the first one.
    const first = applyGameAction(before, {
      type: 'PLACE_AGENT',
      playerId: 0,
      spaceId: FOLDSPACE_BOARD_SPACE_ID,
    })
    const second = applyGameAction(before, {
      type: 'PLACE_AGENT',
      playerId: 0,
      spaceId: FOLDSPACE_BOARD_SPACE_ID,
    })

    expect(before.foldspaceDeck.map(c => c.id)).toEqual(initialDeck)
    expect(first.foldspaceDeck.map(c => c.id)).toEqual(initialDeck.slice(0, -1))
    expect(second.foldspaceDeck.map(c => c.id)).toEqual(initialDeck.slice(0, -1))
  })
})
