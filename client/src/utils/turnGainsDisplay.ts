import { AgentIcon, Gain, GainSource, GameState, GameTurn, RewardType } from '../types/GameTypes'
import { BOARD_SPACES } from '../data/boardSpaces'
import {
  catalogDeckCardImageById,
  catalogDeckCardNameById,
  catalogIntrigueImageById,
  catalogIntrigueNameById,
} from './cardCatalogLookup'
import { factionFromInfluenceGainName, sourceTitleFromInfluenceGainName } from './influenceDisplay'
import {
  TechTileId,
  getTechTile,
  getTechTileByName,
  techTileFromGainSourceId,
  techTileGainSourceId,
} from '../data/techTiles'

export interface AggregatedResourceGain {
  type: RewardType | string
  amount: number
  name?: string
  cardId?: number
  /** Keep a zero-amount gain visible (e.g. spice cost fully covered by a tech discount). */
  showZero?: boolean
}

export interface ResourceTypeTotal {
  type: RewardType
  net: number
  gained: number
  spent: number
}

export interface InfluenceTypeTotal {
  faction: string
  net: number
  gained: number
  lost: number
}

export interface CardTypeTotal {
  cardId: number
  name: string
  count: number
}

export interface TurnGainTotals {
  resources: ResourceTypeTotal[]
  influence: InfluenceTypeTotal[]
  cards: CardTypeTotal[]
}

/**
 * Reveal-turn commons: persuasion and swords (daggers) show as totals,
 * not as a per-card row. Other reveal effects keep the card title.
 */
export const REVEAL_POOLED_REWARD_TYPES: ReadonlySet<RewardType> = new Set([
  RewardType.PERSUASION,
  RewardType.COMBAT,
])

export function isRevealPooledRewardType(type: RewardType | string): boolean {
  return type === RewardType.PERSUASION || type === RewardType.COMBAT
}

export function splitRevealPooledGains(gains: Gain[]): { pooled: Gain[]; specifics: Gain[] } {
  const pooled: Gain[] = []
  const specifics: Gain[] = []
  for (const gain of gains) {
    if (isRevealPooledRewardType(gain.type)) pooled.push(gain)
    else specifics.push(gain)
  }
  return { pooled, specifics }
}

export type PooledSourceKind = 'card' | 'intrigue' | 'tech' | 'text'

export interface PooledSourceContribution {
  key: string
  kind: PooledSourceKind
  title: string
  amount: number
  image?: string
  cardId?: number
}

const TECH_GAIN_TITLE_PREFIX = 'Tech: '

function pooledSourceKind(source: GainSource): PooledSourceKind {
  if (source === GainSource.CARD) return 'card'
  if (source === GainSource.INTRIGUE) return 'intrigue'
  if (source === GainSource.TECH || source === GainSource.IX_BOARD) return 'tech'
  return 'text'
}

function pooledSourceTitle(group: TurnGainSourceGroup): string {
  const sample = group.gains[0]
  if (sample?.source === GainSource.HIGH_COUNCIL) return 'High Council'
  if (group.title.startsWith(TECH_GAIN_TITLE_PREFIX)) {
    return group.title.slice(TECH_GAIN_TITLE_PREFIX.length)
  }
  return group.title
}

function pooledSourceImage(
  kind: PooledSourceKind,
  sample: Gain,
  title: string
): string | undefined {
  if (kind === 'card') return catalogDeckCardImageById(sample.sourceId)
  if (kind === 'intrigue') return catalogIntrigueImageById(sample.sourceId)
  if (kind === 'tech') {
    const tile =
      getTechTile(techIdentityForGain(sample) as TechTileId) ?? getTechTileByName(title)
    return tile?.image || undefined
  }
  return undefined
}

/**
 * Reveal-turn pooled total breakdown (cards, intrigue, tech, High Council) for one reward type.
 * Feeds the persuasion and combat rows of the alt-zoom preview.
 */
function getPooledSourceContributions(
  gains: Gain[],
  type: RewardType
): PooledSourceContribution[] {
  const typedGains = gains.filter(gain => gain.type === type && gain.amount !== 0)
  if (typedGains.length === 0) return []

  const order: string[] = []
  const grouped = new Map<string, Gain[]>()
  for (const gain of typedGains) {
    const key =
      gain.source === GainSource.TECH || gain.source === GainSource.IX_BOARD
        ? `${gain.source}:${techIdentityForGain(gain)}:${gain.playerId}`
        : `${gain.source}:${gain.sourceId}:${gain.playerId}`
    const existing = grouped.get(key)
    if (existing) {
      existing.push(gain)
    } else {
      order.push(key)
      grouped.set(key, [gain])
    }
  }

  return order
    .map((key): PooledSourceContribution | null => {
      const groupGains = grouped.get(key)
      if (!groupGains) return null
      const sample = groupGains[0]
      const amount = groupGains.reduce((sum, gain) => sum + gain.amount, 0)
      if (!sample || amount === 0) return null
      const kind = pooledSourceKind(sample.source)
      const title = pooledSourceTitle({
        key,
        title: abilityTitleForGain(sample) ?? sample.name,
        gains: groupGains,
      })
      const image = pooledSourceImage(kind, sample, title)
      return {
        key,
        kind,
        title,
        amount,
        image,
        cardId: kind === 'card' || kind === 'intrigue' ? sample.sourceId : undefined,
      } satisfies PooledSourceContribution
    })
    .filter((entry): entry is PooledSourceContribution => entry != null)
}

/** Reveal-turn persuasion total breakdown (cards, intrigue, tech, High Council). */
export function getPersuasionSourceContributions(gains: Gain[]): PooledSourceContribution[] {
  return getPooledSourceContributions(gains, RewardType.PERSUASION)
}

/**
 * Reveal-turn combat (swords) total breakdown. Each source shows the swords it actually
 * provided — e.g. Imperial Bashar shows its full 2 + bonus, not the cards it counted.
 */
