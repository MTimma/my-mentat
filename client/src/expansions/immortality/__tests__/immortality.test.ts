import { describe, expect, it } from 'vitest'
import { ChoiceType, GamePhase, NO_EXPANSIONS, AgentIcon, TurnType, type Card, type FixedOptionsChoice, type GameState, type Player, type Reward } from '../../../types/GameTypes'
import { getBaseTestState, stubDeckCard } from '../../../components/GameContext/__tests__/_helpers'
import { applyGameAction } from '../../../components/GameContext/GameContext'
import { playRequirementSatisfied } from '../../../components/GameContext/requirements'
import {
  advanceResearch,
  advanceTleilaxuTrack,
  applySpecimenReward,
  playerGeneLevel,
  resolveResearchBranch,
  setResearchNode,
  setTleilaxuStep,
  spendSpecimens,
} from '../reducer'
import { RESEARCH_NODES, RESEARCH_START_NODE_ID } from '../researchTrack'
import { resolveGamePack } from '../../../gamePacks/resolveGamePack'
import {
  OFFICIAL_BASE_IMMORTALITY_PACK,
  OFFICIAL_BASE_RISE_OF_IX_IMMORTALITY_PACK,
} from '../../../gamePacks/constants'
import { buildStartingDeck } from '../../../services/starterDeckSetup'
import { createCatalogRuntime } from '../../../catalog/runtime'
import { boardSpaceById } from '../../../data/boardSpaceAvailability'
import { computeGraftAgentIcons, canConfirmGraftHandSelection, graftHandSelectionPreviewSlots, shouldPickGraftPartnerSlot } from '../graft'
import { canPlaceAgentOnBoard } from '../../../utils/kwisatzHaderach'
import { IMMORTALITY_INTRIGUE_CARDS } from '../../../data/intrigueCardsImmortality'

const IMMORTALITY_EXPANSIONS = { ...NO_EXPANSIONS, immortality: true }

/** Minimal reward applier for track-bonus tests (no recursion into track advances). */
function applyPrimitiveReward(state: GameState, reward: Reward, playerId: number): GameState {
  return {
    ...state,
    players: state.players.map(p => {
      if (p.id !== playerId) return p
      const np = { ...p }
      if (reward.spice) np.spice += reward.spice
      if (reward.solari) np.solari += reward.solari
      if (reward.water) np.water += reward.water
      if (reward.troops) np.troops += reward.troops
      if (reward.victoryPoints) np.victoryPoints += reward.victoryPoints
      if (reward.persuasion) np.persuasion += reward.persuasion
      if (reward.drawCards) np.handCount += reward.drawCards
      if (reward.intrigueCards) np.intrigueCount += reward.intrigueCards
      if (reward.specimen) np.specimens = (np.specimens ?? 0) + reward.specimen
      return np
    }),
  }
}

/** Reward applier that recurses into track advances — mirrors `applyChoiceReward`. */
function applyNestedTrackReward(state: GameState, reward: Reward, playerId: number): GameState {
  let next = applyPrimitiveReward(state, reward, playerId)
  if (reward.tleilaxu) next = advanceTleilaxuTrack(next, playerId, reward.tleilaxu, applyNestedTrackReward)
  if (reward.research) next = advanceResearch(next, playerId, reward.research, applyNestedTrackReward)
  return next
}

function immortalityState(overrides?: Partial<GameState>): GameState {
  const base = getBaseTestState({ specimens: 0, tleilaxuStep: 0, researchNodeId: RESEARCH_START_NODE_ID })
  return {
    ...base,
    expansions: IMMORTALITY_EXPANSIONS,
    phase: GamePhase.PLAYER_TURNS,
    tleilaxuTrackBonusSpice: 2,
    tleilaxuTrackBonusClaimed: false,
    pendingResearchAdvance: null,
    ...overrides,
  }
}

/** Immortality state with player 0's research token parked on `nodeId`. */
function atResearchNode(nodeId: string): GameState {
  const base = immortalityState()
  return {
    ...base,
    players: base.players.map(p => (p.id === 0 ? { ...p, researchNodeId: nodeId } : p)),
  }
}

describe('Immortality — specimens', () => {
  it('adds and spends specimens (clamped at 0)', () => {
    let state = immortalityState()
    state = applySpecimenReward(state, 0, 3)
    expect(state.players[0].specimens).toBe(3)
    state = spendSpecimens(state, 0, 2)
    expect(state.players[0].specimens).toBe(1)
    state = spendSpecimens(state, 0, 5)
    expect(state.players[0].specimens).toBe(0)
  })
})

describe('Immortality — Tleilaxu track', () => {
  it('advances steps and grants the entered space bonus', () => {
    let state = immortalityState()
    state = advanceTleilaxuTrack(state, 0, 1, applyPrimitiveReward)
    expect(state.players[0].tleilaxuStep).toBe(1)
    expect(state.players[0].spice).toBe(10) // first space has no bonus
  })

  it('claims the 2-spice first-player bonus when first reaching the spice-bonus space', () => {
    let state = immortalityState()
    state = advanceTleilaxuTrack(state, 0, 4, applyPrimitiveReward)
    expect(state.players[0].tleilaxuStep).toBe(4)
    expect(state.players[0].victoryPoints).toBe(1) // step-4 VP
    expect(state.players[0].spice).toBe(12) // 10 base + 2 first-player spice
    expect(state.tleilaxuTrackBonusClaimed).toBe(true)
    expect(state.tleilaxuTrackBonusSpice).toBe(0)
  })

  it('does not award the setup spice on the second VP space (step 7)', () => {
    let state = immortalityState()
    state = setTleilaxuStep(state, 0, 6) // jump past step 4 without claiming
    const before = state.players[0].spice
    state = advanceTleilaxuTrack(state, 0, 1, applyPrimitiveReward)
    expect(state.players[0].tleilaxuStep).toBe(7)
    expect(state.players[0].victoryPoints).toBe(1) // step-7 VP
    expect(state.tleilaxuTrackBonusClaimed).toBe(false)
    expect(state.players[0].spice).toBe(before)
  })

  it('does not grant the setup spice twice', () => {
    let state = immortalityState({ tleilaxuTrackBonusClaimed: true, tleilaxuTrackBonusSpice: 0 })
    const before = state.players[0].spice
    state = advanceTleilaxuTrack(state, 0, 4, applyPrimitiveReward)
    // later spaces still pay; the first space does not, and the setup spice is not paid again
    expect(state.tleilaxuTrackBonusSpice).toBe(0)
    expect(state.players[0].spice).toBe(before)
  })
})

