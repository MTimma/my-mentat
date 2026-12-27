import { BOARD_SPACES } from '../data/boardSpaces'
import { AgentIcon, GamePhase, GameState, TurnType } from '../types/GameTypes'
import { isEndgameResolved, shouldHideLiveHistoryEntry } from './endgameHistoryDisplay'
import { resolvePlayedCardsForTurn } from './revealTurnStats'

/** Non-player rows: setup, round start, combat banner, conflict rewards, endgame, final standings. */
export function isMetaHistoryEntry(turn: GameState | undefined): boolean {
  if (!turn) return false
  const kind = turn.historyEntryKind
  return (
    kind === 'setup' ||
    kind === 'round-start' ||
    kind === 'combat' ||
    kind === 'conflict-rewards' ||
    kind === 'endgame' ||
    kind === 'final-standings'
  )
}

/** Round-start divider rows, including the merged opening snapshot still tagged as setup. */
export function isRoundStartHistoryEntry(turn: GameState | undefined): boolean {
  if (!turn) return false
  if (turn.historyEntryKind === 'round-start') return true
  return (
    turn.historyEntryKind === 'setup' &&
    turn.phase === GamePhase.PLAYER_TURNS &&
    !turn.sandboxSetup
  )
}

export function getRoundStartLabel(turn: GameState): string {
  return `Round ${turn.currentRound}`
}

/** Turn-history / banner title for a combat phase banner row. */
export function getCombatHistoryLabel(turn: GameState): string {
  const name = turn.currentConflict?.name?.trim()
  return name ? `Combat: ${name}` : 'Combat'
}

/** Turn-history / banner title for conflict placement rewards. */
export function getConflictRewardsHistoryLabel(): string {
  return 'Conflict rewards'
}

/** Legacy saves stored intrigue+rewards on one `combat` row; new games use empty combat banners. */
export function isLegacyCombinedCombatHistoryEntry(turn: GameState | undefined): boolean {
  if (!turn || turn.historyEntryKind !== 'combat') return false
  return (turn.gains ?? []).some(g => g.amount !== 0)
}

/** Combat intrigue visits are history rows, but they are not player turns. */
export function isCombatIntrigueHistoryEntry(turn: GameState | undefined): boolean {
  if (!turn || isMetaHistoryEntry(turn)) return false
  return turn.phase === GamePhase.COMBAT
}

export function getCombatIntrigueCardsLabel(): string {
  return 'Combat intrigue cards'
}

export function isPlayerTurnHistoryEntry(turn: GameState | undefined): boolean {
  return turn != null && !isMetaHistoryEntry(turn) && !isCombatIntrigueHistoryEntry(turn)
}

/** 1-based player turn number at `index`, or null for meta rows. */
export function getPlayerTurnNumber(turns: GameState[], index: number): number | null {
  const turn = turns[index]
  if (!turn || !isPlayerTurnHistoryEntry(turn)) return null
  let num = 0
  for (let i = 0; i <= index; i++) {
    if (isPlayerTurnHistoryEntry(turns[i])) num++
  }
  return num
}

export function countPlayerTurns(turns: GameState[]): number {
  return turns.filter(isPlayerTurnHistoryEntry).length
}

/** 1-based number for the in-progress turn row (after all completed player turns). */
export function getLivePlayerTurnNumber(turns: GameState[], offset = 0): number {
  return countPlayerTurns(turns) + 1 + Math.max(0, offset)
}

/** True once setup is committed and the game has at least one playable turn. */
export function isGamePastSetup(state: GameState): boolean {
  if (state.sandboxSetup) return false
  if (state.history.length === 0) return false
  return state.phase !== GamePhase.ROUND_START || state.history.length > 1
}

/** Round label for play chrome; null when the position is imaginary (no round shown). */
export function getDisplayRound(state: GameState): number | null {
  if (state.hideRoundLabel) return null
  return state.currentRound
}

export function formatTurnRoundHeader(turnNum: number, round: number | null): string {
  return round != null ? `Turn ${turnNum}, round ${round}` : `Turn ${turnNum}`
}