export function getCombatSourceContributions(gains: Gain[]): PooledSourceContribution[] {
  return getPooledSourceContributions(gains, RewardType.COMBAT)
}

/** Display order for net resource totals in turn history. */
export const TURN_TOTAL_RESOURCE_ORDER: RewardType[] = [
  RewardType.PERSUASION,
  RewardType.SPICE,
  RewardType.WATER,
  RewardType.SOLARI,
  RewardType.TROOPS,
  RewardType.DRAW,
  RewardType.INTRIGUE,
  RewardType.COMBAT,
  RewardType.DEPLOY,
  RewardType.DREADNOUGHT,
  RewardType.VICTORY_POINTS,
  RewardType.MENTAT,
  RewardType.AGENT,
  RewardType.SWORDMASTER,
  RewardType.EXTRA_TURN,
  RewardType.CONTROL,
  RewardType.DISCARD,
  RewardType.TRASH,
  RewardType.RECALL,
]

export interface TurnGainSourceGroup {
  key: string
  title: string
  gains: Gain[]
}

/** Icon beside a turn-history source group title (shipping, unload, signet ring, etc.). */
export function getGainGroupIcon(group: TurnGainSourceGroup): string | null {
  if (group.title === 'Shipping track' || /^Shipping [123]$/.test(group.title)) {
    return '/icon/shipping.png'
  }
  if (
    group.title === 'Signet Ring' ||
    group.gains.some(gain => gain.name === 'Signet Ring') ||
    group.gains.some(gain => gain.acquireSource?.kind === 'signet-ring')
  ) {
    return '/icon/ring.png'
  }
  if (group.gains.some(gain => gain.name?.includes('(Unload)'))) {
    return '/icon/unload.png'
  }
  return null
}

/** Agent symbol required by the board space a gain group came from, if any. */
export function getGainGroupAgentIcon(group: TurnGainSourceGroup): AgentIcon | null {
  for (const gain of group.gains) {
    if (gain.acquireSource?.kind === 'board-space') {
      const space = BOARD_SPACES.find(candidate => candidate.name === gain.acquireSource!.label)
      if (space) return space.agentIcon
    }
    if (gain.source !== GainSource.BOARD_SPACE) continue
    const space = BOARD_SPACES.find(candidate => candidate.id === gain.sourceId)
    if (space) return space.agentIcon
  }
  // Some board-space abilities (e.g. the High Council seat) are titled after the
  // space but recorded under their own source, so match those by title. Card
  // groups are excluded so a card sharing a space name (Foldspace) is not
  // mislabelled with that space's symbol.
  if (group.gains.some(gain => gain.source === GainSource.CARD)) return null
  return BOARD_SPACES.find(space => space.name === group.title)?.agentIcon ?? null
}

/** Merged opponent discards — one horizontal row, no per-card titles. */
export const INLINE_DISCARDS_GROUP_KEY = 'inline-discards'

/** Retreat allowance is not a resource gain; actual retreats use troopsRetreatedFromConflict. */
export function excludeRetreatAllowanceGains(gains: Gain[]): Gain[] {
  return gains.filter(gain => gain.type !== RewardType.RETREAT)
}

export function groupGainsForDisplay(
  gains: Gain[],
  options?: { inlineDiscards?: boolean }
): TurnGainSourceGroup[] {
  const visible = excludeRetreatAllowanceGains(gains)
  if (!options?.inlineDiscards) return groupGainsBySource(visible)

  const discardGains = visible.filter(gain => gain.type === RewardType.DISCARD)
  const otherGains = visible.filter(gain => gain.type !== RewardType.DISCARD)
  const groups = groupGainsBySource(otherGains)

  if (discardGains.length > 0) {
    groups.push({ key: INLINE_DISCARDS_GROUP_KEY, title: '', gains: discardGains })
  }

  return groups
}

export interface OtherPlayerTurnGains {
  playerId: number
  gains: Gain[]
}

function getTurnGainSlice(turn: GameState): Gain[] {
  const ct = turn.currTurn
  const start = ct?.gainsStartIndex ?? 0
  return (turn.gains ?? []).slice(start)
}

export function isCombatHistoryEntry(turn: GameState): boolean {
  return turn.historyEntryKind === 'combat'
}

export function isConflictRewardsHistoryEntry(turn: GameState): boolean {
  return turn.historyEntryKind === 'conflict-rewards'
}

/** Combat banner, conflict-rewards section, or legacy combined combat row. */
export function isCombatPhaseHistoryEntry(turn: GameState): boolean {
  return isCombatHistoryEntry(turn) || isConflictRewardsHistoryEntry(turn)
}

export function isEndgameHistoryEntry(turn: GameState): boolean {
  return turn.historyEntryKind === 'endgame'
}

/** Final standings row appended after the endgame row. */
export function isFinalStandingsHistoryEntry(turn: GameState): boolean {
  return turn.historyEntryKind === 'final-standings'
}

const COMBAT_PLACEMENT_RANK: Record<string, number> = {
  '1st place': 1,
  '2nd place': 2,
  '3rd place': 3,
  '4th place': 4,
}

/** Leader-strip title: "1st" / "2nd" / "3rd". Null hides an intrigue-card title. */
export function compactBirdseyeGainTitle(group: TurnGainSourceGroup): string | null {
  const ranks = [combatPlacementRankFromGainName(group.title)]
  for (const gain of group.gains) ranks.push(combatPlacementRankFromGainName(gain.name))
  const placement = ranks.find((rank): rank is number => rank != null)
  if (placement === 1) return '1st'
  if (placement === 2) return '2nd'
  if (placement === 3) return '3rd'
  if (group.gains.some(gain => gain.source === GainSource.INTRIGUE)) return null
  return group.title
}

/** Best (lowest) placement rank from conflict gain names like "Skirmish - 1st place". */
export function combatPlacementRankFromGainName(name: string): number | null {
  const base = name.includes('|') ? name.slice(0, name.indexOf('|')) : name
  for (const [placement, rank] of Object.entries(COMBAT_PLACEMENT_RANK)) {
    if (base.endsWith(placement)) return rank
  }
  return null
}

