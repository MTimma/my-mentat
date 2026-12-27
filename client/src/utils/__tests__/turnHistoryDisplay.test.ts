import { describe, expect, it } from 'vitest'
import { GamePhase, TurnType, type GameState } from '../../types/GameTypes'
import {
  countPlayerTurns,
  formatTurnRoundHeader,
  getDisplayRound,
  getCombatHistoryLabel,
  getHistoryRowBadge,
  getHistoryRowLabel,
  getLivePlayerTurnNumber,
  getPlayerTurnNumber,
  getRoundStartLabel,
  getTurnActionAgentIcon,
  getTurnActionLabel,
  getBirdseyeHistoryCellParts,
  buildBirdseyeTurnHistoryGrid,
  findBirdseyeGridPosition,
  findBirdseyeVerticalNeighbor,
  groupBirdseyeHistoryRounds,
  isMetaHistoryEntry,
  isRoundStartHistoryEntry,
  isGamePastSetup,
} from '../turnHistoryDisplay'
import { BOARD_SPACES } from '../../data/boardSpaces'

function row(partial: Partial<GameState>): GameState {
  return partial as GameState
}

describe('turnHistoryDisplay', () => {
  it('treats setup, round-start, combat, conflict-rewards, and endgame as meta entries', () => {
    expect(isMetaHistoryEntry(row({ historyEntryKind: 'setup' }))).toBe(true)
    expect(isMetaHistoryEntry(row({ historyEntryKind: 'round-start' }))).toBe(true)
    expect(isMetaHistoryEntry(row({ historyEntryKind: 'combat' }))).toBe(true)
    expect(isMetaHistoryEntry(row({ historyEntryKind: 'conflict-rewards' }))).toBe(true)
    expect(isMetaHistoryEntry(row({ historyEntryKind: 'endgame' }))).toBe(true)
    expect(isMetaHistoryEntry(row({ phase: GamePhase.PLAYER_TURNS }))).toBe(false)
  })

  it('isGamePastSetup is false during setup and true once turns exist', () => {
    expect(isGamePastSetup(row({ phase: GamePhase.ROUND_START, history: [] }))).toBe(false)
    expect(
      isGamePastSetup(
        row({ phase: GamePhase.ROUND_START, history: [row({ historyEntryKind: 'setup' })] })
      )
    ).toBe(false)
    expect(
      isGamePastSetup(
        row({ phase: GamePhase.PLAYER_TURNS, history: [row({ historyEntryKind: 'setup' })] })
      )
    ).toBe(true)
    expect(
      isGamePastSetup(
        row({
          phase: GamePhase.ROUND_START,
          history: [row({ historyEntryKind: 'setup' }), row({ historyEntryKind: 'round-start' })],
        })
      )
    ).toBe(true)
    expect(
      isGamePastSetup(
        row({
          phase: GamePhase.PLAYER_TURNS,
          history: [row({ historyEntryKind: 'setup' })],
          sandboxSetup: true,
        })
      )
    ).toBe(false)
  })

  it('labels a resolved endgame as final standing instead of a live turn', () => {
    const turns: GameState[] = [
      row({ historyEntryKind: 'setup', currentRound: 1 }),
      row({ historyEntryKind: 'endgame', endgameWinners: [0] }),
      row({ historyEntryKind: 'final-standings' }),
    ]
    const live = row({ phase: GamePhase.END_GAME, endgameWinners: [0] })
    expect(getHistoryRowLabel(turns, turns.length, live)).toBe('final standing')
    expect(getHistoryRowLabel(turns, 2)).toBe('final standing')
    expect(isMetaHistoryEntry(row({ historyEntryKind: 'final-standings' }))).toBe(true)
  })

  it('numbers player turns excluding meta rows', () => {
    const turns: GameState[] = [
      row({ historyEntryKind: 'setup', currentRound: 1 }),
      row({ phase: GamePhase.PLAYER_TURNS, currTurn: { playerId: 0, type: 'action' } }),
      row({ phase: GamePhase.PLAYER_TURNS, currTurn: { playerId: 1, type: 'action' } }),
      row({ historyEntryKind: 'combat', currentRound: 1 }),
      row({ historyEntryKind: 'round-start', currentRound: 2 }),
      row({ phase: GamePhase.PLAYER_TURNS, currTurn: { playerId: 0, type: 'action' } }),
    ]

    expect(getPlayerTurnNumber(turns, 0)).toBeNull()
    expect(getPlayerTurnNumber(turns, 1)).toBe(1)
    expect(getPlayerTurnNumber(turns, 2)).toBe(2)
    expect(getPlayerTurnNumber(turns, 3)).toBeNull()
    expect(getPlayerTurnNumber(turns, 4)).toBeNull()
    expect(getPlayerTurnNumber(turns, 5)).toBe(3)
    expect(countPlayerTurns(turns)).toBe(3)
    expect(getLivePlayerTurnNumber(turns)).toBe(4)
  })

  it('does not number combat intrigue visits as player turns', () => {
    const turns: GameState[] = [
      row({ historyEntryKind: 'setup', currentRound: 1 }),
      row({ phase: GamePhase.PLAYER_TURNS, currTurn: { playerId: 0, type: 'action' } }),
      row({ historyEntryKind: 'combat', currentRound: 1 }),
      row({ phase: GamePhase.COMBAT, currTurn: { playerId: 0, type: 'action' } }),
      row({ phase: GamePhase.COMBAT, currTurn: { playerId: 1, type: 'action' } }),
      row({ phase: GamePhase.PLAYER_TURNS, currTurn: { playerId: 0, type: 'action' } }),
    ]
    expect(getPlayerTurnNumber(turns, 3)).toBeNull()
    expect(getPlayerTurnNumber(turns, 4)).toBeNull()
    expect(getPlayerTurnNumber(turns, 5)).toBe(2)
    expect(countPlayerTurns(turns)).toBe(2)
    expect(getHistoryRowLabel(turns, 3)).toBe('Combat intrigue cards')
    expect(getHistoryRowLabel(turns, 6, row({ phase: GamePhase.COMBAT }))).toBe(
      'Combat intrigue cards'
    )
    expect(getHistoryRowBadge(turns[3], 3, turns)).toBe('')
  })

  it('applies player turn offset for sandbox mid-round starts', () => {
    const turns: GameState[] = [
      row({ historyEntryKind: 'setup', currentRound: 1 }),
      row({ phase: GamePhase.PLAYER_TURNS, currTurn: { playerId: 0, type: 'action' } }),
    ]
    expect(getLivePlayerTurnNumber(turns, 4)).toBe(6)
  })

  it('hides round label for imaginary sandbox positions', () => {
    expect(getDisplayRound(row({ currentRound: 3, hideRoundLabel: true }))).toBeNull()
    expect(getDisplayRound(row({ currentRound: 3 }))).toBe(3)
    expect(formatTurnRoundHeader(5, null)).toBe('Turn 5')
    expect(formatTurnRoundHeader(5, 2)).toBe('Turn 5, round 2')
  })

  it('labels history rows with player turn numbers, not raw indices', () => {
    const turns: GameState[] = [
      row({ historyEntryKind: 'setup', currentRound: 1 }),
      row({ phase: GamePhase.PLAYER_TURNS, currTurn: { playerId: 0, type: 'action' } }),
      row({ phase: GamePhase.PLAYER_TURNS, currTurn: { playerId: 1, type: 'action' } }),
      row({
        historyEntryKind: 'combat',
        currentRound: 1,
        currentConflict: { id: 1, tier: 1, name: 'Siege of Carthag', rewards: { first: [], second: [], third: [] } },
      }),
    ]

    expect(getHistoryRowLabel(turns, 0)).toBe('setup')
    expect(getHistoryRowLabel(turns, 1)).toBe('turn 1')
    expect(getHistoryRowLabel(turns, 2)).toBe('turn 2')
    expect(getHistoryRowLabel(turns, 3)).toBe('Combat: Siege of Carthag')
    expect(getHistoryRowLabel(turns, 4)).toBe('turn 3')
    expect(getCombatHistoryLabel(turns[3])).toBe('Combat: Siege of Carthag')
    expect(getCombatHistoryLabel(row({ historyEntryKind: 'combat' }))).toBe('Combat')
  })

  it('labels merged opening round-start at index 0 as round start, not setup', () => {
    const turns: GameState[] = [
      row({
        historyEntryKind: 'setup',
        phase: GamePhase.PLAYER_TURNS,
        currentRound: 1,
      }),
    ]
    expect(getHistoryRowLabel(turns, 0)).toBe('Round 1')
    expect(getHistoryRowBadge(turns[0], 0, turns)).toBe('')
    expect(getLivePlayerTurnNumber(turns)).toBe(1)
  })

  it('identifies round-start rows and labels them without a left badge', () => {
    const roundStart = row({ historyEntryKind: 'round-start', currentRound: 6 })
    expect(isRoundStartHistoryEntry(roundStart)).toBe(true)
    expect(getRoundStartLabel(roundStart)).toBe('Round 6')
    expect(getHistoryRowBadge(roundStart, 4, [roundStart])).toBe('')
  })

  it('getTurnActionLabel returns board space name for agent turns', () => {
    const space = BOARD_SPACES[0]
    expect(
      getTurnActionLabel(
        row({
          phase: GamePhase.PLAYER_TURNS,
          currTurn: { playerId: 0, type: TurnType.ACTION, agentSpaceId: space.id },
        })
      )
    ).toBe(space.name)
  })

  it('getTurnActionAgentIcon returns the space agent icon for agent turns', () => {
    const space = BOARD_SPACES.find(candidate => candidate.id === 9)!
    expect(
      getTurnActionAgentIcon(
        row({
          phase: GamePhase.PLAYER_TURNS,
          currTurn: { playerId: 0, type: TurnType.ACTION, agentSpaceId: space.id },
        })
      )
    ).toBe(space.agentIcon)
  })

  it('getTurnActionAgentIcon is null for reveal/pass/combat turns', () => {
    expect(
      getTurnActionAgentIcon(
        row({
          phase: GamePhase.PLAYER_TURNS,
          currTurn: { playerId: 0, type: TurnType.REVEAL },
        })
      )
    ).toBeNull()
    expect(
      getTurnActionAgentIcon(
        row({
          phase: GamePhase.COMBAT,
          currTurn: { playerId: 0, type: TurnType.ACTION, agentSpaceId: 9 },
        })
      )
    ).toBeNull()
  })

  it('getTurnActionLabel returns Reveal for reveal turns', () => {
    expect(
      getTurnActionLabel(
        row({
          phase: GamePhase.PLAYER_TURNS,
          currTurn: { playerId: 0, type: TurnType.REVEAL },
        })
      )
    ).toBe('Reveal')
  })

  it('getTurnActionLabel returns Agent when no board space', () => {
    expect(
      getTurnActionLabel(
        row({
          phase: GamePhase.PLAYER_TURNS,
          currTurn: { playerId: 0, type: TurnType.ACTION },
        })
      )
    ).toBe('Agent')
  })

  it('getBirdseyeHistoryCellParts labels reveal and agent destinations', () => {
    expect(
      getBirdseyeHistoryCellParts(
        row({
          phase: GamePhase.PLAYER_TURNS,
          currTurn: { playerId: 0, type: TurnType.REVEAL },
        })
      )
    ).toEqual({ action: 'Reveal' })
    const space = BOARD_SPACES[0]
    expect(
      getBirdseyeHistoryCellParts(
        row({
          phase: GamePhase.PLAYER_TURNS,
          currTurn: { playerId: 0, type: TurnType.ACTION, agentSpaceId: space.id },
          players: [],
        })
      )
    ).toEqual({ action: space.name })
  })
})

