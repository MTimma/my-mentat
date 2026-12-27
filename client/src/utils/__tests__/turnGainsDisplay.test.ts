import { describe, expect, it } from 'vitest'
import { AgentIcon, FactionType, GainSource, RewardType, TurnType } from '../../types/GameTypes'
import { TechTileId, techTileGainSourceId } from '../../data/techTiles'
import {
  compactBirdseyeGainTitle,
  groupGainsBySource,
  groupGainsForDisplay,
  INLINE_DISCARDS_GROUP_KEY,
  splitGainsByCostAndReward,
  peelFreighterRecallsFromCosts,
  aggregateResourceGains,
  aggregateInfluenceGains,
  computeTurnGainTotals,
  discardedOrTrashedCardLabel,
  encodeEffectCardGainName,
  sourceTitleFromEffectCardGainName,
  freighterAdvanceIconCount,
  freighterMoveSourceTitle,
  freighterRecallStepOrdinal,
  resolveFreighterMoveGroupTitle,
  shippingTrackStepFromGain,
  effectSourceGroupKey,
  orderShippingRecallEffects,
  getGainsForTurnState,
  getOtherPlayersGainsForTurnState,
  getDreadnoughtsDeployedToConflict,
  getSpecimensDeployedToConflict,
  getTroopsDeployedToConflict,
  getTroopsRetreatedFromConflict,
  getEffectRetreatRemaining,
  getRepeatedIconDisplay,
  getAcquireEffectGainsForCard,
  getAcquireEffectGainsForTechTile,
  excludeAcquireEffectGains,
  groupCombatHistoryGainsByPlayer,
  excludeAcquiredGainsFromDisplay,
  ACQUIRE_GROUP_TITLE,
  TECH_ACQUIRE_GROUP_TITLE,
  getGainGroupIcon,
  getGainGroupAgentIcon,
  excludeRetreatAllowanceGains,
  isRevealPooledRewardType,
  splitRevealPooledGains,
  getPersuasionSourceContributions,
  getCombatSourceContributions,
  isTechAcquireOfferGain,
} from '../turnGainsDisplay'