/** Placement rank from a final-standings gain name like "1st place" / "5th place". */
export function placementRankFromGainName(name: string | undefined): number {
  const match = name?.match(/\d+/)
  return match ? Number(match[0]) : 0
}

function combatPlacementRankForPlayerGains(gains: Gain[]): number {
  let best = Number.POSITIVE_INFINITY
  for (const gain of gains) {
    const rank = combatPlacementRankFromGainName(gain.name)
    if (rank != null && rank < best) best = rank
  }
  return Number.isFinite(best) ? best : 999
}

/** Combat history row: group conflict/intrigue gains by recipient player (1st → 3rd). */
export function groupCombatHistoryGainsByPlayer(gains: Gain[]): OtherPlayerTurnGains[] {
  const byPlayer = new Map<number, Gain[]>()
  for (const gain of gains) {
    if (gain.amount === 0) continue
    const list = byPlayer.get(gain.playerId) ?? []
    list.push(gain)
    byPlayer.set(gain.playerId, list)
  }
  return Array.from(byPlayer.entries())
    .sort(([playerIdA, gainsA], [playerIdB, gainsB]) => {
      const rankDiff =
        combatPlacementRankForPlayerGains(gainsA) - combatPlacementRankForPlayerGains(gainsB)
      return rankDiff !== 0 ? rankDiff : playerIdA - playerIdB
    })
    .map(([playerId, playerGains]) => ({ playerId, gains: playerGains }))
}

/** Gains shown on a turn-history row (conflict-rewards / legacy combat / endgame are multi-player). */
export function getGainsForHistoryRow(turn: GameState): Gain[] {
  if (
    isConflictRewardsHistoryEntry(turn) ||
    isEndgameHistoryEntry(turn) ||
    isFinalStandingsHistoryEntry(turn) ||
    (isCombatHistoryEntry(turn) && (turn.gains ?? []).length > 0)
  ) {
    return turn.gains ?? []
  }
  return getGainsForTurnState(turn)
}

/** True when the player has at least one troop in the Conflict (swords only count then). */
export function playerHasTroopsInConflict(turn: GameState, playerId?: number): boolean {
  const pid = playerId ?? turn.currTurn?.playerId ?? turn.activePlayerId
  if (pid == null) return false
  return (turn.combatTroops?.[pid] ?? 0) > 0
}

/** Gains for the active turn's player (live or snapshot), scoped to this turn only. */
export function getGainsForTurnState(turn: GameState): Gain[] {
  const ct = turn.currTurn
  const playerId = ct?.playerId ?? turn.activePlayerId
  if (playerId == null) return []
  const gains = getTurnGainSlice(turn).filter(gain => gain.playerId === playerId)
  if (!playerHasTroopsInConflict(turn, playerId)) {
    return gains.filter(gain => gain.type !== RewardType.COMBAT)
  }
  return gains
}

/** Gains for other players during this turn (control bonus, stolen intrigue, etc.). */
export function getOtherPlayersGainsForTurnState(turn: GameState): OtherPlayerTurnGains[] {
  const ct = turn.currTurn
  const turnPlayerId = ct?.playerId ?? turn.activePlayerId
  if (turnPlayerId == null) return []

  const byPlayer = new Map<number, Gain[]>()
  for (const gain of getTurnGainSlice(turn)) {
    if (gain.playerId === turnPlayerId) continue
    const list = byPlayer.get(gain.playerId) ?? []
    list.push(gain)
    byPlayer.set(gain.playerId, list)
  }

  return Array.from(byPlayer.entries())
    .filter(([, gains]) => gains.some(g => g.amount !== 0))
    .sort(([a], [b]) => a - b)
    .map(([playerId, gains]) => ({ playerId, gains }))
}

/** Troops currently in the Conflict from this turn (matches deploy UI center count). */
export function getTroopsDeployedToConflict(turn: GameState): number {
  const ct = turn.currTurn
  if (!ct) return 0
  return Math.max(0, ct.removableTroops ?? 0)
}

/** Dreadnoughts currently in the Conflict from this turn (deploy or commission-to-conflict). */
export function getDreadnoughtsDeployedToConflict(turn: GameState): number {
  const ct = turn.currTurn
  if (!ct) return 0
  return Math.max(0, ct.removableDreadnoughts ?? ct.dreadnoughtsDeployedToConflict ?? 0)
}

/** Immortality — specimens deployed from the Axolotl tanks to the Conflict this turn. */
export function getSpecimensDeployedToConflict(turn: GameState): number {
  const ct = turn.currTurn
  if (!ct) return 0
  return Math.max(0, ct.removableSpecimens ?? 0)
}

/**
 * Troops retreated from the Conflict this turn.
 * Clamps corrupt totals from before deploy-limit enforcement (removable + retreated >> limit).
 */
export function getTroopsRetreatedFromConflict(turn: GameState): number {
  const ct = turn.currTurn
  if (!ct) return 0
  const removable = Math.max(0, ct.removableTroops ?? 0)
  const stored = Math.max(0, ct.troopsRetreatedFromConflict ?? 0)
  if (stored === 0) return 0
  if (ct.canDeployTroops && (ct.troopLimit ?? 0) > 0) {
    const limit = ct.troopLimit ?? 0
    if (stored + removable > limit * 2) {
      return Math.max(0, limit - removable)
    }
  }
  return stored
}

/** Remaining effect-driven retreats allowed this turn (intrigue, leaders, reveal options). */
export function getEffectRetreatRemaining(turn: GameTurn | null | undefined): number {
  if (!turn) return 0
  const allowance = turn.effectRetreatAllowance ?? 0
  const used = turn.effectRetreatsUsed ?? 0
  return Math.max(0, allowance - used)
}

/**
 * Remaining Desert Ambush forced retreats: one per troop or dreadnought deployed this turn
 * (deploy counts drop when one of your own units retreats/undeploys, which refunds the
 * matching charge so a later redeploy re-arms it).
 */