/** Human-readable label for a history row or the live in-progress turn. */
export function getHistoryRowLabel(
  turns: GameState[],
  index: number,
  liveState?: GameState
): string {
  if (index >= turns.length) {
    if (liveState && isCombatIntrigueHistoryEntry(liveState)) {
      return getCombatIntrigueCardsLabel()
    }
    // A resolved endgame has no live turn; the last row is the final standings.
    if (liveState && isEndgameResolved(liveState)) {
      return 'final standing'
    }
    return `turn ${getLivePlayerTurnNumber(turns)}`
  }
  const turn = turns[index]
  if (!turn) return `turn ${index}`
  if (isRoundStartHistoryEntry(turn)) return getRoundStartLabel(turn)
  if (index === 0 || turn.historyEntryKind === 'setup') return 'setup'
  if (turn.historyEntryKind === 'combat') return getCombatHistoryLabel(turn)
  if (turn.historyEntryKind === 'conflict-rewards') return getConflictRewardsHistoryLabel()
  if (turn.historyEntryKind === 'endgame') return 'endgame'
  if (turn.historyEntryKind === 'final-standings') return 'final standing'
  if (isCombatIntrigueHistoryEntry(turn)) return getCombatIntrigueCardsLabel()
  const playerTurnNum = getPlayerTurnNumber(turns, index)
  return playerTurnNum != null ? `turn ${playerTurnNum}` : `turn ${index}`
}

/** Board space name, "Reveal", "Agent", etc. for a player turn row. */
export function getTurnActionLabel(turn: GameState): string {
  const curr = turn.currTurn
  if (turn.phase === GamePhase.COMBAT) {
    if (!curr) return 'Combat'
    // Completed visit that passed without playing intrigue.
    if (curr.type === TurnType.PASS) return 'Pass'
    if ((curr.playedIntrigueCard?.length ?? 0) > 0) return 'Intrigue'
    // Live / in-progress combat seat — not passed yet.
    return 'Combat'
  }
  if (!curr) return '—'
  if (curr.type === TurnType.ACTION) {
    const spaceId = curr.agentSpaceId
    if (spaceId != null) {
      const space = BOARD_SPACES.find(s => s.id === spaceId)
      if (space) return space.name
    }
    return 'Agent'
  }
  if (curr.type === TurnType.REVEAL) return 'Reveal'
  if (curr.type === TurnType.PASS) return 'Pass'
  return curr.type
}

/** Agent icon required by the board space this turn placed an agent on, if any. */
export function getTurnActionAgentIcon(turn: GameState): AgentIcon | null {
  const curr = turn.currTurn
  if (!curr || turn.phase === GamePhase.COMBAT) return null
  if (curr.type !== TurnType.ACTION || curr.agentSpaceId == null) return null
  return BOARD_SPACES.find(space => space.id === curr.agentSpaceId)?.agentIcon ?? null
}

export function getHistoryRowBadge(turn: GameState, index: number, turns: GameState[]): string {
  if (turn.historyEntryKind === 'endgame') return 'Endgame'
  if (turn.historyEntryKind === 'final-standings') return 'Final'
  if (turn.historyEntryKind === 'conflict-rewards') return 'Rewards'
  if (turn.historyEntryKind === 'combat') return 'Combat'
  if (isCombatIntrigueHistoryEntry(turn)) return ''
  if (isRoundStartHistoryEntry(turn)) return ''
  if (index === 0 || turn.historyEntryKind === 'setup') return 'Setup'
  const playerTurnNum = getPlayerTurnNumber(turns, index)
  return playerTurnNum != null ? String(playerTurnNum) : String(index)
}

export type BirdseyeHistoryBannerKind =
  | 'setup'
  | 'round-start'
  | 'combat'
  | 'conflict-rewards'
  | 'endgame'
  | 'final-standings'

export interface BirdseyeHistoryCell {
  historyIndex: number
  playerId: number
  isLive: boolean
  /** Turn from before an edit, still listed while the replacement turn is played. */
  isPreview?: boolean
}

export interface BirdseyeHistoryBanner {
  kind: BirdseyeHistoryBannerKind
  historyIndex: number
  isLive: boolean
  isPreview?: boolean
  label: string
  round?: number
}

export type BirdseyeHistoryGridRow =
  | { type: 'banner'; banner: BirdseyeHistoryBanner }
  | {
      type: 'turns'
      cells: Array<BirdseyeHistoryCell | null>
      /**
       * Combat rows only: per-column flag for empty seats whose player has no
       * combat visit anywhere in the section (so they were not in combat).
       */
      notInCombatColumns?: boolean[]
    }