describe('Immortality — research track', () => {
  it('moves through a single branch and applies the node bonus', () => {
    let state = immortalityState()
    state = advanceResearch(state, 0, 1, applyPrimitiveReward)
    expect(state.players[0].researchNodeId).toBe('r1')
    expect(state.players[0].specimens).toBe(1) // first research space: 1 specimen
    expect(state.pendingResearchAdvance).toBeNull()
  })

  it('defers a branch choice and resolves it', () => {
    let state = { ...immortalityState(), canEndTurn: true }
    state = advanceResearch(state, 0, 2, applyPrimitiveReward)
    // r0 -> r1 (single), then r1 forks (r2a/r2b) -> pending with 1 remaining
    expect(state.players[0].researchNodeId).toBe('r1')
    expect(state.pendingResearchAdvance).toMatchObject({ playerId: 0, remaining: 1 })
    // A pending branch choice blocks ending the turn.
    expect(state.canEndTurn).toBe(false)

    state = resolveResearchBranch(state, 0, 'r2a', applyPrimitiveReward)
    expect(state.players[0].researchNodeId).toBe('r2a')
    expect(state.pendingResearchAdvance).toBeNull()
  })

  it('unlocks End Turn once the branch choice is resolved', () => {
    let state = atResearchNode('r1')
    state = {
      ...state,
      currTurn: { playerId: 0, type: TurnType.ACTION, agentSpaceId: 7 },
      pendingResearchAdvance: { playerId: 0, remaining: 1 },
      canEndTurn: false,
    }

    state = resolveResearchBranch(state, 0, 'r2a', applyPrimitiveReward)

    expect(state.pendingResearchAdvance).toBeNull()
    expect(state.canEndTurn).toBe(true)
  })

  it('reports gene level reached', () => {
    expect(playerGeneLevel({ researchNodeId: 'r4a' } as never)).toBe(1)
    expect(playerGeneLevel({ researchNodeId: 'r8a' } as never)).toBe(2)
    expect(playerGeneLevel({ researchNodeId: RESEARCH_START_NODE_ID } as never)).toBe(0)
  })

  it('draws a card once the track is complete (gene unlock 2)', () => {
    let state = immortalityState()
    state = { ...state, players: state.players.map(p => (p.id === 0 ? { ...p, researchNodeId: 'r8a' } : p)) }
    const before = state.players[0].handCount
    state = advanceResearch(state, 0, 1, applyPrimitiveReward)
    expect(state.players[0].researchNodeId).toBe('r8a') // stays at end
    expect(state.players[0].handCount).toBe(before + 1)
  })

  it('offers a costed node bonus as an optional effect instead of granting it', () => {
    const base = immortalityState()
    let state: GameState = {
      ...base,
      currTurn: { playerId: 0, type: TurnType.ACTION },
      players: base.players.map(p =>
        p.id === 0 ? { ...p, researchNodeId: 'r6b' } : p
      ),
    }
    const handBefore = state.players[0].handCount
    const intrigueBefore = state.players[0].intrigueCount

    // r6b forks to r7b/r7c; choose the costed r7b node.
    state = advanceResearch(state, 0, 1, applyPrimitiveReward)
    expect(state.pendingResearchAdvance).toMatchObject({ playerId: 0, remaining: 1 })
    state = resolveResearchBranch(state, 0, 'r7b', applyPrimitiveReward)

    expect(state.players[0].researchNodeId).toBe('r7b')
    // The bonus is not granted up front; it is offered as an optional purchase.
    expect(state.players[0].handCount).toBe(handBefore)
    expect(state.players[0].intrigueCount).toBe(intrigueBefore)
    expect(state.currTurn?.optionalEffects).toHaveLength(1)
    expect(state.currTurn?.optionalEffects?.[0]).toMatchObject({
      cost: { intrigue: 1 },
      reward: { drawCards: 1, intrigueCards: 1 },
    })
  })

  it('draws instead of moving on any gene level 2 node, even if it still lists a next node', () => {
    RESEARCH_NODES.rEnd = { id: 'rEnd', next: ['r6'], geneLevel: 2 }
    try {
      let state = immortalityState()
      state = { ...state, players: state.players.map(p => (p.id === 0 ? { ...p, researchNodeId: 'rEnd' } : p)) }
      const before = state.players[0].handCount
      state = advanceResearch(state, 0, 1, applyPrimitiveReward)
      expect(state.players[0].researchNodeId).toBe('rEnd')
      expect(state.players[0].handCount).toBe(before + 1)
    } finally {
      delete RESEARCH_NODES.rEnd
    }
  })

  it('SET_RESEARCH_NODE sets position without applying bonuses', () => {
    let state = immortalityState()
    state = setResearchNode(state, 0, 'r5b')
    expect(state.players[0].researchNodeId).toBe('r5b')
    expect(state.players[0].water).toBe(3)
  })

  it('SET_TLEILAXU_STEP sets step without applying bonuses', () => {
    let state = immortalityState()
    const spiceBefore = state.players[0].spice
    state = setTleilaxuStep(state, 0, 7)
    expect(state.players[0].tleilaxuStep).toBe(7)
    expect(state.players[0].spice).toBe(spiceBefore)
  })

  it('SET_RESEARCH_NODE rejects unknown nodes', () => {
    const state = immortalityState()
    const next = setResearchNode(state, 0, 'r99')
    expect(next.players[0].researchNodeId).toBe(RESEARCH_START_NODE_ID)
  })

  it('keeps the branch choice when the chosen node grants another Research', () => {
    let state = atResearchNode('r2a')
    state = advanceResearch(state, 0, 1, applyNestedTrackReward)
    // r2a forks to r3a/r3b.
    expect(state.pendingResearchAdvance).toMatchObject({ playerId: 0, remaining: 1 })

    state = resolveResearchBranch(state, 0, 'r3a', applyNestedTrackReward)
    expect(state.players[0].researchNodeId).toBe('r3a')
    // r3a's bonus is +1 Research, so the token must stop at the r4a/r4b fork
    // instead of the choice being swallowed.
    expect(state.pendingResearchAdvance).toMatchObject({ playerId: 0, remaining: 1 })

    state = resolveResearchBranch(state, 0, 'r4a', applyNestedTrackReward)
    expect(state.players[0].researchNodeId).toBe('r4a')
    expect(state.pendingResearchAdvance).toBeNull()
  })

  it('chains a node bonus through a single-branch node', () => {
    let state = atResearchNode('r3c')
    state = advanceResearch(state, 0, 1, applyNestedTrackReward)
    expect(state.pendingResearchAdvance).toMatchObject({ playerId: 0, remaining: 1 }) // r4b/r4c

    // r4c's bonus is +1 Research and it only leads to r5c.
    state = resolveResearchBranch(state, 0, 'r4c', applyNestedTrackReward)
    expect(state.players[0].researchNodeId).toBe('r5c')
    expect(state.pendingResearchAdvance).toBeNull()
  })

  it('accumulates advances when several research rewards arrive on a fork', () => {
    let state = atResearchNode('r2a')
    state = advanceResearch(state, 0, 1, applyNestedTrackReward)
    state = advanceResearch(state, 0, 1, applyNestedTrackReward)
    expect(state.pendingResearchAdvance).toMatchObject({ playerId: 0, remaining: 2 })
  })
})