export function getDesertAmbushRetreatRemaining(turn: GameTurn | null | undefined): number {
  if (!turn?.desertAmbushActive) return 0
  const deployed =
    (turn.troopsDeployedToConflict ?? 0) + (turn.dreadnoughtsDeployedToConflict ?? 0)
  const used = turn.desertAmbushRetreatsUsed ?? 0
  return Math.max(0, deployed - used)
}

/** Max duplicate icons before collapsing to one icon plus a count (e.g. 1 troop cube + 5). */
export const MAX_REPEATED_GAIN_ICONS = 3

export function getRepeatedIconDisplay(
  amount: number,
  maxIcons: number = MAX_REPEATED_GAIN_ICONS
): { iconCount: number; showTotalMultiplier: boolean } {
  const absAmount = Math.abs(amount)
  if (absAmount <= 1) return { iconCount: absAmount, showTotalMultiplier: false }
  if (absAmount <= maxIcons) return { iconCount: absAmount, showTotalMultiplier: false }
  return { iconCount: 1, showTotalMultiplier: true }
}

function trashedCardIdFromGain(gain: Gain): number | undefined {
  if (gain.type !== RewardType.TRASH && gain.type !== RewardType.DISCARD) return undefined
  return gain.cardId ?? gain.sourceId
}

/**
 * Trash/discard `name` is `Source|RemovedCard` when an effect removes a different card
 * (same pattern as influence `Missionaria Protectiva|emperor`).
 */
export function encodeEffectCardGainName(
  sourceTitle: string | undefined,
  removedCardName: string
): string {
  if (!sourceTitle || sourceTitle === removedCardName) return removedCardName
  return `${sourceTitle}|${removedCardName}`
}

export function sourceTitleFromEffectCardGainName(name: string): string | undefined {
  const pipe = name.indexOf('|')
  if (pipe <= 0) return undefined
  const source = name.slice(0, pipe)
  const removed = name.slice(pipe + 1)
  if (!source || !removed) return undefined
  return source
}

export function removedCardNameFromEffectCardGainName(name: string | undefined): string | undefined {
  if (!name) return undefined
  const pipe = name.indexOf('|')
  if (pipe < 0) return undefined
  return name.slice(pipe + 1) || undefined
}

function trashDiscardSourceTitleForGain(gain: Gain): string | undefined {
  if (gain.type !== RewardType.TRASH && gain.type !== RewardType.DISCARD) return undefined
  const encoded = sourceTitleFromEffectCardGainName(gain.name)
  if (encoded) return encoded
  switch (gain.source) {
    case GainSource.CARD:
      return catalogDeckCardNameById(gain.sourceId)
    case GainSource.INTRIGUE:
      return catalogIntrigueNameById(gain.sourceId)
    default:
      return undefined
  }
}

const FREIGHTER_MOVE_LABELS = new Set(['Advance', 'Recall'])

function isFreighterMoveLabel(name: string | undefined): boolean {
  return name != null && FREIGHTER_MOVE_LABELS.has(name)
}

/** Source card/intrigue title for Advance/Recall gains that stored the move name, not the source. */
export function freighterMoveSourceTitle(
  gain: Gain,
  resolveCardName?: (cardId: number) => string | undefined
): string | undefined {
  if (gain.type !== RewardType.FREIGHTER || !isFreighterMoveLabel(gain.name)) return undefined
  switch (gain.source) {
    case GainSource.CARD:
      return resolveCardName?.(gain.sourceId) ?? catalogDeckCardNameById(gain.sourceId)
    case GainSource.INTRIGUE:
      return catalogIntrigueNameById(gain.sourceId)
    default:
      return undefined
  }
}

export function resolveFreighterMoveGroupTitle(
  group: TurnGainSourceGroup,
  resolveCardName?: (cardId: number) => string | undefined
): string {
  if (!isFreighterMoveLabel(group.title)) return group.title
  const gain = group.gains.find(g => g.type === RewardType.FREIGHTER)
  if (!gain) return group.title
  return freighterMoveSourceTitle(gain, resolveCardName) ?? group.title
}

function shippingStepFromName(name: string): 1 | 2 | 3 | null {
  if (/Shipping 1|step\s*1|Dividends/i.test(name)) return 1
  if (/Shipping 2|step\s*2/i.test(name)) return 2
  if (/Shipping 3|step\s*3/i.test(name)) return 3
  return null
}

/** Optional Acquire Tech offer row — not an actual tile purchase. */
export function isTechAcquireOfferGain(gain: Gain): boolean {
  if (gain.type !== RewardType.TECH) return false
  return /^Acquire Tech\b/i.test(gain.name) || gain.name === 'No tech tile available'
}

/** Ix-board row that actually added a named tech tile. */
export function isTechTilePurchaseGain(gain: Gain): boolean {
  return (
    gain.source === GainSource.IX_BOARD &&
    gain.type === RewardType.TECH &&
    gain.amount > 0 &&
    getTechTileByName(gain.name) != null
  )
}

function ixBoardFamilyKey(gain: Gain): string {
  const tileId = techTileFromGainSourceId(gain.sourceId) ?? getTechTileByName(gain.name)?.id
  return `${gain.playerId}:${tileId ?? gain.name}`
}

/**
 * Pair optional Acquire Tech offer rows with the Ix-board purchase they unlocked.
 * Unmatched offers are dropped (the buy is optional). Purchases keep their tile name.
 */
