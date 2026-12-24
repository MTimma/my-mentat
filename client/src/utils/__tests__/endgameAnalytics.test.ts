import { describe, expect, it } from 'vitest'
import { BOARD_SPACES } from '../../data/boardSpaces'
import { getFreshDefaultGameState } from '../../components/GameContext/GameContext'
import { makePlayer } from '../../components/GameContext/__tests__/_helpers'
import { TurnType } from '../../types/GameTypes'
import { buildEndgameAnalytics, buildEndgameGameStatistics } from '../endgameAnalytics'

describe('buildEndgameGameStatistics', () => {
  it('aggregates agent plays, board visits, and reveal acquisitions from history', () => {
    const wealthSpace = BOARD_SPACES.find(s => s.name === 'Wealth')!
    const playedCard = { id: 101, name: 'Played Card', image: '', agentIcons: [] }
    const acquiredCard = { id: 202, name: 'Acquired Card', image: '', agentIcons: [], cost: 3 }
    let current = getFreshDefaultGameState()
    const basePlayers = [
      makePlayer(0, { deck: [playedCard] }),
      makePlayer(1, { id: 1 }),
    ]
    current = {
      ...current,
      players: basePlayers,
      history: [
        {
          ...current,
          players: basePlayers,
          history: [],
          currTurn: {
            playerId: 0,
            type: TurnType.ACTION,
            cardId: 101,
            agentSpaceId: wealthSpace.id,
          },
        },
        {
          ...current,
          players: basePlayers,
          history: [],
          currTurn: {
            playerId: 0,
            type: TurnType.REVEAL,
            revealedCardIds: [101],
            acquiredCards: [acquiredCard],
          },
          gains: [],
        },
      ],
    }

    const stats = buildEndgameGameStatistics(current.history, current)
    expect(stats[0].agentTurns).toBe(1)
    expect(stats[0].revealTurns).toBe(1)
    expect(stats[0].cardsPlayed[0]?.cardName).toBe('Played Card')
    expect(stats[0].boardVisits[0]?.spaceName).toBe('Wealth')
    expect(stats[0].cardsAcquired.some(c => c.cardName === 'Acquired Card')).toBe(true)
    expect(stats[0].cardsRevealed.some(c => c.cardName === 'Played Card')).toBe(true)
  })

  it('groups physical copies of the same card by name', () => {
    const copyA = { id: 101, name: 'Shared Card', image: '', agentIcons: [] }
    const copyB = { id: 102, name: 'Shared Card', image: '', agentIcons: [] }
    let current = getFreshDefaultGameState()
    const players = [makePlayer(0, { deck: [copyA, copyB] })]
    current = {
      ...current,
      players,
      history: [
        {
          ...current,
          players,
          history: [],
          currTurn: { playerId: 0, type: TurnType.REVEAL, revealedCardIds: [101] },
          gains: [],
        },
        {
          ...current,
          players,
          history: [],
          currTurn: { playerId: 0, type: TurnType.REVEAL, revealedCardIds: [102] },
          gains: [],
        },
      ],
    }

    const stats = buildEndgameGameStatistics(current.history, current)
    expect(stats[0].cardsRevealed).toHaveLength(1)
    expect(stats[0].cardsRevealed[0].cardName).toBe('Shared Card')
    expect(stats[0].cardsRevealed[0].count).toBe(2)
  })
})

describe('buildEndgameAnalytics', () => {
  it('numbers player turns without counting meta rows', () => {
    const current = getFreshDefaultGameState()
    const players = [makePlayer(0), makePlayer(1)]
    const base = { ...current, players, history: [] as typeof current.history }
    const history = [
      { ...base, historyEntryKind: 'setup' as const, currentRound: 1 },
      { ...base, historyEntryKind: 'round-start' as const, currentRound: 1 },
      { ...base, currentRound: 1, currTurn: { playerId: 0, type: TurnType.ACTION } },
      { ...base, currentRound: 1, currTurn: { playerId: 1, type: TurnType.ACTION } },
      { ...base, historyEntryKind: 'combat' as const, currentRound: 1 },
      { ...base, historyEntryKind: 'conflict-rewards' as const, currentRound: 1 },
      { ...base, historyEntryKind: 'round-start' as const, currentRound: 2 },
      { ...base, currentRound: 2, currTurn: { playerId: 0, type: TurnType.REVEAL } },
    ]

    const points = buildEndgameAnalytics(history, { ...base, currentRound: 2 })

    expect(points.map(point => point.playerTurnNumber)).toEqual([
      null,
      null,
      1,
      2,
      null,
      null,
      null,
      3,
      4,
    ])
    expect(points[2].label).toBe('Agent · T1')
    expect(points[3].label).toBe('Agent · T2')
    expect(points[7].label).toBe('Reveal · T3')
    expect(points[8].label).toBe('Current')
  })

  it('includes intrigue hand count and deck+discard+play-area size without trash', () => {
    const current = getFreshDefaultGameState()
    const card = (id: number) => ({ id, name: `Card ${id}`, image: '', agentIcons: [] })
    const player = makePlayer(0, {
      intrigueCount: 3,
      deck: [card(1), card(2)],
      discardPile: [card(3)],
      playArea: [card(5)],
      trash: [card(4)],
    })
    const base = { ...current, players: [player], history: [] as typeof current.history }

    const points = buildEndgameAnalytics([], base)

    expect(points[0].players[0].intrigue).toBe(3)
    expect(points[0].players[0].deckSize).toBe(4)
  })
})
