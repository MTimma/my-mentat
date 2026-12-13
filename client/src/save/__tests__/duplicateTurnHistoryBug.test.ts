import { describe, it, expect } from 'vitest'
import { applyRecordedAction } from '../../components/GameContext/GameContext'
import { buildHistoryFromEvents } from '../buildHistory'
import { replaySaveDoc } from '../replay'
import { GamePhase } from '../../types/GameTypes'
import { isPlayerTurnHistoryEntry, isRoundStartHistoryEntry } from '../../utils/turnHistoryDisplay'
import { buildInitialState } from '../buildInitialState'
import { getPlayerTurnNumber } from '../../utils/turnHistoryDisplay'
import { BOARD_SPACES } from '../../data/boardSpaces'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseSaveDocJson } from '../parseSaveDoc'
import type { SaveDoc } from '../types'

const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), 'fixtures')

function loadFixtureDoc(name: string): SaveDoc {
  const path = join(FIXTURES_DIR, `${name}.json`)
  const raw = readFileSync(path, 'utf8')
  const result = parseSaveDocJson(raw)
  if (!result.ok) {
    throw new Error(`Invalid save fixture "${name}": ${result.error}`)
  }
  return result.doc
}

describe('duplicate turn history bug', () => {
  it('turn 29 END_TURN replay resolves the legacy Foldspace draw/trash rewards and advances', () => {
    const saveDoc = loadFixtureDoc('duplicate-turn-bug')
    let state = buildInitialState(saveDoc.setup)
    for (let i = 0; i < saveDoc.events.length; i++) {
      const action = saveDoc.events[i].a
      const ctx = saveDoc.events[i].ctx
      if (action.type === 'END_TURN' && ctx?.turn === 29) {
        const before = state
        // Legacy log: the Foldspace draw was applied live but never recorded as a
        // CLAIM_REWARD, leaving the draw + mandatory trash reward pending.
        expect(before.pendingRewards?.some(r => !r.disabled && r.id === 'card-406-REWARD-1')).toBe(true)
        const next = applyRecordedAction(state, action).state
        // Replay resolves those rewards so the turn ends instead of stalling.
        expect(next).not.toBe(before)
        expect(next.currTurn).toBeNull()
        expect(next.activePlayerId).toBe(3)
        expect(next.pendingRewards).toEqual([])
        return
      }
      state = applyRecordedAction(state, action).state
    }
    throw new Error('turn 29 END_TURN not found')
  })

  it('keeps every turn after the Foldspace turn in the rebuilt history', () => {
    const saveDoc = loadFixtureDoc('duplicate-turn-bug')
    const history = buildHistoryFromEvents(saveDoc.setup, saveDoc.events)

    const playerTurns = history
      .map((turn, index) => ({ turn, index, num: getPlayerTurnNumber(history, index) }))
      .filter(({ num }) => num != null && num >= 29)

    // Turns 29-35 (Foldspace turn + the three full rounds that follow) must all be
    // present and distinct; the legacy bug duplicated turn 29 and dropped the rest.
    expect(playerTurns.map(({ num }) => num)).toEqual([29, 30, 31, 32, 33, 34, 35])
    const keys = playerTurns.map(({ turn }) => `${turn.currTurn?.playerId}-${turn.currTurn?.agentSpaceId}-${turn.currTurn?.cardId}`)
    expect(new Set(keys).size).toBe(playerTurns.length)
  })

  it('player turns before the duplicated Foldspace row stay distinct', () => {
    const saveDoc = loadFixtureDoc('duplicate-turn-bug')
    const history = buildHistoryFromEvents(saveDoc.setup, saveDoc.events)

    const playerTurns = history
      .map((turn, index) => ({ turn, index, num: getPlayerTurnNumber(history, index) }))
      .filter(({ num }) => num != null && num >= 26 && num <= 29)

    expect(playerTurns.length).toBe(4)

    const summaries = playerTurns.map(({ turn, num }) => {
      const spaceId = turn.currTurn?.agentSpaceId
      const space = BOARD_SPACES.find(s => s.id === spaceId)
      return {
        num,
        playerId: turn.currTurn?.playerId,
        spaceId,
        spaceName: space?.name,
        cardId: turn.currTurn?.cardId,
      }
    })

    const keys = summaries.map(s => `${s.playerId}-${s.spaceId}-${s.cardId}`)
    expect(new Set(keys).size).toBe(4)
  })

  it('legacy combat resolve advances past round 1 and keeps each leader’s turns', () => {
    const saveDoc = loadFixtureDoc('duplicate-turn-bug')
    const { state } = replaySaveDoc(saveDoc)
    expect(state.currentRound).toBeGreaterThan(1)
    expect(state.phase).not.toBe(GamePhase.COMBAT_REWARDS)

    const history = buildHistoryFromEvents(saveDoc.setup, saveDoc.events)
    expect(history.some(row => isRoundStartHistoryEntry(row) && row.currentRound >= 2)).toBe(true)
    const leaders = new Set(
      history.filter(isPlayerTurnHistoryEntry).map(row => row.currTurn?.playerId)
    )
    expect(leaders.size).toBeGreaterThan(1)
  })
})