function techPurchaseFoldTargets(gains: Gain[]): {
  skipPlaceholders: Set<Gain>
  foldToPlaceholder: Map<string, Gain>
} {
  const skipPlaceholders = new Set<Gain>()
  const foldToPlaceholder = new Map<string, Gain>()
  const placeholdersByPlayer = new Map<number, Gain[]>()
  const purchasesByPlayer = new Map<number, Gain[]>()

  for (const gain of gains) {
    if (isTechAcquireOfferGain(gain)) {
      const list = placeholdersByPlayer.get(gain.playerId) ?? []
      list.push(gain)
      placeholdersByPlayer.set(gain.playerId, list)
    } else if (isTechTilePurchaseGain(gain)) {
      const list = purchasesByPlayer.get(gain.playerId) ?? []
      list.push(gain)
      purchasesByPlayer.set(gain.playerId, list)
    }
  }

  const playerIds = new Set([...placeholdersByPlayer.keys(), ...purchasesByPlayer.keys()])
  for (const playerId of playerIds) {
    const placeholders = placeholdersByPlayer.get(playerId) ?? []
    const purchases = purchasesByPlayer.get(playerId) ?? []
    const matched = Math.min(placeholders.length, purchases.length)
    for (let i = 0; i < matched; i++) {
      skipPlaceholders.add(placeholders[i]!)
      foldToPlaceholder.set(ixBoardFamilyKey(purchases[i]!), placeholders[i]!)
    }
    for (let i = matched; i < placeholders.length; i++) {
      skipPlaceholders.add(placeholders[i]!)
    }
  }

  return { skipPlaceholders, foldToPlaceholder }
}

/** Recall/advance shipping-track step for grouping (1 spice/dividends, 2 troops+inf, 3 tech). */
export function shippingTrackStepFromGain(gain: Gain): 1 | 2 | 3 | null {
  if (gain.source !== GainSource.SHIPPING_TRACK) return null
  const named = shippingStepFromName(gain.name)
  if (named) return named
  if (isTechAcquireOfferGain(gain) || getTechTileByName(gain.name)) return 3
  switch (gain.type) {
    case RewardType.SPICE:
    case RewardType.SOLARI:
      return 1
    case RewardType.TROOPS:
    case RewardType.DEPLOY:
    case RewardType.INFLUENCE:
      return 2
    case RewardType.TECH:
      return 3
    default:
      return null
  }
}

export function shippingTrackGroupTitle(gain: Gain): string {
  const step = shippingTrackStepFromGain(gain)
  return step ? `Shipping ${step}` : 'Shipping track'
}

export function freighterRecallStepOrdinal(step: number): string | null {
  if (step === 1) return '1st'
  if (step === 2) return '2nd'
  if (step === 3) return '3rd'
  return null
}

/**
 * Advance gains are one step each and then summed.
 * The summed amount is how many bump-up icons to draw.
 * Recall amount is the track step, not a count of icons.
 */
export function freighterAdvanceIconCount(amount: number): number {
  if (!Number.isFinite(amount)) return 0
  return Math.max(0, Math.floor(Math.abs(amount)))
}

/** Tile id for grouping TECH costs/rewards when the gain `name` is the discarded card. */
function techIdentityForGain(gain: Gain): string {
  const fromId = techTileFromGainSourceId(gain.sourceId)
  if (fromId) return fromId
  const fromName = getTechTileByName(gain.name)
  if (fromName) return fromName.id
  return gain.name
}

/** Discarded/trashed card title for gain rows (not the effect source). */
export function discardedOrTrashedCardLabel(
  gain: { name?: string; cardId?: number },
  resolvedName?: string
): string {
  if (resolvedName) return resolvedName
  const catalog = gain.cardId != null ? catalogDeckCardNameById(gain.cardId) : undefined
  if (catalog) return catalog
  const fromEncoded = removedCardNameFromEffectCardGainName(gain.name)
  if (fromEncoded) return fromEncoded
  if (gain.name && getTechTileByName(gain.name)) return catalog ?? gain.name
  return gain.name ?? 'Card'
}

/**
 * Group key for pending-effect chips. Shipping recall steps share source id 0
 * (kept for recorded choice ids) so they must split on the step name.
 */
export function effectSourceGroupKey(source: {
  type: string
  id: number
  name?: string
}): string {
  if (source.type === GainSource.SHIPPING_TRACK) {
    return `${source.type}-${source.id}-${source.name ?? ''}`
  }
  return `${source.type}-${source.id}`
}

export function shippingRecallStep(name: string | undefined): number | null {
  const match = /^Shipping ([123])$/.exec(name ?? '')
  return match ? Number(match[1]) : null
}

/** Recall chips are enqueued as step 2, then 3, then the step-1 choice. Show 1, 2, 3. */
export function orderShippingRecallEffects<T extends { source: { type: string; name?: string } }>(
  items: T[]
): T[] {
  const indexes: number[] = []
  items.forEach((item, index) => {
    if (item.source.type === GainSource.SHIPPING_TRACK) indexes.push(index)
  })
  if (indexes.length < 2) return items
  const sorted = indexes
    .map(index => items[index]!)
    .sort(
      (a, b) => (shippingRecallStep(a.source.name) ?? 9) - (shippingRecallStep(b.source.name) ?? 9)
    )
  const next = items.slice()
  indexes.forEach((index, position) => {
    next[index] = sorted[position]!
  })
  return next
}

/** Board-space title for grouping mandatory rewards from the same space (e.g. Foldspace card + influence). */
function boardSpaceTitleForGain(gain: Gain): string | undefined {
  if (gain.source !== GainSource.BOARD_SPACE) return undefined
  return BOARD_SPACES.find(space => space.id === gain.sourceId)?.name
}

/** Source-group title for Imperium / reserve / intrigue card acquisitions. */
export const ACQUIRE_GROUP_TITLE = 'Acquired'

/** Source-group title for Ix tech-tile purchases. */
export const TECH_ACQUIRE_GROUP_TITLE = 'Tech acquired'