describe('turnGainsDisplay', () => {
  it('groups gains by source and splits paid vs gained', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.INTRIGUE,
        sourceId: 30,
        round: 1,
        name: 'Water of Life',
        amount: -1,
        type: RewardType.WATER,
      },
      {
        playerId: 0,
        source: GainSource.INTRIGUE,
        sourceId: 30,
        round: 1,
        name: 'Water of Life',
        amount: -1,
        type: RewardType.SPICE,
      },
      {
        playerId: 0,
        source: GainSource.INTRIGUE,
        sourceId: 30,
        round: 1,
        name: 'Water of Life',
        amount: 3,
        type: RewardType.DRAW,
      },
    ]

    const groups = groupGainsBySource(gains)
    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Water of Life')

    const { costs, rewards } = splitGainsByCostAndReward(groups[0].gains)
    expect(aggregateResourceGains(costs).map(g => ({ type: g.type, amount: g.amount }))).toEqual(
      expect.arrayContaining([
        { type: RewardType.WATER, amount: 1 },
        { type: RewardType.SPICE, amount: 1 },
      ])
    )
    expect(aggregateResourceGains(rewards)).toEqual([{ type: RewardType.DRAW, amount: 3, name: undefined }])
  })

  it('keeps signet ring cost and reward in one group', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 10,
        round: 1,
        name: 'Signet Ring',
        amount: -1,
        type: RewardType.SOLARI,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 10,
        round: 1,
        name: 'Signet Ring',
        amount: 1,
        type: RewardType.INTRIGUE,
      },
    ]

    const groups = groupGainsBySource(gains)
    expect(groups).toHaveLength(1)
    const { costs, rewards } = splitGainsByCostAndReward(groups[0].gains)
    expect(aggregateResourceGains(costs)[0]).toMatchObject({ type: RewardType.SOLARI, amount: 1 })
    expect(aggregateResourceGains(rewards)[0]).toMatchObject({ type: RewardType.INTRIGUE, amount: 1 })
  })

  it('treats trash as an effect on the reward side (cost → trashed card)', () => {
    const cullId = 43
    const trashedId = 201
    const gains = [
      {
        playerId: 0,
        source: GainSource.INTRIGUE,
        sourceId: cullId,
        round: 1,
        name: 'Cull',
        amount: -1,
        type: RewardType.SOLARI,
      },
      {
        playerId: 0,
        source: GainSource.INTRIGUE,
        sourceId: cullId,
        cardId: trashedId,
        round: 1,
        name: 'Arrakis Liaison',
        amount: -1,
        type: RewardType.TRASH,
      },
    ]

    const groups = groupGainsBySource(gains)
    expect(groups[0].title).toBe('Cull')

    const { costs, rewards } = splitGainsByCostAndReward(gains)
    expect(aggregateResourceGains(costs)).toEqual([
      { type: RewardType.SOLARI, amount: 1, name: undefined, cardId: undefined },
    ])
    expect(aggregateResourceGains(rewards)).toEqual([
      { type: RewardType.TRASH, amount: 1, name: 'Arrakis Liaison', cardId: trashedId },
    ])
  })

  it('titles card-effect trash by the played card and thumbnails the trashed card', () => {
    const sietchId = 1052
    const duneId = 6
    const gains = [
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: sietchId,
        cardId: duneId,
        round: 1,
        name: 'Dune, the Desert Planet',
        amount: -1,
        type: RewardType.TRASH,
      },
    ]

    const groups = groupGainsBySource(gains)
    expect(groups[0].title).toBe('Sietch Reverend Mother')
    expect(aggregateResourceGains(gains)[0]).toMatchObject({
      type: RewardType.TRASH,
      name: 'Dune, the Desert Planet',
      cardId: duneId,
    })
  })

  it('titles encoded trash by the source even when sourceId is the trashed card', () => {
    const daggerId = 3
    const gains = [
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: daggerId,
        cardId: daggerId,
        round: 1,
        name: encodeEffectCardGainName('Sietch Reverend Mother', 'Dagger'),
        amount: -1,
        type: RewardType.TRASH,
      },
    ]

    const groups = groupGainsBySource(gains)
    expect(groups[0].title).toBe('Sietch Reverend Mother')
    expect(sourceTitleFromEffectCardGainName(gains[0].name)).toBe('Sietch Reverend Mother')
    expect(discardedOrTrashedCardLabel(gains[0])).toBe('Dagger')
  })

  it('titles encoded intrigue trash by the intrigue, not the trashed card', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.INTRIGUE,
        sourceId: 0,
        cardId: 3,
        round: 1,
        name: encodeEffectCardGainName('Cull', 'Dagger'),
        amount: -1,
        type: RewardType.TRASH,
      },
    ])
    expect(groups[0].title).toBe('Cull')
    expect(discardedOrTrashedCardLabel(groups[0].gains[0])).toBe('Dagger')
    expect(discardedOrTrashedCardLabel({ name: 'Cull|Dagger' })).toBe('Dagger')
  })

  it('titles encoded leader trash by the ability, not the trashed card', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.LEADER_ABILITY,
        sourceId: 0,
        cardId: 3,
        round: 1,
        name: encodeEffectCardGainName("Houses' Confidence", 'Dagger'),
        amount: -1,
        type: RewardType.TRASH,
      },
    ])
    expect(groups[0].title).toBe("Houses' Confidence")
    expect(discardedOrTrashedCardLabel(groups[0].gains[0])).toBe('Dagger')
  })

  it('titles board-space trash by the space and thumbnails the trashed card', () => {
    const selectiveBreedingId = 19
    const trashedId = 6
    const gains = [
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: selectiveBreedingId,
        cardId: trashedId,
        round: 1,
        name: 'Dune, the Desert Planet',
        amount: -1,
        type: RewardType.TRASH,
      },
    ]

    const groups = groupGainsBySource(gains)
    expect(groups[0].title).toBe('Selective Breeding')
    expect(aggregateResourceGains(gains)[0]).toMatchObject({
      type: RewardType.TRASH,
      cardId: trashedId,
    })
  })

  it('reports the board-space agent icon for a gain group', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: 9,
        round: 1,
        name: 'High Council',
        amount: 2,
        type: RewardType.PERSUASION,
      },
    ])
    expect(getGainGroupAgentIcon(groups[0])).toBe(AgentIcon.LANDSRAAD)
  })

  it('reports no agent icon for non-board-space gain groups', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 1,
        round: 1,
        name: 'Signet Ring',
        amount: 1,
        type: RewardType.SOLARI,
      },
    ])
    expect(getGainGroupAgentIcon(groups[0])).toBeNull()
  })

  it('reports the space symbol for a High Council seat group titled after the space', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.HIGH_COUNCIL,
        sourceId: 0,
        round: 1,
        name: 'High Council Seat',
        amount: 2,
        type: RewardType.PERSUASION,
      },
    ])
    expect(groups[0].title).toBe('High Council')
    expect(getGainGroupAgentIcon(groups[0])).toBe(AgentIcon.LANDSRAAD)
  })

  it('does not label a Foldspace card group with the Foldspace space symbol', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 401,
        round: 1,
        name: 'Foldspace',
        amount: 1,
        type: RewardType.DRAW,
      },
    ])
    expect(groups[0].title).toBe('Foldspace')
    expect(getGainGroupAgentIcon(groups[0])).toBeNull()
  })

  it('keeps a board-space arrow effect on its own row: trash cost, draw reward', () => {
    const selectiveBreedingId = 19
    const gains = [
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: selectiveBreedingId,
        round: 1,
        name: 'Selective Breeding',
        amount: -2,
        type: RewardType.SPICE,
      },
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: selectiveBreedingId,
        round: 1,
        name: 'Selective Breeding|bene-gesserit',
        amount: 1,
        type: RewardType.INFLUENCE,
      },
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: selectiveBreedingId,
        cardId: 6,
        round: 1,
        name: 'Selective Breeding|Sietch Reverend Mother',
        amount: -1,
        type: RewardType.TRASH,
        effectId: 'board-space-19-EFFECT',
        paidCost: true,
      },
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: selectiveBreedingId,
        round: 1,
        name: 'Selective Breeding',
        amount: 2,
        type: RewardType.DRAW,
        effectId: 'board-space-19-EFFECT',
      },
    ]

    const groups = groupGainsBySource(gains)
    expect(groups.map(g => g.title)).toEqual(['Selective Breeding', 'Selective Breeding'])

    const placement = splitGainsByCostAndReward(groups[0].gains)
    expect(placement.costs.map(g => g.type)).toEqual([RewardType.SPICE])
    expect(placement.rewards.map(g => g.type)).toEqual([RewardType.INFLUENCE])

    const arrow = splitGainsByCostAndReward(groups[1].gains)
    expect(arrow.costs.map(g => g.type)).toEqual([RewardType.TRASH])
    expect(arrow.rewards.map(g => g.type)).toEqual([RewardType.DRAW])
  })

  it('treats Foldspace trash-this-card as an effect, not a cost to draw', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 401,
        round: 1,
        name: 'Foldspace',
        amount: 1,
        type: RewardType.DRAW,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 401,
        round: 1,
        name: 'Foldspace',
        amount: -1,
        type: RewardType.TRASH,
      },
    ]

    const { costs, rewards } = splitGainsByCostAndReward(gains)
    expect(costs).toHaveLength(0)
    expect(aggregateResourceGains(rewards).map(g => g.type)).toEqual(
      expect.arrayContaining([RewardType.DRAW, RewardType.TRASH])
    )
  })

  it('maps gain group titles to history icons', () => {
    expect(
      getGainGroupIcon({
        key: 'shipping',
        title: 'Shipping track',
        gains: [{ playerId: 0, source: GainSource.SHIPPING_TRACK, sourceId: 0, round: 1, name: 'Recall', amount: 1, type: RewardType.SPICE }],
      })
    ).toBe('/icon/shipping.png')
    expect(
      getGainGroupIcon({
        key: 'signet',
        title: 'Signet Ring',
        gains: [{ playerId: 0, source: GainSource.CARD, sourceId: 10, round: 1, name: 'Signet Ring', amount: 1, type: RewardType.WATER }],
      })
    ).toBe('/icon/ring.png')
    expect(
      getGainGroupIcon({
        key: 'unload',
        title: 'Water Peddler (Unload)',
        gains: [{ playerId: 0, source: GainSource.CARD, sourceId: 1, round: 1, name: 'Water Peddler (Unload)', amount: 1, type: RewardType.WATER }],
      })
    ).toBe('/icon/unload.png')
  })

  it('groups RoI gain sources with readable titles', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: 0,
        round: 1,
        name: 'Flagship',
        amount: 3,
        type: RewardType.TROOPS,
      },
      {
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Recall step 1',
        amount: 2,
        type: RewardType.SPICE,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: 0,
        round: 1,
        name: 'Tech Negotiation',
        amount: -1,
        type: RewardType.TROOPS,
      },
    ])
    expect(groups.map(g => g.title)).toEqual([
      'Tech: Flagship',
      'Shipping 1',
      'Ix board',
    ])
  })

  it('groups RoI gain sources with readable titles', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: 0,
        round: 1,
        name: 'Flagship',
        amount: 3,
        type: RewardType.TROOPS,
      },
      {
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Recall step 1',
        amount: 2,
        type: RewardType.SPICE,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: 0,
        round: 1,
        name: 'Tech Negotiation',
        amount: -1,
        type: RewardType.TROOPS,
      },
    ])
    expect(groups.map(g => g.title)).toEqual([
      'Tech: Flagship',
      'Shipping 1',
      'Ix board',
    ])
  })

  it('groups Tessia snooper spice separately from 2nd-influence VP', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.FIELD,
        sourceId: 0,
        round: 1,
        name: 'emperor 2nd Influence',
        amount: 1,
        type: RewardType.VICTORY_POINTS,
      },
      {
        playerId: 0,
        source: GainSource.TESSIA_SNOOPER,
        sourceId: 1,
        round: 1,
        name: 'Tessia snooper (emperor)',
        amount: 1,
        type: RewardType.SPICE,
      },
    ]

    const groups = groupGainsBySource(gains)
    expect(groups).toHaveLength(2)
    expect(groups[0].title).toBe('emperor 2nd Influence')
    expect(groups[1].title).toBe('Tessia snooper')
  })

  it('groups Tessia snooper influence bump with faction milestone under Tessia snooper', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.FIELD,
        sourceId: 0,
        round: 1,
        name: 'fremen 2nd Influence',
        amount: 1,
        type: RewardType.VICTORY_POINTS,
      },
      {
        playerId: 0,
        source: GainSource.TESSIA_SNOOPER,
        sourceId: 4,
        round: 1,
        name: 'Tessia snooper (fremen)',
        amount: 1,
        type: RewardType.WATER,
      },
      {
        playerId: 0,
        source: GainSource.TESSIA_SNOOPER,
        sourceId: 4,
        round: 1,
        name: FactionType.FREMEN,
        amount: 1,
        type: RewardType.INFLUENCE,
      },
    ]

    const groups = groupGainsBySource(gains)
    expect(groups).toHaveLength(2)
    expect(groups[0].title).toBe('fremen 2nd Influence')
    expect(groups[1].title).toBe('Tessia snooper')
    expect(aggregateInfluenceGains(groups[1].gains)).toEqual([
      { name: FactionType.FREMEN, amount: 1 },
    ])
  })

  it('groups mandatory board-space rewards under the space name (Foldspace card + influence)', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: 16,
        round: 1,
        name: 'Foldspace',
        amount: 1,
        type: RewardType.CARD,
      },
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: 16,
        round: 1,
        name: 'spacing-guild',
        amount: 1,
        type: RewardType.INFLUENCE,
      },
    ]

    const groups = groupGainsBySource(gains)
    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Foldspace')
    expect(groups[0].gains).toHaveLength(2)
  })

  it('groups Masterstroke influence under ability name, not faction id', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.MASTERSTROKE,
        sourceId: 0,
        round: 1,
        name: 'spacing-guild',
        amount: 1,
        type: RewardType.INFLUENCE,
      },
      {
        playerId: 0,
        source: GainSource.MASTERSTROKE,
        sourceId: 0,
        round: 1,
        name: 'emperor',
        amount: 1,
        type: RewardType.INFLUENCE,
      },
    ]

    const groups = groupGainsBySource(gains)
    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Masterstroke')
  })

  it('groups card choose-one influence under the card name, not the chosen faction', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 1035,
        round: 1,
        name: 'Missionaria Protectiva|emperor',
        amount: 1,
        type: RewardType.INFLUENCE,
      },
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Missionaria Protectiva')
    expect(aggregateInfluenceGains(groups[0].gains)).toEqual([
      { name: FactionType.EMPEROR, amount: 1 },
    ])
  })

  it('getTroopsDeployedToConflict uses removable troops in conflict', () => {
    expect(
      getTroopsDeployedToConflict({
        currTurn: {
          playerId: 0,
          type: TurnType.ACTION,
          removableTroops: 2,
          troopsRetreatedFromConflict: 1,
        },
      } as Parameters<typeof getTroopsDeployedToConflict>[0])
    ).toBe(2)
  })

  it('getTroopsDeployedToConflict returns 0 when no deploy activity', () => {
    expect(
      getTroopsDeployedToConflict({
        currTurn: { playerId: 0, type: TurnType.ACTION },
      } as Parameters<typeof getTroopsDeployedToConflict>[0])
    ).toBe(0)
  })

  it('getDreadnoughtsDeployedToConflict uses removable dreadnoughts in conflict', () => {
    expect(
      getDreadnoughtsDeployedToConflict({
        currTurn: {
          playerId: 0,
          type: TurnType.ACTION,
          removableTroops: 3,
          removableDreadnoughts: 1,
        },
      } as Parameters<typeof getDreadnoughtsDeployedToConflict>[0])
    ).toBe(1)
  })

  it('getSpecimensDeployedToConflict uses specimens deployed from the tanks', () => {
    expect(
      getSpecimensDeployedToConflict({
        currTurn: {
          playerId: 0,
          type: TurnType.ACTION,
          removableTroops: 1,
          removableSpecimens: 2,
        },
      } as Parameters<typeof getSpecimensDeployedToConflict>[0])
    ).toBe(2)
  })

  it('getTroopsRetreatedFromConflict reads troopsRetreatedFromConflict from currTurn', () => {
    expect(
      getTroopsRetreatedFromConflict({
        currTurn: {
          playerId: 0,
          type: TurnType.ACTION,
          canDeployTroops: true,
          troopLimit: 2,
          removableTroops: 0,
          troopsRetreatedFromConflict: 2,
        },
      } as Parameters<typeof getTroopsRetreatedFromConflict>[0])
    ).toBe(2)
  })

  it('getTroopsRetreatedFromConflict caps stale accumulated retreat counts', () => {
    expect(
      getTroopsRetreatedFromConflict({
        currTurn: {
          playerId: 0,
          type: TurnType.ACTION,
          canDeployTroops: true,
          troopLimit: 2,
          removableTroops: 2,
          troopsRetreatedFromConflict: 10,
        },
      } as Parameters<typeof getTroopsRetreatedFromConflict>[0])
    ).toBe(0)
    expect(
      getTroopsRetreatedFromConflict({
        currTurn: {
          playerId: 0,
          type: TurnType.ACTION,
          canDeployTroops: true,
          troopLimit: 2,
          removableTroops: 0,
          troopsRetreatedFromConflict: 10,
        },
      } as Parameters<typeof getTroopsRetreatedFromConflict>[0])
    ).toBe(2)
    expect(
      getTroopsRetreatedFromConflict({
        currTurn: {
          playerId: 0,
          type: TurnType.ACTION,
          canDeployTroops: true,
          troopLimit: 2,
          removableTroops: 2,
          troopsRetreatedFromConflict: 2,
        },
      } as Parameters<typeof getTroopsRetreatedFromConflict>[0])
    ).toBe(2)
  })

  it('getEffectRetreatRemaining subtracts used from allowance', () => {
    expect(
      getEffectRetreatRemaining({
        playerId: 0,
        type: TurnType.ACTION,
        effectRetreatAllowance: 2,
        effectRetreatsUsed: 1,
      })
    ).toBe(1)
    expect(getEffectRetreatRemaining(null)).toBe(0)
  })

  it('getRepeatedIconDisplay repeats up to 3 icons, then one icon plus a count', () => {
    expect(getRepeatedIconDisplay(2)).toEqual({ iconCount: 2, showTotalMultiplier: false })
    expect(getRepeatedIconDisplay(3)).toEqual({ iconCount: 3, showTotalMultiplier: false })
    expect(getRepeatedIconDisplay(5)).toEqual({ iconCount: 1, showTotalMultiplier: true })
  })

  it('computeTurnGainTotals nets resources and splits gained vs spent', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 10,
        round: 1,
        name: 'Signet Ring',
        amount: -1,
        type: RewardType.SOLARI,
      },
      {
        playerId: 0,
        source: GainSource.INTRIGUE,
        sourceId: 30,
        round: 1,
        name: 'Water of Life',
        amount: -1,
        type: RewardType.WATER,
      },
      {
        playerId: 0,
        source: GainSource.INTRIGUE,
        sourceId: 30,
        round: 1,
        name: 'Water of Life',
        amount: 3,
        type: RewardType.DRAW,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 99,
        round: 1,
        name: 'Dune Trooper',
        amount: 1,
        type: RewardType.CARD,
      },
    ]

    const totals = computeTurnGainTotals(gains)
    expect(totals.resources).toEqual(
      expect.arrayContaining([
        { type: RewardType.SOLARI, net: -1, gained: 0, spent: 1 },
        { type: RewardType.WATER, net: -1, gained: 0, spent: 1 },
        { type: RewardType.DRAW, net: 3, gained: 3, spent: 0 },
      ])
    )
    expect(totals.cards).toEqual([{ cardId: 99, name: 'Dune Trooper', count: 1 }])
  })

  it('getGainsForTurnState only includes gains since gainsStartIndex', () => {
    const state = {
      currTurn: { playerId: 0, type: TurnType.ACTION, gainsStartIndex: 2 },
      gains: [
        { playerId: 0, round: 1, sourceId: 1, name: 'Old', amount: 1, type: RewardType.SPICE, source: GainSource.CARD },
        { playerId: 0, round: 1, sourceId: 2, name: 'Old2', amount: 1, type: RewardType.WATER, source: GainSource.CARD },
        { playerId: 0, round: 1, sourceId: 3, name: 'New', amount: 2, type: RewardType.SOLARI, source: GainSource.CARD },
        { playerId: 1, round: 1, sourceId: 4, name: 'Other', amount: 1, type: RewardType.SPICE, source: GainSource.CARD },
      ],
    } as Parameters<typeof getGainsForTurnState>[0]

    expect(getGainsForTurnState(state).map(g => g.name)).toEqual(['New'])
  })

  it('getGainsForTurnState omits combat gains when player has no troops in conflict', () => {
    const combatGain = {
      playerId: 0,
      round: 1,
      sourceId: 10,
      name: 'Stilgar',
      amount: 3,
      type: RewardType.COMBAT,
      source: GainSource.CARD,
    }
    const persuasionGain = {
      playerId: 0,
      round: 1,
      sourceId: 11,
      name: 'Convincing Argument',
      amount: 2,
      type: RewardType.PERSUASION,
      source: GainSource.CARD,
    }
    const base = {
      currTurn: { playerId: 0, type: TurnType.REVEAL, gainsStartIndex: 0 },
      gains: [persuasionGain, combatGain],
      combatTroops: {},
    } as Parameters<typeof getGainsForTurnState>[0]

    expect(getGainsForTurnState(base).map(g => g.type)).toEqual([RewardType.PERSUASION])

    const withTroops = { ...base, combatTroops: { 0: 2 } }
    expect(getGainsForTurnState(withTroops).map(g => g.type)).toEqual([
      RewardType.PERSUASION,
      RewardType.COMBAT,
    ])
  })

  it('getOtherPlayersGainsForTurnState groups gains for non-turn players', () => {
    const state = {
      currTurn: { playerId: 0, type: TurnType.ACTION, gainsStartIndex: 1 },
      gains: [
        { playerId: 0, round: 1, sourceId: 1, name: 'Old', amount: 1, type: RewardType.SPICE, source: GainSource.CARD },
        { playerId: 0, round: 1, sourceId: 2, name: 'Active', amount: 2, type: RewardType.WATER, source: GainSource.CARD },
        {
          playerId: 1,
          round: 1,
          sourceId: 3,
          name: 'Carthag Control Bonus',
          amount: 1,
          type: RewardType.SOLARI,
          source: GainSource.CONTROL,
        },
        {
          playerId: 2,
          round: 1,
          sourceId: 4,
          name: 'Gun Thopter',
          amount: -1,
          type: RewardType.TROOPS,
          source: GainSource.CARD,
        },
      ],
    } as Parameters<typeof getOtherPlayersGainsForTurnState>[0]

    expect(getOtherPlayersGainsForTurnState(state)).toEqual([
      {
        playerId: 1,
        gains: [
          expect.objectContaining({ name: 'Carthag Control Bonus', amount: 1, type: RewardType.SOLARI }),
        ],
      },
      {
        playerId: 2,
        gains: [expect.objectContaining({ name: 'Gun Thopter', amount: -1, type: RewardType.TROOPS })],
      },
    ])
  })

  it('hides retreat-allowance gains; actual retreats use troopsRetreatedFromConflict', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.INTRIGUE,
        sourceId: 17,
        round: 1,
        name: 'Master Tactician',
        amount: 1,
        type: RewardType.RETREAT,
      },
      {
        playerId: 0,
        source: GainSource.INTRIGUE,
        sourceId: 17,
        round: 1,
        name: 'Master Tactician',
        amount: 3,
        type: RewardType.COMBAT,
      },
    ]
    expect(excludeRetreatAllowanceGains(gains)).toEqual([gains[1]])
    expect(groupGainsForDisplay(gains)).toHaveLength(1)
    expect(groupGainsForDisplay(gains)[0].gains).toEqual([gains[1]])
    expect(groupGainsForDisplay([gains[0]])).toHaveLength(0)
    expect(computeTurnGainTotals([gains[0]]).resources).toEqual([])
  })

  it('groupGainsForDisplay merges discards into one inline group', () => {
    const gains = [
      {
        playerId: 1,
        source: GainSource.CARD,
        sourceId: 10,
        round: 1,
        name: 'Power Play',
        amount: -1,
        type: RewardType.DISCARD,
      },
      {
        playerId: 1,
        source: GainSource.CARD,
        sourceId: 11,
        round: 1,
        name: 'Reverend Mother Mohiam',
        amount: -1,
        type: RewardType.DISCARD,
      },
    ] as Parameters<typeof groupGainsForDisplay>[0]

    const groups = groupGainsForDisplay(gains, { inlineDiscards: true })
    expect(groups).toHaveLength(1)
    expect(groups[0].key).toBe(INLINE_DISCARDS_GROUP_KEY)
    expect(groups[0].title).toBe('')
    expect(groups[0].gains).toHaveLength(2)
  })

  it('groups each Ix board tech acquisition separately by tile name', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: 0,
        round: 1,
        name: 'Windtraps',
        amount: 1,
        type: RewardType.TECH,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: 0,
        round: 1,
        name: 'Windtraps',
        amount: -4,
        type: RewardType.SOLARI,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: 0,
        round: 1,
        name: 'Windtraps',
        amount: 1,
        type: RewardType.WATER,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: 0,
        round: 1,
        name: 'Training Drones',
        amount: 1,
        type: RewardType.TECH,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: 0,
        round: 1,
        name: 'Training Drones',
        amount: -3,
        type: RewardType.SPICE,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: 0,
        round: 1,
        name: 'Training Drones',
        amount: 1,
        type: RewardType.TROOPS,
      },
    ] as Parameters<typeof groupGainsBySource>[0])

    expect(groups).toHaveLength(2)
    expect(groups[0].title).toBe(TECH_ACQUIRE_GROUP_TITLE)
    expect(groups[0].gains).toHaveLength(3)
    expect(groups[1].title).toBe(TECH_ACQUIRE_GROUP_TITLE)
    expect(groups[1].gains).toHaveLength(3)
  })

  it('titles an Ix tech purchase after its acquire source and shows the source icon', () => {
    const signetGains = [
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: techTileGainSourceId(TechTileId.WINDTRAPS),
        round: 1,
        name: 'Windtraps',
        amount: 1,
        type: RewardType.TECH,
        acquireSource: { kind: 'signet-ring' as const, label: 'Signet Ring' },
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: techTileGainSourceId(TechTileId.WINDTRAPS),
        round: 1,
        name: 'Windtraps',
        amount: -2,
        type: RewardType.SPICE,
        acquireSource: { kind: 'signet-ring' as const, label: 'Signet Ring' },
      },
    ] as Parameters<typeof groupGainsBySource>[0]

    const signetGroups = groupGainsBySource(signetGains)
    expect(signetGroups).toHaveLength(1)
    expect(signetGroups[0].title).toBe('Signet Ring')
    expect(getGainGroupIcon(signetGroups[0])).toBe('/icon/ring.png')

    const boardGains = [
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: techTileGainSourceId(TechTileId.WINDTRAPS),
        round: 1,
        name: 'Windtraps',
        amount: 1,
        type: RewardType.TECH,
        acquireSource: { kind: 'board-space' as const, label: 'Tech Negotiation' },
      },
    ] as Parameters<typeof groupGainsBySource>[0]

    const boardGroups = groupGainsBySource(boardGains)
    expect(boardGroups[0].title).toBe('Tech Negotiation')
    expect(getGainGroupAgentIcon(boardGroups[0])).toBe(AgentIcon.LANDSRAAD)
  })

  it('keeps a tech discount badge and zero spice cost on the cost side', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: 0,
        round: 1,
        name: 'Minimic Film',
        amount: 1,
        type: RewardType.TECH,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: 0,
        round: 1,
        name: 'Minimic Film',
        amount: -2,
        type: RewardType.TECH_DISCOUNT,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: 0,
        round: 1,
        name: 'Minimic Film',
        amount: 0,
        type: RewardType.SPICE,
        showZero: true,
      },
    ] as Parameters<typeof splitGainsByCostAndReward>[0]

    const { costs, rewards } = splitGainsByCostAndReward(gains)
    expect(costs.map(g => g.type)).toEqual([RewardType.TECH_DISCOUNT, RewardType.SPICE])
    expect(rewards.map(g => g.type)).toEqual([RewardType.TECH])

    expect(aggregateResourceGains(costs)).toEqual([
      expect.objectContaining({ type: RewardType.TECH_DISCOUNT, amount: 2 }),
      expect.objectContaining({ type: RewardType.SPICE, amount: 0, showZero: true }),
    ])
  })

  it('groupGainsBySource groups tech discard and draw under the tile name', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: 101,
        round: 1,
        name: 'Holoprojectors',
        amount: -1,
        type: RewardType.DISCARD,
      },
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: 0,
        round: 1,
        name: 'Holoprojectors',
        amount: 1,
        type: RewardType.DRAW,
      },
    ] as Parameters<typeof groupGainsBySource>[0]

    const groups = groupGainsBySource(gains)
    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Tech: Holoprojectors')
    expect(groups[0].gains).toHaveLength(2)
  })

  it('groupGainsBySource keeps Holoprojectors discard+draw grouped when discard name is the card', () => {
    const tileSourceId = techTileGainSourceId(TechTileId.HOLOPROJECTORS)
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: tileSourceId,
        cardId: 101,
        round: 1,
        name: 'Seek Allies',
        amount: -1,
        type: RewardType.DISCARD,
      },
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: 0,
        round: 1,
        name: 'Holoprojectors',
        amount: 1,
        type: RewardType.DRAW,
      },
    ] as Parameters<typeof groupGainsBySource>[0])

    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Tech: Holoprojectors')
    expect(groups[0].gains).toHaveLength(2)
  })

  it('groupGainsBySource titles a self-trashing tech tile by the tile name', () => {
    const tileSourceId = techTileGainSourceId(TechTileId.SONIC_SNOOPERS)
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: 0,
        round: 1,
        name: 'Sonic Snoopers',
        amount: -2,
        type: RewardType.INTRIGUE,
      },
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: tileSourceId,
        round: 1,
        name: 'Sonic Snoopers',
        amount: -1,
        type: RewardType.TRASH,
      },
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: 0,
        round: 1,
        name: 'Sonic Snoopers',
        amount: 2,
        type: RewardType.INTRIGUE,
      },
    ] as Parameters<typeof groupGainsBySource>[0])

    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Sonic Snoopers')

    const { costs, rewards } = splitGainsByCostAndReward(groups[0].gains)
    const trashGain = costs.find(gain => gain.type === RewardType.TRASH)
    expect(trashGain).toBeDefined()
    expect(discardedOrTrashedCardLabel(trashGain!)).toBe('Sonic Snoopers')
    expect(rewards.every(gain => gain.type !== RewardType.TRASH)).toBe(true)
  })

  it('groupGainsBySource merges two copies of the same revealed card', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 6,
        round: 1,
        name: 'Dune, the Desert Planet',
        amount: 1,
        type: RewardType.PERSUASION,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 7,
        round: 1,
        name: 'Dune, the Desert Planet',
        amount: 1,
        type: RewardType.PERSUASION,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 1,
        round: 1,
        name: 'Convincing Argument',
        amount: 2,
        type: RewardType.PERSUASION,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 2,
        round: 1,
        name: 'Convincing Argument',
        amount: 2,
        type: RewardType.PERSUASION,
      },
    ] as Parameters<typeof groupGainsBySource>[0])

    expect(groups).toHaveLength(2)
    expect(groups[0].title).toBe('Dune, the Desert Planet')
    expect(groups[0].gains).toHaveLength(2)
    expect(groups[1].title).toBe('Convincing Argument')
    expect(groups[1].gains).toHaveLength(2)
    expect(aggregateResourceGains(groups[0].gains)).toEqual([
      expect.objectContaining({ type: RewardType.PERSUASION, amount: 2 }),
    ])
    expect(aggregateResourceGains(groups[1].gains)).toEqual([
      expect.objectContaining({ type: RewardType.PERSUASION, amount: 4 }),
    ])
  })

  it('groupGainsBySource merges a split card that used sourceId 0', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 6,
        round: 1,
        name: 'Dune, the Desert Planet',
        amount: 1,
        type: RewardType.PERSUASION,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 0,
        round: 1,
        name: 'Dune, the Desert Planet',
        amount: 1,
        type: RewardType.COMBAT,
      },
    ] as Parameters<typeof groupGainsBySource>[0])

    expect(groups).toHaveLength(1)
    expect(groups[0].gains).toHaveLength(2)
  })

  it('aggregateResourceGains merges duplicate card thumbs by name', () => {
    expect(
      aggregateResourceGains([
        {
          playerId: 0,
          source: GainSource.CARD,
          sourceId: 6,
          round: 1,
          name: 'Dune, the Desert Planet',
          amount: 1,
          type: RewardType.CARD,
        },
        {
          playerId: 0,
          source: GainSource.CARD,
          sourceId: 7,
          round: 1,
          name: 'Dune, the Desert Planet',
          amount: 1,
          type: RewardType.CARD,
        },
      ] as Parameters<typeof aggregateResourceGains>[0])
    ).toEqual([
      expect.objectContaining({
        type: RewardType.CARD,
        amount: 2,
        name: 'Dune, the Desert Planet',
      }),
    ])
  })

  it('groups an agent recall under the intrigue title and keeps the space name', () => {
    const gain = {
      playerId: 0,
      source: GainSource.INTRIGUE,
      sourceId: 29,
      round: 1,
      name: 'Interstellar Shipping',
      amount: 1,
      type: RewardType.RECALL,
    }
    const groups = groupGainsBySource([gain])
    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Urgent Mission')
    expect(aggregateResourceGains(groups[0].gains)).toEqual([
      expect.objectContaining({
        type: RewardType.RECALL,
        amount: 1,
        name: 'Interstellar Shipping',
      }),
    ])
  })

  it('groups board-space freighter recall under the space name', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: 25,
        round: 1,
        name: 'Recall',
        amount: -2,
        type: RewardType.FREIGHTER,
      },
    ] as Parameters<typeof groupGainsBySource>[0])
    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Smuggling')
  })

  it('keeps both Interstellar Shipping advances as two bump icons', () => {
    const gains = [1, 1].map(amount => ({
      playerId: 0,
      source: GainSource.BOARD_SPACE,
      sourceId: 26,
      round: 1,
      name: 'Interstellar Shipping',
      amount,
      type: RewardType.FREIGHTER,
    }))
    const groups = groupGainsBySource(gains)
    expect(groups).toHaveLength(1)
    const { rewards } = splitGainsByCostAndReward(groups[0].gains)
    expect(aggregateResourceGains(rewards)).toEqual([
      expect.objectContaining({ type: RewardType.FREIGHTER, amount: 2 }),
    ])
    expect(freighterAdvanceIconCount(2)).toBe(2)
    expect(freighterAdvanceIconCount(1)).toBe(1)
  })

  it('peels Interstellar Shipping recall off the cost→reward arrow and keeps advance first', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: 26,
        round: 1,
        name: 'Interstellar Shipping',
        amount: 1,
        type: RewardType.FREIGHTER,
      },
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: 26,
        round: 1,
        name: 'Interstellar Shipping',
        amount: -2,
        type: RewardType.FREIGHTER,
      },
    ]
    const groups = groupGainsBySource(gains)
    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Interstellar Shipping')

    const { costs, rewards } = splitGainsByCostAndReward(groups[0].gains)
    const { paidCosts, freighterRecalls } = peelFreighterRecallsFromCosts(costs)
    expect(paidCosts).toHaveLength(0)
    expect(rewards).toEqual([expect.objectContaining({ type: RewardType.FREIGHTER, amount: 1 })])
    expect(freighterRecalls).toEqual([
      expect.objectContaining({ type: RewardType.FREIGHTER, amount: 2 }),
    ])
  })

  it('keeps paid solari on the cost side when peeling freighter recalls', () => {
    const { costs, rewards } = splitGainsByCostAndReward([
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: 13,
        round: 1,
        name: 'Swordmaster',
        amount: -8,
        type: RewardType.SOLARI,
      },
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: 13,
        round: 1,
        name: 'Swordmaster',
        amount: 1,
        type: RewardType.SWORDMASTER,
      },
    ])
    const { paidCosts, freighterRecalls } = peelFreighterRecallsFromCosts(costs)
    expect(paidCosts).toEqual([expect.objectContaining({ type: RewardType.SOLARI, amount: 8 })])
    expect(freighterRecalls).toHaveLength(0)
    expect(rewards).toEqual([expect.objectContaining({ type: RewardType.SWORDMASTER, amount: 1 })])
  })

  it('resolveFreighterMoveGroupTitle uses the source card when the gain name is Recall', () => {
    const group = {
      key: 'card:2001',
      title: 'Recall',
      gains: [
        {
          playerId: 0,
          source: GainSource.CARD,
          sourceId: 2001,
          round: 1,
          name: 'Recall',
          amount: -1,
          type: RewardType.FREIGHTER,
        },
      ],
    }
    expect(resolveFreighterMoveGroupTitle(group)).toBe('Recall')
    expect(resolveFreighterMoveGroupTitle(group, id => (id === 2001 ? 'Freighter Fleet' : undefined))).toBe(
      'Freighter Fleet'
    )
  })

  it('freighterMoveSourceTitle is empty when the gain already stores the source name', () => {
    expect(
      freighterMoveSourceTitle({
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 2001,
        round: 1,
        name: 'Freighter Fleet',
        amount: -1,
        type: RewardType.FREIGHTER,
      })
    ).toBeUndefined()
  })

  it('splits shipping-track recall rewards by step', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Recall step 1',
        amount: 2,
        type: RewardType.SPICE,
      },
      {
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Dividends',
        amount: 5,
        type: RewardType.SOLARI,
      },
      {
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Shipping track',
        amount: 2,
        type: RewardType.TROOPS,
      },
      {
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'emperor',
        amount: 1,
        type: RewardType.INFLUENCE,
      },
      {
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Acquire Tech (−2)',
        amount: 1,
        type: RewardType.TECH,
      },
    ] as Parameters<typeof groupGainsBySource>[0])

    expect(groups.map(g => g.title)).toEqual(['Shipping 1', 'Shipping 2'])
    expect(groups[0].gains).toHaveLength(2)
    expect(groups[1].gains).toHaveLength(2)
  })

  it('omits optional shipping tech when no tile was bought', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Acquire Tech (−2)',
        amount: 1,
        type: RewardType.TECH,
      },
    ] as Parameters<typeof groupGainsBySource>[0])

    expect(groups).toHaveLength(0)
    expect(
      isTechAcquireOfferGain({
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Acquire Tech (−2)',
        amount: 1,
        type: RewardType.TECH,
      })
    ).toBe(true)
  })

  it('folds a bought tech onto Shipping 3 instead of a Holoprojectors usage group', () => {
    const holoprojectorsSourceId = techTileGainSourceId(TechTileId.HOLOPROJECTORS)
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Acquire Tech (−2)',
        amount: 1,
        type: RewardType.TECH,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: holoprojectorsSourceId,
        round: 1,
        name: 'Holoprojectors',
        amount: -1,
        type: RewardType.SPICE,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: holoprojectorsSourceId,
        round: 1,
        name: 'Holoprojectors',
        amount: 1,
        type: RewardType.TECH,
      },
    ] as Parameters<typeof groupGainsBySource>[0])

    expect(groups.map(g => g.title)).toEqual(['Shipping 3'])
    expect(groups[0].gains).toEqual([
      expect.objectContaining({ type: RewardType.SPICE, amount: -1, name: 'Holoprojectors' }),
      expect.objectContaining({ type: RewardType.TECH, amount: 1, name: 'Holoprojectors' }),
    ])
  })

  it('keeps Holoprojectors usage as discard → draw, separate from a shipping purchase', () => {
    const holoprojectorsSourceId = techTileGainSourceId(TechTileId.HOLOPROJECTORS)
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Acquire Tech (−2)',
        amount: 1,
        type: RewardType.TECH,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: holoprojectorsSourceId,
        round: 1,
        name: 'Holoprojectors',
        amount: -1,
        type: RewardType.SPICE,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: holoprojectorsSourceId,
        round: 1,
        name: 'Holoprojectors',
        amount: 1,
        type: RewardType.TECH,
      },
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: holoprojectorsSourceId,
        cardId: 101,
        round: 1,
        name: 'Seek Allies',
        amount: -1,
        type: RewardType.DISCARD,
      },
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: 0,
        round: 1,
        name: 'Holoprojectors',
        amount: 1,
        type: RewardType.DRAW,
      },
    ] as Parameters<typeof groupGainsBySource>[0])

    expect(groups.map(g => g.title)).toEqual(['Shipping 3', 'Tech: Holoprojectors'])
    expect(groups[1].gains.map(g => g.type)).toEqual([RewardType.DISCARD, RewardType.DRAW])
  })

  it('maps shipping names and types to recall steps', () => {
    expect(
      shippingTrackStepFromGain({
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Recall step 1',
        amount: 2,
        type: RewardType.SPICE,
      })
    ).toBe(1)
    expect(
      shippingTrackStepFromGain({
        playerId: 0,
        source: GainSource.SHIPPING_TRACK,
        sourceId: 0,
        round: 1,
        name: 'Shipping track',
        amount: 2,
        type: RewardType.TROOPS,
      })
    ).toBe(2)
    expect(freighterRecallStepOrdinal(2)).toBe('2nd')
    expect(freighterRecallStepOrdinal(3)).toBe('3rd')
  })

  it('splits pending shipping-track chips by step name, not shared source id', () => {
    expect(
      effectSourceGroupKey({ type: GainSource.SHIPPING_TRACK, id: 0, name: 'Shipping 2' })
    ).not.toBe(
      effectSourceGroupKey({ type: GainSource.SHIPPING_TRACK, id: 0, name: 'Shipping 1' })
    )
    expect(effectSourceGroupKey({ type: GainSource.CARD, id: 12, name: 'A' })).toBe(
      effectSourceGroupKey({ type: GainSource.CARD, id: 12, name: 'B' })
    )
  })

  it('orders shipping recall chips as step 1, then 2, then 3', () => {
    const ordered = orderShippingRecallEffects([
      { source: { type: GainSource.SHIPPING_TRACK, name: 'Shipping 2' } },
      { source: { type: GainSource.SHIPPING_TRACK, name: 'Shipping 3' } },
      { source: { type: GainSource.SHIPPING_TRACK, name: 'Shipping 1' } },
    ])
    expect(ordered.map(item => item.source.name)).toEqual(['Shipping 1', 'Shipping 2', 'Shipping 3'])
  })

  it('aggregateResourceGains groups CARD gains by card id', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 42,
        round: 1,
        name: 'Spy',
        amount: 1,
        type: RewardType.CARD,
      },
    ]
    expect(aggregateResourceGains(gains)[0]).toMatchObject({
      type: RewardType.CARD,
      amount: 1,
      cardId: 42,
      name: 'Spy',
    })
  })

  it('extracts acquire-effect gains per card and excludes them from totals list', () => {
    const cardId = 1033
    const gains = [
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: cardId,
        round: 1,
        name: 'Lady Jessica',
        amount: 1,
        type: RewardType.CARD,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: cardId,
        round: 1,
        name: 'Bene Gesserit Acquire',
        amount: 1,
        type: RewardType.INFLUENCE,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 99,
        round: 1,
        name: 'Stilgar',
        amount: 3,
        type: RewardType.PERSUASION,
      },
    ]
    expect(getAcquireEffectGainsForCard(gains, cardId)).toHaveLength(1)
    expect(excludeAcquireEffectGains(gains, [cardId])).toHaveLength(1)
  })

  it('groupGainsBySource titles acquired cards {ACQUIRE_GROUP_TITLE} and merges acquire effects', () => {
    const acquiredId = 1033
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: acquiredId,
        round: 1,
        name: 'Lady Jessica',
        amount: 1,
        type: RewardType.CARD,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: acquiredId,
        round: 1,
        name: 'Bene Gesserit Acquire',
        amount: 1,
        type: RewardType.INFLUENCE,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 99,
        round: 1,
        name: 'Stilgar',
        amount: 3,
        type: RewardType.PERSUASION,
      },
    ] as Parameters<typeof groupGainsBySource>[0])

    expect(groups).toHaveLength(2)
    expect(groups[0].title).toBe(ACQUIRE_GROUP_TITLE)
    expect(groups[0].gains.map(g => g.type)).toEqual([RewardType.CARD, RewardType.INFLUENCE])
    expect(groups[1].title).toBe('Stilgar')
  })

  it('groupGainsBySource keeps two acquired cards as separate {ACQUIRE_GROUP_TITLE} rows', () => {
    const groups = groupGainsBySource([
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 1,
        round: 1,
        name: 'The Spice Must Flow',
        amount: 1,
        type: RewardType.CARD,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 1,
        round: 1,
        name: 'The Spice Must Flow Acquire Effect',
        amount: 1,
        type: RewardType.VICTORY_POINTS,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 2,
        round: 1,
        name: 'Arrakis Liaison',
        amount: 1,
        type: RewardType.CARD,
      },
    ] as Parameters<typeof groupGainsBySource>[0])

    expect(groups).toHaveLength(2)
    expect(groups.map(g => g.title)).toEqual([ACQUIRE_GROUP_TITLE, ACQUIRE_GROUP_TITLE])
    expect(groups[0].gains).toHaveLength(2)
    expect(groups[1].gains).toHaveLength(1)
  })

  it('attributes acquire-trash gains to the acquired card source id', () => {
    const acquiredId = 7001
    const trashedId = 7002
    const gains = [
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: acquiredId,
        round: 1,
        name: 'Shai-Hulud',
        amount: 1,
        type: RewardType.CARD,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: acquiredId,
        round: 1,
        name: 'Treachery',
        amount: -1,
        type: RewardType.TRASH,
      },
    ]
    expect(getAcquireEffectGainsForCard(gains, acquiredId)).toContainEqual(
      expect.objectContaining({ type: RewardType.TRASH, name: 'Treachery', sourceId: acquiredId })
    )
    expect(getAcquireEffectGainsForCard(gains, trashedId)).toHaveLength(0)
  })

  it('extracts tech tile acquire costs and effects for the acquired section', () => {
    const memocordersSourceId = techTileGainSourceId(TechTileId.MEMOCORDERS)
    const gains = [
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: memocordersSourceId,
        round: 1,
        name: 'Memocorders',
        amount: 1,
        type: RewardType.TECH,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: memocordersSourceId,
        round: 1,
        name: 'Memocorders',
        amount: -1,
        type: RewardType.NEGOTIATOR,
      },
      {
        playerId: 0,
        source: GainSource.IX_BOARD,
        sourceId: memocordersSourceId,
        round: 1,
        name: FactionType.EMPEROR,
        amount: 1,
        type: RewardType.INFLUENCE,
      },
      {
        playerId: 0,
        source: GainSource.BOARD_SPACE,
        sourceId: 0,
        round: 1,
        name: 'Signet Ring',
        amount: 1,
        type: RewardType.NEGOTIATOR,
      },
    ] as Parameters<typeof excludeAcquiredGainsFromDisplay>[0]

    expect(getAcquireEffectGainsForTechTile(gains, TechTileId.MEMOCORDERS)).toHaveLength(2)
    expect(excludeAcquiredGainsFromDisplay(gains, [], [TechTileId.MEMOCORDERS])).toHaveLength(1)
    expect(excludeAcquiredGainsFromDisplay(gains, [], [TechTileId.MEMOCORDERS])[0].name).toBe('Signet Ring')
  })

  it('groupCombatHistoryGainsByPlayer orders 1st through 3rd top to bottom', () => {
    const gains = [
      {
        playerId: 2,
        round: 1,
        sourceId: 903,
        name: 'Skirmish - 3rd place',
        amount: 1,
        type: RewardType.SPICE,
        source: GainSource.CONFLICT,
      },
      {
        playerId: 1,
        round: 1,
        sourceId: 903,
        name: 'Skirmish - 2nd place',
        amount: 2,
        type: RewardType.SPICE,
        source: GainSource.CONFLICT,
      },
      {
        playerId: 0,
        round: 1,
        sourceId: 903,
        name: 'Skirmish - 1st place',
        amount: 1,
        type: RewardType.SPICE,
        source: GainSource.CONFLICT,
      },
    ] as Parameters<typeof groupCombatHistoryGainsByPlayer>[0]

    expect(groupCombatHistoryGainsByPlayer(gains).map(g => g.playerId)).toEqual([0, 1, 2])
  })

  it('leader-strip conflict titles are the placement only', () => {
    expect(
      compactBirdseyeGainTitle({
        key: 'c',
        title: 'Terrible Purpose - 1st place',
        gains: [],
      })
    ).toBe('1st')
    expect(
      compactBirdseyeGainTitle({
        key: 'i',
        title: 'Poison Snooper',
        gains: [
          {
            playerId: 0,
            source: GainSource.INTRIGUE,
            sourceId: 34,
            round: 1,
            name: 'Poison Snooper',
            amount: 1,
            type: RewardType.SPICE,
          },
        ],
      })
    ).toBeNull()
  })

  it('splitRevealPooledGains keeps persuasion and swords as totals, spice as a named card', () => {
    const persuasion = {
      playerId: 0,
      source: GainSource.CARD,
      sourceId: 1,
      round: 1,
      name: 'Convincing Argument',
      amount: 2,
      type: RewardType.PERSUASION,
    }
    const swords = {
      playerId: 0,
      source: GainSource.CARD,
      sourceId: 2,
      round: 1,
      name: 'Bene Gesserit Initiate',
      amount: 1,
      type: RewardType.COMBAT,
    }
    const spice = {
      playerId: 0,
      source: GainSource.CARD,
      sourceId: 3,
      round: 1,
      name: "Smuggler's Thopter",
      amount: 1,
      type: RewardType.SPICE,
    }

    expect(isRevealPooledRewardType(RewardType.PERSUASION)).toBe(true)
    expect(isRevealPooledRewardType(RewardType.COMBAT)).toBe(true)
    expect(isRevealPooledRewardType(RewardType.SPICE)).toBe(false)

    const { pooled, specifics } = splitRevealPooledGains([persuasion, swords, spice])
    expect(pooled.map(g => g.type)).toEqual([RewardType.PERSUASION, RewardType.COMBAT])
    expect(specifics).toEqual([spice])

    const totals = computeTurnGainTotals(pooled)
    expect(totals.resources.find(r => r.type === RewardType.PERSUASION)?.net).toBe(2)
    expect(totals.resources.find(r => r.type === RewardType.COMBAT)?.net).toBe(1)

    const groups = groupGainsBySource(specifics)
    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe("Smuggler's Thopter")
  })

  it('getPersuasionSourceContributions lists cards, intrigue, tech, and High Council', () => {
    const gains = [
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 201,
        round: 1,
        name: 'Arrakis Liaison',
        amount: 2,
        type: RewardType.PERSUASION,
      },
      {
        playerId: 0,
        source: GainSource.INTRIGUE,
        sourceId: 7,
        round: 1,
        name: 'Charisma',
        amount: 2,
        type: RewardType.PERSUASION,
      },
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: 0,
        round: 1,
        name: 'Minimic Film',
        amount: 1,
        type: RewardType.PERSUASION,
      },
      {
        playerId: 0,
        source: GainSource.HIGH_COUNCIL,
        sourceId: 0,
        round: 1,
        name: 'High Council Seat',
        amount: 2,
        type: RewardType.PERSUASION,
      },
    ]

    const contributions = getPersuasionSourceContributions(gains)
    expect(contributions.map(c => ({ kind: c.kind, title: c.title, amount: c.amount }))).toEqual([
      { kind: 'card', title: 'Arrakis Liaison', amount: 2 },
      { kind: 'intrigue', title: 'Charisma', amount: 2 },
      { kind: 'tech', title: 'Minimic Film', amount: 1 },
      { kind: 'text', title: 'High Council', amount: 2 },
    ])
    expect(contributions.find(c => c.kind === 'card')?.image).toMatch(/arrakis_liaison/)
    expect(contributions.find(c => c.kind === 'intrigue')?.image).toMatch(/charisma/)
    expect(contributions.find(c => c.kind === 'tech')?.image).toBeTruthy()
  })

  it('keeps separate persuasion thumbs for two copies of the same card', () => {
    const contributions = getPersuasionSourceContributions([
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 10,
        round: 1,
        name: 'Convincing Argument',
        amount: 2,
        type: RewardType.PERSUASION,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 11,
        round: 1,
        name: 'Convincing Argument',
        amount: 2,
        type: RewardType.PERSUASION,
      },
    ])
    expect(contributions).toHaveLength(2)
    expect(contributions.every(c => c.title === 'Convincing Argument' && c.amount === 2)).toBe(true)
  })

  it('getCombatSourceContributions keeps each card’s resolved swords, Bashar included', () => {
    const contributions = getCombatSourceContributions([
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 2079,
        round: 1,
        name: 'Imperial Bashar',
        amount: 4,
        type: RewardType.COMBAT,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 2016,
        round: 1,
        name: 'Fedaykin Death Commando',
        amount: 3,
        type: RewardType.COMBAT,
      },
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 2078,
        round: 1,
        name: 'Jamis',
        amount: 2,
        type: RewardType.COMBAT,
      },
      {
        playerId: 0,
        source: GainSource.TECH,
        sourceId: 0,
        round: 1,
        name: 'Artillery',
        amount: 1,
        type: RewardType.COMBAT,
      },
      // Persuasion from the same card never leaks into the combat row.
      {
        playerId: 0,
        source: GainSource.CARD,
        sourceId: 2079,
        round: 1,
        name: 'Imperial Bashar',
        amount: 1,
        type: RewardType.PERSUASION,
      },
    ])

    expect(contributions.map(c => ({ kind: c.kind, title: c.title, amount: c.amount }))).toEqual([
      { kind: 'card', title: 'Imperial Bashar', amount: 4 },
      { kind: 'card', title: 'Fedaykin Death Commando', amount: 3 },
      { kind: 'card', title: 'Jamis', amount: 2 },
      { kind: 'tech', title: 'Artillery', amount: 1 },
    ])
  })

  it('groupGainsBySource merges conflict spice and influence under placement title', () => {
    const gains = [
      {
        playerId: 0,
        round: 1,
        sourceId: 903,
        name: 'Skirmish - 1st place',
        amount: 1,
        type: RewardType.SPICE,
        source: GainSource.CONFLICT,
      },
      {
        playerId: 0,
        round: 1,
        sourceId: 903,
        name: 'Skirmish - 1st place|spacing-guild',
        amount: 1,
        type: RewardType.INFLUENCE,
        source: GainSource.CONFLICT,
      },
    ] as Parameters<typeof groupGainsBySource>[0]

    const groups = groupGainsBySource(gains)
    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Skirmish - 1st place')
    expect(groups[0].gains.map(g => g.type)).toEqual([RewardType.SPICE, RewardType.INFLUENCE])
  })
})
