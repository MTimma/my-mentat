/**
 * Rebuild turn history from the event log (replaces full-state snapshots in GameState.history).
 */
import {
  applyRecordedAction,
  deepCopyGameState,
  snapshotEndgameForHistory,
  snapshotFinalStandingsForHistory,
  snapshotStateForHistory,
  type GameAction,
} from '../components/GameContext/GameContext'
import { GamePhase, type GameState } from '../types/GameTypes'
import { buildInitialState } from './buildInitialState'
import type { EventEntry, SetupBlock } from './types'

function setupSnapshot(state: GameState): GameState {
  return deepCopyGameState({
    ...state,
    historyEntryKind: 'setup',
    history: [],
    setupBaseline: undefined,
  })
}

function roundStartSnapshot(state: GameState): GameState {
  return deepCopyGameState({
    ...state,
    historyEntryKind: 'round-start',
    currTurn: null,
    selectedCard: null,
    selectedCardDeckIndex: null,
    canEndTurn: false,
    canAcquireIR: false,
    gains: [],
    pendingRewards: [],
    history: [],
    setupBaseline: undefined,
  })
}

function combatResolutionStillDeferred(state: GameState): boolean {
  return (
    (state.pendingConflictRewardChoices?.length ?? 0) > 0 ||
    state.combatResolutionDeferred != null
  )
}

/** Combat snapshot from reducer (correct gains/strength); not from post-transition state. */
function extractCombatSnapshotFromReducer(
  stateBeforeAction: GameState,
  stateAfterAction: GameState
): GameState | null {
  if (combatResolutionStillDeferred(stateAfterAction)) return null
  const wasCombatRewards =
    stateBeforeAction.phase === GamePhase.COMBAT_REWARDS ||
    stateBeforeAction.combatResolutionDeferred != null
  if (!wasCombatRewards) return null

  for (let i = stateAfterAction.history.length - 1; i >= 0; i--) {
    const row = stateAfterAction.history[i]
    if (row.historyEntryKind === 'conflict-rewards') return row
    // Legacy combined combat+rewards rows (pre-split history).
    if (
      row.historyEntryKind === 'combat' &&
      (row.gains ?? []).some(g => g.amount !== 0)
    ) {
      return row
    }
  }
  return null
}

function isConflictRewardsHistoryRow(row: GameState): boolean {
  if (row.historyEntryKind === 'conflict-rewards') return true
  return (
    row.historyEntryKind === 'combat' && (row.gains ?? []).some(g => g.amount !== 0)
  )
}

function isCombatBannerHistoryRow(row: GameState): boolean {
  return row.historyEntryKind === 'combat' && !isConflictRewardsHistoryRow(row)
}

function lastCombatBanner(history: GameState[]): GameState | undefined {
  for (let i = history.length - 1; i >= 0; i--) {
    if (isCombatBannerHistoryRow(history[i])) return history[i]
  }
  return undefined
}

function historyHasCombatBannerForRound(history: GameState[], round: number): boolean {
  return history.some(h => isCombatBannerHistoryRow(h) && h.currentRound === round)
}

function appendCombatBannerFromState(history: GameState[], state: GameState): GameState[] {
  const banner = lastCombatBanner(state.history)
  if (!banner) return history
  if (historyHasCombatBannerForRound(history, banner.currentRound)) return history
  return [...history, banner]
}

/** Replace at most one conflict-rewards row for this round (keep Combat banners). */
export function upsertCombatHistoryEntry(
  history: GameState[],
  snapshot: GameState
): GameState[] {
  const combatRound = snapshot.currentRound
  const withoutSameRoundRewards = history.filter(
    h => !(isConflictRewardsHistoryRow(h) && h.currentRound === combatRound)
  )
  return [...withoutSameRoundRewards, snapshot]
}

function withFinishedConflictRewards(
  history: GameState[],
  before: GameState,
  after: GameState
): GameState[] {
  const snapshot = extractCombatSnapshotFromReducer(before, after)
  if (!snapshot) return history
  return appendCombatSnapshotToHistory(history, snapshot)
}