function abilityTitleForGain(gain: Gain): string | undefined {
  switch (gain.source) {
    case GainSource.MASTERSTROKE:
      return 'Masterstroke'
    case GainSource.HIGH_COUNCIL:
      return 'High Council'
    case GainSource.MEMNON_HIGH_COUNCIL:
      return 'Memnon: High Council'
    case GainSource.TESSIA_SNOOPER:
      return 'Tessia snooper'
    case GainSource.TECH: {
      const tile =
        getTechTile(techIdentityForGain(gain) as TechTileId) ?? getTechTileByName(gain.name)
      return tile ? `Tech: ${tile.name}` : gain.name ? `Tech: ${gain.name}` : 'Tech'
    }
    case GainSource.SHIPPING_TRACK:
      return shippingTrackGroupTitle(gain)
    case GainSource.IX_BOARD: {
      const tileId = techTileFromGainSourceId(gain.sourceId)
      const tileName = tileId ? getTechTile(tileId)?.name : getTechTileByName(gain.name)?.name
      if (!tileName) return 'Ix board'
      // Title the purchase after the source that granted it (Signet Ring, board space, …).
      return gain.acquireSource?.label ?? TECH_ACQUIRE_GROUP_TITLE
    }
    default:
      return undefined
  }
}

function isAcquireGainName(name: string): boolean {
  return name.endsWith(' Acquire') || name.endsWith(' Acquire Effect')
}

/** Card ids that were bought this turn (CARD row or legacy acquire-effect names). */
function acquiredCardSourceIds(gains: Gain[]): Set<number> {
  const ids = new Set<number>()
  for (const gain of gains) {
    if (gain.source !== GainSource.CARD) continue
    if (gain.type === RewardType.CARD && gain.amount > 0) ids.add(gain.sourceId)
    else if (isAcquireGainName(gain.name)) ids.add(gain.sourceId)
  }
  return ids
}

function isAcquireRelatedGain(gain: Gain, acquiredIds: Set<number>): boolean {
  return gain.source === GainSource.CARD && acquiredIds.has(gain.sourceId)
}

/** Urgent Mission: group title is the intrigue; gain.name is the recalled space. */
function agentRecallSourceTitle(gain: Gain): string | undefined {
  if (gain.type !== RewardType.RECALL || gain.source !== GainSource.INTRIGUE) return undefined
  return catalogIntrigueNameById(gain.sourceId)
}

function titleForGainGroup(gain: Gain, acquiredIds: Set<number>): string {
  if (isAcquireRelatedGain(gain, acquiredIds)) return ACQUIRE_GROUP_TITLE
  return (
    agentRecallSourceTitle(gain) ??
    abilityTitleForGain(gain) ??
    boardSpaceTitleForGain(gain) ??
    trashDiscardSourceTitleForGain(gain) ??
    freighterMoveSourceTitle(gain) ??
    sourceTitleFromInfluenceGainName(gain.name)
  )
}

/** Tech tile that trashed itself when activated (e.g. Sonic Snoopers, Spy Satellites). */
export function isSelfTrashedTechTileGain(gain: Gain): boolean {
  return (
    gain.type === RewardType.TRASH &&
    gain.source === GainSource.TECH &&
    getTechTileByName(gain.name) != null
  )
}

/** Tech tile that trashed itself when activated (e.g. Sonic Snoopers, Spy Satellites). */
function selfTrashedTechTileName(group: TurnGainSourceGroup): string | undefined {
  for (const gain of group.gains) {
    if (!isSelfTrashedTechTileGain(gain)) continue
    return getTechTileByName(gain.name)?.name
  }
  return undefined
}

function conflictPlayerKey(sourceId: number, playerId: number): string {
  return `${sourceId}:${playerId}`
}

/** Map conflict id + player → placement title ("Skirmish - 1st place"). */
function buildConflictPlacementTitlesByPlayer(gains: Gain[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const gain of gains) {
    if (gain.source !== GainSource.CONFLICT) continue
    if (combatPlacementRankFromGainName(gain.name) == null) continue
    map.set(conflictPlayerKey(gain.sourceId, gain.playerId), gain.name)
  }
  return map
}

function conflictGainDisplayTitle(
  gain: Gain,
  placementTitles: Map<string, string>
): string {
  const pipe = gain.name.indexOf('|')
  if (pipe >= 0) return gain.name.slice(0, pipe)
  if (combatPlacementRankFromGainName(gain.name) != null) return gain.name
  if (
    gain.type === RewardType.INFLUENCE &&
    factionFromInfluenceGainName(gain.name) &&
    gain.source === GainSource.CONFLICT
  ) {
    return placementTitles.get(conflictPlayerKey(gain.sourceId, gain.playerId)) ?? gain.name
  }
  return gain.name
}

function conflictGainGroupKey(gain: Gain, placementTitles: Map<string, string>): string {
  const title = conflictGainDisplayTitle(gain, placementTitles)
  return `${gain.source}:${gain.sourceId}:${title}:${gain.playerId}`
}

function sourceGroupKey(
  groupingGain: Gain,
  groupTitle: string,
  acquiredIds: Set<number>,
  conflictPlacements: Map<string, string>
): string {
  const isAcquire = isAcquireRelatedGain(groupingGain, acquiredIds)
  if (groupingGain.source === GainSource.CONFLICT) {
    return conflictGainGroupKey(groupingGain, conflictPlacements)
  }
  if (isAcquire) {
    return `${GainSource.CARD}:acquire:${groupingGain.sourceId}:${groupingGain.playerId}`
  }
  if (groupingGain.source === GainSource.TECH) {
    return `${groupingGain.source}:${techIdentityForGain(groupingGain)}:${groupingGain.playerId}`
  }
  if (groupingGain.source === GainSource.SHIPPING_TRACK) {
    return `${groupingGain.source}:${shippingTrackStepFromGain(groupingGain) ?? 0}:${groupingGain.playerId}`
  }
  if (groupingGain.source === GainSource.IX_BOARD) {
    return `${groupingGain.source}:${groupingGain.sourceId}:${groupingGain.name}:${groupingGain.playerId}`
  }
  if (groupingGain.source === GainSource.CARD) {
    return `${groupingGain.source}:${groupTitle}:${groupingGain.playerId}`
  }
  // Immortality track gains carry the triggering source's name (e.g. a card
  // granting Research, or a research node granting Tleilaxu), so keep those
  // rows separate by title instead of collapsing every track gain together.
  if (
    groupingGain.source === GainSource.RESEARCH_TRACK ||
    groupingGain.source === GainSource.TLEILAXU_TRACK
  ) {
    return `${groupingGain.source}:${groupTitle}:${groupingGain.playerId}`
  }
  return `${groupingGain.source}:${groupingGain.sourceId}`
}