describe('buildBirdseyeTurnHistoryGrid', () => {
  const playerIds = [0, 1, 2, 3]

  function playerTurn(
    playerId: number,
    type: TurnType = TurnType.ACTION,
    currentRound = 1,
    firstPlayerMarker?: number
  ): GameState {
    return row({
      phase: GamePhase.PLAYER_TURNS,
      currentRound,
      firstPlayerMarker,
      activePlayerId: playerId,
      currTurn: { playerId, type },
    })
  }

  it('fills one row in leader-column order', () => {
    const history = [
      row({ historyEntryKind: 'round-start', currentRound: 1, phase: GamePhase.PLAYER_TURNS, firstPlayerMarker: 0 }),
      playerTurn(0),
      playerTurn(1),
      playerTurn(2),
      playerTurn(3),
    ]
    const grid = buildBirdseyeTurnHistoryGrid(history, playerIds)
    expect(grid).toHaveLength(2)
    expect(grid[0]).toMatchObject({ type: 'banner', banner: { kind: 'round-start', label: 'Round 1' } })
    expect(grid[1]).toMatchObject({ type: 'turns' })
    if (grid[1].type !== 'turns') throw new Error('expected turns row')
    expect(grid[1].cells.map(cell => cell?.playerId ?? null)).toEqual([0, 1, 2, 3])
    expect(grid[1].cells.map(cell => cell?.historyIndex)).toEqual([1, 2, 3, 4])
  })

  it('starts the next round in the first player leader column, not packed left', () => {
    const history = [
      row({ historyEntryKind: 'round-start', currentRound: 1, firstPlayerMarker: 0 }),
      playerTurn(0),
      playerTurn(1),
      playerTurn(2),
      row({ historyEntryKind: 'round-start', currentRound: 2, firstPlayerMarker: 3 }),
      playerTurn(3, TurnType.ACTION, 2, 3),
    ]
    const grid = buildBirdseyeTurnHistoryGrid(history, playerIds)
    const turnRows = grid.filter(rowItem => rowItem.type === 'turns')
    expect(turnRows).toHaveLength(2)
    if (turnRows[0].type !== 'turns' || turnRows[1].type !== 'turns') throw new Error('expected turns')
    expect(turnRows[0].cells.map(cell => cell?.playerId ?? null)).toEqual([0, 1, 2, null])
    expect(turnRows[1].cells.map(cell => cell?.playerId ?? null)).toEqual([null, null, null, 3])
  })

  it('keeps round-2 first player in their leader column', () => {
    const history = [
      row({ historyEntryKind: 'round-start', currentRound: 1, firstPlayerMarker: 0 }),
      playerTurn(0),
      playerTurn(1),
      playerTurn(2),
      playerTurn(3),
      row({ historyEntryKind: 'combat', currentRound: 1 }),
      row({ historyEntryKind: 'round-start', currentRound: 2, firstPlayerMarker: 1 }),
      playerTurn(1, TurnType.ACTION, 2, 1),
      playerTurn(2, TurnType.ACTION, 2, 1),
      playerTurn(3, TurnType.ACTION, 2, 1),
      playerTurn(0, TurnType.ACTION, 2, 1),
    ]
    const grid = buildBirdseyeTurnHistoryGrid(history, playerIds)
    const turnRows = grid.filter(rowItem => rowItem.type === 'turns')
    expect(turnRows).toHaveLength(3)
    if (turnRows[1].type !== 'turns' || turnRows[2].type !== 'turns') throw new Error('expected turns')
    expect(turnRows[1].cells.map(cell => cell?.playerId ?? null)).toEqual([null, 1, 2, 3])
    expect(turnRows[1].cells.map(cell => cell?.historyIndex ?? null)).toEqual([null, 7, 8, 9])
    expect(turnRows[2].cells.map(cell => cell?.playerId ?? null)).toEqual([0, null, null, null])
    expect(turnRows[2].cells[0]?.historyIndex).toBe(10)
  })

  function combatTurn(playerId: number, currentRound = 1): GameState {
    return row({
      phase: GamePhase.COMBAT,
      currentRound,
      activePlayerId: playerId,
      currTurn: { playerId, type: TurnType.PASS },
    })
  }

  it('marks empty combat seats as not in combat only for players with no combat visit', () => {
    const history = [
      row({ historyEntryKind: 'round-start', currentRound: 1, firstPlayerMarker: 0 }),
      playerTurn(0),
      playerTurn(1),
      playerTurn(2),
      playerTurn(3),
      row({ historyEntryKind: 'combat', currentRound: 1 }),
      combatTurn(0),
      combatTurn(1),
    ]
    const grid = buildBirdseyeTurnHistoryGrid(history, playerIds)
    const combatRow = grid[grid.length - 1]
    if (combatRow.type !== 'turns') throw new Error('expected turns row')
    expect(combatRow.cells.map(cell => cell?.playerId ?? null)).toEqual([0, 1, null, null])
    expect(combatRow.notInCombatColumns).toEqual([false, false, true, true])
  })

  it('does not mark a wrapped combat participant as not in combat', () => {
    const history = [
      row({ historyEntryKind: 'round-start', currentRound: 1, firstPlayerMarker: 2 }),
      playerTurn(2),
      playerTurn(3),
      playerTurn(0),
      playerTurn(1),
      row({ historyEntryKind: 'combat', currentRound: 1 }),
      combatTurn(2),
      combatTurn(3),
      combatTurn(0),
      combatTurn(1),
    ]
    const grid = buildBirdseyeTurnHistoryGrid(history, playerIds)
    const combatBannerIndex = grid.findIndex(
      rowItem => rowItem.type === 'banner' && rowItem.banner.kind === 'combat'
    )
    const combatRows = grid.slice(combatBannerIndex + 1).filter(rowItem => rowItem.type === 'turns')
    expect(combatRows).toHaveLength(2)
    for (const combatRow of combatRows) {
      if (combatRow.type !== 'turns') throw new Error('expected turns row')
      expect(combatRow.notInCombatColumns).toEqual([false, false, false, false])
    }
  })

  it('puts the wrap-around 4th turn on the next row with the first-player swimlane empty', () => {
    const history = [
      row({ historyEntryKind: 'round-start', currentRound: 2, firstPlayerMarker: 1 }),
      playerTurn(1, TurnType.ACTION, 2, 1),
      playerTurn(2, TurnType.ACTION, 2, 1),
      playerTurn(3, TurnType.ACTION, 2, 1),
      playerTurn(0, TurnType.ACTION, 2, 1),
    ]
    const grid = buildBirdseyeTurnHistoryGrid(history, playerIds)
    const turnRows = grid.filter(rowItem => rowItem.type === 'turns')
    expect(turnRows).toHaveLength(2)
    if (turnRows[0].type !== 'turns' || turnRows[1].type !== 'turns') throw new Error('expected turns')
    expect(turnRows[0].cells.map(cell => cell?.playerId ?? null)).toEqual([null, 1, 2, 3])
    expect(turnRows[1].cells.map(cell => cell?.playerId ?? null)).toEqual([0, null, null, null])
  })

  it('keeps the 5th turn on the wrap row after the 4th player', () => {
    const history = [
      row({ historyEntryKind: 'round-start', currentRound: 2, firstPlayerMarker: 1 }),
      playerTurn(1, TurnType.ACTION, 2, 1),
      playerTurn(2, TurnType.ACTION, 2, 1),
      playerTurn(3, TurnType.ACTION, 2, 1),
      playerTurn(0, TurnType.ACTION, 2, 1),
      playerTurn(1, TurnType.ACTION, 2, 1),
      playerTurn(2, TurnType.ACTION, 2, 1),
    ]
    const grid = buildBirdseyeTurnHistoryGrid(history, playerIds)
    const turnRows = grid.filter(rowItem => rowItem.type === 'turns')
    expect(turnRows).toHaveLength(2)
    if (turnRows[0].type !== 'turns' || turnRows[1].type !== 'turns') throw new Error('expected turns')
    expect(turnRows[0].cells.map(cell => cell?.playerId ?? null)).toEqual([null, 1, 2, 3])
    expect(turnRows[1].cells.map(cell => cell?.playerId ?? null)).toEqual([0, 1, 2, null])
    expect(turnRows[1].cells.map(cell => cell?.historyIndex ?? null)).toEqual([4, 5, 6, null])
  })

  it('places a mid-row first player in their swimlane with empty seats to the left', () => {
    const history = [
      row({ historyEntryKind: 'round-start', currentRound: 6, firstPlayerMarker: 1 }),
      playerTurn(1, TurnType.ACTION, 6, 1),
      playerTurn(2, TurnType.ACTION, 6, 1),
    ]
    const grid = buildBirdseyeTurnHistoryGrid(history, playerIds)
    const turnRows = grid.filter(rowItem => rowItem.type === 'turns')
    expect(turnRows).toHaveLength(1)
    if (turnRows[0].type !== 'turns') throw new Error('expected turns')
    expect(turnRows[0].cells.map(cell => cell?.playerId ?? null)).toEqual([null, 1, 2, null])
  })

  it('does not pack the next round into leftover empty seats of the previous round', () => {
    const history = [
      row({ historyEntryKind: 'round-start', currentRound: 4, firstPlayerMarker: 0 }),
      playerTurn(0, TurnType.ACTION, 4, 0),
      playerTurn(2, TurnType.ACTION, 4, 0),
      playerTurn(3, TurnType.ACTION, 4, 0),
      playerTurn(1, TurnType.ACTION, 5, 1),
    ]
    const grid = buildBirdseyeTurnHistoryGrid(history, playerIds)
    const turnRows = grid.filter(rowItem => rowItem.type === 'turns')
    expect(turnRows).toHaveLength(2)
    if (turnRows[0].type !== 'turns' || turnRows[1].type !== 'turns') throw new Error('expected turns')
    expect(turnRows[0].cells.map(cell => cell?.playerId ?? null)).toEqual([0, null, 2, 3])
    expect(turnRows[1].cells.map(cell => cell?.playerId ?? null)).toEqual([null, 1, null, null])
  })

  it('opens a new row when the same player acts twice in a cycle', () => {
    const history = [playerTurn(0), playerTurn(0)]
    const grid = buildBirdseyeTurnHistoryGrid(history, playerIds)
    expect(grid).toHaveLength(2)
    if (grid[0].type !== 'turns' || grid[1].type !== 'turns') throw new Error('expected turns')
    expect(grid[0].cells[0]?.historyIndex).toBe(0)
    expect(grid[1].cells[0]?.historyIndex).toBe(1)
  })

  it('appends the live in-progress turn in the active player column', () => {
    const history = [
      row({ historyEntryKind: 'round-start', currentRound: 1 }),
      playerTurn(0),
    ]
    const live = playerTurn(1)
    const grid = buildBirdseyeTurnHistoryGrid(history, playerIds, live)
    const turnRows = grid.filter(rowItem => rowItem.type === 'turns')
    expect(turnRows).toHaveLength(1)
    if (turnRows[0].type !== 'turns') throw new Error('expected turns')
    expect(turnRows[0].cells[0]?.isLive).toBe(false)
    expect(turnRows[0].cells[1]?.isLive).toBe(true)
    expect(turnRows[0].cells[1]?.historyIndex).toBe(2)
  })
})

