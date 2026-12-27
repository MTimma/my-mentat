import {
  TECH_TILES,
  TechTileId,
  TechTileTiming,
  type PlayerTechTile,
  getTechTile,
  getTechTileByName,
  techTileGainSourceId,
} from '../../data/techTiles'
import {
  AgentIcon,
  CardPile,
  ChoiceType,
  CustomEffect,
  FactionType,
  GainSource,
  RewardType,
  type CardSelectChoice,
  type ChoiceOption,
  type CounterChoice,
  type Card,
  type Gain,
  type GameState,
  type PendingReward,
  type Player,
  type Reward,
  GameTurn,
  TurnType,
} from '../../types/GameTypes'
import { countSpiceMustFlowCards } from '../../utils/spiceMustFlow'
import { getDreadnoughtsInConflict } from '../../utils/dreadnoughts'
import { createGainInfluenceChoice } from '../../utils/influenceChoices'
import { collectLiveIds, nextSemanticId } from '../../utils/semanticIds'
import { encodeEffectCardGainName } from '../../utils/turnGainsDisplay'
import { effectiveTechCost, playerOwnsTile, techTilesAvailableForNextReveal, tileById, tilesActivatableNow, techTileIdFromDiscardPrompt } from '../../utils/techTiles'
import { BOARD_SPACES } from '../../data/boardSpaces'
import { pushYunaSolariBonus } from '../../data/leaderAbilities/yunaSolariBonus'
import { playerHasUnitsInCombat } from '../../utils/dreadnoughts'
import {
  placeNegotiatorsFromSupply,
  recruitTroopsToGarrison,
  returnNegotiatorsToSupply,
} from '../../utils/troops'
import { validateDiscardCostSelection } from '../../utils/playAreaDisplay'
import { computeCanEndTurn } from '../../utils/endTurnState'
import { applyDrawCardsToPlayer } from '../../utils/deckDraw'
import { createCountChoice } from '../../utils/choices'

export type AcquireTechAction = {
  type: 'ACQUIRE_TECH'
  playerId: number
  tileId: TechTileId
  stackIndex: number
  negotiatorsReturned: number
  discount: number
  paySolariInsteadOfSpice?: boolean
  /** Which face-down tile in this stack becomes the new face-up top (required when >1 remain). */
  nextFaceUpTileId?: TechTileId
  /** Source that granted the acquire (signet ring, board space, …) for gains attribution. */
  acquireSource?: {
    kind: 'board-space' | 'signet-ring' | 'other'
    label: string
  }
}

export type TechNegotiatorSource = {
  type: GainSource
  id: number
  name: string
}

export type TechNegotiatorAction = {
  type: 'TECH_NEGOTIATOR'
  playerId: number
  amount: number
  source?: TechNegotiatorSource
}

export type ActivateTechAction = {
  type: 'ACTIVATE_TECH'
  playerId: number
  tileId: TechTileId
}

function shuffleInPlace<T>(arr: T[], random = Math.random): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
}

/** Shuffle 18 tile ids into 3 stacks of 6; index 0 of each stack is face-up. */
export function buildInitialIxBoard(random = Math.random): NonNullable<GameState['ixBoard']> {
  const ids = TECH_TILES.map(t => t.id)
  shuffleInPlace(ids, random)
  return buildIxBoardFromFaceUpTiles(
    [ids[0], ids[6], ids[12]] as [TechTileId, TechTileId, TechTileId],
    ids.filter(id => id !== ids[0] && id !== ids[6] && id !== ids[12]),
    random
  )
}

/** Build three stacks from chosen face-up tiles; remaining tiles shuffle into face-down rows. */
export function buildIxBoardFromFaceUpTiles(
  faceUpIds: [TechTileId, TechTileId, TechTileId],
  remainingIds?: TechTileId[],
  random = Math.random
): NonNullable<GameState['ixBoard']> {
  const unique = new Set(faceUpIds)
  if (unique.size !== 3) {
    throw new Error('buildIxBoardFromFaceUpTiles requires three distinct tile ids')
  }

  const pool =
    remainingIds ??
    TECH_TILES.map(t => t.id).filter(id => !unique.has(id))
  if (pool.length !== 15) {
    throw new Error('buildIxBoardFromFaceUpTiles requires 15 remaining tiles')
  }

  const shuffled = [...pool]
  shuffleInPlace(shuffled, random)

  return {
    stacks: faceUpIds.map((top, stackIndex) => [
      top,
      ...shuffled.slice(stackIndex * 5, stackIndex * 5 + 5),
    ]),
    nextFaceUpRevealed: {},
  }
}

/** Build sandbox Ix stacks; `null` entries are intentionally empty stacks. */
export function buildIxBoardFromSandboxStackTops(
  stackTops: Array<TechTileId | null>,
  excludedIds: TechTileId[],
  random = Math.random
): NonNullable<GameState['ixBoard']> {
  const stackSize = 6
  if (stackTops.length !== 3) {
    throw new Error('buildIxBoardFromSandboxStackTops requires three stack tops')
  }

  const faceUpIds = stackTops.filter((top): top is TechTileId => top != null)
  const unique = new Set(faceUpIds)
  if (unique.size !== faceUpIds.length) {
    throw new Error('buildIxBoardFromSandboxStackTops requires distinct face-up tile ids')
  }

  const excluded = new Set(excludedIds)
  for (const id of faceUpIds) {
    if (excluded.has(id)) {
      throw new Error('buildIxBoardFromSandboxStackTops cannot use player-owned tile ids')
    }
  }

  if (faceUpIds.length === 0) {
    return { stacks: [[], [], []], nextFaceUpRevealed: {} }
  }

  const pool = TECH_TILES.map(tile => tile.id).filter(id => !excluded.has(id) && !unique.has(id))

  const shuffled = [...pool]
  shuffleInPlace(shuffled, random)

  let poolIndex = 0
  const stacks = stackTops.map(top => {
    if (top == null) return []
    const faceDown = shuffled.slice(poolIndex, poolIndex + stackSize - 1)
    poolIndex += stackSize - 1
    return [top, ...faceDown]
  })

  return { stacks, nextFaceUpRevealed: {} }
}

function techGainSource(tileId: TechTileId): { type: GainSource; id: number; name: string } {
  const tile = getTechTile(tileId)
  return {
    type: GainSource.IX_BOARD,
    id: techTileGainSourceId(tileId),
    name: tile?.name ?? tileId,
  }
}