describe('Immortality — reducer actions', () => {
  function tleilaxuCard(id: number, name: string, cost: number): Card {
    return { id, name, image: '', agentIcons: [], cost, immortality: true, tleilaxu: true }
  }

  function revealTurn(playerId = 0): GameState['currTurn'] {
    return { playerId, type: TurnType.REVEAL, persuasionCount: 0 }
  }

  it('ACQUIRE_TLEILAXU spends specimens, discards the card, and opens a refill slot', () => {
    const row = [tleilaxuCard(3001, 'Contaminator', 1), tleilaxuCard(3002, 'From the Tanks', 2)]
    let state = immortalityState({
      tleilaxuRow: row,
      tleilaxuRowDeck: [tleilaxuCard(3003, 'Ghola', 3)],
      currTurn: revealTurn(),
    })
    state = { ...state, players: state.players.map(p => (p.id === 0 ? { ...p, specimens: 3 } : p)) }

    state = applyGameAction(state, { type: 'ACQUIRE_TLEILAXU', playerId: 0, cardId: 3002 })
    expect(state.players[0].specimens).toBe(1) // 3 - cost 2
    expect(state.players[0].discardPile.some(c => c.id === 3002)).toBe(true)
    expect(state.tleilaxuRow?.some(c => c.id === 3002)).toBe(false)
    expect(state.pendingTleilaxuRowReplacement).toEqual({ cardIndex: 1 })
  })

  it('ACQUIRE_TLEILAXU keeps Reclaimed Forces in the row (permanent reserve)', () => {
    const row = [tleilaxuCard(3001, 'Reclaimed Forces', 3)]
    let state = immortalityState({ tleilaxuRow: row, tleilaxuRowDeck: [], currTurn: revealTurn() })
    state = {
      ...state,
      players: state.players.map(p =>
        p.id === 0 ? { ...p, specimens: 3, researchNodeId: 'r7a' } : p
      ),
    }

    state = applyGameAction(state, {
      type: 'ACQUIRE_TLEILAXU',
      playerId: 0,
      cardId: 3001,
      acquireToTop: true,
    })
    expect(state.players[0].discardPile.some(c => c.name === 'Reclaimed Forces')).toBe(false)
    expect(state.players[0].deck.some(c => c.name === 'Reclaimed Forces')).toBe(false)
    expect(state.tleilaxuRow?.some(c => c.id === 3001)).toBe(true) // never leaves the row
    expect(state.pendingTleilaxuRowReplacement ?? null).toBeNull()
  })

  it('before the first genetic marker, a Tleilaxu card goes to the discard pile', () => {
    const row = [tleilaxuCard(3002, 'From the Tanks', 2)]
    let state = immortalityState({ tleilaxuRow: row, currTurn: revealTurn() })
    state = {
      ...state,
      players: state.players.map(p =>
        p.id === 0 ? { ...p, specimens: 3, researchNodeId: 'r2b' } : p
      ),
    }
    state = applyGameAction(state, {
      type: 'ACQUIRE_TLEILAXU',
      playerId: 0,
      cardId: 3002,
      acquireToTop: true,
    })
    expect(state.players[0].discardPile.map(c => c.id)).toEqual([3002])
    expect(state.players[0].deck.some(c => c.id === 3002)).toBe(false)
  })

  it('on r3 or later, the player can put the acquired Tleilaxu card on top of the draw pile', () => {
    const row = [tleilaxuCard(3002, 'From the Tanks', 2)]
    let state = immortalityState({ tleilaxuRow: row, currTurn: revealTurn() })
    const hand = tleilaxuCard(1, 'Hand', 0)
    const draw = tleilaxuCard(2, 'Draw', 0)
    state = {
      ...state,
      players: state.players.map(p =>
        p.id === 0
          ? { ...p, specimens: 3, researchNodeId: 'r5a', handCount: 1, deck: [hand, draw] }
          : p
      ),
    }
    state = applyGameAction(state, {
      type: 'ACQUIRE_TLEILAXU',
      playerId: 0,
      cardId: 3002,
      acquireToTop: true,
    })
    expect(state.players[0].deck.map(c => c.id)).toEqual([1, 3002, 2])
    expect(state.players[0].discardPile).toEqual([])
    expect(state.players[0].handCount).toBe(1)
  })

  it('ACQUIRE_TLEILAXU is rejected when specimens are insufficient', () => {
    const row = [tleilaxuCard(3002, 'From the Tanks', 2)]
    let state = immortalityState({ tleilaxuRow: row, currTurn: revealTurn() })
    state = { ...state, players: state.players.map(p => (p.id === 0 ? { ...p, specimens: 1 } : p)) }
    const next = applyGameAction(state, { type: 'ACQUIRE_TLEILAXU', playerId: 0, cardId: 3002 })
    expect(next.players[0].specimens).toBe(1)
    expect(next.tleilaxuRow?.length).toBe(1)
  })

  it('ACQUIRE_TLEILAXU is rejected outside the Reveal turn', () => {
    const row = [tleilaxuCard(3002, 'From the Tanks', 2)]
    let state = immortalityState({
      tleilaxuRow: row,
      currTurn: { playerId: 0, type: TurnType.ACTION, cardId: 1, agentSpaceId: 0, agentIcon: AgentIcon.CITY },
    })
    state = { ...state, players: state.players.map(p => (p.id === 0 ? { ...p, specimens: 3 } : p)) }
    const next = applyGameAction(state, { type: 'ACQUIRE_TLEILAXU', playerId: 0, cardId: 3002 })
    expect(next).toBe(state)
  })

  it('ACQUIRE_TLEILAXU is rejected when it is not the active player\'s turn', () => {
    const row = [tleilaxuCard(3002, 'From the Tanks', 2)]
    let state = immortalityState({ tleilaxuRow: row, currTurn: revealTurn(1) })
    state = { ...state, players: state.players.map(p => (p.id === 0 ? { ...p, specimens: 3 } : p)) }
    const next = applyGameAction(state, { type: 'ACQUIRE_TLEILAXU', playerId: 0, cardId: 3002 })
    expect(next).toBe(state)
  })

  it('SET_TLEILAXU_ROW picks the purchasable row from the pool', () => {
    const a = tleilaxuCard(3001, 'Contaminator', 1)
    const b = tleilaxuCard(3002, 'From the Tanks', 2)
    const c = tleilaxuCard(3003, 'Ghola', 3)
    let state = immortalityState({
      tleilaxuRow: [a],
      tleilaxuRowDeck: [b, c],
      pendingTleilaxuRowReplacement: { cardIndex: 0 },
    })
    state = applyGameAction(state, { type: 'SET_TLEILAXU_ROW', cardIds: [3002, 3003] })
    expect(state.tleilaxuRow?.map(card => card.id)).toEqual([3002, 3003])
    expect(state.tleilaxuRowDeck?.map(card => card.id)).toEqual([3001])
    expect(state.pendingTleilaxuRowReplacement ?? null).toBeNull()
  })

  it('USE_FAMILY_ATOMICS moves the current row onto the discard pile and leaves the deck', () => {
    const row = [2001, 2002, 2003, 2004, 2005].map(
      id => ({ id, name: `Row ${id}`, image: '', agentIcons: [] }) as Card
    )
    const deckCard = { id: 2006, name: 'Deck Card', image: '', agentIcons: [] } as Card
    let state = immortalityState({ imperiumRow: row, imperiumRowDeck: [deckCard] })

    state = applyGameAction(state, { type: 'USE_FAMILY_ATOMICS', playerId: 0 })
    expect(state.players[0].familyAtomicsUsed).toBe(true)
    expect(state.imperiumRow).toHaveLength(0)
    expect(state.imperiumRowDeck.map(card => card.id)).toEqual([2006])
    expect(state.imperiumRowDiscard?.map(card => card.id)).toEqual([2001, 2002, 2003, 2004, 2005])
    expect(state.pendingFamilyAtomicsRefresh).toBe(true)

    state = applyGameAction(state, { type: 'RESET_IMPERIUM_ROW', cardIds: [2006] })
    expect(state.imperiumRow.map(card => card.id)).toEqual([2006])
    expect(state.imperiumRowDiscard?.map(card => card.id)).toEqual([2001, 2002, 2003, 2004, 2005])
    expect(state.pendingFamilyAtomicsRefresh).toBe(false)

    // Second use is a no-op (once per game).
    const afterRefill = {
      ...state,
      imperiumRow: [row[0]],
      imperiumRowDeck: [] as Card[],
      pendingFamilyAtomicsRefresh: false,
    }
    const next = applyGameAction(afterRefill, { type: 'USE_FAMILY_ATOMICS', playerId: 0 })
    expect(next.imperiumRow).toHaveLength(1)
    expect(next.imperiumRowDiscard?.map(card => card.id)).toEqual([2001, 2002, 2003, 2004, 2005])
    expect(next.pendingFamilyAtomicsRefresh).toBe(false)
  })
})

