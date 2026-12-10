import { describe, expect, it } from 'vitest'
import { applyGameAction } from '../GameContext'
import { getBaseTestState, stubDeckCard } from './_helpers'
import { BOARD_SPACES } from '../../../data/boardSpaces'
import { ARRAKIS_LIAISON_DECK, FOLDSPACE_DECK, SPICE_MUST_FLOW_DECK } from '../../../data/cards'

const ARRAKEEN_ID = BOARD_SPACES.find(s => s.name === 'Arrakeen')!.id

function foldspaceCard() {
  return structuredClone(FOLDSPACE_DECK[0])
}

/** Player hand contains the Foldspace card; the reserve deck no longer does. */
function stateWithFoldspaceInHand() {
  const foldspace = foldspaceCard()
  const s = getBaseTestState({
    deck: [foldspace, stubDeckCard(101), stubDeckCard(102)],
    handCount: 3,
    trash: [],
  })
  return {
    foldspace,
    s: { ...s, foldspaceDeck: FOLDSPACE_DECK.filter(c => c.id !== foldspace.id) },
  }
}

describe('Reserve cards return to their reserve deck when trashed', () => {
  it('TRASH_CARD moves a Foldspace card to the Foldspace deck instead of trash', () => {
    const { foldspace, s } = stateWithFoldspaceInHand()
    const after = applyGameAction(s, { type: 'TRASH_CARD', playerId: 0, cardId: foldspace.id })

    const p = after.players[0]
    expect(p.trash).toEqual([])
    expect(p.deck.map(c => c.id)).not.toContain(foldspace.id)
    expect(after.foldspaceDeck.map(c => c.id)).toContain(foldspace.id)
  })

  it('TRASH_CARD moves an Arrakis Liaison card to the Arrakis Liaison deck instead of trash', () => {
    const liaison = structuredClone(ARRAKIS_LIAISON_DECK[0])
    const s = getBaseTestState({ deck: [liaison], handCount: 1, trash: [] })
    const after = applyGameAction(s, { type: 'TRASH_CARD', playerId: 0, cardId: liaison.id })

    const p = after.players[0]
    expect(p.trash).toEqual([])
    expect(p.deck.map(c => c.id)).not.toContain(liaison.id)
    expect(after.arrakisLiaisonDeck.map(c => c.id)).toContain(liaison.id)
  })

  it('TRASH_CARD moves a Spice Must Flow card to the Spice Must Flow deck instead of trash', () => {
    const smf = structuredClone(SPICE_MUST_FLOW_DECK[0])
    const s = getBaseTestState({ deck: [smf], handCount: 1, trash: [] })
    const after = applyGameAction(s, { type: 'TRASH_CARD', playerId: 0, cardId: smf.id })

    const p = after.players[0]
    expect(p.trash).toEqual([])
    expect(p.deck.map(c => c.id)).not.toContain(smf.id)
    expect(after.spiceMustFlowDeck.map(c => c.id)).toContain(smf.id)
  })

  it('TRASH_CARD still sends non-reserve cards to trash', () => {
    const other = stubDeckCard(101)
    const s = getBaseTestState({ deck: [other], handCount: 1, trash: [] })
    const after = applyGameAction(s, { type: 'TRASH_CARD', playerId: 0, cardId: other.id })

    expect(after.players[0].trash.map(c => c.id)).toEqual([other.id])
  })

  it('playing Foldspace and claiming its trash reward returns it to the reserve', () => {
    const { foldspace, s } = stateWithFoldspaceInHand()
    let next = applyGameAction(s, { type: 'PLAY_CARD', playerId: 0, cardId: foldspace.id })
    next = applyGameAction(next, { type: 'PLACE_AGENT', playerId: 0, spaceId: ARRAKEEN_ID })

    const trashReward = next.pendingRewards.find(r => r.isTrash && r.reward.trashThisCard)
    expect(trashReward).toBeDefined()

    next = applyGameAction(next, { type: 'CLAIM_REWARD', playerId: 0, rewardId: trashReward!.id })

    expect(next.players[0].trash).toEqual([])
    expect(next.foldspaceDeck.map(c => c.id)).toContain(foldspace.id)
  })
})
