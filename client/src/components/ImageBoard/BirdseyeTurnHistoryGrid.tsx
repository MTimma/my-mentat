import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { TurnType, type GameState, type Player } from '../../types/GameTypes'
import { useGame } from '../GameContext/GameContext'
import { useTimeTravel } from '../TimeTravel'
import TurnHistoryNav from '../TurnHistoryNav/TurnHistoryNav'
import { TurnHistoryUndoButton, useTurnHistoryUndo } from '../TurnHistoryUndoButton'
import {
  TurnHistoryRowEditButton,
  TurnHistoryCancelEditButton,
  useTurnHistoryEdit,
} from '../TurnHistoryEditButton'
import { TurnHistoryDebugButton } from '../TurnHistoryDebugButton'
import { EndgameAnalyticsButton } from '../EndgameOverlay/EndgameAnalyticsButton'
import AgentIcon from '../AgentIcon/AgentIcon'
import {
  birdseyeRoundGroupContainsIndex,
  buildBirdseyeTurnHistoryGrid,
  findBirdseyeGridPosition,
  findBirdseyeVerticalNeighbor,
  getBirdseyeHistoryCellParts,
  getHistoryRowLabel,
  getTurnActionAgentIcon,
  groupBirdseyeHistoryRounds,
  isGamePastSetup,
  type BirdseyeHistoryCell,
} from '../../utils/turnHistoryDisplay'
import { BirdseyeLaneScrollbar, useScrollOverflowFades } from './CombatSeatTurnChrome'
import { getAgentIconImage } from '../../utils/agentIconDisplay'

function turnAtIndex(
  history: GameState[],
  liveState: GameState,
  historyIndex: number,
  isLive: boolean,
  previewHistory: GameState[]
): GameState | undefined {
  if (isLive) return liveState
  if (historyIndex > history.length) {
    return previewHistory[historyIndex - history.length - 1]
  }
  return history[historyIndex]
}

function cellAriaLabel(parts: { played?: string; action: string }, player: Player | undefined): string {
  const who = player?.leader.name ?? 'Player'
  if (parts.played) return `${who}: ${parts.played} to ${parts.action}`
  return `${who}: ${parts.action}`
}