describe('Immortality — requirement gates', () => {
  const card: Card = { id: 9001, name: 'Test', image: '', agentIcons: [] }

  it('gates a researchLevel effect on gene level', () => {
    const base = immortalityState()
    const atZero = { ...base, players: base.players.map(p => (p.id === 0 ? { ...p, researchNodeId: 'r0' } : p)) }
    const atGene1 = { ...base, players: base.players.map(p => (p.id === 0 ? { ...p, researchNodeId: 'r4a' } : p)) }
    const effect = { requirement: { researchLevel: 1 }, reward: { spice: 1 } }
    expect(playRequirementSatisfied(effect, card, atZero, 0)).toBe(false)
    expect(playRequirementSatisfied(effect, card, atGene1, 0)).toBe(true)
  })

  it('gates a grafted effect on the active graft pair', () => {
    const base = immortalityState()
    const effect = { requirement: { grafted: true }, reward: { spice: 2 } }
    expect(playRequirementSatisfied(effect, card, base, 0)).toBe(false)
    const withGraft = { ...base, graftPair: { cardIds: [9001, 42] } }
    expect(playRequirementSatisfied(effect, card, withGraft, 0)).toBe(true)
  })

  it('ignores immortality gates when the expansion is off', () => {
    const base = { ...immortalityState(), expansions: { ...NO_EXPANSIONS } }
    const effect = { requirement: { researchLevel: 2 }, reward: { spice: 1 } }
    expect(playRequirementSatisfied(effect, card, base, 0)).toBe(true)
  })

  it('SET_GRAFT_PAIR / CLEAR_GRAFT_PAIR manage the pair', () => {
    let state = immortalityState()
    state = applyGameAction(state, { type: 'SET_GRAFT_PAIR', cardIds: [1, 2] })
    expect(state.graftPair).toEqual({ cardIds: [1, 2] })
    state = applyGameAction(state, { type: 'CLEAR_GRAFT_PAIR' })
    expect(state.graftPair).toBeNull()
  })
})