function appendCombatSnapshotToHistory(
  history: GameState[],
  snapshot: GameState
): GameState[] {
  // The endgame row is added once the endgame resolves (see upsertEndgameHistoryRow),
  // so combat transitions do not append an empty placeholder that would duplicate it.
  return upsertCombatHistoryEntry(history, snapshot)
}

/** Append or replace the endgame + final-standings rows once the endgame is resolved. */
export function upsertEndgameHistoryRow(history: GameState[], state: GameState): GameState[] {
  if (!state.endgameWinners) return history
  const endgameSnapshot = snapshotEndgameForHistory(
    state,
    state.gains ?? [],
    state.endgameRevealedIntrigue ?? {},
    state.endgameWinners
  )
  const finalStandingsSnapshot = snapshotFinalStandingsForHistory(state)
  let next = history
  while (
    next.length > 0 &&
    (next[next.length - 1].historyEntryKind === 'endgame' ||
      next[next.length - 1].historyEntryKind === 'final-standings')
  ) {
    next = next.slice(0, -1)
  }
  return [...next, endgameSnapshot, finalStandingsSnapshot]
}

/** Replay events and produce the history rows the UI/time-travel expect. */
export function buildHistoryFromEvents(setup: SetupBlock, events: EventEntry[]): GameState[] {
  let state = buildInitialState(setup)
  let history: GameState[] = [setupSnapshot(state)]
  for (const entry of events) {
    const action: GameAction = entry.a
    const prior = state
    const stepped = applyRecordedAction(state, action)
    const preAction = stepped.preAction
    const stateBeforeAction = action.type === 'END_TURN' ? preAction : null
    state = stepped.state
    if (preAction !== prior) {
      history = withFinishedConflictRewards(history, prior, preAction)
    }

    switch (action.type) {
      case 'SELECT_CONFLICT': {
        const roundStart = roundStartSnapshot(state)
        const isOpeningRoundStart = history.length <= 1 && state.currentRound === 1
        history = isOpeningRoundStart
          ? [{ ...roundStart, historyEntryKind: 'setup' as const }]
          : [...history, roundStart]
        break
      }
      case 'END_TURN': {
        if (state.phase === GamePhase.END_GAME) break
        if (stateBeforeAction?.currTurn) {
          history = [...history, snapshotStateForHistory(stateBeforeAction)]
        }
        if (state.phase === GamePhase.COMBAT || state.phase === GamePhase.COMBAT_REWARDS) {
          history = appendCombatBannerFromState(history, state)
        }
        break
      }
      case 'START_COMBAT_PHASE': {
        history = appendCombatBannerFromState(history, state)
        break
      }
      case 'PASS_COMBAT':
      case 'PLAY_COMBAT_INTRIGUE': {
        const newRows = state.history.slice(preAction.history.length)
        for (const row of newRows) {
          if (!row.historyEntryKind && row.phase === GamePhase.COMBAT && row.currTurn) {
            history = [...history, row]
          }
        }
        history = withFinishedConflictRewards(history, preAction, state)
        break
      }
      case 'RESOLVE_COMBAT':
      case 'RESOLVE_CONFLICT_REWARD_CHOICE': {
        history = withFinishedConflictRewards(history, preAction, state)
        break
      }
      case 'RESOLVE_ENDGAME': {
        history = upsertEndgameHistoryRow(history, state)
        break
      }
      case 'FINALIZE_ENDGAME': {
        history = upsertEndgameHistoryRow(history, state)
        break
      }
      case 'REVEAL_ENDGAME_INTRIGUE':
      case 'REVEAL_ENDGAME_INTRIGUE_CARD': {
        // Auto-finalize can resolve the endgame without a separate FINALIZE_ENDGAME event.
        history = upsertEndgameHistoryRow(history, state)
        break
      }
      case 'CONFIRM_ENDGAME_REVEAL': {
        history = upsertEndgameHistoryRow(history, state)
        break
      }
      case 'SANDBOX_COMMIT_SETUP': {
        history = [setupSnapshot(state)]
        break
      }
      default:
        break
    }
  }

  // The endgame can auto-finalize without a recorded action (e.g. no intrigue to
  // reveal), so ensure the endgame + final-standings rows exist in the rebuilt log.
  if (state.endgameWinners) {
    history = upsertEndgameHistoryRow(history, state)
  }

  return history
}