/** Map the reward source that granted an acquire to the gains-row title/icon. */
function acquireSourceFromAttribution(
  source: { type: GainSource; name: string } | undefined
): { kind: 'board-space' | 'signet-ring' | 'other'; label: string } | undefined {
  if (!source) return undefined
  if (source.type === GainSource.CARD && source.name === 'Signet Ring') {
    return { kind: 'signet-ring', label: source.name }
  }
  if (source.type === GainSource.BOARD_SPACE) {
    return { kind: 'board-space', label: source.name }
  }
  return { kind: 'other', label: source.name }
}

function pushGain(
  gains: Gain[],
  state: GameState,
  playerId: number,
  source: { type: GainSource; id: number; name: string },
  amount: number,
  type: RewardType
): void {
  gains.push({
    round: state.currentRound,
    playerId,
    sourceId: source.id,
    name: source.name,
    amount,
    type,
    source: source.type,
  })
}

function updatePlayer(
  state: GameState,
  playerId: number,
  updater: (player: Player) => Player
): GameState {
  return {
    ...state,
    players: state.players.map(p => (p.id === playerId ? updater(p) : p)),
  }
}

function addPendingReward(
  state: GameState,
  reward: Reward,
  source: { type: GainSource; id: number; name: string },
  isTrash = false,
  extra?: Pick<PendingReward, 'disabled' | 'requiredEffectRetreats'>
): GameState {
  const rewardId = nextSemanticId(source, 'REWARD', state.pendingRewards.map(r => r.id))
  const pendingReward: PendingReward = { id: rewardId, source, reward, isTrash, ...extra }
  return { ...state, pendingRewards: [...state.pendingRewards, pendingReward] }
}

/** Apply declarative acquireEffect and enqueue choices (influence, trash). */
export function applyTechTileAcquireEffect(
  state: GameState,
  playerId: number,
  tileId: TechTileId
): GameState {
  const tile = getTechTile(tileId)
  if (!tile?.acquireEffect) return state

  const source = techGainSource(tileId)
  const effect = tile.acquireEffect
  let next: GameState = { ...state, gains: [...state.gains] }
  const player = next.players.find(p => p.id === playerId)
  if (!player) return state

  if (effect.spice) {
    next = updatePlayer(next, playerId, p => ({ ...p, spice: p.spice + effect.spice! }))
    pushGain(next.gains, next, playerId, source, effect.spice, RewardType.SPICE)
  }
  if (effect.water) {
    next = updatePlayer(next, playerId, p => ({ ...p, water: p.water + effect.water! }))
    pushGain(next.gains, next, playerId, source, effect.water, RewardType.WATER)
  }
  if (effect.solari) {
    const buyer = next.players.find(p => p.id === playerId)
    pushGain(next.gains, next, playerId, source, effect.solari, RewardType.SOLARI)
    const bonus = buyer ? pushYunaSolariBonus(next, buyer, effect.solari, next.gains) : 0
    next = updatePlayer(next, playerId, p => ({ ...p, solari: p.solari + effect.solari! + bonus }))
  }
  if (effect.troops) {
    next = updatePlayer(next, playerId, p => recruitTroopsToGarrison(p, effect.troops!).player)
    pushGain(next.gains, next, playerId, source, effect.troops, RewardType.TROOPS)
  }
  if (effect.drawCards) {
    next = updatePlayer(next, playerId, p => {
      const drawn = applyDrawCardsToPlayer(p, effect.drawCards!)
      if (drawn.drawn > 0) {
        pushGain(next.gains, next, playerId, source, drawn.drawn, RewardType.DRAW)
      }
      return drawn
    })
  }
  if (effect.victoryPoints) {
    next = updatePlayer(next, playerId, p => ({
      ...p,
      victoryPoints: p.victoryPoints + effect.victoryPoints!,
    }))
    pushGain(next.gains, next, playerId, source, effect.victoryPoints, RewardType.VICTORY_POINTS)
  }
  if (effect.intrigueCards) {
    next = updatePlayer(next, playerId, p => ({
      ...p,
      intrigueCount: p.intrigueCount + effect.intrigueCards!,
    }))
    pushGain(next.gains, next, playerId, source, effect.intrigueCards, RewardType.INTRIGUE)
  }
  if (effect.trash) {
    next = addPendingReward(next, { trash: effect.trash }, source, true)
  }
  if (effect.influence?.chooseOne) {
    const choice = createGainInfluenceChoice(
      effect.influence,
      source,
      'Choose a faction for tech tile influence',
      []
    )
    if (tileId === TechTileId.SHUTTLE_FLEET) {
      // "Choose two" — the second pick excludes the faction chosen first.
      choice.followUpDistinctInfluence = effect.influence
    }
    const currTurn = next.currTurn
    if (currTurn?.playerId === playerId) {
      next = {
        ...next,
        currTurn: {
          ...currTurn,
          pendingChoices: [...(currTurn.pendingChoices ?? []), choice],
        },
        canEndTurn: false,
      }
    } else {
      next = addPendingReward(next, { influence: effect.influence }, source)
    }
  }

  return next
}