describe('Immortality — graft hand selection', () => {
  const graftCard = { id: 1, name: 'Planned Coupling', graft: true } as Card
  const plainCard = { id: 2, name: 'Dune', graft: false } as Card
  const usurp = { id: 3, name: 'Usurp', graft: true } as Card

  it('requires a partner when the only pick is a graft card', () => {
    expect(canConfirmGraftHandSelection([graftCard])).toBe(false)
    expect(graftHandSelectionPreviewSlots([graftCard, null])).toBe(2)
  })

  it('allows a single Usurp pick (Imperium Row partner follows)', () => {
    expect(canConfirmGraftHandSelection([usurp])).toBe(true)
    expect(graftHandSelectionPreviewSlots([usurp, null])).toBe(1)
  })

  it('allows a plain card alone or paired with a graft card', () => {
    expect(canConfirmGraftHandSelection([plainCard])).toBe(true)
    expect(canConfirmGraftHandSelection([plainCard, graftCard])).toBe(true)
    expect(shouldPickGraftPartnerSlot(plainCard, graftCard)).toBe(true)
  })

  it('COMPLETE_GRAFT_PAIR works without pendingGraftPartner', () => {
    let state = immortalityState()
    state = {
      ...state,
      players: state.players.map(p =>
        p.id === 0
          ? {
              ...p,
              deck: [graftCard, plainCard],
            }
          : p,
      ),
    }
    state = applyGameAction(state, {
      type: 'COMPLETE_GRAFT_PAIR',
      playerId: 0,
      primaryCardId: graftCard.id,
      primaryDeckIndex: 0,
      secondaryCardId: plainCard.id,
      secondaryDeckIndex: 1,
    })
    expect(state.graftPair).toEqual({ cardIds: [graftCard.id, plainCard.id] })
    expect(state.pendingGraftPartner).toBeNull()
    expect(state.selectedCard).toBe(graftCard.id)
  })
})

