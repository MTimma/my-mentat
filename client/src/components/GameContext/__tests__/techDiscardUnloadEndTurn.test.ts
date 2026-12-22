import { describe, expect, it } from 'vitest'
import { RISE_OF_IX_IMPERIUM_DECK } from '../../../data/cardsRiseOfIx'
import { TechTileId } from '../../../data/techTiles'
import {
  ChoiceType,
  CustomEffect,
  GamePhase,
  NO_EXPANSIONS,
  RewardType,
  TurnType,
  type FixedOptionsChoice,
  type GameState,
} from '../../../types/GameTypes'
import { applyGameAction, getFreshDefaultGameState } from '../GameContext'
import { getGainsForTurnState } from '../../../utils/turnGainsDisplay'
import { makePlayer, stubDeckCard } from './_helpers'

const RISE_OF_IX = { ...NO_EXPANSIONS, riseOfIx: true }

describe('tech discard → unload freighter must not unlock End Turn', () => {
  it('Holoprojectors discard Freighter Fleet unload recall leaves End Turn blocked until agent/reveal', () => {
    const freighterFleet = structuredClone(
      RISE_OF_IX_IMPERIUM_DECK.find(c => c.name === 'Freighter Fleet')!
    )
    freighterFleet.id = 99050

    let s = {
      ...getFreshDefaultGameState(),
      expansions: RISE_OF_IX,
      players: [
        makePlayer(0, {
          tech: [{ id: TechTileId.HOLOPROJECTORS, faceUp: true }],
          deck: [freighterFleet],
          handCount: 1,
          freighterStep: 2,
          solari: 0,
        }),
        makePlayer(1),
      ],
      phase: GamePhase.PLAYER_TURNS,
      activePlayerId: 0,
      selectedCard: null as number | null,
      currTurn: { playerId: 0, type: TurnType.ACTION },
      canEndTurn: false,
    }

    s = applyGameAction(s, {
      type: 'ACTIVATE_TECH_DISCARD',
      playerId: 0,
      tileId: TechTileId.HOLOPROJECTORS,
      cardIds: [freighterFleet.id],
    })

    const freighterChoice = s.currTurn?.pendingChoices?.find(
      c => c.type === ChoiceType.FIXED_OPTIONS && c.prompt.startsWith('Freighter')
    )
    expect(freighterChoice).toBeDefined()

    s = applyGameAction(s, {
      type: 'RESOLVE_CHOICE',
      playerId: 0,
      choiceId: freighterChoice!.id,
      optionIndex: freighterChoice!.options.findIndex(
        o => o.reward?.custom === CustomEffect.FREIGHTER_RECALL
      ),
    })

    let guard = 0
    while ((s.currTurn?.pendingChoices?.length ?? 0) > 0 && guard++ < 20) {
      const choice = s.currTurn!.pendingChoices![0]
      if (choice.type !== ChoiceType.FIXED_OPTIONS) break
      s = applyGameAction(s, {
        type: 'RESOLVE_CHOICE',
        playerId: 0,
        choiceId: choice.id,
        optionIndex: 0,
      })
    }
    while (s.pendingRewards.some(r => !r.disabled) && guard++ < 30) {
      s = applyGameAction(s, { type: 'CLAIM_ALL_REWARDS', playerId: 0 })
    }

    expect(s.currTurn?.pendingChoices ?? []).toHaveLength(0)
    expect(s.pendingRewards.filter(r => !r.disabled)).toHaveLength(0)
    expect(s.currTurn?.agentSpaceId).toBeUndefined()
    expect(s.currTurn?.type).not.toBe(TurnType.REVEAL)
    expect(s.selectedCard).toBeNull()

    // Must not look like a finished turn — no agent / reveal yet.
    expect(s.canEndTurn).toBe(false)

    const afterEnd = applyGameAction(s, { type: 'END_TURN', playerId: 0 })
    expect(afterEnd).toBe(s)
    expect(afterEnd.activePlayerId).toBe(0)
  })

  it('keeps tech discard, unload, and shipping recall gains in the turn scope after PLAY_CARD', () => {
    const freighterFleet = structuredClone(
      RISE_OF_IX_IMPERIUM_DECK.find(c => c.name === 'Freighter Fleet')!
    )
    freighterFleet.id = 99051
    const playedCard = stubDeckCard(99052)
    const filler = stubDeckCard(99053)

    let s: GameState = {
      ...getFreshDefaultGameState(),
      expansions: RISE_OF_IX,
      players: [
        makePlayer(0, {
          tech: [{ id: TechTileId.HOLOPROJECTORS, faceUp: true }],
          deck: [freighterFleet, playedCard, filler],
          handCount: 3,
          freighterStep: 2,
          solari: 0,
        }),
        makePlayer(1),
      ],
      phase: GamePhase.PLAYER_TURNS,
      activePlayerId: 0,
      selectedCard: null,
      // Start of the turn: no currTurn yet, so the tech discard/unload create it.
      currTurn: null,
      canEndTurn: false,
    }

    s = applyGameAction(s, {
      type: 'ACTIVATE_TECH_DISCARD',
      playerId: 0,
      tileId: TechTileId.HOLOPROJECTORS,
      cardIds: [freighterFleet.id],
    })

    // Tech discard + draw gains are in scope before any card is played.
    const afterTech = getGainsForTurnState(s).map(g => g.type)
    expect(afterTech).toContain(RewardType.DISCARD)
    expect(afterTech).toContain(RewardType.DRAW)

    const freighterChoice = s.currTurn?.pendingChoices?.find(
      c => c.type === ChoiceType.FIXED_OPTIONS && c.prompt.startsWith('Freighter')
    ) as FixedOptionsChoice | undefined
    expect(freighterChoice).toBeDefined()

    s = applyGameAction(s, {
      type: 'RESOLVE_CHOICE',
      playerId: 0,
      choiceId: freighterChoice!.id,
      optionIndex: freighterChoice!.options.findIndex(
        o => o.reward?.custom === CustomEffect.FREIGHTER_RECALL
      ),
    })

    // Recall step 1: pick +2 spice (option 1). Other recall choices: first option.
    const step1 = s.currTurn?.pendingChoices?.find(c => c.id.includes('RECALL-STEP1'))
    expect(step1).toBeDefined()
    s = applyGameAction(s, {
      type: 'RESOLVE_CHOICE',
      playerId: 0,
      choiceId: step1!.id,
      optionIndex: 1,
    })

    let guard = 0
    while ((s.currTurn?.pendingChoices?.length ?? 0) > 0 && guard++ < 20) {
      const choice = s.currTurn!.pendingChoices![0]
      if (choice.type !== ChoiceType.FIXED_OPTIONS) break
      s = applyGameAction(s, {
        type: 'RESOLVE_CHOICE',
        playerId: 0,
        choiceId: choice.id,
        optionIndex: 0,
      })
    }
    while (s.pendingRewards.some(r => !r.disabled) && guard++ < 30) {
      s = applyGameAction(s, { type: 'CLAIM_ALL_REWARDS', playerId: 0 })
    }

    s = applyGameAction(s, { type: 'PLAY_CARD', playerId: 0, cardId: playedCard.id })

    const types = getGainsForTurnState(s).map(g => g.type)
    expect(types).toContain(RewardType.DISCARD)
    expect(types).toContain(RewardType.DRAW)
    expect(types).toContain(RewardType.FREIGHTER)
    expect(types).toContain(RewardType.SPICE)
    expect(types).toContain(RewardType.TROOPS)
  })
})