describe('birdseye grid keyboard navigation', () => {
  const playerIds = [0, 1, 2, 3]

  function playerTurn(
    playerId: number,
    type: TurnType = TurnType.ACTION,
    currentRound = 1,
    firstPlayerMarker?: number
  ): GameState {
    return row({
      phase: GamePhase.PLAYER_TURNS,
      currentRound,
      firstPlayerMarker,
      activePlayerId: playerId,
      currTurn: { playerId, type },
    })
  }

  // Round 1: one full row. Round 2 starts at player 1, so the wrap turn
  // (player 0) lands on a second row with empty seats to its right.
  const history = [
    row({ historyEntryKind: 'round-start', currentRound: 1, firstPlayerMarker: 0 }),
    playerTurn(0),
    playerTurn(1),
    playerTurn(2),
    playerTurn(3),
    row({ historyEntryKind: 'round-start', currentRound: 2, firstPlayerMarker: 1 }),
    playerTurn(1, TurnType.ACTION, 2, 1),
    playerTurn(2, TurnType.ACTION, 2, 1),
    playerTurn(3, TurnType.ACTION, 2, 1),
    playerTurn(0, TurnType.ACTION, 2, 1),
  ]
  const grid = buildBirdseyeTurnHistoryGrid(history, playerIds)

  it('locates a turn cell by history index and live flag', () => {
    expect(findBirdseyeGridPosition(grid, 2, false)).toEqual({ rowIndex: 1, colIndex: 1 })
    expect(findBirdseyeGridPosition(grid, 9, false)).toEqual({ rowIndex: 4, colIndex: 0 })
    expect(findBirdseyeGridPosition(grid, 999, false)).toBeNull()
  })

  it('locates a banner row with no column', () => {
    expect(findBirdseyeGridPosition(grid, 0, false)).toEqual({ rowIndex: 0, colIndex: -1 })
    expect(findBirdseyeGridPosition(grid, 5, false)).toEqual({ rowIndex: 2, colIndex: -1 })
  })

  it('moves down within the same swimlane column', () => {
    const position = findBirdseyeGridPosition(grid, 2, false)!
    expect(findBirdseyeVerticalNeighbor(grid, position, 1, position.colIndex)).toEqual({
      historyIndex: 6,
      isLive: false,
    })
  })

  it('moves up within the same swimlane column', () => {
    const position = findBirdseyeGridPosition(grid, 7, false)!
    expect(findBirdseyeVerticalNeighbor(grid, position, -1, position.colIndex)).toEqual({
      historyIndex: 3,
      isLive: false,
    })
  })

  it('skips empty seats and banners when moving vertically', () => {
    // Player 0 only acts in round 1 and on the wrap row; the round-2 banner
    // and the empty seat above the wrap turn are both skipped.
    const position = findBirdseyeGridPosition(grid, 9, false)!
    expect(findBirdseyeVerticalNeighbor(grid, position, -1, position.colIndex)).toEqual({
      historyIndex: 1,
      isLive: false,
    })
  })

  it('returns null when there is no entry in that direction', () => {
    const firstTurn = findBirdseyeGridPosition(grid, 1, false)!
    expect(findBirdseyeVerticalNeighbor(grid, firstTurn, -1, firstTurn.colIndex)).toBeNull()
    const lastTurn = findBirdseyeGridPosition(grid, 9, false)!
    expect(findBirdseyeVerticalNeighbor(grid, lastTurn, 1, lastTurn.colIndex)).toBeNull()
  })

  it('takes the first turn below a banner row', () => {
    const banner = findBirdseyeGridPosition(grid, 5, false)!
    expect(findBirdseyeVerticalNeighbor(grid, banner, 1, null)).toEqual({
      historyIndex: 6,
      isLive: false,
    })
  })
})