/** Map a history row index to the inclusive event index that produced it. */
export function historyIndexToEventIndex(
  setup: SetupBlock,
  events: EventEntry[],
  historyIndex: number
): number {
  if (historyIndex < 0) return -1
  let state = buildInitialState(setup)
  let history: GameState[] = [setupSnapshot(state)]
  for (let eventIndex = 0; eventIndex < events.length; eventIndex++) {
    const beforeLen = history.length
    const action = events[eventIndex].a
    const prior = state
    const stepped = applyRecordedAction(state, action)
    const preAction = stepped.preAction
    const stateBeforeAction = action.type === 'END_TURN' ? preAction : null
    state = stepped.state
    if (preAction !== prior) {
      history = withFinishedConflictRewards(history, prior, preAction)
    }

    let index0Replaced = false
    switch (action.type) {
      case 'SELECT_CONFLICT': {
        const roundStart = roundStartSnapshot(state)
        const isOpening = history.length <= 1 && state.currentRound === 1
        history = isOpening
          ? [{ ...roundStart, historyEntryKind: 'setup' as const }]
          : [...history, roundStart]
        index0Replaced = isOpening
        break
      }
      case 'SANDBOX_COMMIT_SETUP': {
        history = [setupSnapshot(state)]
        index0Replaced = true
        break
      }
      case 'END_TURN':
        if (state.phase !== GamePhase.END_GAME && stateBeforeAction?.currTurn) {
          history = [...history, snapshotStateForHistory(stateBeforeAction)]
        }
        if (state.phase === GamePhase.COMBAT || state.phase === GamePhase.COMBAT_REWARDS) {
          history = appendCombatBannerFromState(history, state)
        }
        break
      case 'START_COMBAT_PHASE':
        history = appendCombatBannerFromState(history, state)
        break
      case 'PASS_COMBAT':
      case 'PLAY_COMBAT_INTRIGUE': {
        const newRows = state.history.slice(preAction.history.length)
        for (const row of newRows) {
          if (!row.historyEntryKind && row.phase === GamePhase.COMBAT && row.currTurn) {
            history = [...history, row]
          }
        }
        history = withFinishedConflictRewards(history, preAction, state)
        break
      }
      case 'RESOLVE_COMBAT':
      case 'RESOLVE_CONFLICT_REWARD_CHOICE': {
        history = withFinishedConflictRewards(history, preAction, state)
        break
      }
      case 'RESOLVE_ENDGAME':
      case 'FINALIZE_ENDGAME':
      case 'REVEAL_ENDGAME_INTRIGUE':
      case 'REVEAL_ENDGAME_INTRIGUE_CARD': {
        history = upsertEndgameHistoryRow(history, state)
        break
      }
      default:
        break
    }
    if (historyIndex === 0 && index0Replaced) {
      return eventIndex
    }
    if (history.length > beforeLen && historyIndex >= beforeLen && historyIndex < history.length) {
      return eventIndex
    }
  }
  if (historyIndex === 0) return -1
  return events.length - 1
}

/**
 * Split a log so `historyIndex` can be played again.
 * `kept` ends at the previous row. `pending` starts after the edited row.
 * The edited row's own events are in neither list.
 */
export function splitLogForTurnEdit(
  setup: SetupBlock,
  events: EventEntry[],
  historyIndex: number
): { kept: EventEntry[]; pending: EventEntry[] } | null {
  if (historyIndex <= 0) return null
  const endOfEdited = historyIndexToEventIndex(setup, events, historyIndex)
  const endOfRewind = historyIndexToEventIndex(setup, events, historyIndex - 1)
  if (endOfEdited < 0) return null
  return {
    kept: events.slice(0, Math.max(0, endOfRewind + 1)),
    pending: events.slice(endOfEdited + 1),
  }
}