export function handleAcquireTech(state: GameState, action: AcquireTechAction): GameState {
  if (!state.expansions.riseOfIx) return state
  const { playerId, tileId, stackIndex, negotiatorsReturned, discount } = action

  const player = state.players.find(p => p.id === playerId)
  const tile = getTechTile(tileId)
  const ixBoard = state.ixBoard
  if (!player || !tile || !ixBoard) return state

  const stack = ixBoard.stacks[stackIndex]
  if (!stack?.length || stack[0] !== tileId) return state
  if (negotiatorsReturned < 0 || negotiatorsReturned > (player.negotiatorsOnIx ?? 0)) return state

  const pendingDiscount =
    state.pendingAcquireTech?.playerId === playerId ? state.pendingAcquireTech.discount : 0
  const paySolariInsteadOfSpice =
    action.paySolariInsteadOfSpice ??
    (state.pendingAcquireTech?.playerId === playerId
      ? state.pendingAcquireTech.paySolariInsteadOfSpice
      : false)
  const cost = effectiveTechCost(tile.cost, discount + pendingDiscount, negotiatorsReturned)
  if (paySolariInsteadOfSpice) {
    if (player.solari < cost) return state
  } else if (player.spice < cost) {
    return state
  }

  const tileSourceId = techTileGainSourceId(tileId)
  const totalDiscount = discount + pendingDiscount
  const acquireSource =
    action.acquireSource ??
    acquireSourceFromAttribution(
      state.pendingAcquireTech?.playerId === playerId ? state.pendingAcquireTech.source : undefined
    )

  const gains: Gain[] = [
    ...state.gains,
    {
      round: state.currentRound,
      playerId,
      sourceId: tileSourceId,
      name: tile.name,
      amount: 1,
      type: RewardType.TECH,
      source: GainSource.IX_BOARD,
      acquireSource,
    },
  ]
  // Record the discount badge first, then the spice/solari cost (even when a discount
  // reduces it to 0) so the gains row reads: discount → spice paid → tech tile.
  if (totalDiscount > 0) {
    gains.push({
      round: state.currentRound,
      playerId,
      sourceId: tileSourceId,
      name: tile.name,
      amount: -totalDiscount,
      type: RewardType.TECH_DISCOUNT,
      source: GainSource.IX_BOARD,
      acquireSource,
    })
  }
  gains.push({
    round: state.currentRound,
    playerId,
    sourceId: tileSourceId,
    name: tile.name,
    amount: cost > 0 ? -cost : 0,
    type: paySolariInsteadOfSpice ? RewardType.SOLARI : RewardType.SPICE,
    source: GainSource.IX_BOARD,
    showZero: cost === 0 && totalDiscount > 0,
    acquireSource,
  })
  if (negotiatorsReturned > 0) {
    gains.push({
      round: state.currentRound,
      playerId,
      sourceId: tileSourceId,
      name: tile.name,
      amount: -negotiatorsReturned,
      type: RewardType.NEGOTIATOR,
      source: GainSource.IX_BOARD,
      acquireSource,
    })
  }

  const ownedTile: PlayerTechTile = { id: tileId, faceUp: true }
  const availableForReveal = techTilesAvailableForNextReveal(ixBoard.stacks, state.players, tileId)
  let newStackForIndex: TechTileId[] = []
  if (availableForReveal.length === 1) {
    newStackForIndex = [availableForReveal[0]!]
  } else if (availableForReveal.length > 1) {
    const nextFaceUpTileId = action.nextFaceUpTileId
    if (!nextFaceUpTileId || !availableForReveal.includes(nextFaceUpTileId)) return state
    newStackForIndex = [nextFaceUpTileId]
  }
  const newStacks = ixBoard.stacks.map((s, i) => (i === stackIndex ? newStackForIndex : [...s]))
  const nextFaceUpRevealed = { ...ixBoard.nextFaceUpRevealed }
  if (newStackForIndex.length > 0) {
    nextFaceUpRevealed[stackIndex] = true
  } else {
    delete nextFaceUpRevealed[stackIndex]
  }

  let next: GameState = {
    ...state,
    gains,
    ixBoard: { ...ixBoard, stacks: newStacks, nextFaceUpRevealed },
    pendingAcquireTech: null,
    currTurn:
      state.currTurn?.playerId === playerId
        ? {
            ...state.currTurn,
            acquiredTechTiles: [
              ...(state.currTurn.acquiredTechTiles ?? []),
              { id: tileId, name: tile.name, image: tile.image, cost: tile.cost },
            ],
          }
        : state.currTurn,
    players: state.players.map(p => {
      if (p.id !== playerId) return p
      const returned = returnNegotiatorsToSupply(p, negotiatorsReturned)
      return {
        ...returned,
        spice: paySolariInsteadOfSpice ? p.spice : p.spice - cost,
        solari: paySolariInsteadOfSpice ? p.solari - cost : p.solari,
        tech: [...(p.tech ?? []), ownedTile],
      }
    }),
  }

  next = applyTechTileAcquireEffect(next, playerId, tileId)
  next = syncSpaceportAcquireToTop(next)
  return next
}

export function handleTechNegotiator(state: GameState, action: TechNegotiatorAction): GameState {
  if (!state.expansions.riseOfIx) return state
  const { playerId, amount } = action
  if (amount <= 0) return state
  const player = state.players.find(p => p.id === playerId)
  if (!player) return state

  const { player: updated, placed } = placeNegotiatorsFromSupply(player, amount)
  if (placed <= 0) return state

  const attribution = action.source ?? {
    type: GainSource.BOARD_SPACE,
    id: 0,
    name: 'Tech Negotiator',
  }
  const gains: Gain[] = [
    ...state.gains,
    {
      round: state.currentRound,
      playerId,
      sourceId: attribution.id,
      name: attribution.name,
      amount: placed,
      type: RewardType.NEGOTIATOR,
      source: attribution.type,
    },
  ]

  return {
    ...state,
    gains,
    players: state.players.map(p => (p.id === playerId ? updated : p)),
  }
}

export function applyTechNegotiatorReward(
  state: GameState,
  playerId: number,
  amount: number,
  source?: TechNegotiatorSource
): GameState {
  if (!state.expansions.riseOfIx || amount <= 0) return state
  const player = state.players.find(p => p.id === playerId)
  if (!player) return state
  const { placed } = placeNegotiatorsFromSupply(player, amount)
  if (placed <= 0) return state
  return handleTechNegotiator(state, { type: 'TECH_NEGOTIATOR', playerId, amount: placed, source })
}

export function setPendingAcquireTech(
  state: GameState,
  playerId: number,
  discount: number
): GameState {
  return { ...state, pendingAcquireTech: { playerId, discount } }
}

export function applyRoundStartTech(state: GameState): GameState {
  if (!state.expansions.riseOfIx) return state

  let next: GameState = {
    ...state,
    players: state.players.map(p => ({
      ...p,
      tech: (p.tech ?? []).map(t => ({ ...t, faceUp: true })),
      activatedTechThisRound: [],
    })),
  }

  for (const p of next.players) {
    for (const { id } of p.tech ?? []) {
      if (id === TechTileId.HOLTZMAN_ENGINE) {
        next = applyHoltzmanRoundStart(next, p.id)
      } else if (id === TechTileId.SHUTTLE_FLEET) {
        next = applyShuttleFleetRoundStart(next, p.id)
      }
    }
  }

  return syncSpaceportAcquireToTop(next)
}

function applyHoltzmanRoundStart(state: GameState, playerId: number): GameState {
  const source = { type: GainSource.TECH, id: 0, name: 'Holtzman Engine' }
  const gains = [...state.gains]
  pushGain(gains, state, playerId, source, 1, RewardType.DRAW)
  return updatePlayer(
    { ...state, gains },
    playerId,
    p => ({ ...p, handCount: p.handCount + 1 })
  )
}

function applyShuttleFleetRoundStart(state: GameState, playerId: number): GameState {
  const source = { type: GainSource.TECH, id: 0, name: 'Shuttle Fleet' }
  const gains = [...state.gains]
  pushGain(gains, state, playerId, source, 2, RewardType.SOLARI)
  return updatePlayer(
    { ...state, gains },
    playerId,
    p => ({ ...p, solari: p.solari + 2 })
  )
}