export interface BirdseyeHistoryRoundGroup {
  key: string
  round?: number
  rows: BirdseyeHistoryGridRow[]
}

function bannerStartsRoundGroup(banner: BirdseyeHistoryBanner): boolean {
  return (
    banner.kind === 'round-start' ||
    banner.kind === 'setup' ||
    banner.kind === 'endgame' ||
    banner.kind === 'final-standings'
  )
}

/**
 * Groups chess-grid rows so each round (plus its trailing combat) is one
 * scroll-snap section. Setup and endgame stay their own groups.
 */
export function groupBirdseyeHistoryRounds(
  rows: BirdseyeHistoryGridRow[]
): BirdseyeHistoryRoundGroup[] {
  const groups: BirdseyeHistoryRoundGroup[] = []

  const startGroup = (row: BirdseyeHistoryGridRow): BirdseyeHistoryRoundGroup => {
    const round = row.type === 'banner' ? row.banner.round : undefined
    const key =
      row.type === 'banner'
        ? `${row.banner.kind}-${row.banner.historyIndex}`
        : `turns-${groups.length}`
    const group = { key, round, rows: [row] }
    groups.push(group)
    return group
  }

  for (const row of rows) {
    const last = groups[groups.length - 1]
    const startsRound = row.type === 'banner' && bannerStartsRoundGroup(row.banner)
    if (!last || startsRound) {
      startGroup(row)
      continue
    }
    last.rows.push(row)
    if (last.round == null && row.type === 'banner' && row.banner.round != null) {
      last.round = row.banner.round
    }
  }

  return groups
}

export function birdseyeRoundGroupContainsIndex(
  group: BirdseyeHistoryRoundGroup,
  historyIndex: number,
  isLive: boolean
): boolean {
  return group.rows.some(row => {
    if (row.type === 'banner') {
      return row.banner.historyIndex === historyIndex && row.banner.isLive === isLive
    }
    return row.cells.some(
      cell => cell != null && cell.historyIndex === historyIndex && cell.isLive === isLive
    )
  })
}

function historyPlayerId(turn: GameState): number | undefined {
  return turn.currTurn?.playerId ?? turn.activePlayerId
}

function bannerForMeta(
  turn: GameState,
  historyIndex: number,
  isLive: boolean,
  isPreview = false
): BirdseyeHistoryBanner {
  if (turn.historyEntryKind === 'combat') {
    return {
      kind: 'combat',
      historyIndex,
      isLive,
      isPreview,
      label: getCombatHistoryLabel(turn),
      round: turn.currentRound,
    }
  }
  if (turn.historyEntryKind === 'conflict-rewards') {
    return {
      kind: 'conflict-rewards',
      historyIndex,
      isLive,
      isPreview,
      label: getConflictRewardsHistoryLabel(),
      round: turn.currentRound,
    }
  }
  if (turn.historyEntryKind === 'endgame') {
    return { kind: 'endgame', historyIndex, isLive, isPreview, label: 'Endgame' }
  }
  if (turn.historyEntryKind === 'final-standings') {
    return { kind: 'final-standings', historyIndex, isLive, isPreview, label: 'Final standing' }
  }
  if (isRoundStartHistoryEntry(turn)) {
    return {
      kind: 'round-start',
      historyIndex,
      isLive,
      isPreview,
      label: getRoundStartLabel(turn),
      round: turn.currentRound,
    }
  }
  return { kind: 'setup', historyIndex, isLive, isPreview, label: 'Setup', round: turn.currentRound }
}

function isLivePlayerTurn(state: GameState): boolean {
  if (state.sandboxSetup) return false
  if (
    state.historyEntryKind === 'combat' ||
    state.historyEntryKind === 'conflict-rewards' ||
    state.historyEntryKind === 'endgame'
  ) {
    return false
  }
  if (state.phase === GamePhase.END_GAME) return false
  if (state.phase === GamePhase.COMBAT_REWARDS) return false
  // Combat intrigue visits are player-turn rows under the Combat banner.
  if (state.phase === GamePhase.COMBAT) return true
  return state.phase === GamePhase.PLAYER_TURNS
}

