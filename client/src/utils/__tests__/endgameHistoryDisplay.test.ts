import { describe, expect, it } from 'vitest'
import { GamePhase, type IntrigueCard } from '../../types/GameTypes'
import { getFreshDefaultGameState } from '../../components/GameContext/GameContext'
import { makePlayer } from '../../components/GameContext/__tests__/_helpers'
import {
  clampHistoryViewIndex,
  hasEndgameRowContent,
  mergeEndgameHistoryRow,
  shouldHideLiveHistoryEntry,
  shouldHideLiveTurnForViewers,
} from '../endgameHistoryDisplay'

describe('endgameHistoryDisplay', () => {
  it('merges winners from live state into the last empty endgame history row', () => {
    const current = {
      ...getFreshDefaultGameState(),
      phase: GamePhase.END_GAME,
      endgameWinners: [0],
      endgameRevealedIntrigue: { 0: [{ id: 1, name: 'Corner', image: '', agentIcons: [], type: 'endgame' as const, description: '' }] as IntrigueCard[] },
    }
    const historyRow = {
      ...getFreshDefaultGameState(),
      historyEntryKind: 'endgame' as const,
      endgameWinners: null,
      endgameRevealedIntrigue: {},
    }

    const merged = mergeEndgameHistoryRow(historyRow, current, true)
    expect(merged.endgameWinners).toEqual([0])
    expect(hasEndgameRowContent(merged)).toBe(true)
  })

  it('takes live players so intrigueCount matches the revealed cards', () => {
    const current = {
      ...getFreshDefaultGameState(),
      phase: GamePhase.END_GAME,
      players: [makePlayer(0, { intrigueCount: 0 })],
      endgameRevealedIntrigue: {
        0: [{ id: 1, name: 'Corner', image: '', agentIcons: [], type: 'endgame' as const, description: '' }] as IntrigueCard[],
      },
    }
    const historyRow = {
      ...getFreshDefaultGameState(),
      historyEntryKind: 'endgame' as const,
      endgameWinners: null,
      endgameRevealedIntrigue: {},
      players: [makePlayer(0, { intrigueCount: 1 })],
    }

    const merged = mergeEndgameHistoryRow(historyRow, current, true)
    expect(merged.players[0].intrigueCount).toBe(0)
    expect(merged.endgameRevealedIntrigue?.[0]?.length).toBe(1)
  })

  it('hides the live row when the last history row is a complete endgame snapshot', () => {
    const current = {
      ...getFreshDefaultGameState(),
      phase: GamePhase.END_GAME,
      endgameWinners: [1],
    }
    const turns = [
      {
        ...getFreshDefaultGameState(),
        historyEntryKind: 'endgame' as const,
        endgameWinners: [1],
        endgameRevealedIntrigue: { 1: [] },
      },
    ]

    expect(shouldHideLiveHistoryEntry(turns, current)).toBe(true)
  })

  it('hides the live row once the endgame resolves even if the tail is not an endgame row', () => {
    const current = {
      ...getFreshDefaultGameState(),
      phase: GamePhase.END_GAME,
      endgameWinners: [0],
    }
    const turns = [
      { ...getFreshDefaultGameState(), historyEntryKind: 'final-standings' as const },
    ]
    expect(shouldHideLiveHistoryEntry(turns, current)).toBe(true)
  })

  it('hides the live turn for view-only in-progress games, not finished games', () => {
    const inProgress = getFreshDefaultGameState()
    const finished = {
      ...getFreshDefaultGameState(),
      phase: GamePhase.END_GAME,
      endgameWinners: [0],
    }
    expect(shouldHideLiveTurnForViewers(true, inProgress)).toBe(false)
    expect(shouldHideLiveTurnForViewers(false, inProgress)).toBe(true)
    expect(shouldHideLiveTurnForViewers(false, finished)).toBe(false)
  })

  it('clamps view-only navigation off the live turn', () => {
    expect(clampHistoryViewIndex(null, 5, true)).toBe(4)
    expect(clampHistoryViewIndex(5, 5, true)).toBe(4)
    expect(clampHistoryViewIndex(2, 5, true)).toBe(2)
    expect(clampHistoryViewIndex(null, 5, false)).toBe(null)
    expect(clampHistoryViewIndex(5, 5, false)).toBe(null)
    expect(clampHistoryViewIndex(null, 0, true)).toBe(null)
  })

  it('clamps editors to the last row once the endgame resolves (no phantom live slot)', () => {
    const finished = {
      ...getFreshDefaultGameState(),
      phase: GamePhase.END_GAME,
      endgameWinners: [0],
    }
    const turns = [
      { ...getFreshDefaultGameState(), historyEntryKind: 'endgame' as const },
      { ...getFreshDefaultGameState(), historyEntryKind: 'final-standings' as const },
    ]
    // Editors normally keep the live slot, but the resolved endgame hides it.
    const hideLive =
      shouldHideLiveTurnForViewers(true, finished) || shouldHideLiveHistoryEntry(turns, finished)
    expect(hideLive).toBe(true)
    expect(clampHistoryViewIndex(null, turns.length, hideLive)).toBe(turns.length - 1)
    expect(clampHistoryViewIndex(turns.length, turns.length, hideLive)).toBe(turns.length - 1)
  })
})