/** Optional-effect payments stay their own row, still titled like the source. */
function effectGroupKey(key: string, gain: Gain): string {
  return gain.effectId ? `${key}::${gain.effectId}` : key
}

/** Group gains by effect source so costs and rewards stay together. */
export function groupGainsBySource(gains: Gain[]): TurnGainSourceGroup[] {
  const order: string[] = []
  const map = new Map<string, TurnGainSourceGroup>()
  const conflictPlacements = buildConflictPlacementTitlesByPlayer(gains)
  const acquiredIds = acquiredCardSourceIds(gains)
  const { skipPlaceholders, foldToPlaceholder } = techPurchaseFoldTargets(gains)

  for (const gain of gains) {
    if (skipPlaceholders.has(gain)) continue
    const groupingGain =
      gain.source === GainSource.IX_BOARD
        ? (foldToPlaceholder.get(ixBoardFamilyKey(gain)) ?? gain)
        : gain
    const isAcquire = isAcquireRelatedGain(groupingGain, acquiredIds)
    const groupTitle =
      groupingGain.source === GainSource.CONFLICT
        ? conflictGainDisplayTitle(groupingGain, conflictPlacements)
        : titleForGainGroup(groupingGain, acquiredIds)
    const key = effectGroupKey(
      sourceGroupKey(groupingGain, groupTitle, acquiredIds, conflictPlacements),
      gain
    )
    const existing = map.get(key)
    if (existing) {
      existing.gains.push(gain)
      if (isAcquire) {
        existing.title = ACQUIRE_GROUP_TITLE
      } else {
        const abilityTitle = abilityTitleForGain(groupingGain)
        const spaceTitle = boardSpaceTitleForGain(groupingGain)
        const recallTitle = agentRecallSourceTitle(groupingGain)
        if (recallTitle) existing.title = recallTitle
        else if (abilityTitle) existing.title = abilityTitle
        else if (spaceTitle) existing.title = spaceTitle
      }
    } else {
      order.push(key)
      map.set(key, { key, title: groupTitle, gains: [gain] })
    }
  }

  for (const group of map.values()) {
    const trashedTileName = selfTrashedTechTileName(group)
    if (trashedTileName) group.title = trashedTileName
  }

  return order.map(key => map.get(key)!)
}

export function aggregateResourceGains(gains: Gain[]): AggregatedResourceGain[] {
  const aggregated = new Map<string, AggregatedResourceGain>()

  gains.forEach(gain => {
    if (gain.type === RewardType.INFLUENCE) return
    if (gain.amount === 0 && !gain.showZero) return
    if (isTechAcquireOfferGain(gain)) return
    const isTrashOrDiscard =
      gain.type === RewardType.TRASH || gain.type === RewardType.DISCARD
    const isCardLike = gain.type === RewardType.CARD || isTrashOrDiscard
    const isTechTile = gain.type === RewardType.TECH
    const isAgentRecall = gain.type === RewardType.RECALL
    const isPlacement = gain.type === RewardType.PLACEMENT
    const trashedCardId = isTrashOrDiscard ? trashedCardIdFromGain(gain) : undefined
    const cardIdForAggregate = isTrashOrDiscard
      ? trashedCardId
      : gain.type === RewardType.CARD
        ? gain.sourceId
        : undefined
    const key = isTrashOrDiscard
      ? `${gain.type}:${cardIdForAggregate ?? gain.sourceId}`
      : gain.type === RewardType.CARD
        ? `${gain.type}:${gain.name || gain.sourceId}`
        : isTechTile || isAgentRecall
          ? `${gain.type}:${gain.name}`
          : gain.type
    const existing = aggregated.get(key)
    if (existing) {
      existing.amount += gain.amount
      existing.showZero = existing.showZero || gain.showZero
    } else {
      aggregated.set(key, {
        type: gain.type,
        amount: gain.amount,
        name: isCardLike || isTechTile || isAgentRecall || isPlacement ? gain.name : undefined,
        cardId: cardIdForAggregate,
        showZero: gain.showZero,
      })
    }
  })

  return Array.from(aggregated.values()).filter(g => g.amount !== 0 || g.showZero)
}

/** Net gains and costs per reward type for a turn summary row. */
export function computeTurnGainTotals(gains: Gain[]): TurnGainTotals {
  const resourceMap = new Map<RewardType, ResourceTypeTotal>()
  const influenceMap = new Map<string, InfluenceTypeTotal>()
  const cardMap = new Map<number, CardTypeTotal>()

  const touchResource = (type: RewardType, delta: number) => {
    const entry = resourceMap.get(type) ?? { type, net: 0, gained: 0, spent: 0 }
    entry.net += delta
    if (delta > 0) entry.gained += delta
    else if (delta < 0) entry.spent += Math.abs(delta)
    resourceMap.set(type, entry)
  }

  for (const gain of gains) {
    if (gain.amount === 0) continue
    if (gain.type === RewardType.RETREAT) continue
    if (isTechAcquireOfferGain(gain)) continue
    if (gain.type === RewardType.TECH_DISCOUNT) continue

    if (gain.type === RewardType.INFLUENCE) {
      const factionKey = factionFromInfluenceGainName(gain.name) ?? gain.name
      const entry = influenceMap.get(factionKey) ?? {
        faction: factionKey,
        net: 0,
        gained: 0,
        lost: 0,
      }
      entry.net += gain.amount
      if (gain.amount > 0) entry.gained += gain.amount
      else entry.lost += Math.abs(gain.amount)
      influenceMap.set(factionKey, entry)
      continue
    }

    if (gain.type === RewardType.CARD) {
      if (gain.name.endsWith(' Acquire')) continue
      const existing = cardMap.get(gain.sourceId)
      if (existing) {
        existing.count += gain.amount
      } else {
        cardMap.set(gain.sourceId, {
          cardId: gain.sourceId,
          name: gain.name,
          count: gain.amount,
        })
      }
      continue
    }

    if (gain.type === RewardType.TRASH || gain.type === RewardType.DISCARD) {
      const existing = cardMap.get(gain.sourceId)
      const delta = Math.abs(gain.amount)
      if (existing) {
        existing.count += delta
      } else {
        cardMap.set(gain.sourceId, {
          cardId: gain.sourceId,
          name: gain.name,
          count: delta,
        })
      }
      touchResource(gain.type as RewardType, gain.amount)
      continue
    }

    touchResource(gain.type as RewardType, gain.amount)
  }

  const resources = TURN_TOTAL_RESOURCE_ORDER.filter(type => resourceMap.has(type)).map(
    type => resourceMap.get(type)!
  )
  for (const [type, total] of resourceMap) {
    if (!TURN_TOTAL_RESOURCE_ORDER.includes(type)) {
      resources.push(total)
    }
  }

  const influence = Array.from(influenceMap.values()).filter(
    entry => entry.net !== 0 || entry.gained > 0 || entry.lost > 0
  )
  const cards = Array.from(cardMap.values()).filter(entry => entry.count > 0)

  return { resources, influence, cards }
}