function liveBannerKind(state: GameState): BirdseyeHistoryBannerKind | null {
  if (state.phase === GamePhase.END_GAME || state.historyEntryKind === 'endgame') return 'endgame'
  if (state.historyEntryKind === 'conflict-rewards') {
    return 'conflict-rewards'
  }
  if (state.historyEntryKind === 'combat') return 'combat'
  return null
}

/**
 * Chess-style move grid: one column per leader, in seat order (swimlanes).
 * A new row starts when a column would collide, at every round/combat
 * boundary, and when turn order wraps left of the round's first player.
 * The wrap-around turn starts the next row; later turns in that cycle
 * fill the same row (swimlanes), they do not each open a new row.
 */
export function buildBirdseyeTurnHistoryGrid(
  history: GameState[],
  playerIds: number[],
  liveState?: GameState | null,
  previewHistory?: GameState[] | null
): BirdseyeHistoryGridRow[] {
  const colCount = playerIds.length
  if (colCount === 0) return []

  const colOf = new Map(playerIds.map((id, index) => [id, index]))
  const rows: BirdseyeHistoryGridRow[] = []
  let cells: Array<BirdseyeHistoryCell | null> = Array(colCount).fill(null)
  let activeRound: number | undefined
  let firstPlayerCol = 0
  let roundFirstPlayerLocked = false

  const rowHasTurns = () => cells.some(cell => cell != null)

  const flush = () => {
    if (!rowHasTurns()) return
    rows.push({ type: 'turns', cells })
    cells = Array(colCount).fill(null)
  }

  const setFirstPlayerCol = (firstPlayerId: number | undefined) => {
    if (firstPlayerId == null) return
    const col = colOf.get(firstPlayerId)
    if (col == null) return
    firstPlayerCol = col
    roundFirstPlayerLocked = true
  }

  const beginRound = (round: number | undefined, firstPlayerId?: number) => {
    flush()
    if (round != null) activeRound = round
    firstPlayerCol = 0
    roundFirstPlayerLocked = false
    setFirstPlayerCol(firstPlayerId)
  }

  const markerId = (turn: GameState): number | undefined =>
    typeof turn.firstPlayerMarker === 'number' ? turn.firstPlayerMarker : undefined

  const preparePlayerTurnRound = (turn: GameState) => {
    const round = turn.currentRound
    if (activeRound != null && round != null && round !== activeRound) {
      beginRound(round, markerId(turn))
      return
    }
    if (round != null) activeRound = round
  }

  const rowHasMainSide = () => cells.some((cell, index) => cell != null && index >= firstPlayerCol)

  const placeTurn = (historyIndex: number, playerId: number, isLive: boolean, isPreview = false) => {
    const col = colOf.get(playerId)
    if (col == null) return
    if (!roundFirstPlayerLocked) setFirstPlayerCol(playerId)
    if (col < firstPlayerCol && rowHasMainSide()) flush()
    if (cells[col] != null) flush()
    cells[col] = { historyIndex, playerId, isLive, isPreview }
  }

  for (let index = 0; index < history.length; index++) {
    const turn = history[index]
    if (!turn) continue
    if (isMetaHistoryEntry(turn)) {
      if (isRoundStartHistoryEntry(turn)) {
        beginRound(turn.currentRound, markerId(turn))
      } else {
        flush()
      }
      rows.push({ type: 'banner', banner: bannerForMeta(turn, index, false) })
      continue
    }
    const playerId = historyPlayerId(turn)
    if (playerId == null) continue
    preparePlayerTurnRound(turn)
    placeTurn(index, playerId, false)
  }

  if (liveState && !shouldHideLiveHistoryEntry(history, liveState)) {
    if (isLivePlayerTurn(liveState)) {
      const playerId = historyPlayerId(liveState)
      if (playerId != null) {
        preparePlayerTurnRound(liveState)
        if (!roundFirstPlayerLocked) setFirstPlayerCol(markerId(liveState) ?? playerId)
        placeTurn(history.length, playerId, true)
      }
    } else {
      const kind = liveBannerKind(liveState)
      if (kind) {
        const last = rows[rows.length - 1]
        const alreadyListed =
          last?.type === 'banner' && last.banner.kind === kind && !last.banner.isLive
        if (!alreadyListed) {
          flush()
          rows.push({
            type: 'banner',
            banner: bannerForMeta(
              {
                ...liveState,
                historyEntryKind: kind,
              },
              history.length,
              true
            ),
          })
        }
      }
    }
  }

  const preview = previewHistory ?? []
  for (let i = 0; i < preview.length; i++) {
    const turn = preview[i]
    if (!turn) continue
    const index = history.length + 1 + i
    if (isMetaHistoryEntry(turn)) {
      if (isRoundStartHistoryEntry(turn)) {
        beginRound(turn.currentRound, markerId(turn))
      } else {
        flush()
      }
      rows.push({ type: 'banner', banner: bannerForMeta(turn, index, false, true) })
      continue
    }
    const playerId = historyPlayerId(turn)
    if (playerId == null) continue
    preparePlayerTurnRound(turn)
    placeTurn(index, playerId, false, true)
  }

  /**
   * A combat section can wrap across several rows. Only flag an empty seat as
   * "not in combat" when that player has no combat visit anywhere in the
   * section; players whose visit landed on another row stay blank.
   */
  const markCombatSectionSeats = () => {
    let sectionStart = -1
    const finalize = (start: number, end: number) => {
      const participants = new Set<number>()
      for (let r = start; r < end; r++) {
        const row = rows[r]
        if (row.type !== 'turns') continue
        for (const cell of row.cells) {
          if (cell) participants.add(cell.playerId)
        }
      }
      for (let r = start; r < end; r++) {
        const row = rows[r]
        if (row.type !== 'turns') continue
        row.notInCombatColumns = row.cells.map((cell, col) => {
          if (cell) return false
          const playerId = playerIds[col]
          return playerId != null && !participants.has(playerId)
        })
      }
    }
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r]
      if (row.type !== 'banner') continue
      if (sectionStart >= 0) {
        finalize(sectionStart, r)
        sectionStart = -1
      }
      if (row.banner.kind === 'combat') sectionStart = r + 1
    }
    if (sectionStart >= 0) finalize(sectionStart, rows.length)
  }

  flush()
  markCombatSectionSeats()
  return rows
}