const ExpandHistoryIcon = () => (
  <svg className="turn-history-action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      d="M7 7l5 5 5-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7 13l5 5 5-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

const CollapseHistoryIcon = () => (
  <svg className="turn-history-action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      d="M7 17l5-5 5 5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7 11l5-5 5 5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export function BirdseyeTurnHistoryGrid({
  playerIds,
  players,
  onOpenEndgameAnalytics,
  expanded = false,
  onToggleExpanded,
}: {
  playerIds: number[]
  players: Player[]
  /** Open the endgame analytics panel (covers the right side). */
  onOpenEndgameAnalytics?: () => void
  /** When true, the log fills the whole play stage over the gains/leader lanes. */
  expanded?: boolean
  /** Toggle the full-height log (button only; the resize handle never expands it). */
  onToggleExpanded?: () => void
}) {
  const { gameState } = useGame()
  const { viewingTurnIndex, isViewingHistory, goToTurn, returnToCurrent, hideLiveTurn } = useTimeTravel()
  const undo = useTurnHistoryUndo()
  const redo = useTurnHistoryEdit()
  const activeCellRef = useRef<HTMLButtonElement | null>(null)
  const playerById = useMemo(() => new Map(players.map(player => [player.id, player])), [players])

  const history = gameState.history
  const previewHistory = useMemo(
    () => gameState.redoPreviewHistory ?? [],
    [gameState.redoPreviewHistory]
  )
  const rows = useMemo(
    () =>
      buildBirdseyeTurnHistoryGrid(
        history,
        playerIds,
        hideLiveTurn ? undefined : gameState,
        previewHistory
      ),
    [history, playerIds, gameState, hideLiveTurn, previewHistory]
  )
  const roundGroups = useMemo(() => groupBirdseyeHistoryRounds(rows), [rows])
  const activeRoundRef = useRef<HTMLDivElement | null>(null)
  const { scrollRef, scrollable, thumb } = useScrollOverflowFades(
    roundGroups.length > 0,
    `${roundGroups.length}:${roundGroups.reduce((n, group) => n + group.rows.length, 0)}`
  )

  const viewingKey = isViewingHistory ? `h-${viewingTurnIndex}` : 'live'
  const viewingHistoryIndex = isViewingHistory ? viewingTurnIndex : history.length
  const activeRoundKey =
    roundGroups.find(group =>
      birdseyeRoundGroupContainsIndex(group, viewingHistoryIndex ?? history.length, !isViewingHistory)
    )?.key ?? roundGroups[roundGroups.length - 1]?.key

  const historyRowCount = roundGroups.reduce((n, group) => n + group.rows.length, 0)

  useLayoutEffect(() => {
    const scrollEl = scrollRef.current
    const roundEl = activeRoundRef.current
    if (!scrollEl || !roundEl) return

    const pad = 4
    const stickyBanner = roundEl.querySelector<HTMLElement>(
      '.birdseye-turn-history__banner--round-start, .birdseye-turn-history__banner--setup, .birdseye-turn-history__banner--endgame'
    )
    const topPad = Math.max(pad, stickyBanner?.getBoundingClientRect().height ?? 0)

    // Only scroll when the active cell is clipped. If it is already fully
    // visible, leave the scroll position alone so clicking a lower cell does
    // not yank the log upward. Never snap to the round start — that hides
    // later combat intrigue / pass rows.
    const cellEl = activeCellRef.current
    if (!cellEl) return
    const scrollRect = scrollEl.getBoundingClientRect()
    const cellRect = cellEl.getBoundingClientRect()
    if (cellRect.bottom > scrollRect.bottom - pad) {
      scrollEl.scrollTop += cellRect.bottom - scrollRect.bottom + pad
    } else if (cellRect.top < scrollRect.top + topPad) {
      scrollEl.scrollTop += cellRect.top - scrollRect.top - topPad
    }
  }, [viewingKey, activeRoundKey, roundGroups.length, historyRowCount])

  const handleCellClick = (cell: BirdseyeHistoryCell) => {
    if (gameState.sandboxSetup) return
    if (cell.isLive) {
      if (hideLiveTurn) return
      returnToCurrent()
      return
    }
    goToTurn(cell.historyIndex)
  }

  const handleBannerClick = (historyIndex: number, isLive: boolean) => {
    if (gameState.sandboxSetup) return
    if (isLive || historyIndex >= history.length) {
      if (historyIndex > history.length) {
        goToTurn(historyIndex)
        return
      }
      if (hideLiveTurn) return
      returnToCurrent()
      return
    }
    if (isViewingHistory && viewingTurnIndex === historyIndex) {
      if (!hideLiveTurn) returnToCurrent()
      return
    }
    goToTurn(historyIndex)
  }

  const inSandboxSetup = Boolean(gameState.sandboxSetup)
  const turnLabelIndex =
    isViewingHistory && viewingTurnIndex != null ? viewingTurnIndex : history.length
  const turnLabel = getHistoryRowLabel(history, turnLabelIndex, gameState)
  const effectiveViewIndex = viewingTurnIndex ?? history.length
  const lastVisibleIndex = hideLiveTurn ? Math.max(-1, history.length - 1) : history.length
  const canGoToPreviousTurn = !inSandboxSetup && effectiveViewIndex > 0
  const canGoToNextTurn =
    !inSandboxSetup && viewingTurnIndex !== null && effectiveViewIndex < lastVisibleIndex

  const goToPreviousTurn = useCallback(() => {
    if (!canGoToPreviousTurn) return
    goToTurn(Math.max(0, effectiveViewIndex - 1))
  }, [canGoToPreviousTurn, effectiveViewIndex, goToTurn])

  const goToNextTurn = useCallback(() => {
    if (!canGoToNextTurn) return
    if (effectiveViewIndex < lastVisibleIndex) {
      goToTurn(effectiveViewIndex + 1)
    } else {
      returnToCurrent()
    }
  }, [canGoToNextTurn, effectiveViewIndex, lastVisibleIndex, goToTurn, returnToCurrent])

  const goToVerticalNeighbor = useCallback(
    (direction: -1 | 1) => {
      if (inSandboxSetup) return
      const position = findBirdseyeGridPosition(rows, effectiveViewIndex, !isViewingHistory)
      if (!position) return
      const column = position.colIndex >= 0 ? position.colIndex : null
      const neighbor = findBirdseyeVerticalNeighbor(rows, position, direction, column)
      if (!neighbor) return
      goToTurn(neighbor.historyIndex)
    },
    [inSandboxSetup, rows, effectiveViewIndex, isViewingHistory, goToTurn]
  )

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        goToVerticalNeighbor(-1)
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        goToVerticalNeighbor(1)
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        goToPreviousTurn()
        return
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        goToNextTurn()
        return
      }
      if (e.key === 'Escape' && isViewingHistory) {
        returnToCurrent()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [goToVerticalNeighbor, goToPreviousTurn, goToNextTurn, isViewingHistory, returnToCurrent])

  return (
    <div
      className={['birdseye-turn-history', scrollable ? 'birdseye-turn-history--scrollable' : '']
        .filter(Boolean)
        .join(' ')}
      role="grid"
      aria-label="Turn history"
      aria-colcount={playerIds.length}
      style={{ ['--birdseye-history-cols' as string]: String(playerIds.length) }}
    >
      <div className="birdseye-turn-history__header">
        <TurnHistoryNav
          className="birdseye-turn-history__nav"
          viewingTurnIndex={viewingTurnIndex}
          historyLength={history.length}
          inSandboxSetup={Boolean(gameState.sandboxSetup)}
          isViewingHistory={isViewingHistory}
          onTurnChange={goToTurn}
          onReturnToCurrent={returnToCurrent}
          hideLiveTurn={hideLiveTurn}
          currentLabel={inSandboxSetup ? undefined : turnLabel}
        />
        <div className="birdseye-turn-history__header-actions">
          {onToggleExpanded ? (
            <button
              type="button"
              className={[
                'turn-history-icon-btn',
                'turn-history-icon-btn--details',
                'birdseye-turn-history__expand',
                expanded ? 'birdseye-turn-history__expand--active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={onToggleExpanded}
              title={expanded ? 'Collapse turn history' : 'Expand turn history'}
              aria-label={expanded ? 'Collapse turn history' : 'Expand turn history'}
              aria-pressed={expanded}
            >
              {expanded ? <CollapseHistoryIcon /> : <ExpandHistoryIcon />}
            </button>
          ) : null}
          {onOpenEndgameAnalytics && isGamePastSetup(gameState) ? (
            <EndgameAnalyticsButton variant="axes"
              className="birdseye-turn-history__analytics"
              onClick={onOpenEndgameAnalytics}
            />
          ) : null}
          {undo ? (
            <TurnHistoryUndoButton
              className="birdseye-turn-history__undo"
              onUndo={undo.onUndo}
              canUndo={undo.canUndo}
              undoTitle={undo.undoTitle}
              undoAriaLabel={undo.undoAriaLabel}
            />
          ) : null}

          <TurnHistoryDebugButton
            className="birdseye-turn-history__debug"
            onLoadSave={undo?.onLoadSave}
          />
        </div>
      </div>
      <div className="birdseye-turn-history__scroll-host">
        <div className="birdseye-turn-history__scroll birdseye-lane-scroll" ref={scrollRef}>
        {roundGroups.map(group => {
          const isActiveRound = group.key === activeRoundKey
          return (
            <div
              key={group.key}
              className={[
                'birdseye-turn-history__round',
                isActiveRound ? 'birdseye-turn-history__round--current' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              ref={isActiveRound ? activeRoundRef : undefined}
            >
              {group.rows.map((row, rowIndex) => {
                if (row.type === 'banner') {
                  const { banner } = row
                  const isViewing =
                    banner.isLive
                      ? !isViewingHistory
                      : viewingTurnIndex === banner.historyIndex
                  return (
                    <React.Fragment
                      key={`banner-${banner.historyIndex}-${banner.kind}-${rowIndex}`}
                    >
                      <button
                        type="button"
                        className={[
                          'birdseye-turn-history__banner',
                          `birdseye-turn-history__banner--${banner.kind}`,
                          isViewing ? 'birdseye-turn-history__banner--viewing' : '',
                          banner.isPreview ? 'birdseye-turn-history__banner--preview' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        onClick={() => handleBannerClick(banner.historyIndex, banner.isLive)}
                        ref={isViewing ? activeCellRef : undefined}
                      >
                        {banner.label}
                      </button>
                    </React.Fragment>
                  )
                }

                return (
                  <div
                    key={`turns-${group.key}-${rowIndex}`}
                    className="birdseye-turn-history__row"
                    role="row"
                  >
                    {row.cells.map((cell, colIndex) => {
                      if (!cell) {
                        const emptyPlayer = playerById.get(playerIds[colIndex])
                        const notInCombat = row.notInCombatColumns?.[colIndex] ?? false
                        return (
                          <div
                            key={`empty-${group.key}-${rowIndex}-${colIndex}`}
                            className={[
                              'birdseye-turn-history__cell',
                              'birdseye-turn-history__cell--empty',
                              notInCombat ? 'birdseye-turn-history__cell--not-in-combat' : '',
                              emptyPlayer ? `birdseye-turn-history__cell--${emptyPlayer.color}` : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            role="gridcell"
                          >
                            {notInCombat ? (
                              <span className="birdseye-turn-history__not-in-combat">
                                not in combat
                              </span>
                            ) : null}
                          </div>
                        )
                      }
                      const turn = turnAtIndex(
                        history,
                        gameState,
                        cell.historyIndex,
                        cell.isLive,
                        previewHistory
                      )
                      const parts = turn
                        ? getBirdseyeHistoryCellParts(turn)
                        : { action: cell.isLive ? 'Current' : '—' }
                      // The live cell is the turn currently being edited.
                      const isEditingCell = cell.isLive && Boolean(redo?.editing)
                      const displayParts = isEditingCell ? { action: 'edit' } : parts
                      const player = playerById.get(cell.playerId)
                      const agentIcon =
                        !isEditingCell && turn && player && getTurnActionAgentIcon(turn) ? (
                          <AgentIcon
                            playerId={player.id}
                            color={player.color}
                            className="birdseye-turn-history__agent-icon"
                          />
                        ) : null
                      const isViewing = cell.isLive
                        ? !isViewingHistory
                        : viewingTurnIndex === cell.historyIndex
                      const isReveal = turn?.currTurn?.type === TurnType.REVEAL
                      return (
                        <div
                          key={`cell-${cell.historyIndex}`}
                          className="birdseye-turn-history__cell-wrap"
                          role="gridcell"
                        >
                          {redo && redo.canEditTurn(cell.historyIndex) ? (
                            <TurnHistoryRowEditButton
                              className="birdseye-turn-history__cell-edit"
                              onEdit={() => redo.onEditTurn(cell.historyIndex)}
                            />
                          ) : null}
                          {isEditingCell && redo ? (
                            <TurnHistoryCancelEditButton
                              className="birdseye-turn-history__cell-cancel-edit"
                              onCancel={redo.onCancelEdit}
                            />
                          ) : null}
                          <button
                            type="button"
                            className={[
                              'birdseye-turn-history__cell',
                              player ? `birdseye-turn-history__cell--${player.color}` : '',
                              isViewing ? 'birdseye-turn-history__cell--viewing' : '',
                              cell.isLive ? 'birdseye-turn-history__cell--live' : '',
                              cell.isPreview ? 'birdseye-turn-history__cell--preview' : '',
                              isReveal ? 'birdseye-turn-history__cell--reveal' : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            onClick={() => handleCellClick(cell)}
                            aria-current={isViewing ? 'step' : undefined}
                            aria-label={cellAriaLabel(displayParts, player)}
                            ref={isViewing ? activeCellRef : undefined}
                          >
                            {displayParts.played ? (
                              <span className="birdseye-turn-history__played">
                                {agentIcon}
                                {displayParts.played}
                              </span>
                            ) : null}
                            <span className="birdseye-turn-history__action">
                              {!isEditingCell && turn
                                ? (() => {
                                    const iconSrc = getAgentIconImage(getTurnActionAgentIcon(turn))
                                    return iconSrc ? (
                                      <img
                                        src={iconSrc}
                                        alt=""
                                        className="birdseye-turn-history__action-icon"
                                        aria-hidden="true"
                                        draggable={false}
                                      />
                                    ) : null
                                  })()
                                : null}
                              {displayParts.action}
                            </span>
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
        <BirdseyeLaneScrollbar visible={scrollable} thumb={thumb} />
      </div>
    </div>
  )
}

export default BirdseyeTurnHistoryGrid