export function syncSpaceportAcquireToTop(state: GameState): GameState {
  if (!state.expansions.riseOfIx) return state
  const flags = { ...(state.acquireToTopThisRound ?? {}) }
  state.players.forEach(p => {
    if (playerOwnsTile(p, TechTileId.SPACEPORT)) {
      flags[p.id] = true
    }
  })
  return { ...state, acquireToTopThisRound: flags }
}

/** A revealed card that actually produced at least one sword this round (resolved gains, not icons). */
function cardProvidedSwords(
  gains: Gain[],
  playerId: number,
  round: number,
  cardId: number
): boolean {
  return gains.some(
    gain =>
      gain.playerId === playerId &&
      gain.round === round &&
      gain.type === RewardType.COMBAT &&
      gain.source === GainSource.CARD &&
      gain.sourceId === cardId &&
      gain.amount >= 1
  )
}

/** Revealed cards that actually provided swords this round (FAQ: resolved effects, not printed icons). */
function countRevealedSwordCards(
  gains: Gain[],
  playerId: number,
  round: number,
  revealedCardIds: number[]
): number {
  return revealedCardIds.filter(cardId => cardProvidedSwords(gains, playerId, round, cardId)).length
}

export function applyRevealTechEffects(
  state: GameState,
  playerId: number,
  revealedCards: Card[],
  persuasionCount: number,
  swordCount: number
): {
  state: GameState
  persuasionCount: number
  swordCount: number
  /** True when the Artillery tile fired on this reveal (its count may grow as choices resolve). */
  artilleryFired: boolean
} {
  if (!state.expansions.riseOfIx) {
    return { state, persuasionCount, swordCount, artilleryFired: false }
  }

  const player = state.players.find(p => p.id === playerId)
  if (!player) return { state, persuasionCount, swordCount, artilleryFired: false }

  let next = state
  let persuasion = persuasionCount
  let swords = swordCount
  let artilleryFired = false

  for (const { id } of player.tech ?? []) {
    const tile = tileById(id)
    if (!tile?.timing.includes(TechTileTiming.REVEAL)) continue

    const source = { type: GainSource.TECH, id: 0, name: tile.name }

    if (id === TechTileId.MINIMIC_FILM) {
      persuasion += 1
      next = {
        ...next,
        gains: [
          ...next.gains,
          {
            round: next.currentRound,
            playerId,
            sourceId: 0,
            name: tile.name,
            amount: 1,
            type: RewardType.PERSUASION,
            source: GainSource.TECH,
          },
        ],
      }
    }

    if (id === TechTileId.ARTILLERY) {
      artilleryFired = true
      // Counts cards that actually provided swords (a Bene Gesserit Sister that chose persuasion,
      // or a Fedaykin Death Commando without the Fremen bond, does not count).
      const swordCards = revealedCards.filter(card =>
        cardProvidedSwords(next.gains, playerId, next.currentRound, card.id)
      ).length
      if (swordCards > 0) {
        swords += swordCards
        const gains = [...next.gains]
        pushGain(gains, next, playerId, source, swordCards, RewardType.COMBAT)
        next = {
          ...next,
          gains,
          combatStrength: {
            ...next.combatStrength,
            [playerId]: (next.combatStrength[playerId] ?? 0) + swordCards,
          },
        }
      }
    }

    if (id === TechTileId.RESTRICTED_ORDINANCE && player.hasHighCouncilSeat) {
      swords += 4
      const gains = [...next.gains]
      pushGain(gains, next, playerId, source, 4, RewardType.COMBAT)
      next = {
        ...next,
        gains,
        combatStrength: {
          ...next.combatStrength,
          [playerId]: (next.combatStrength[playerId] ?? 0) + 4,
        },
      }
    }
  }

  // Disposal Facility checks the *final* persuasion total (after every Reveal tile, e.g. Minimic
  // Film's +1), so the result does not depend on the order the tiles were acquired.
  if (playerOwnsTile(player, TechTileId.DISPOSAL_FACILITY) && persuasion >= 6) {
    const tile = tileById(TechTileId.DISPOSAL_FACILITY)
    next = addPendingReward(
      next,
      { trash: 1 },
      { type: GainSource.TECH, id: 0, name: tile?.name ?? 'Disposal Facility' },
      true
    )
  }

  return { state: next, persuasionCount: persuasion, swordCount: swords, artilleryFired }
}

/**
 * Artillery counts revealed cards that actually provided swords. Reveal choices resolve after the
 * tile fires, so re-evaluate the count whenever a later card gain lands (mirrors the Imperial
 * Bashar refresh). Only turns where the tile actually fired are re-evaluated — acquiring it
 * mid-reveal (e.g. via Machine Culture) must not grant its Reveal effect retroactively. The gain
 * is created here when the tile fired with no resolved swords but a choice provided them later.
 */
export function refreshArtillerySwords(state: GameState, playerId: number): GameState {
  const player = state.players.find(p => p.id === playerId)
  if (!player || !playerOwnsTile(player, TechTileId.ARTILLERY)) return state
  const turn = state.currTurn
  if (!turn || turn.playerId !== playerId || turn.type !== TurnType.REVEAL) return state
  if (!turn.artilleryFired) return state
  const revealedCardIds = turn.revealedCardIds ?? []
  if (revealedCardIds.length === 0) return state

  const tileName = getTechTile(TechTileId.ARTILLERY)?.name
  if (!tileName) return state

  const index = state.gains.findIndex(
    gain =>
      gain.playerId === playerId &&
      gain.round === state.currentRound &&
      gain.type === RewardType.COMBAT &&
      gain.source === GainSource.TECH &&
      gain.name === tileName
  )
  const applied = index >= 0 ? state.gains[index].amount : 0
  const next = countRevealedSwordCards(state.gains, playerId, state.currentRound, revealedCardIds)
  if (next === applied) return state

  const current = state.combatStrength[playerId] ?? player.combatValue ?? 0
  const nextStrength = Math.max(0, current + (next - applied))
  const gains =
    index >= 0
      ? state.gains.map((gain, i) => (i === index ? { ...gain, amount: next } : gain))
      : [
          ...state.gains,
          {
            round: state.currentRound,
            playerId,
            sourceId: 0,
            name: tileName,
            amount: next,
            type: RewardType.COMBAT,
            source: GainSource.TECH,
          },
        ]
  return {
    ...state,
    gains,
    combatStrength: { ...state.combatStrength, [playerId]: nextStrength },
    players: state.players.map(p => (p.id === playerId ? { ...p, combatValue: nextStrength } : p)),
  }
}