describe('Immortality — track rewards from cards', () => {
  it('Illicit Dealings advances the beetle track and pays the entered space', () => {
    const card = IMMORTALITY_INTRIGUE_CARDS.find(c => c.name === 'Illicit Dealings')!
    let state = getBaseTestState({
      intrigueCount: 1,
      spice: 10,
      tleilaxuStep: 0,
      researchNodeId: RESEARCH_START_NODE_ID,
    })
    state = {
      ...state,
      expansions: IMMORTALITY_EXPANSIONS,
      intrigueDeck: [card],
      tleilaxuTrackBonusSpice: 2,
      tleilaxuTrackBonusClaimed: false,
    }
    state = applyGameAction(state, { type: 'PLAY_INTRIGUE', playerId: 0, cardId: card.id })
    expect(state.players[0].tleilaxuStep).toBe(1)
    expect(state.players[0].spice).toBe(10)
  })

  it('Gruesome Sacrifice loses 2 Conflict troops (returned to supply) for specimen and beetle', () => {
    const card = IMMORTALITY_INTRIGUE_CARDS.find(c => c.name === 'Gruesome Sacrifice')!
    let state = getBaseTestState({ intrigueCount: 1 }, { players: 2 })
    const supplyBefore = state.players[0].troopSupply ?? 0
    state = {
      ...state,
      expansions: IMMORTALITY_EXPANSIONS,
      phase: GamePhase.COMBAT,
      activePlayerId: 0,
      currTurn: null,
      intrigueDeck: [card],
      combatTroops: { 0: 3, 1: 1 },
      combatStrength: { 0: 6, 1: 2 },
      combatPasses: new Set(),
      currentConflict: {
        id: 99,
        tier: 1,
        name: 'Test Conflict',
        rewards: { first: [], second: [], third: [] },
      },
      tleilaxuTrackBonusSpice: 2,
      tleilaxuTrackBonusClaimed: false,
    }

    state = applyGameAction(state, { type: 'PLAY_COMBAT_INTRIGUE', playerId: 0, cardId: card.id })
    expect(state.combatTroops[0]).toBe(3) // the cost is confirmed before it is paid
    const ch = state.currTurn?.pendingChoices?.[0]
    expect(ch).toBeDefined()

    state = applyGameAction(state, {
      type: 'RESOLVE_CHOICE',
      playerId: 0,
      choiceId: ch!.id,
      optionIndex: 0,
    })
    expect(state.combatTroops[0]).toBe(1)
    expect(state.combatStrength[0]).toBe(2)
    expect(state.players[0].troopSupply).toBe(supplyBefore + 2)
    expect(state.players[0].specimens).toBe(2)
    expect(state.players[0].tleilaxuStep).toBe(1)
  })

  it('Gruesome Sacrifice is unplayable with fewer than 2 Conflict troops', () => {
    const card = IMMORTALITY_INTRIGUE_CARDS.find(c => c.name === 'Gruesome Sacrifice')!
    let state = getBaseTestState({ intrigueCount: 1 }, { players: 2 })
    state = {
      ...state,
      expansions: IMMORTALITY_EXPANSIONS,
      phase: GamePhase.COMBAT,
      activePlayerId: 0,
      currTurn: null,
      intrigueDeck: [card],
      combatTroops: { 0: 1, 1: 1 },
      combatStrength: { 0: 2, 1: 2 },
      combatPasses: new Set(),
      currentConflict: {
        id: 99,
        tier: 1,
        name: 'Test Conflict',
        rewards: { first: [], second: [], third: [] },
      },
    }
    const before = state
    state = applyGameAction(state, { type: 'PLAY_COMBAT_INTRIGUE', playerId: 0, cardId: card.id })
    expect(state).toBe(before)
  })

  it('endgame intrigue VP lines require their conditions', () => {
    const play = (name: string, overrides: Partial<Player>) => {
      const card = IMMORTALITY_INTRIGUE_CARDS.find(c => c.name === name)!
      let state = getBaseTestState({ intrigueCount: 1, ...overrides })
      state = {
        ...state,
        expansions: IMMORTALITY_EXPANSIONS,
        phase: GamePhase.END_GAME,
        activePlayerId: 0,
        intrigueDeck: [card],
        currTurn: null,
        combatPasses: new Set(),
        endgameDonePlayers: new Set(),
      }
      return applyGameAction(state, { type: 'PLAY_INTRIGUE', playerId: 0, cardId: card.id })
    }

    expect(play('Study Melange', { spice: 3, researchNodeId: 'r8a' }).players[0].victoryPoints).toBe(1)
    expect(play('Study Melange', { spice: 2, researchNodeId: 'r8a' }).players[0].victoryPoints).toBe(0)
    expect(
      play('Tleilaxu Puppet', { hasHighCouncilSeat: true, researchNodeId: 'r8a' }).players[0].victoryPoints
    ).toBe(1)
    expect(
      play('Tleilaxu Puppet', { hasHighCouncilSeat: false, researchNodeId: 'r8a' }).players[0].victoryPoints
    ).toBe(0)
    expect(play('Economic Positioning', { solari: 10 }).players[0].victoryPoints).toBe(1)
    expect(play('Economic Positioning', { solari: 9 }).players[0].victoryPoints).toBe(0)
  })

  it('Counterattack plot line: deploys up to 2 troops from garrison', () => {
    const card = IMMORTALITY_INTRIGUE_CARDS.find(c => c.name === 'Counterattack')!
    let state = getBaseTestState({ intrigueCount: 1, troops: 5 }, { players: 2 })
    state = {
      ...state,
      expansions: IMMORTALITY_EXPANSIONS,
      phase: GamePhase.PLAYER_TURNS,
      activePlayerId: 0,
      currTurn: null,
      intrigueDeck: [card],
      combatTroops: {},
      combatStrength: {},
    }

    state = applyGameAction(state, { type: 'PLAY_INTRIGUE', playerId: 0, cardId: card.id })
    // The allowance must exist even though the turn object was created by the play itself.
    expect(state.currTurn?.canDeployTroops).toBe(true)
    state = applyGameAction(state, { type: 'DEPLOY_TROOP', playerId: 0 })
    state = applyGameAction(state, { type: 'DEPLOY_TROOP', playerId: 0 })
    expect(state.combatTroops[0]).toBe(2)
    expect(state.players[0].troops).toBe(3)

    const capped = applyGameAction(state, { type: 'DEPLOY_TROOP', playerId: 0 })
    expect(capped.combatTroops[0]).toBe(2)
  })

  it('Counterattack combat line: +4 only after an opponent played a combat intrigue', () => {
    const counter = IMMORTALITY_INTRIGUE_CARDS.find(c => c.name === 'Counterattack')!
    const vicious = IMMORTALITY_INTRIGUE_CARDS.find(c => c.name === 'Vicious Talents')!
    let state = getBaseTestState(undefined, { players: 2 })
    state = {
      ...state,
      expansions: IMMORTALITY_EXPANSIONS,
      phase: GamePhase.COMBAT,
      activePlayerId: 0,
      firstPlayerMarker: 0,
      currTurn: null,
      intrigueDeck: [counter, vicious],
      combatTroops: { 0: 3, 1: 2 },
      combatStrength: { 0: 6, 1: 4 },
      combatPasses: new Set(),
      currentConflict: {
        id: 99,
        tier: 1,
        name: 'Test Conflict',
        rewards: { first: [], second: [], third: [] },
      },
    }

    // No opponent has played a combat intrigue yet — the card is not playable.
    const before = state
    state = applyGameAction(state, { type: 'PLAY_COMBAT_INTRIGUE', playerId: 0, cardId: counter.id })
    expect(state).toBe(before)

    // Opponent plays a combat intrigue first.
    state = { ...state, activePlayerId: 1, currTurn: null }
    state = applyGameAction(state, { type: 'PLAY_COMBAT_INTRIGUE', playerId: 1, cardId: vicious.id })
    expect(state.combatIntriguePlayersThisConflict).toEqual([1])
    state = applyGameAction(state, { type: 'PASS_COMBAT', playerId: 1 })
    expect(state.activePlayerId).toBe(0)

    state = applyGameAction(state, { type: 'PLAY_COMBAT_INTRIGUE', playerId: 0, cardId: counter.id })
    expect(state.combatStrength[0]).toBe(10)
  })

  it('Gruesome Sacrifice records conflict troop losses', () => {
    const gruesome = IMMORTALITY_INTRIGUE_CARDS.find(c => c.name === 'Gruesome Sacrifice')!
    let state = getBaseTestState(undefined, { players: 2 })
    state = {
      ...state,
      expansions: IMMORTALITY_EXPANSIONS,
      phase: GamePhase.COMBAT,
      activePlayerId: 0,
      currTurn: null,
      intrigueDeck: [gruesome],
      combatTroops: { 0: 3, 1: 2 },
      combatStrength: { 0: 6, 1: 4 },
      combatPasses: new Set(),
      currentConflict: {
        id: 99,
        tier: 1,
        name: 'Test Conflict',
        rewards: { first: [], second: [], third: [] },
      },
    }

    state = applyGameAction(state, { type: 'PLAY_COMBAT_INTRIGUE', playerId: 0, cardId: gruesome.id })
    const confirm = state.currTurn?.pendingChoices?.[0]
    expect(confirm).toBeDefined()
    state = applyGameAction(state, {
      type: 'RESOLVE_CHOICE',
      playerId: 0,
      choiceId: confirm!.id,
      optionIndex: 0,
    })
    expect(state.conflictTroopLosses?.[0]).toBe(2)
  })

  it('Harvest Cells: +2 specimen at resolution after 3+ conflict losses, none below', () => {
    const card = IMMORTALITY_INTRIGUE_CARDS.find(c => c.name === 'Harvest Cells')!
    const resolveWithLosses = (losses: number) => {
      let state = getBaseTestState({ intrigueCount: 1, specimens: 0 }, { players: 4 })
      state = {
        ...state,
        expansions: IMMORTALITY_EXPANSIONS,
        phase: GamePhase.COMBAT,
        activePlayerId: 0,
        firstPlayerMarker: 0,
        currTurn: null,
        intrigueDeck: [card],
        combatTroops: { 0: 4, 1: 1, 2: 1, 3: 1 },
        combatStrength: { 0: 20, 1: 2, 2: 2, 3: 2 },
        combatPasses: new Set(),
        conflictTroopLosses: { 0: losses },
        currentConflict: {
          id: 99,
          tier: 1,
          name: 'Test Conflict',
          rewards: { first: [], second: [], third: [] },
        },
      }
      state = applyGameAction(state, { type: 'PLAY_COMBAT_INTRIGUE', playerId: 0, cardId: card.id })
      expect(state.armedHarvestCells?.[0]).toBe(true)
      state = { ...state, phase: GamePhase.COMBAT_REWARDS }
      state = applyGameAction(state, { type: 'RESOLVE_COMBAT' })
      return state.players[0].specimens ?? 0
    }

    expect(resolveWithLosses(3)).toBe(2)
    expect(resolveWithLosses(2)).toBe(0)
  })

  it('Harvest Cells: may acquire a Tleilaxu card at normal cost', () => {
    const card = IMMORTALITY_INTRIGUE_CARDS.find(c => c.name === 'Harvest Cells')!
    const rowCard = stubDeckCard(7777, { name: 'Test Tleilaxu', cost: 2 })
    let state = getBaseTestState({ intrigueCount: 1, specimens: 5 }, { players: 2 })
    state = {
      ...state,
      expansions: IMMORTALITY_EXPANSIONS,
      phase: GamePhase.COMBAT,
      activePlayerId: 0,
      currTurn: null,
      intrigueDeck: [card],
      tleilaxuRow: [rowCard],
      combatTroops: { 0: 3, 1: 2 },
      combatStrength: { 0: 6, 1: 4 },
      combatPasses: new Set(),
      currentConflict: {
        id: 99,
        tier: 1,
        name: 'Test Conflict',
        rewards: { first: [], second: [], third: [] },
      },
    }

    state = applyGameAction(state, { type: 'PLAY_COMBAT_INTRIGUE', playerId: 0, cardId: card.id })
    const acquireChoice = state.currTurn?.pendingChoices?.find(c =>
      c.prompt.includes('Tleilaxu')
    )
    expect(acquireChoice).toBeDefined()
    expect(acquireChoice?.type).toBe(ChoiceType.FIXED_OPTIONS)
    const options = (acquireChoice as FixedOptionsChoice).options
    expect(options).toHaveLength(2) // the row card + Skip

    state = applyGameAction(state, {
      type: 'RESOLVE_CHOICE',
      playerId: 0,
      choiceId: acquireChoice!.id,
      optionIndex: 0,
    })
    expect(state.players[0].specimens).toBe(3)
    expect(state.players[0].discardPile.map(c => c.id)).toContain(7777)
    expect(state.tleilaxuRow?.some(c => c.id === 7777)).toBe(false)
  })

  it('Harvest Cells: skipping the Tleilaxu acquire leaves resources untouched', () => {
    const card = IMMORTALITY_INTRIGUE_CARDS.find(c => c.name === 'Harvest Cells')!
    const rowCard = stubDeckCard(7778, { name: 'Test Tleilaxu', cost: 2 })
    let state = getBaseTestState({ intrigueCount: 1, specimens: 5 }, { players: 2 })
    state = {
      ...state,
      expansions: IMMORTALITY_EXPANSIONS,
      phase: GamePhase.COMBAT,
      activePlayerId: 0,
      currTurn: null,
      intrigueDeck: [card],
      tleilaxuRow: [rowCard],
      combatTroops: { 0: 3, 1: 2 },
      combatStrength: { 0: 6, 1: 4 },
      combatPasses: new Set(),
      currentConflict: {
        id: 99,
        tier: 1,
        name: 'Test Conflict',
        rewards: { first: [], second: [], third: [] },
      },
    }

    state = applyGameAction(state, { type: 'PLAY_COMBAT_INTRIGUE', playerId: 0, cardId: card.id })
    const acquireChoice = state.currTurn?.pendingChoices?.find(c =>
      c.prompt.includes('Tleilaxu')
    )
    expect(acquireChoice).toBeDefined()
    state = applyGameAction(state, {
      type: 'RESOLVE_CHOICE',
      playerId: 0,
      choiceId: acquireChoice!.id,
      optionIndex: 1,
    })
    expect(state.players[0].specimens).toBe(5)
    expect(state.players[0].discardPile.map(c => c.id)).not.toContain(7778)
  })

  it('Experimentation advances research when its agent reward is claimed', () => {
    const card = buildStartingDeck(OFFICIAL_BASE_IMMORTALITY_PACK).find(c => c.name === 'Experimentation')!
    let state = getBaseTestState({
      deck: [card],
      agents: 2,
      water: 3,
      researchNodeId: RESEARCH_START_NODE_ID,
      tleilaxuStep: 0,
    })
    state = { ...state, expansions: IMMORTALITY_EXPANSIONS }
    state = applyGameAction(state, { type: 'PLAY_CARD', playerId: 0, cardId: card.id, deckIndex: 0 })
    state = applyGameAction(state, { type: 'PLACE_AGENT', playerId: 0, spaceId: 12 })
    expect(state.pendingRewards.some(reward => reward.reward.research === 1)).toBe(true)
    state = applyGameAction(state, { type: 'CLAIM_ALL_REWARDS', playerId: 0 })
    expect(state.players[0].researchNodeId).toBe('r1')
    expect(state.players[0].specimens).toBe(1)
    expect(state.players[0].water).toBe(3)
  })

  it('keeps chaining research rewards gained in one placement until the track needs a choice', () => {
    const card = buildStartingDeck(OFFICIAL_BASE_IMMORTALITY_PACK).find(c => c.name === 'Experimentation')!
    let state = getBaseTestState({
      deck: [card],
      agents: 2,
      water: 3,
      researchNodeId: 'r2a',
      tleilaxuStep: 0,
    })
    state = { ...state, expansions: IMMORTALITY_EXPANSIONS }
    state = applyGameAction(state, { type: 'PLAY_CARD', playerId: 0, cardId: card.id, deckIndex: 0 })
    // Research Station also grants +1 Research (Experimentation's agent box is +1 Research).
    state = applyGameAction(state, { type: 'PLACE_AGENT', playerId: 0, spaceId: 3 })
    expect(state.pendingRewards.filter(r => r.reward.research === 1)).toHaveLength(2)

    state = applyGameAction(state, { type: 'CLAIM_ALL_REWARDS', playerId: 0 })
    // r2a forks to r3a/r3b: both rewards are owed at the fork, not just one.
    expect(state.players[0].researchNodeId).toBe('r2a')
    expect(state.pendingResearchAdvance).toMatchObject({ playerId: 0, remaining: 2 })

    state = applyGameAction(state, { type: 'ADVANCE_RESEARCH', playerId: 0, nodeId: 'r3a' })
    // r3a's +1 Research must stop at the r4a/r4b fork and keep the other advance.
    expect(state.players[0].researchNodeId).toBe('r3a')
    expect(state.pendingResearchAdvance).toMatchObject({ playerId: 0, remaining: 2 })

    state = applyGameAction(state, { type: 'ADVANCE_RESEARCH', playerId: 0, nodeId: 'r4a' })
    expect(state.players[0].researchNodeId).toBe('r4a')
    expect(state.pendingResearchAdvance).toMatchObject({ playerId: 0, remaining: 1 })
  })

  it('Experimentation reveal grants a specimen when claimed', () => {
    const card = buildStartingDeck(OFFICIAL_BASE_IMMORTALITY_PACK).find(c => c.name === 'Experimentation')!
    let state = getBaseTestState({
      deck: [card],
      handCount: 1,
      specimens: 0,
      researchNodeId: RESEARCH_START_NODE_ID,
    })
    state = { ...state, expansions: IMMORTALITY_EXPANSIONS }
    state = applyGameAction(state, { type: 'REVEAL_CARDS', playerId: 0, cardIds: [card.id] })
    expect(state.pendingRewards.some(reward => reward.reward.specimen === 1)).toBe(true)
    state = applyGameAction(state, { type: 'CLAIM_ALL_REWARDS', playerId: 0 })
    expect(state.players[0].specimens).toBe(1)
  })
})

