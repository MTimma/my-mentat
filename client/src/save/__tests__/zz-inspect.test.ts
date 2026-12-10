import { describe, it } from 'vitest'
import { applyRecordedAction } from '../../components/GameContext/GameContext'
import { buildInitialState } from '../buildInitialState'
import { readFileSync } from 'node:fs'
import { parseSaveDocJson } from '../parseSaveDoc'

describe('inspect', () => {
  it('foldspace assignment', () => {
    const raw = readFileSync('src/save/__tests__/fixtures/duplicate-turn-bug.json', 'utf8')
    const doc = parseSaveDocJson(raw)
    if (!doc.ok) throw new Error(doc.error)
    let state = buildInitialState(doc.doc.setup)
    const fs = (s: any) => s.foldspaceDeck.map((c: any) => c.id)
    const owned = (s: any, pid: number) => {
      const p = s.players.find((x: any) => x.id === pid)
      const all = [...p.deck, ...p.discardPile, ...p.trash, ...p.playArea]
      return all.filter((c: any) => c.id >= 401 && c.id <= 406).map((c: any) => c.id)
    }
    console.log('initial foldspaceDeck', fs(state))
    for (const entry of doc.doc.events) {
      const a: any = entry.a
      state = applyRecordedAction(state, a).state
      if (a.type === 'PLACE_AGENT' && a.spaceId === 16) {
        console.log(
          'after PLACE_AGENT 16 by p' + a.playerId,
          'deck',
          fs(state),
          'p2 owns',
          owned(state, 2),
          'p3 owns',
          owned(state, 3)
        )
      }
      if (a.type === 'END_TURN' && entry.ctx?.turn === 29) break
    }
  })
})