/**
 * Detonation Devices option for the conflict winner's dreadnought-control choice.
 *
 * The tile reads "+1 VP and return the dreadnought to supply, or take control normally",
 * so it must be offered *alongside* the control-space options (mutually exclusive) rather
 * than as a separate later choice — the mandatory control choice would otherwise consume
 * the dreadnought before the tile could fire.
 */
export function detonationDevicesOption(
  state: GameState,
  playerId: number
): ChoiceOption | undefined {
  if (!state.expansions.riseOfIx) return undefined
  const player = state.players.find(p => p.id === playerId)
  if (!player || !playerOwnsTile(player, TechTileId.DETONATION_DEVICES)) return undefined
  if (getDreadnoughtsInConflict(player) <= 0) return undefined
  return {
    // The +1 VP is applied together with the dreadnought return in
    // `applyConflictChoiceReward`, so the two can never happen independently.
    reward: { custom: CustomEffect.DETONATION_DEVICES },
    rewardLabel: '+1 VP and return dreadnought to supply',
  }
}

export function applyAfterConflictTechEffects(
  state: GameState,
  winnerIds: number[]
): GameState {
  if (!state.expansions.riseOfIx || winnerIds.length === 0) return state

  let next = state
  for (const winnerId of winnerIds) {
    const player = next.players.find(p => p.id === winnerId)
    if (!player) continue

    if (playerOwnsTile(player, TechTileId.WINDTRAPS)) {
      const source = { type: GainSource.TECH, id: 0, name: 'Windtraps' }
      const gains = [...next.gains]
      pushGain(gains, next, winnerId, source, 1, RewardType.WATER)
      next = updatePlayer({ ...next, gains }, winnerId, p => ({ ...p, water: p.water + 1 }))
    }
  }
  return next
}

export function applyEndgameTechScoring(state: GameState): GameState {
  if (!state.expansions.riseOfIx) return state

  // Chaumurky ("win tiebreakers") is resolved by tile ownership in
  // `utils/endgameResolution.ts`, not by inflating the spice tiebreaker.
  const next = state
  const gains = [...next.gains]
  const players = next.players.map(p => {
    let vp = p.victoryPoints

    if (playerOwnsTile(p, TechTileId.HOLTZMAN_ENGINE) && countSpiceMustFlowCards(p) >= 2) {
      vp += 1
      pushGain(gains, next, p.id, { type: GainSource.TECH, id: 0, name: 'Holtzman Engine' }, 1, RewardType.VICTORY_POINTS)
    }

    if (playerOwnsTile(p, TechTileId.MEMOCORDERS)) {
      const factions = [
        FactionType.EMPEROR,
        FactionType.SPACING_GUILD,
        FactionType.BENE_GESSERIT,
        FactionType.FREMEN,
      ]
      if (factions.every(f => (next.factionInfluence[f]?.[p.id] ?? 0) >= 3)) {
        vp += 1
        pushGain(gains, next, p.id, { type: GainSource.TECH, id: 0, name: 'Memocorders' }, 1, RewardType.VICTORY_POINTS)
      }
    }

    if (playerOwnsTile(p, TechTileId.SPY_SATELLITES)) {
      const factions = [
        FactionType.EMPEROR,
        FactionType.SPACING_GUILD,
        FactionType.BENE_GESSERIT,
        FactionType.FREMEN,
      ]
      const lowInfluence = factions.filter(f => (next.factionInfluence[f]?.[p.id] ?? 0) <= 1).length
      if (lowInfluence > 0) {
        vp += lowInfluence
        pushGain(
          gains,
          next,
          p.id,
          { type: GainSource.TECH, id: 0, name: 'Spy Satellites' },
          lowInfluence,
          RewardType.VICTORY_POINTS
        )
      }
    }

    return vp !== p.victoryPoints ? { ...p, victoryPoints: vp } : p
  })

  return { ...next, players, gains }
}

export function applyTroopTransportsToFreighterReward(
  state: GameState,
  playerId: number,
  baseTroops: number
): Reward {
  const player = state.players.find(p => p.id === playerId)
  if (!player || !playerOwnsTile(player, TechTileId.TROOP_TRANSPORTS)) {
    return { troops: baseTroops }
  }
  return { troops: baseTroops + 1, deployTroops: baseTroops + 1 }
}

export function claimAcquireTechReward(
  state: GameState,
  playerId: number,
  discount: number,
  paySolariInsteadOfSpice = false,
  source?: { type: GainSource; id: number; name: string }
): GameState {
  return {
    ...state,
    pendingAcquireTech: { playerId, discount, paySolariInsteadOfSpice, source },
  }
}

const EMPEROR_SPACE_IDS = new Set(
  BOARD_SPACES.filter(
    s => s.agentIcon === AgentIcon.EMPEROR || s.influence?.faction === FactionType.EMPEROR
  ).map(s => s.id)
)

function cardGainSource(cardId: number, cardName: string): {
  type: GainSource
  id: number
  name: string
} {
  return { type: GainSource.CARD, id: cardId, name: cardName }
}

export function applyBountyInfiltrationBonus(
  state: GameState,
  playerId: number,
  source: { type: GainSource; id: number; name: string }
): GameState {
  const usedInfiltrate = Boolean(state.infiltrateIgnoreOccupancyOnce?.[playerId])
  const spaceId = state.currTurn?.agentSpaceId
  if (!usedInfiltrate || spaceId == null) return state
  const occupants = state.occupiedSpaces[spaceId] ?? []
  const opponentOccupied = occupants.some(id => id !== playerId)
  if (!opponentOccupied) return state

  const player = state.players.find(p => p.id === playerId)
  const gains = [
    ...state.gains,
    {
      round: state.currentRound,
      playerId,
      sourceId: source.id,
      name: source.name,
      amount: 2,
      type: RewardType.SOLARI,
      source: source.type,
    },
  ]
  const bonus = player ? pushYunaSolariBonus(state, player, 2, gains) : 0
  return updatePlayer({ ...state, gains }, playerId, p => ({ ...p, solari: p.solari + 2 + bonus }))
}

/** Guild Accord: Heighliner costs 2 spice less this turn. */
export function applyGuildAccordDiscount(state: GameState, playerId: number): GameState {
  return {
    ...state,
    heighlinerDiscountThisTurn: {
      ...(state.heighlinerDiscountThisTurn ?? {}),
      [playerId]: 2,
    },
  }
}

export function heighlinerDiscountForPlayer(state: GameState, playerId: number): number {
  return state.heighlinerDiscountThisTurn?.[playerId] ?? 0
}