/** Gains from a card's acquire effect (VP, influence, resources), excluding the CARD acquisition row. */
export function getAcquireEffectGainsForCard(gains: Gain[], cardId: number): Gain[] {
  return gains.filter(
    gain =>
      gain.sourceId === cardId &&
      gain.source === GainSource.CARD &&
      gain.type !== RewardType.CARD &&
      gain.amount !== 0
  )
}

/** Gains from an Ix tech tile purchase (costs + acquire effect), excluding the TECH acquisition row. */
export function getAcquireEffectGainsForTechTile(gains: Gain[], tileId: TechTileId): Gain[] {
  const sourceId = techTileGainSourceId(tileId)
  const tileName = getTechTile(tileId)?.name
  return gains.filter(gain => {
    if (gain.source !== GainSource.IX_BOARD || gain.type === RewardType.TECH || gain.amount === 0) {
      return false
    }
    if (gain.sourceId === sourceId) return true
    return tileName != null && gain.name === tileName
  })
}

/** Remove all acquired-card gains from totals (card row + acquire effects — shown in Acquired box). */
export function excludeAcquireEffectGains(gains: Gain[], acquiredCardIds: number[]): Gain[] {
  const acquired = new Set(acquiredCardIds)
  return gains.filter(
    gain => !(gain.source === GainSource.CARD && acquired.has(gain.sourceId))
  )
}

/** Remove Ix tech purchase gains (tile row + costs + acquire effects — shown in Acquired box). */
export function excludeTechAcquireGains(gains: Gain[], acquiredTileIds: TechTileId[]): Gain[] {
  const sourceIds = new Set(acquiredTileIds.map(techTileGainSourceId))
  const names = new Set(
    acquiredTileIds
      .map(id => getTechTile(id)?.name)
      .filter((name): name is string => name != null)
  )
  return gains.filter(gain => {
    if (gain.source !== GainSource.IX_BOARD) return true
    if (sourceIds.has(gain.sourceId)) return false
    if (names.has(gain.name)) return false
    return true
  })
}

/** Hide imperium-card and Ix-tech acquisition rows from the per-source gains list. */
export function excludeAcquiredGainsFromDisplay(
  gains: Gain[],
  acquiredCardIds: number[],
  acquiredTechTileIds: TechTileId[] = []
): Gain[] {
  return excludeTechAcquireGains(excludeAcquireEffectGains(gains, acquiredCardIds), acquiredTechTileIds)
}

export function aggregateInfluenceGains(gains: Gain[]): Array<{ name: string; amount: number }> {
  const aggregated = new Map<string, number>()
  gains.forEach(gain => {
    if (gain.type !== RewardType.INFLUENCE || gain.amount === 0) return
    const key = factionFromInfluenceGainName(gain.name) ?? gain.name
    aggregated.set(key, (aggregated.get(key) ?? 0) + gain.amount)
  })
  return Array.from(aggregated.entries())
    .map(([name, amount]) => ({ name, amount }))
    .filter(g => g.amount !== 0)
}

export function splitGainsByCostAndReward(gains: Gain[]): { costs: Gain[]; rewards: Gain[] } {
  const costs: Gain[] = []
  const rewards: Gain[] = []
  for (const gain of gains) {
    if (gain.amount === 0 && !gain.showZero) continue
    // Trashing a card is an effect (reward side), even though the gain amount is negative.
    // Trash is the effect itself, unless it was paid as an arrow cost.
    // A tech tile trashing itself while activating is the activation's input, so keep it
    // on the left of the arrow with the rest of the costs.
    if (
      gain.type === RewardType.TRASH &&
      gain.amount < 0 &&
      !gain.paidCost &&
      !isSelfTrashedTechTileGain(gain)
    ) {
      rewards.push({ ...gain, amount: Math.abs(gain.amount) })
      continue
    }
    if (gain.amount < 0 || (gain.amount === 0 && gain.showZero)) {
      costs.push({ ...gain, amount: Math.abs(gain.amount) })
    } else {
      rewards.push(gain)
    }
  }
  return { costs, rewards }
}

/**
 * Recall (negative FREIGHTER) is a track move, not a paid cost.
 * Keep it off the cost → reward arrow and show it after Advance.
 */
export function peelFreighterRecallsFromCosts(costs: Gain[]): {
  paidCosts: Gain[]
  freighterRecalls: Gain[]
} {
  const paidCosts: Gain[] = []
  const freighterRecalls: Gain[] = []
  for (const gain of costs) {
    if (gain.type === RewardType.FREIGHTER) freighterRecalls.push(gain)
    else paidCosts.push(gain)
  }
  return { paidCosts, freighterRecalls }
}