describe('groupBirdseyeHistoryRounds', () => {
  const playerIds = [0, 1, 2, 3]

  function playerTurn(playerId: number, type: TurnType = TurnType.ACTION): GameState {
    return row({
      phase: GamePhase.PLAYER_TURNS,
      currentRound: 1,
      activePlayerId: playerId,
      currTurn: { playerId, type },
    })
  }

  it('keeps combat with the preceding round and starts a new group at the next round', () => {
    const history = [
      row({ historyEntryKind: 'round-start', currentRound: 1 }),
      playerTurn(0),
      playerTurn(1),
      row({ historyEntryKind: 'combat', currentRound: 1 }),
      row({ historyEntryKind: 'round-start', currentRound: 2 }),
      playerTurn(2),
    ]
    const groups = groupBirdseyeHistoryRounds(buildBirdseyeTurnHistoryGrid(history, playerIds))
    expect(groups).toHaveLength(2)
    expect(groups[0].round).toBe(1)
    expect(groups[0].rows.map(item => item.type)).toEqual(['banner', 'turns', 'banner'])
    expect(groups[1].round).toBe(2)
    expect(groups[1].rows.map(item => item.type)).toEqual(['banner', 'turns'])
  })

  it('keeps setup as its own group before round 1', () => {
    const history = [
      row({ historyEntryKind: 'setup', currentRound: 1, sandboxSetup: true }),
      row({ historyEntryKind: 'round-start', currentRound: 1, phase: GamePhase.PLAYER_TURNS }),
      playerTurn(0),
    ]
    const groups = groupBirdseyeHistoryRounds(buildBirdseyeTurnHistoryGrid(history, playerIds))
    expect(groups[0].rows[0]).toMatchObject({ type: 'banner', banner: { kind: 'setup' } })
    expect(groups[1].rows[0]).toMatchObject({
      type: 'banner',
      banner: { kind: 'round-start', label: 'Round 1' },
    })
  })
})