/** Web of Power agent box: per-faction 2× influence rewards. */
export function applyWebOfPower(state: GameState, playerId: number, cardId: number, cardName: string): GameState {
  const have2 = (f: FactionType) => (state.factionInfluence[f]?.[playerId] ?? 0) >= 2
  const source = cardGainSource(cardId, cardName)
  let next = { ...state, gains: [...state.gains] }

  if (have2(FactionType.EMPEROR)) {
    const player = next.players.find(p => p.id === playerId)
    pushGain(next.gains, next, playerId, source, 2, RewardType.SOLARI)
    const bonus = player ? pushYunaSolariBonus(next, player, 2, next.gains) : 0
    next = updatePlayer(next, playerId, p => ({ ...p, solari: p.solari + 2 + bonus }))
  }
  if (have2(FactionType.SPACING_GUILD)) {
    next = updatePlayer(next, playerId, p => ({ ...p, handCount: p.handCount + 1 }))
    pushGain(next.gains, next, playerId, source, 1, RewardType.DRAW)
  }
  if (have2(FactionType.FREMEN)) {
    next = updatePlayer(next, playerId, p => ({ ...p, water: p.water + 1 }))
    pushGain(next.gains, next, playerId, source, 1, RewardType.WATER)
  }
  return next
}

/** Weirding Way: allow one extra turn before rotation. */
export function applyWeirdingWayExtraTurn(
  state: GameState,
  playerId: number,
  cardId: number,
  cardName: string,
  /** When set (e.g. PLACE_AGENT), append the history gain here — that path commits this array, not `state.gains`. */
  gainsOut?: Gain[]
): GameState {
  if (!state.currTurn) return state
  const source = cardGainSource(cardId, cardName)
  if (gainsOut) {
    pushGain(gainsOut, state, playerId, source, 1, RewardType.EXTRA_TURN)
  } else {
    const gains = [...state.gains]
    pushGain(gains, state, playerId, source, 1, RewardType.EXTRA_TURN)
    state = { ...state, gains }
  }
  return {
    ...state,
    currTurn: { ...state.currTurn, extraTurnAllowed: true },
  }
}

/**
 * Other cards that actually provided one or more swords this turn. The FAQ is explicit that the
 * Reveal box only counts cards that really produced swords — a Bene Gesserit Sister that chose
 * persuasion, or a Fedaykin Death Commando without the Fremen bond, does not count.
 */
export function countOtherSwordCards(
  gains: Gain[],
  playerId: number,
  round: number,
  excludeSourceId: number
): number {
  const sources = new Set<number>()
  for (const gain of gains) {
    if (gain.playerId !== playerId || gain.round !== round) continue
    if (gain.type !== RewardType.COMBAT || gain.source !== GainSource.CARD) continue
    if (gain.sourceId === excludeSourceId) continue
    if (gain.amount < 1) continue
    sources.add(gain.sourceId)
  }
  return sources.size
}

/** Imperial Bashar reveal: +2 combat + 1 per other revealed card that provided swords this turn. */
export function applyImperialBasharSwords(
  state: GameState,
  playerId: number,
  cardId: number,
  cardName: string,
  /** Working gains log for this turn — only resolved sword gains count. */
  resolvedGains: Gain[] = state.gains
): GameState {
  const swordCards = countOtherSwordCards(resolvedGains, playerId, state.currentRound, cardId)
  const bonus = 2 + swordCards
  const source = cardGainSource(cardId, cardName)
  const gains = [...state.gains]
  pushGain(gains, state, playerId, source, bonus, RewardType.COMBAT)
  return {
    ...state,
    gains,
    combatStrength: {
      ...state.combatStrength,
      [playerId]: (state.combatStrength[playerId] ?? 0) + bonus,
    },
  }
}

/** Imperial Shock Trooper: +2 combat, or +5 if agent on Emperor space. */
export function applyShockTrooperBonus(
  state: GameState,
  playerId: number,
  cardId: number,
  cardName: string
): GameState {
  const onEmSpace = Object.entries(state.occupiedSpaces).some(
    ([sid, occ]) => occ.includes(playerId) && EMPEROR_SPACE_IDS.has(Number(sid))
  )
  const bonus = onEmSpace ? 5 : 2
  const source = cardGainSource(cardId, cardName)
  const gains = [...state.gains]
  pushGain(gains, state, playerId, source, bonus, RewardType.COMBAT)
  return {
    ...state,
    gains,
    combatStrength: {
      ...state.combatStrength,
      [playerId]: (state.combatStrength[playerId] ?? 0) + bonus,
    },
  }
}

/** Full-Scale Assault: +3 combat per dreadnought in conflict. */
export function applyFullScaleDreadSwords(
  state: GameState,
  playerId: number,
  cardId: number,
  cardName: string
): GameState {
  const player = state.players.find(p => p.id === playerId)
  if (!player || !playerHasUnitsInCombat(state, playerId)) return state
  const dCount = getDreadnoughtsInConflict(player)
  if (dCount <= 0) return state
  const bonus = dCount * 3
  const source = cardGainSource(cardId, cardName)
  const gains = [...state.gains]
  pushGain(gains, state, playerId, source, bonus, RewardType.COMBAT)
  return {
    ...state,
    gains,
    combatStrength: {
      ...state.combatStrength,
      [playerId]: (state.combatStrength[playerId] ?? 0) + bonus,
    },
  }
}

/** Ixian Engineer: optional trash-for-VP when player owns 3+ tech. */
export function applyIxianEngineerVp(
  state: GameState,
  playerId: number,
  cardId: number,
  cardName: string
): GameState {
  const player = state.players.find(p => p.id === playerId)
  if (!player || (player.tech?.length ?? 0) < 3) return state
  const source = cardGainSource(cardId, cardName)
  return addPendingReward(state, { trashThisCard: true, victoryPoints: 1 }, source, true)
}

/** Negotiated Withdrawal: retreat 3 troops to gain influence (choice). */
export function applyNegotiatedWithdrawal(
  state: GameState,
  playerId: number,
  cardId: number,
  cardName: string
): GameState {
  const source = cardGainSource(cardId, cardName)
  const currentTurn = state.currTurn?.playerId === playerId ? state.currTurn : undefined
  const retreatsUsed = currentTurn?.effectRetreatsUsed ?? 0
  // Each copy requires another 3 retreats; the allowance is granted per copy.
  const sameCardGates = state.pendingRewards.filter(
    r => r.requiredEffectRetreats !== undefined && r.source.name === source.name
  ).length
  const requiredRetreats = retreatsUsed + 3 * (sameCardGates + 1)
  let next = addPendingReward(
    state,
    {
      retreatTroops: 3,
      influence: {
        chooseOne: true as const,
        amounts: [
          { faction: FactionType.EMPEROR, amount: 1 },
          { faction: FactionType.SPACING_GUILD, amount: 1 },
          { faction: FactionType.BENE_GESSERIT, amount: 1 },
          { faction: FactionType.FREMEN, amount: 1 },
        ],
      },
    },
    source,
    false,
    {
      requiredEffectRetreats: requiredRetreats,
      disabled: retreatsUsed < requiredRetreats,
    }
  )
  // The retreat is the cost of the influence, so the allowance is available up front
  // (including on Reveal, where the turn object is created by REVEAL_CARDS).
  if (state.currTurn?.playerId === playerId || !state.currTurn) {
    next = {
      ...next,
      currTurn: {
        type: TurnType.REVEAL,
        ...(state.currTurn?.playerId === playerId ? state.currTurn : {}),
        playerId,
        effectRetreatAllowance:
          (currentTurn?.effectRetreatAllowance ?? 0) + 3,
      },
    }
  }
  return next
}