export interface BirdseyeGridPosition {
  rowIndex: number
  /** Column index for a turn cell; -1 for a full-width banner row. */
  colIndex: number
}

/** Locate a history entry (turn cell or banner) in the flattened grid rows. */
export function findBirdseyeGridPosition(
  rows: BirdseyeHistoryGridRow[],
  historyIndex: number,
  isLive: boolean
): BirdseyeGridPosition | null {
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex]
    if (row.type === 'banner') {
      if (row.banner.historyIndex === historyIndex && row.banner.isLive === isLive) {
        return { rowIndex, colIndex: -1 }
      }
      continue
    }
    const colIndex = row.cells.findIndex(
      cell => cell != null && cell.historyIndex === historyIndex && cell.isLive === isLive
    )
    if (colIndex >= 0) return { rowIndex, colIndex }
  }
  return null
}

/**
 * Nearest non-empty turn above/below a grid position. Turn cells stay in their
 * swimlane column; empty seats and full-width banners are skipped. Pass a null
 * column (from a banner row) to take the first turn in the next row.
 */
export function findBirdseyeVerticalNeighbor(
  rows: BirdseyeHistoryGridRow[],
  position: BirdseyeGridPosition,
  direction: -1 | 1,
  column: number | null
): { historyIndex: number; isLive: boolean } | null {
  for (let r = position.rowIndex + direction; r >= 0 && r < rows.length; r += direction) {
    const row = rows[r]
    if (row.type === 'banner') continue
    const cell = column == null ? row.cells.find(candidate => candidate != null) : row.cells[column]
    if (cell) return { historyIndex: cell.historyIndex, isLive: cell.isLive }
  }
  return null
}

/** Compact chess-style cell copy: played card and destination, or Reveal/Pass. */
export function getBirdseyeHistoryCellParts(turn: GameState): { played?: string; action: string } {
  const action = getTurnActionLabel(turn)
  if (turn.currTurn?.type === TurnType.REVEAL || turn.currTurn?.type === TurnType.PASS) {
    return { action }
  }
  const played = resolvePlayedCardsForTurn(turn)
    .map(card => card.name)
    .filter(Boolean)
    .join(' + ')
  return played ? { played, action } : { action }
}