describe('Immortality — catalog and game packs', () => {
  it('replaces the two Dune starter cards with Experimentation', () => {
    const deck = buildStartingDeck(OFFICIAL_BASE_IMMORTALITY_PACK)
    expect(deck.filter(c => c.name === 'Experimentation')).toHaveLength(2)
    expect(deck.some(c => c.name === 'Dune, the Desert Planet')).toBe(false)
  })

  it('gives both Experimentation copies a Spice Trade icon and ids that do not collide with Convincing Argument', () => {
    const deck = buildStartingDeck(OFFICIAL_BASE_IMMORTALITY_PACK)
    const experimentation = deck.filter(c => c.name === 'Experimentation')
    const convincingIds = new Set(deck.filter(c => c.name === 'Convincing Argument').map(c => c.id))
    expect(experimentation.map(c => c.id)).toEqual([11, 12])
    expect(experimentation.every(c => c.agentIcons.includes(AgentIcon.SPICE_TRADE))).toBe(true)
    expect(experimentation.some(c => convincingIds.has(c.id))).toBe(false)
  })

  it('allows agent placement for either Experimentation copy, including a legacy id of 0', () => {
    const deck = buildStartingDeck(OFFICIAL_BASE_IMMORTALITY_PACK)
    const copies = [
      ...deck.filter(c => c.name === 'Experimentation'),
      stubDeckCard(0, {
        name: 'Experimentation',
        agentIcons: [AgentIcon.SPICE_TRADE],
        immortality: true,
      }),
    ]
    for (const card of copies) {
      let state = getBaseTestState({ deck: [card], agents: 2 })
      state = { ...state, expansions: IMMORTALITY_EXPANSIONS }
      state = applyGameAction(state, {
        type: 'PLAY_CARD',
        playerId: 0,
        cardId: card.id,
        deckIndex: 0,
      })
      expect(canPlaceAgentOnBoard(state)).toBe(true)
      state = applyGameAction(state, { type: 'PLACE_AGENT', playerId: 0, spaceId: 7 })
      expect(state.currTurn?.agentSpaceId).toBe(7)
      expect(state.occupiedSpaces[7]).toContain(0)
    }
  })

  it('applies the Experimentation swap on the Rise of Ix + Immortality pack too', () => {
    const deck = buildStartingDeck(OFFICIAL_BASE_RISE_OF_IX_IMMORTALITY_PACK)
    expect(deck.filter(c => c.name === 'Experimentation')).toHaveLength(2)
  })

  it('Immortality Research Station grants draw 2 and research 1', () => {
    const space = boardSpaceById(3, IMMORTALITY_EXPANSIONS)
    expect(space?.name).toBe('Research Station')
    expect(space?.immortality).toBe(true)
    const reward = space?.effects?.[0]?.reward
    expect(reward?.research).toBe(1)
    expect(reward?.drawCards).toBe(2)
  })

  it('computeGraftAgentIcons unions icons and Ghola copies partner', () => {
    const partner = {
      id: 1,
      name: 'Face Dancer',
      image: '',
      agentIcons: [AgentIcon.EMPEROR, AgentIcon.SPACING_GUILD],
    } as Card
    const ghola = {
      id: 2,
      name: 'Ghola',
      image: '',
      agentIcons: [AgentIcon.CITY],
    } as Card
    const icons = computeGraftAgentIcons([ghola, partner])
    expect(icons).toContain(AgentIcon.EMPEROR)
    expect(icons).toContain(AgentIcon.SPACING_GUILD)
    expect(icons).not.toContain(AgentIcon.CITY)
  })

  it('builds the Tleilaxu Row pool from the catalog', () => {
    const pack = resolveGamePack(OFFICIAL_BASE_IMMORTALITY_PACK)
    const runtime = createCatalogRuntime(pack)
    const pool = runtime.buildTleilaxuPool()
    expect(pool.length).toBeGreaterThan(0)
    expect(pool.some(c => c.name === 'Reclaimed Forces')).toBe(true)
  })
})