/** Desert Ambush (agent): each troop deployed this turn may force one enemy unit to retreat. */
export function applyDesertAmbush(state: GameState, playerId: number): GameState {
  if (!state.currTurn || state.currTurn.playerId !== playerId) return state
  return {
    ...state,
    currTurn: { ...state.currTurn, desertAmbushActive: true },
  }
}

export function markMandatoryDeploy(state: GameState): GameState {
  if (!state.currTurn) return state
  return {
    ...state,
    currTurn: { ...state.currTurn, mandatoryDeployTroops: true },
  }
}

export function consumeExtraTurn(state: GameState): GameState {
  return {
    ...state,
    currTurn: null,
    canEndTurn: false,
    heighlinerDiscountThisTurn: {},
  }
}

export function shouldConsumeExtraTurn(state: GameState): boolean {
  return Boolean(state.currTurn?.extraTurnAllowed)
}

function techActivationSource(tileId: TechTileId): { type: GainSource; id: number; name: string } {
  const tile = getTechTile(tileId)
  return { type: GainSource.TECH, id: 0, name: tile?.name ?? tileId }
}

function markTileActivated(
  state: GameState,
  playerId: number,
  tileId: TechTileId,
  opts: { remove?: boolean } = {}
): GameState {
  let next = state
  if (opts.remove) {
    const tile = getTechTile(tileId)
    if (tile) {
      next = {
        ...state,
        gains: [
          ...state.gains,
          {
            round: state.currentRound,
            playerId,
            sourceId: techTileGainSourceId(tileId),
            name: tile.name,
            amount: -1,
            type: RewardType.TRASH,
            source: GainSource.TECH,
          },
        ],
      }
    }
  }
  return updatePlayer(next, playerId, p => {
    if (opts.remove) {
      const tech = (p.tech ?? []).filter(t => t.id !== tileId)
      const techTrash = [...(p.techTrash ?? []), { id: tileId, faceUp: true }]
      return {
        ...p,
        tech,
        techTrash,
        activatedTechThisRound: [...(p.activatedTechThisRound ?? []), tileId],
      }
    }
    return {
      ...p,
      tech: (p.tech ?? []).map(t => (t.id === tileId ? { ...t, faceUp: false } : t)),
      activatedTechThisRound: [...(p.activatedTechThisRound ?? []), tileId],
    }
  })
}

function revertTileActivated(state: GameState, playerId: number, tileId: TechTileId): GameState {
  return updatePlayer(state, playerId, p => ({
    ...p,
    tech: (p.tech ?? []).map(t => (t.id === tileId ? { ...t, faceUp: true } : t)),
    techTrash: (p.techTrash ?? []).filter(t => t.id !== tileId),
    activatedTechThisRound: (p.activatedTechThisRound ?? []).filter(id => id !== tileId),
  }))
}

export function repairLegacyTechDiscardState(state: GameState): GameState {
  const currTurn = state.currTurn
  if (!currTurn) return state

  const pending = currTurn.pendingChoices ?? []
  const legacyChoices = pending.filter(
    (choice): choice is CardSelectChoice =>
      choice.type === ChoiceType.CARD_SELECT && techTileIdFromDiscardPrompt(choice.prompt) != null
  )
  if (legacyChoices.length === 0) return state

  const remaining = pending.filter(choice => !legacyChoices.includes(choice as CardSelectChoice))
  let next: GameState = {
    ...state,
    currTurn: { ...currTurn, pendingChoices: remaining },
    canEndTurn: computeCanEndTurn({
      ...state,
      currTurn: { ...currTurn, pendingChoices: remaining },
    }),
  }

  for (const choice of legacyChoices) {
    const tileId = techTileIdFromDiscardPrompt(choice.prompt)
    if (tileId) {
      next = revertTileActivated(next, currTurn.playerId, tileId)
    }
  }
  return next
}

function applyFlagshipActivation(
  state: GameState,
  playerId: number,
  source: { type: GainSource; id: number; name: string }
): GameState {
  const player = state.players.find(p => p.id === playerId)
  if (!player || player.solari < 4) return state
  const gains = [...state.gains]
  pushGain(gains, state, playerId, source, -4, RewardType.SOLARI)
  pushGain(gains, state, playerId, source, 3, RewardType.TROOPS)
  return updatePlayer({ ...state, gains }, playerId, p => {
    const recruited = recruitTroopsToGarrison({ ...p, solari: p.solari - 4 }, 3)
    return recruited.player
  })
}

function applyTrainingDronesActivation(
  state: GameState,
  playerId: number,
  source: { type: GainSource; id: number; name: string }
): GameState {
  const gains = [...state.gains]
  pushGain(gains, state, playerId, source, 1, RewardType.TROOPS)
  return updatePlayer({ ...state, gains }, playerId, p => recruitTroopsToGarrison(p, 1).player)
}

/** Discard a deck card (hand composition unknown), then draw `drawCards`. */
function discardToDraw(
  state: GameState,
  playerId: number,
  cardId: number,
  source: { type: GainSource; id: number; name: string },
  drawCards: number
): GameState {
  const player = state.players.find(p => p.id === playerId)
  if (!player) return state
  if (!validateDiscardCostSelection(player, 1, [cardId])) return state

  const deck = [...player.deck]
  const idx = deck.findIndex(c => c.id === cardId)
  if (idx === -1) return state

  const discardPile = [...player.discardPile]
  const [removed] = deck.splice(idx, 1)
  discardPile.push(removed)


  let handCount = Math.max(0, player.handCount - 1)
  const drawResult = applyDrawCardsToPlayer({ deck, discardPile, handCount }, drawCards)
  deck.splice(0, deck.length, ...drawResult.deck)
  discardPile.splice(0, discardPile.length, ...drawResult.discardPile)
  handCount = drawResult.handCount
  const drawn = drawResult.drawn

  const gains = [...state.gains]
  const tileId = getTechTileByName(source.name)?.id
  gains.push({
    round: state.currentRound,
    playerId,
    sourceId: tileId ? techTileGainSourceId(tileId) : source.id,
    cardId: removed.id,
    name: encodeEffectCardGainName(source.name, removed.name),
    amount: -1,
    type: RewardType.DISCARD,
    source: source.type,
  })
  if (drawn > 0) {
    pushGain(gains, state, playerId, source, drawn, RewardType.DRAW)
  }

  return updatePlayer({ ...state, gains }, playerId, p => ({
    ...p,
    deck,
    discardPile,
    handCount,
  }))
}

