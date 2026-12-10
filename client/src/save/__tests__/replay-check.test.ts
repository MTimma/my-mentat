import { describe, it, expect } from 'vitest'
import { applyRecordedAction } from '../../components/GameContext/GameContext'
import { buildInitialState } from '../buildInitialState'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseSaveDocJson } from '../parseSaveDoc'
import type { SaveDoc } from '../types'

const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), 'fixtures')
function loadFixtureDoc(name: string): SaveDoc {
  const raw = readFileSync(join(FIXTURES_DIR, `${name}.json`), 'utf8')
  const result = parseSaveDocJson(raw)
  if (!result.ok) throw new Error(result.error)
  return result.doc
}

describe('replay foldspace', () => {
  it('returns a claimed trashed foldspace card to the reserve deck', () => {
    const doc = loadFixtureDoc('duplicate-turn-bug')
    let state = buildInitialState(doc.setup)
    for (const entry of doc.events) {
      state = applyRecordedAction(state, entry.a).state
      if (entry.a.type === 'END_TURN' && entry.ctx?.turn === 29) break
    }
    const reward = state.pendingRewards.find(r => r.id === 'card-406-REWARD-1')
    expect(reward).toBeDefined()
    state = applyRecordedAction(state, {
      type: 'CLAIM_REWARD',
      playerId: 2,
      rewardId: 'card-406-REWARD-1',
    }).state
    console.log('foldspaceDeck', state.foldspaceDeck.map(c => c.id))
    console.log('p2 trash', state.players[2].trash.map(c => c.id))
    expect(state.players[2].trash.map(c => c.id)).not.toContain(406)
    expect(state.foldspaceDeck.map(c => c.id)).toContain(406)
  })
})