export function applySonicSnoopers(
  state: GameState,
  playerId: number,
  count?: number
): GameState {
  const source = techActivationSource(TechTileId.SONIC_SNOOPERS)
  if (count === undefined) {
    const intrCount = state.players.find(p => p.id === playerId)?.intrigueCount ?? 0
    const countChoice: CounterChoice = {
      ...createCountChoice(
        nextSemanticId(source, 'SONIC-SNOOPERS-COUNT', collectLiveIds(state)),
        source,
        0,
        0,
        intrCount,
        '',
      ),
      onResolve: (count: number) => ({
        type: 'CUSTOM_EFFECT',
        playerId,
        customEffect: CustomEffect.SONIC_SNOOPERS,
        data: { count },
      }),
    }
    // Tech tiles can be activated as a free action before the turn object exists (same as
    // Counterattack played first), so create a base ACTION turn instead of dropping the choice.
    const turn = state.currTurn ?? { playerId, type: TurnType.ACTION }
    return {
      ...state,
      currTurn: {
        ...turn,
        pendingChoices: [...(turn.pendingChoices ?? []), countChoice],
      },
    }
  }

  const intrigueCount = count
  if (intrigueCount <= 0) return state
  const player = state.players.find(p => p.id === playerId)
  if (!player || player.intrigueCount < intrigueCount) return state
  //noop
  const gains = [...state.gains]
  pushGain(gains, state, playerId, source, -intrigueCount, RewardType.INTRIGUE)
  pushGain(gains, state, playerId, source, intrigueCount, RewardType.INTRIGUE)
  return { ...state, gains }
}


function applySpySatellitesActivation(
  state: GameState,
  playerId: number,
  source: { type: GainSource; id: number; name: string }
): GameState {
  const player = state.players.find(p => p.id === playerId)
  if (!player || player.spice < 3) return state
  const gains = [...state.gains]
  pushGain(gains, state, playerId, source, -3, RewardType.SPICE)
  pushGain(gains, state, playerId, source, 1, RewardType.VICTORY_POINTS)
  return updatePlayer({ ...state, gains }, playerId, p => ({
    ...p,
    spice: p.spice - 3,
    victoryPoints: p.victoryPoints + 1,
  }))
}

export type ActivateTechDiscardAction = {
  type: 'ACTIVATE_TECH_DISCARD'
  playerId: number
  tileId: TechTileId
  cardIds: number[]
}

export function applyHoloprojectorsDiscard(
  state: GameState,
  playerId: number,
  cardIds: number[]
): GameState {
  if (cardIds.length !== 1) return state
  if (!tilesActivatableNow(state, playerId).some(t => t.id === TechTileId.HOLOPROJECTORS)) return state
  const player = state.players.find(p => p.id === playerId)
  if (!player || !validateDiscardCostSelection(player, 1, cardIds)) return state
  const applied = discardToDraw(
    state,
    playerId,
    cardIds[0],
    techActivationSource(TechTileId.HOLOPROJECTORS),
    1
  )
  if (applied === state) return state
  return markTileActivated(applied, playerId, TechTileId.HOLOPROJECTORS)
}

export function applyInvasionShipsDiscard(
  state: GameState,
  playerId: number,
  cardIds: number[]
): GameState {
  if (cardIds.length !== 1) return state
  if (!tilesActivatableNow(state, playerId).some(t => t.id === TechTileId.INVASION_SHIPS)) return state
  const player = state.players.find(p => p.id === playerId)
  if (!player || !validateDiscardCostSelection(player, 1, cardIds)) return state
  const applied = discardToDraw(
    state,
    playerId,
    cardIds[0],
    techActivationSource(TechTileId.INVASION_SHIPS),
    0
  )
  if (applied === state) return state
  const withInfiltrate = {
    ...applied,
    infiltrateIgnoreOccupancyOnce: {
      ...(applied.infiltrateIgnoreOccupancyOnce ?? {}),
      [playerId]: true,
    },
  }
  return markTileActivated(withInfiltrate, playerId, TechTileId.INVASION_SHIPS)
}

export function handleActivateTechDiscard(
  state: GameState,
  action: ActivateTechDiscardAction
): GameState {
  if (!state.expansions.riseOfIx) return state
  switch (action.tileId) {
    case TechTileId.HOLOPROJECTORS:
      return applyHoloprojectorsDiscard(state, action.playerId, action.cardIds)
    case TechTileId.INVASION_SHIPS:
      return applyInvasionShipsDiscard(state, action.playerId, action.cardIds)
    default:
      return state
  }
}

export function handleActivateTech(state: GameState, action: ActivateTechAction): GameState {
  if (!state.expansions.riseOfIx) return state
  const { playerId, tileId } = action
  if (!tilesActivatableNow(state, playerId).some(t => t.id === tileId)) return state

  const source = techActivationSource(tileId)

  switch (tileId) {
    case TechTileId.FLAGSHIP: {
      const applied = applyFlagshipActivation(state, playerId, source)
      if (applied === state) return state
      return markTileActivated(applied, playerId, tileId)
    }
    case TechTileId.TRAINING_DRONES: {
      const applied = applyTrainingDronesActivation(state, playerId, source)
      return markTileActivated(applied, playerId, tileId)
    }
    case TechTileId.HOLOPROJECTORS:
    case TechTileId.INVASION_SHIPS:
      // Discard-cost tech tiles commit in ACTIVATE_TECH_DISCARD after the player picks a card.
      return state
    case TechTileId.SPY_SATELLITES: {
      const applied = applySpySatellitesActivation(state, playerId, source)
      if (applied === state) return state
      return markTileActivated(applied, playerId, tileId, { remove: true })
    }
    case TechTileId.SONIC_SNOOPERS: {
      // Trash the tile, then ask how many intrigue cards to cycle (single choice).
      const marked = markTileActivated(state, playerId, tileId, { remove: true })
      return applySonicSnoopers(marked, playerId)
    }
    default:
      return state
  }
}
