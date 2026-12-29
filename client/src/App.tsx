import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import './App.css'
import './styles/modal.css'
import './styles/playBoardModal.css'
import { PlayBoardModalProvider } from './context/PlayBoardModalContext'
import { AltImagePreviewProvider } from './components/AltImagePreview/AltImagePreview'
import ImageBoard from './components/ImageBoard/ImageBoard'
import ImperiumRow from './components/ImperiumRow/ImperiumRow'
import TurnHistory from './components/TurnHistory'
import TurnHistoryNav from './components/TurnHistoryNav/TurnHistoryNav'
import { GameProvider, useGame } from './components/GameContext/GameContext'
import { useTimeTravel } from './components/TimeTravel'
import LocalGameAutosave from './components/LocalGameAutosave/LocalGameAutosave'
import SandboxSessionBar from './components/SandboxSessionBar/SandboxSessionBar'
import PwaPrompt from './components/PwaPrompt/PwaPrompt'
import WelcomeModal from './components/WelcomeModal/WelcomeModal'
import { FactionType, GamePhase, Player, GameState, Card, AgentIcon, CustomEffect, ChoiceType, FixedOptionsChoice, GainSource, PendingChoice, PendingReward, TurnType } from './types/GameTypes'
import { mergeDispatchEnvoyIcons } from './utils/dispatchEnvoy'
import { isSoleTrashThisCardReward } from './utils/pendingRewardAutoApply'
import { isKwisatzHaderachCard, canPlaceAgentOnBoard, isKwisatzSourceChoicePending, isKwisatzRecallMode, isAgentPlacementPending } from './utils/kwisatzHaderach'
import {
  agentRecallOptionIndex,
  agentRecallSpaceIds,
  findAgentRecallBoardChoice,
} from './utils/agentRecallBoardChoice'
import TurnControls, { type TurnControlsHandle } from './components/TurnControls/TurnControls'
import type { BirdseyeSeatActions } from './components/ImageBoard/CombatSeatTurnChrome'
import {
  readDesktopPlayAreaLayout,
  type DesktopPlayAreaLayout,
} from './components/ImageBoard/CombatAreaCluster'
import PlayFooterToolbar from './components/PlayFooterToolbar/PlayFooterToolbar'
import type { DesertAmbushRetreatActions } from './components/ImageBoard/CombatRankStrip'
import {
  getDesertAmbushRetreatRemaining,
  getEffectRetreatRemaining,
} from './utils/turnGainsDisplay'
import {
  buildBirdseyeGainsByPlayer,
  birdseyeTechCount,
  birdseyeTroopDeployCounts,
} from './utils/birdseyeTurnChrome'
import { getRemainingDeploySlots } from './utils/dreadnoughtLifecycle'
import { getRemainingTroopDeploySlots } from './utils/troops'
import EndgameAnalyticsModal from './components/EndgameOverlay/EndgameAnalyticsModal'
import type { EndgameAnalyticsSection } from './utils/endgameAnalytics'
import CardSearch from './components/CardSearch/CardSearch'
import { mergeEndgameHistoryRow } from './utils/endgameHistoryDisplay'
import { isEndgameHistoryEntry } from './utils/turnGainsDisplay'
import { getConflictRewardsHistoryLabel } from './utils/turnHistoryDisplay'
import { COMBAT_STRENGTH_ORIGIN } from './data/boardMarkerAnchors'
import { getConflictPool, isConflictInDiscard } from './data/conflicts'
import ConflictSelect from './components/ConflictSelect/ConflictSelect'
import ImperiumRowSelect from './components/ImperiumRowSelect/ImperiumRowSelect'
import ImmortalityRow from './expansions/immortality/components/ImmortalityRow'
import { computeGraftAgentIcons, resolveGraftCards } from './expansions/immortality/graft'
import TechAcquireModal from './components/TechAcquireModal/TechAcquireModal'
import TechTileSelect from './components/TechTileSelect/TechTileSelect'
import { TECH_TILES, getTechTile, type TechTileId } from './data/techTiles'
import { effectiveTechCost, playerCanAcquireToTop } from './utils/techTiles'
import {
  isSandboxIxBoardReady,
  playerTechTileIds,
  sandboxBlockedTechIdsForPlayer,
  sandboxStackTopsFromIxBoard,
  sandboxTechSetupSummary,
} from './utils/sandboxTechTiles'
import { findTechAcquireSourceOption, getTechAcquireSourceOptions } from './components/GameContext/riseOfIx/techAcquireOffer'
import SandboxPlayerEditor from './components/SandboxPlayerEditor/SandboxPlayerEditor'
import SandboxSetupControls from './components/SandboxSetupControls/SandboxSetupControls'
import PlayerOverviewModal from './components/PlayerOverviewModal/PlayerOverviewModal'
import MasterstrokeFactionModal from './components/MasterstrokeFactionModal/MasterstrokeFactionModal'
import UndoConfirmDialog from './components/TimeTravel/UndoConfirmDialog'
import EditConflictModal from './components/EditConflictModal/EditConflictModal'
import { TurnHistoryUndoProvider } from './components/TurnHistoryUndoButton'
import { TurnHistoryEditProvider } from './components/TurnHistoryEditButton'
import { areAllLeadersAssigned, isUnassignedLeader } from './data/leaders'
import { getEndTurnButtonState } from './utils/endTurnState'
import {
  type LoadSaveFn,
} from './api/gamesApi'
import { createSandboxGameInput } from './save/createSandboxGame'
import {
  deleteLocalGame,
  getActiveLocalGameId,
  getLocalGame,
  persistLocalDraft,
  setActiveLocalGameId,
} from './save/localGamesStore'
import type { SaveDoc } from './save/types'
import { GAME_PACK_STORAGE_KEY } from './gamePacks/constants'
import { resolveStoredGamePackId } from './gamePacks/inferGamePack'
import {
  conflictChoiceAsFixedOptions,
  findConflictInfluenceBoardChoice,
  getInfluenceBoardChoiceMeta,
  getInfluenceBoardPrompt,
  isInfluenceBoardChoice,
} from './utils/influenceBoardChoice'
import { isBlockedSequentialConflictChoice } from './utils/conflictDistinctFactions'
import {
  COMPACT_PLAY_OVERLAY_MQ,
  DESKTOP_PLAY_LAYOUT_MQ,
  DOCKED_HISTORY_LAYOUT_MQ,
} from './constants/playLayout'
import { getPlayViewportSize, isFillScreenDisplay } from './pwa/displayMode'
import {
  countPlayerTurns,
  formatTurnRoundHeader,
  getCombatHistoryLabel,
  getCombatIntrigueCardsLabel,
  getDisplayRound,
  getHistoryRowLabel,
  getLivePlayerTurnNumber,
  getPlayerTurnNumber,
  isCombatIntrigueHistoryEntry,
  isGamePastSetup,
  isPlayerTurnHistoryEntry,
} from './utils/turnHistoryDisplay'
import {
  dreadnoughtDeployRoom,
  seedDeployEdit,
  troopDeployRoom,
  type DeployEditSession,
} from './utils/deployEdit'
import {
  getPlayBoardInfoTipsEnabled,
  setPlayBoardInfoTipsEnabled,
} from './utils/playBoardInfoTips'

function conflictRewardChoicesForActiveSeat(state: GameState): PendingChoice[] {
  if (state.phase !== GamePhase.COMBAT_REWARDS) return []
  const pending = state.pendingConflictRewardChoices ?? []
  return pending
    .filter(choice => choice.playerId === state.activePlayerId)
    .filter(choice => !isBlockedSequentialConflictChoice(choice, pending))
    .map(conflictChoiceAsFixedOptions)
}

function conflictRewardsPendingForActiveSeat(state: GameState): PendingReward[] {
  if (state.phase !== GamePhase.COMBAT_REWARDS) return state.pendingRewards
  return state.pendingRewards.filter(
    reward =>
      reward.playerId === state.activePlayerId ||
      (reward.playerId == null && state.activePlayerId != null)
  )
}

function hasMandatoryConflictRewardUi(state: GameState, playerId: number): boolean {
  const mandatoryChoice = (state.pendingConflictRewardChoices ?? []).some(
    choice => choice.playerId === playerId && !choice.optional
  )
  const mandatoryReward = state.pendingRewards.some(
    reward =>
      !reward.disabled &&
      !reward.isTrash &&
      (reward.playerId === playerId || (reward.playerId == null && state.activePlayerId === playerId))
  )
  return mandatoryChoice || mandatoryReward
}

interface GameContentProps {
  autoApplyMandatoryRewards: boolean
  showBoardInfoTips: boolean
  gamePackId: string
  onRestartSandbox: (gamePackId: string) => void
  onStartNewSandbox: () => void
  onLoadSave?: LoadSaveFn
  /** First IndexedDB write after sandbox setup is committed (Begin). */
  onSandboxBegun?: (doc: SaveDoc) => void
  /** False while viewing another player's game — undo / Play / Reveal stay off. */
  canEdit?: boolean
}

const GameContent = ({
  autoApplyMandatoryRewards,
  showBoardInfoTips,
  gamePackId,
  onRestartSandbox,
  onStartNewSandbox,
  onLoadSave,
  onSandboxBegun,
  canEdit = true,
}: GameContentProps) => {
  const {
    gameState,
    dispatch,
    getRecordedEventCount,
    exportSaveDoc,
    gameTitle,
  } = useGame()

  const {
    isViewingHistory,
    displayState,
    viewingTurnIndex,
    goToTurn,
    returnToCurrent,
    hideLiveTurn,
  } = useTimeTravel()

  const [undoTargetIndex, setUndoTargetIndex] = useState<number | null>(null)
  const [undoSourceRowIndex, setUndoSourceRowIndex] = useState<number | null>(null)
  const [undoToSetup, setUndoToSetup] = useState(false)
  const [redoConfirmIndex, setRedoConfirmIndex] = useState<number | null>(null)
  const [deployEdit, setDeployEdit] = useState<DeployEditSession | null>(null)
  /** Endgame analytics panel (covers the right side). */
  const [isEndgameAnalyticsOpen, setIsEndgameAnalyticsOpen] = useState(false)
  /** Analytics section — Board Visits also renders a heatmap on the live board. */
  const [analyticsSection, setAnalyticsSection] = useState<EndgameAnalyticsSection>('resources')
  /** Endgame: player whose intrigue reveal picker is open. */
  const [endgamePickerPlayerId, setEndgamePickerPlayerId] = useState<number | null>(null)

  const [isTurnHistoryOpen, setIsTurnHistoryOpen] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia(DOCKED_HISTORY_LAYOUT_MQ).matches
  )
  const [isPlayChromeHeld, setIsPlayChromeHeld] = useState(false)
  const playChromeHeldRef = useRef(false)
  const [isPlayAreaDrawerOpen, setIsPlayAreaDrawerOpen] = useState(() => {
    if (typeof window === 'undefined') return true
    // Phone, tablet, and desktop overlays start closed so leaders stay visible.
    return false
  })
  const isPlayAreaDrawerOpenRef = useRef(false)
  const turnControlsRef = useRef<TurnControlsHandle>(null)
  const [isMobilePlayView, setIsMobilePlayView] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 600px)').matches
  )
  const [isDockedHistoryLayout, setIsDockedHistoryLayout] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia(DOCKED_HISTORY_LAYOUT_MQ).matches
  )
  const [isDesktopPlayView, setIsDesktopPlayView] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia(DESKTOP_PLAY_LAYOUT_MQ).matches
  )

  /** Analytics chart point → close the panel and jump to that turn in history. */
  const handleAnalyticsSelectTurn = useCallback(
    (turnIndex: number) => {
      setIsEndgameAnalyticsOpen(false)
      if (!isDockedHistoryLayout) {
        setIsTurnHistoryOpen(true)
      }
      goToTurn(turnIndex)
    },
    [goToTurn, isDockedHistoryLayout]
  )
  const [desktopPlayAreaLayout, setDesktopPlayAreaLayout] = useState<DesktopPlayAreaLayout>(
    readDesktopPlayAreaLayout
  )
  const [isPlayerOverviewOpen, setIsPlayerOverviewOpen] = useState(false)
  const [voiceSelectionRewardId, setVoiceSelectionRewardId] = useState<string | null>(null)
  const [humanityDiscardOpponentId, setHumanityDiscardOpponentId] = useState<number | null>(null)
  const [masterstrokeSelectionRewardId, setMasterstrokeSelectionRewardId] = useState<string | null>(null)
  const [memnonHighCouncilRewardId, setMemnonHighCouncilRewardId] = useState<string | null>(null)
  const [sandboxImperiumOpen, setSandboxImperiumOpen] = useState(false)
  const [sandboxTleilaxuOpen, setSandboxTleilaxuOpen] = useState(false)
  const [sandboxTechOpen, setSandboxTechOpen] = useState(false)
  const [sandboxConflictOpen, setSandboxConflictOpen] = useState(false)
  const [sandboxConflictDiscardOpen, setSandboxConflictDiscardOpen] = useState(false)
  const [conflictDiscardViewOpen, setConflictDiscardViewOpen] = useState(false)
  const [sandboxEditPlayerId, setSandboxEditPlayerId] = useState<number | null>(null)
  const [techAcquireStackIndex, setTechAcquireStackIndex] = useState<number | null>(null)
  const [techAcquireSourceId, setTechAcquireSourceId] = useState<string | null>(null)

  useEffect(() => {
    setVoiceSelectionRewardId(null)
    setMasterstrokeSelectionRewardId(null)
    setMemnonHighCouncilRewardId(null)
  }, [gameState.activePlayerId])

  // Close the endgame intrigue picker when the game leaves the endgame.
  useEffect(() => {
    if (gameState.phase !== GamePhase.END_GAME) {
      setEndgamePickerPlayerId(null)
    }
  }, [gameState.phase])

  // Close the analytics panel when the game returns to setup.
  const gamePastSetup = isGamePastSetup(gameState)
  useEffect(() => {
    if (!gamePastSetup) {
      setIsEndgameAnalyticsOpen(false)
    }
  }, [gamePastSetup])

  useEffect(() => {
    const phoneMq = window.matchMedia('(max-width: 600px)')
    const compactMq = window.matchMedia(COMPACT_PLAY_OVERLAY_MQ)
    let wasCompact = compactMq.matches
    const apply = () => {
      const mobile = phoneMq.matches
      const compact = compactMq.matches
      setIsMobilePlayView(mobile)
      if (!mobile) {
        playChromeHeldRef.current = false
        setIsPlayChromeHeld(false)
      }
      if (compact && !wasCompact) {
        // Entering phone/tablet overlay: keep closed so the leader band stays visible.
        isPlayAreaDrawerOpenRef.current = false
        setIsPlayAreaDrawerOpen(false)
      }
      wasCompact = compact
    }
    apply()
    phoneMq.addEventListener('change', apply)
    compactMq.addEventListener('change', apply)
    return () => {
      phoneMq.removeEventListener('change', apply)
      compactMq.removeEventListener('change', apply)
    }
  }, [])

  const setPlayAreaDrawerOpen = useCallback((open: boolean) => {
    if (isPlayAreaDrawerOpenRef.current === open) return
    isPlayAreaDrawerOpenRef.current = open
    setIsPlayAreaDrawerOpen(open)
  }, [])

  useEffect(() => {
    const dockedMq = window.matchMedia(DOCKED_HISTORY_LAYOUT_MQ)
    const desktopMq = window.matchMedia(DESKTOP_PLAY_LAYOUT_MQ)
    let wasDesktop = desktopMq.matches
    const apply = () => {
      const docked = dockedMq.matches
      const desktop = desktopMq.matches
      setIsDockedHistoryLayout(docked)
      setIsDesktopPlayView(desktop)
      if (docked) {
        setIsTurnHistoryOpen(true)
      }
      if (desktop && !wasDesktop) {
        // Entering desktop: overlay drawer starts closed so the board reclaims height.
        isPlayAreaDrawerOpenRef.current = false
        setIsPlayAreaDrawerOpen(false)
      } else if (!desktop && wasDesktop) {
        // Leaving desktop: phone/tablet overlay stays closed.
        isPlayAreaDrawerOpenRef.current = false
        setIsPlayAreaDrawerOpen(false)
      }
      wasDesktop = desktop
    }
    apply()
    dockedMq.addEventListener('change', apply)
    desktopMq.addEventListener('change', apply)
    return () => {
      dockedMq.removeEventListener('change', apply)
      desktopMq.removeEventListener('change', apply)
    }
  }, [])

  const setPlayChromeHeld = useCallback((held: boolean) => {
    if (playChromeHeldRef.current === held) return
    playChromeHeldRef.current = held
    setIsPlayChromeHeld(held)
  }, [])

  // Clear voice and masterstroke selection when returning from history
  useEffect(() => {
    if (!isViewingHistory) return
    setVoiceSelectionRewardId(null)
    setMasterstrokeSelectionRewardId(null)
    setMemnonHighCouncilRewardId(null)
  }, [isViewingHistory])

  // Masterstroke modal is UI-only state; retreat can remove the pending reward from game state — close the modal when that happens
  useEffect(() => {
    if (!masterstrokeSelectionRewardId) return
    const stillPending = gameState.pendingRewards.some(
      (r) => r.id === masterstrokeSelectionRewardId
    )
    if (!stillPending) setMasterstrokeSelectionRewardId(null)
  }, [gameState.pendingRewards, masterstrokeSelectionRewardId])

  // Keep actions on live state, but let the footer inspect history snapshots read-only.
  const activePlayer = gameState.players.find(p => p.id === gameState.activePlayerId) || null
  const turnControlsState = isViewingHistory ? displayState : gameState
  const turnControlsActivePlayer =
    turnControlsState.players.find(p => {
      const turnPlayerId = turnControlsState.currTurn?.playerId
      return p.id === (turnPlayerId ?? turnControlsState.activePlayerId)
    }) || null
  const historyHighlightSpaceId =
    isViewingHistory &&
    displayState.currTurn?.type === TurnType.ACTION &&
    displayState.currTurn.agentSpaceId != null
      ? displayState.currTurn.agentSpaceId
      : null

  const undoSourceRow = viewingTurnIndex ?? gameState.history.length
  const viewOnlyTitle = "Viewing another player's game"
  const canUndo =
    canEdit &&
    !gameState.sandboxSetup &&
    (undoSourceRow === 0
      ? Boolean(gameState.setupBaseline)
      : undoSourceRow > 0)

  const handleNavUndoClick = () => {
    setUndoSourceRowIndex(undoSourceRow)
    if (undoSourceRow === 0) {
      setUndoToSetup(true)
      setUndoTargetIndex(null)
      return
    }
    setUndoToSetup(false)
    setUndoTargetIndex(undoSourceRow - 1)
  }

  const clearUndoState = () => {
    setUndoTargetIndex(null)
    setUndoSourceRowIndex(null)
    setUndoToSetup(false)
  }

  const handleUndoConfirm = () => {
    if (undoToSetup) {
      dispatch({ type: 'UNDO_TO_SETUP' })
    } else if (undoTargetIndex !== null) {
      dispatch({ type: 'UNDO_TO_TURN', turnIndex: undoTargetIndex })
    }
    clearUndoState()
    returnToCurrent()
  }

  const getUndoTargetState = (): GameState | null => {
    if (undoToSetup) {
      return gameState.setupBaseline ?? null
    }
    if (undoTargetIndex === null) return null
    if (undoTargetIndex >= 0 && undoTargetIndex < gameState.history.length) {
      return gameState.history[undoTargetIndex]
    }
    return null
  }

  const undoFromLabel =
    undoSourceRow === 0
      ? 'setup'
      : getHistoryRowLabel(gameState.history, undoSourceRow).toLowerCase()
  const isSandboxGame = Boolean(gameState.setupBaseline?.sandboxSetup)
  const sandboxHasProgress =
    getRecordedEventCount() > 0 ||
    gameState.imperiumRow.length > 0 ||
    gameState.currentConflict.id > 0 ||
    gameState.players.some(p => !isUnassignedLeader(p.leader))
  const undoTitle = !canEdit
    ? viewOnlyTitle
    : undoSourceRow === 0
      ? isSandboxGame
        ? 'Edit setup (keep current configuration)'
        : 'Undo setup (re-select imperium row and conflict)'
      : `Clear ${getHistoryRowLabel(gameState.history, undoSourceRow)} and all the following turns`
  const undoAriaLabel = !canEdit
    ? viewOnlyTitle
    : undoSourceRow === 0
      ? isSandboxGame
        ? 'Edit setup'
        : 'Undo setup'
      : `Undo ${undoFromLabel} and all later turns`

  const turnHistoryUndoProps = {
    onUndo: handleNavUndoClick,
    canUndo,
    undoTitle,
    undoAriaLabel,
    onLoadSave,
    onOpenPlayerOverview: isDesktopPlayView ? () => setIsPlayerOverviewOpen(true) : undefined,
  }

  // Hover pencil on each past player turn: edit it and replay the turns after.
  const canEditTurn = (turnIndex: number): boolean =>
    canEdit &&
    !gameState.sandboxSetup &&
    !gameState.redoEditing &&
    !gameState.redoConflict &&
    turnIndex > 0 &&
    isPlayerTurnHistoryEntry(gameState.history[turnIndex])
  const handleEditTurn = (turnIndex: number) => {
    if (!canEditTurn(turnIndex)) return
    setRedoConfirmIndex(turnIndex)
  }
  const confirmRedoEdit = () => {
    if (redoConfirmIndex == null) return
    dispatch({ type: 'REDO_FROM_TURN', turnIndex: redoConfirmIndex })
    setRedoConfirmIndex(null)
    returnToCurrent()
  }
  const turnHistoryEditProps = {
    onEditTurn: handleEditTurn,
    canEditTurn,
    editing: Boolean(gameState.redoEditing),
    onCancelEdit: () => dispatch({ type: 'CANCEL_TURN_EDIT' }),
  }

  // Deploy-dock session for rewriting the viewed past turn's deployment.
  const deployEditSeed =
    canEdit &&
    isViewingHistory &&
    !gameState.sandboxSetup &&
    !gameState.redoEditing &&
    !gameState.redoConflict &&
    !deployEdit &&
    viewingTurnIndex != null &&
    isPlayerTurnHistoryEntry(displayState)
      ? seedDeployEdit(displayState, viewingTurnIndex)
      : null

  const openDeployEdit = () => {
    if (!deployEditSeed) return
    setDeployEdit(deployEditSeed)
  }

  // Deltas (not absolute counts) so rapid clicks can't act on a stale session.
  const changeDeployEdit = (patch: {
    troopDelta?: number
    dreadnoughtDelta?: number
  }) => {
    setDeployEdit(current => {
      if (!current) return current
      let next = current
      if (patch.troopDelta) {
        const troops = current.troops + patch.troopDelta
        if (troops < 0) return current
        if (troops > current.troops && troopDeployRoom(current).deployable <= 0) return current
        next = { ...next, troops }
      }
      if (patch.dreadnoughtDelta) {
        const dreadnoughts = current.dreadnoughts + patch.dreadnoughtDelta
        if (dreadnoughts < 0) return current
        if (
          dreadnoughts > current.dreadnoughts &&
          dreadnoughtDeployRoom(current).deployable <= 0
        ) {
          return current
        }
        next = { ...next, dreadnoughts }
      }
      return next
    })
  }

  const applyDeployEdit = () => {
    if (!deployEdit) return
    dispatch({
      type: 'REDO_TURN_DEPLOYMENT',
      turnIndex: deployEdit.historyIndex,
      playerId: deployEdit.playerId,
      troops: deployEdit.troops,
      dreadnoughts: deployEdit.dreadnoughts,
      specimens: deployEdit.specimens,
    })
    setDeployEdit(null)
  }
  // Orange reminder of the board space used on the original turn, shown while
  // its replacement is being played.
  const redoOriginalCurr = gameState.redoEditing ? gameState.redoOriginalTurn?.currTurn : null
  const redoReminderSpaceId =
    redoOriginalCurr?.type === TurnType.ACTION ? redoOriginalCurr.agentSpaceId ?? null : null

  const handleCompleteGraftPair = (
    playerId: number,
    primaryCardId: number,
    primaryDeckIndex: number,
    secondaryCardId: number,
    secondaryDeckIndex: number,
  ) => {
    dispatch({
      type: 'COMPLETE_GRAFT_PAIR',
      playerId,
      primaryCardId,
      primaryDeckIndex,
      secondaryCardId,
      secondaryDeckIndex,
    })
  }

  const handleCardSelect = (playerId: number, cardId: number, deckIndex?: number) => {
    if (
      gameState.pendingGraftPartner &&
      gameState.activePlayerId === playerId &&
      !gameState.pendingGraftPartner.requiresImperiumRow
    ) {
      dispatch({
        type: 'COMPLETE_GRAFT_PAIR',
        playerId,
        primaryCardId: gameState.pendingGraftPartner.primaryCardId,
        primaryDeckIndex: gameState.pendingGraftPartner.primaryDeckIndex,
        secondaryCardId: cardId,
        secondaryDeckIndex: deckIndex,
      })
      return
    }
    dispatch({ type: 'PLAY_CARD', playerId, cardId, deckIndex })
  }

  const handleRecallPlacedAgent = () => {
    dispatch({ type: 'RECALL_PLACED_AGENT', playerId: gameState.activePlayerId })
  }

  const handleCancelGraftSelection = () => {
    dispatch({ type: 'CANCEL_GRAFT_SELECTION' })
  }

  const handleUseFamilyAtomics = (playerId: number) => {
    dispatch({ type: 'USE_FAMILY_ATOMICS', playerId })
  }

  const handlePlayIntrigue = (playerId: number, cardId: number, targetPlayerId?: number) => {
    dispatch({ type: 'PLAY_INTRIGUE', playerId, cardId, targetPlayerId })
  }

  const handleMobilizeGarrison = (playerId: number, count: number) => {
    dispatch({ type: 'MOBILIZE_GARRISON', playerId, count })
  }
  
  const handleConflictSelect = (conflictId: number) => {
    dispatch({ type: 'SELECT_CONFLICT', conflictId })
  }

  const handlePlayCombatIntrigue = (playerId: number, cardId: number) => {
    dispatch({ type: 'PLAY_COMBAT_INTRIGUE', playerId, cardId })
  }

  const handleRevealEndgameIntrigueCard = (playerId: number, cardId: number) => {
    dispatch({ type: 'REVEAL_ENDGAME_INTRIGUE_CARD', playerId, cardId })
  }

  const handleOpenEndgamePicker = (playerId: number) => {
    setEndgamePickerPlayerId(playerId)
  }

  const handleConfirmEndgameReveal = (playerId: number) => {
    dispatch({ type: 'CONFIRM_ENDGAME_REVEAL', playerId })
  }

  const handlePickEndgameIntrigue = (cards: Card[]) => {
    const card = cards[0]
    if (endgamePickerPlayerId != null && card) {
      handleRevealEndgameIntrigueCard(endgamePickerPlayerId, card.id)
    }
    setEndgamePickerPlayerId(null)
  }

  const handlePlaceAgent = (spaceId: number, extraData?: { spiceCost: number; solariReward: number }) => {
    if (!activePlayer) return;
    dispatch({
      type: 'PLACE_AGENT',
      playerId: activePlayer.id,
      spaceId,
      ...(extraData ? { sellMelangeData: extraData } : {}),
    });
  }

  const handleRevealCards = (playerId: number, cardIds: number[]) => {
    dispatch({ type: 'REVEAL_CARDS', playerId, cardIds })
  }

  const handleEndTurn = (playerId: number) => {
    dispatch({ type: 'END_TURN', playerId })
    if(!gameState.players.find(p => !p.revealed)) {
      dispatch({ type: 'START_COMBAT_PHASE' })
    }
  }

  const handlePassCombat = (playerId: number) => {
    dispatch({ type: 'PASS_COMBAT', playerId })
  }

  const handleAddTroop = (playerId: number) => {
    dispatch({ type: 'DEPLOY_TROOP', playerId })
  }

  const handleResolveChoice = (choiceId: string, optionIndex: number, source?: { type: string; id: number; name: string }) => {
    if(!activePlayer) return;
    if (gameState.pendingConflictRewardChoices?.some(choice => choice.id === choiceId)) {
      dispatch({ type: 'RESOLVE_CONFLICT_REWARD_CHOICE', choiceId, optionIndex })
      return
    }
    dispatch({ type:'RESOLVE_CHOICE', playerId: activePlayer.id, choiceId, optionIndex, source })
  }

  const handleResolveCardSelect = (choiceId: string, cardIds: number[]) => {
    if(!activePlayer) return;
    dispatch({ type: 'RESOLVE_CARD_SELECT', playerId: activePlayer.id, choiceId, cardIds })
  }

  const handleResolveCounterChoice = (choiceId: string, count: number) => {
    if (!activePlayer) return
    dispatch({ type: 'RESOLVE_COUNTER', playerId: activePlayer.id, choiceId, count })
  }

  const handlePayCost = (effectId: string, data?: { trashedCardId?: number }) => {
    if(!activePlayer) return;
    dispatch({ type: 'PAY_COST', playerId: activePlayer.id, effectId, data })
  }

  const handleUndeployTroop = (playerId: number) => {
    dispatch({ type: 'UNDEPLOY_TROOP', playerId })
  }

  const handleAddDreadnought = (playerId: number) => {
    dispatch({ type: 'DEPLOY_DREADNOUGHT', playerId })
  }

  const handleUndeployDreadnought = (playerId: number) => {
    dispatch({ type: 'UNDEPLOY_DREADNOUGHT', playerId })
  }

  const handleEffectRetreatTroop = (playerId: number) => {
    dispatch({ type: 'RETREAT_TROOP', playerId, fromEffect: true })
  }

  const handleAcquireCard = (cardId: number, acquireToTop?: boolean) => {
    if (gameState.pendingGraftPartner?.requiresImperiumRow) {
      const pending = gameState.pendingGraftPartner
      const playerId = gameState.activePlayerId
      dispatch({
        type: 'COMPLETE_GRAFT_PAIR',
        playerId,
        primaryCardId: pending.primaryCardId,
        primaryDeckIndex: pending.primaryDeckIndex,
        imperiumRowCardId: cardId,
      })
      return
    }
    dispatch({ type: 'ACQUIRE_CARD', playerId: activePlayer?.id || 0, cardId, acquireToTop })
  }

  const handleAcquireArrakisLiaison = (acquireToTop?: boolean) => {
    dispatch({ type: 'ACQUIRE_AL', playerId: activePlayer?.id || 0, acquireToTop })
  }

  const handleAcquireSpiceMustFlow = (acquireToTop?: boolean) => {
    dispatch({ type: 'ACQUIRE_SMF', playerId: activePlayer?.id || 0, acquireToTop })
  }

  const handleActivateTech = useCallback(
    (playerId: number, tileId: TechTileId) => {
      dispatch({ type: 'ACTIVATE_TECH', playerId, tileId })
    },
    [dispatch]
  )

  const handleActivateTechDiscard = useCallback(
    (playerId: number, tileId: TechTileId, cardIds: number[]) => {
      dispatch({ type: 'ACTIVATE_TECH_DISCARD', playerId, tileId, cardIds })
    },
    [dispatch]
  )

  const handleAcquireTechTile = useCallback(
    (
      stackIndex: number,
      negotiatorsReturned: number,
      sourceId: string,
      nextFaceUpTileId?: TechTileId
    ) => {
      const player = activePlayer
      if (!player) return

      const source = findTechAcquireSourceOption(gameState, player.id, sourceId)
      if (!source) return

      const tileId = gameState.ixBoard?.stacks[stackIndex]?.[0]
      if (!tileId) return
      const tile = getTechTile(tileId)
      if (!tile) return

      if (negotiatorsReturned < 0 || negotiatorsReturned > (player.negotiatorsOnIx ?? 0)) return
      const cost = effectiveTechCost(tile.cost, source.discount, negotiatorsReturned)
      const canAfford = source.paySolariInsteadOfSpice
        ? player.solari >= cost
        : player.spice >= cost
      if (!canAfford) return

      if (source.pendingOptionalEffectId) {
        dispatch({
          type: 'PAY_COST',
          playerId: player.id,
          effectId: source.pendingOptionalEffectId,
        })
      } else if (source.pendingChoice) {
        dispatch({
          type: 'RESOLVE_CHOICE',
          playerId: player.id,
          choiceId: source.pendingChoice.choiceId,
          optionIndex: source.pendingChoice.optionIndex,
          source: source.pendingChoice.source,
        })
      } else if (source.pendingRewardId) {
        dispatch({
          type: 'CLAIM_REWARD',
          playerId: player.id,
          rewardId: source.pendingRewardId,
        })
      }

      dispatch({
        type: 'ACQUIRE_TECH',
        playerId: player.id,
        tileId,
        stackIndex,
        negotiatorsReturned,
        discount: 0,
        nextFaceUpTileId,
      })
      setTechAcquireStackIndex(null)
      setTechAcquireSourceId(null)
    },
    [activePlayer, dispatch, gameState]
  )

  const techAcquireSources = useMemo(() => {
    if (isViewingHistory || gameState.sandboxSetup || !activePlayer) return []
    return getTechAcquireSourceOptions(gameState, activePlayer.id)
  }, [isViewingHistory, gameState, gameState.sandboxSetup, activePlayer])

  const techAcquireOffer = useMemo(() => {
    if (techAcquireSources.length !== 1) return null
    const only = techAcquireSources[0]!
    return {
      discount: only.discount,
      paySolariInsteadOfSpice: only.paySolariInsteadOfSpice,
      ready: only.ready,
      pendingOptionalEffectId: only.pendingOptionalEffectId,
      pendingChoice: only.pendingChoice,
    }
  }, [techAcquireSources])

  useEffect(() => {
    if (!isViewingHistory) return
    setTechAcquireStackIndex(null)
    setTechAcquireSourceId(null)
  }, [viewingTurnIndex, isViewingHistory])

  const handleOpenTechAcquire = useCallback((sourceId: string) => {
    setTechAcquireSourceId(sourceId)
    setTechAcquireStackIndex(null)
  }, [])

  const handleTechTileAcquireClick = useCallback((stackIndex: number) => {
    setTechAcquireSourceId(null)
    setTechAcquireStackIndex(stackIndex)
  }, [])

  const handleImperiumRowSetup = (cardIds: number[]) => {
    dispatch({ type: 'RESET_IMPERIUM_ROW', cardIds })
  }

  const handleImperiumRowReplacement = (cardIds: number[]) => {
    if (cardIds.length === 1) {
      dispatch({ type: 'SELECT_IMPERIUM_REPLACEMENT', cardId: cardIds[0] })
    }
  }

  const handleClaimReward = (rewardId: string, customData?: { [key: string]: unknown }) => {
    if (!activePlayer) return
    const hasVoiceSpace = Boolean(customData && typeof (customData as Record<string, unknown>).spaceId === 'number')
    const hasMasterstrokeFactions = Boolean(customData && Array.isArray((customData as Record<string, unknown>).factions))
    if (voiceSelectionRewardId && rewardId !== voiceSelectionRewardId && !hasVoiceSpace) {
      return
    }
    if (masterstrokeSelectionRewardId && rewardId !== masterstrokeSelectionRewardId && !hasMasterstrokeFactions) {
      return
    }
    if (memnonHighCouncilRewardId && rewardId !== memnonHighCouncilRewardId && !hasMasterstrokeFactions) {
      return
    }
    dispatch({ type: 'CLAIM_REWARD', playerId: activePlayer.id, rewardId, customData })
  }

  const handleClaimAllRewards = () => {
    if (
      !activePlayer ||
      voiceSelectionRewardId ||
      masterstrokeSelectionRewardId ||
      memnonHighCouncilRewardId ||
      influenceBoardSelectionActive
    ) {
      return
    }
    dispatch({ type: 'CLAIM_ALL_REWARDS', playerId: activePlayer.id })
  }

  const handleVoiceSelectionStart = (rewardId: string) => {
    setVoiceSelectionRewardId(rewardId)
  }

  const handleVoiceSpaceSelect = (spaceId: number) => {
    if (!activePlayer || !voiceSelectionRewardId) return
    handleClaimReward(voiceSelectionRewardId, { spaceId })
    setVoiceSelectionRewardId(null)
  }

  const handleMasterstrokeSelectionStart = (rewardId: string) => {
    setMasterstrokeSelectionRewardId(rewardId)
  }

  const handleMasterstrokeFactionConfirm = (factions: FactionType[]) => {
    if (!activePlayer || !masterstrokeSelectionRewardId) return
    handleClaimReward(masterstrokeSelectionRewardId, { factions })
    setMasterstrokeSelectionRewardId(null)
  }

  const handleMasterstrokeSelectionCancel = () => setMasterstrokeSelectionRewardId(null)

  const handleMemnonHighCouncilSelectionStart = (rewardId: string) => {
    setMemnonHighCouncilRewardId(rewardId)
  }

  const handleMemnonHighCouncilFactionConfirm = (factions: FactionType[]) => {
    if (!activePlayer || !memnonHighCouncilRewardId) return
    handleClaimReward(memnonHighCouncilRewardId, { factions })
    setMemnonHighCouncilRewardId(null)
  }

  const handleMemnonHighCouncilCancel = () => setMemnonHighCouncilRewardId(null)

  const handleOpponentDiscardChoice = (opponentId: number, choice: 'discard' | 'loseTroop') => {
    if (!activePlayer) return
    dispatch({ type: 'OPPONENT_DISCARD_CHOICE', playerId: activePlayer.id, opponentId, choice })
  }

  const handleOpponentDiscardCard = (opponentId: number, cardId: number) => {
    if (!activePlayer) return
    dispatch({ type: 'OPPONENT_DISCARD_CARD', playerId: activePlayer.id, opponentId, cardId })
  }

  const handleOpponentDiscardCards = (opponentId: number, cardIds: number[]) => {
    if (!activePlayer || cardIds.length === 0) return
    dispatch({ type: 'OPPONENT_DISCARD_CARDS', playerId: activePlayer.id, opponentId, cardIds })
  }

  const handleOpponentNoCardAck = (opponentId: number) => {
    if (!activePlayer) return
    dispatch({ type: 'OPPONENT_NO_CARD_ACK', playerId: activePlayer.id, opponentId })
  }

  const humanityDiscard = gameState.currTurn?.opponentDiscardState
  const humanityPromptOpen =
    !isViewingHistory && humanityDiscard?.effect === CustomEffect.TEST_OF_HUMANITY

  useEffect(() => {
    if (!humanityPromptOpen) {
      setHumanityDiscardOpponentId(null)
      return
    }
    if (
      humanityDiscardOpponentId != null &&
      !humanityDiscard?.remainingOpponents.includes(humanityDiscardOpponentId)
    ) {
      setHumanityDiscardOpponentId(null)
    }
  }, [humanityPromptOpen, humanityDiscard, humanityDiscardOpponentId])

  const getAutoApplicableRewards = (state: GameState): PendingReward[] => {
    // Interactive custom effects that require user input
    const interactiveEffects = [
      CustomEffect.THE_VOICE,
      CustomEffect.REVEREND_MOTHER_MOHIAM,
      CustomEffect.TEST_OF_HUMANITY
    ]
    // Filter rewards to only include non-interactive ones
    return conflictRewardsPendingForActiveSeat(state).filter(reward => {
      // Skip disabled rewards
      if (reward.disabled) return false

      // Generic trash (pick a card) stays manual; sole trashThisCard is mandatory and auto-applies.
      if (reward.isTrash) {
        return isSoleTrashThisCardReward(state.pendingRewards, reward)
      }

      // Power Play (+1 bonus) stays manual on the card after board +1 auto-applies.
      if (reward.reward.custom === CustomEffect.POWER_PLAY) return false

      // Treachery (+1 bonus) stays manual on the card after board +1 auto-applies.
      if (reward.reward.custom === CustomEffect.TREACHERY_DOUBLE_INFLUENCE) return false

      // Foldspace draw stays manual until the player chooses order vs trash this card.
      if (reward.reward.custom === CustomEffect.FOLDSPACE_DRAW) return false

      // Skip rewards with interactive custom effects
      if (reward.reward.custom && interactiveEffects.includes(reward.reward.custom)) {
        return false
      }

      // Skip Masterstroke (requires faction selection when claimed)
      if (reward.source.type === GainSource.MASTERSTROKE) return false

      // Choose-one influence must be resolved via board/choice UI, not auto-claim.
      if (reward.reward.influence?.chooseOne) return false

      // Skip rewards that are part of OR choices (pending choices)
      const isPartOfChoice = state.currTurn?.pendingChoices?.some(choice =>
        choice.type === ChoiceType.FIXED_OPTIONS &&
        (choice as FixedOptionsChoice).options.some(opt => {
          const optSource = (opt as unknown as { source?: { id: number; type: string } }).source
          return optSource?.id === reward.source.id && optSource?.type === reward.source.type
        })
      )
      if (isPartOfChoice) return false
      
      return true
    })
  }

  const handleAutoApplyRewards = () => {
    if (getAutoApplicableRewards(gameState).length === 0) return
    handleClaimAllRewards()
  }

  const autoAppliedBatchRef = useRef<string | null>(null)

  // Sandbox setup turn: blocking round-start modals are replaced by on-board click targets.
  const inSandboxSetup = Boolean(gameState.sandboxSetup) && !isViewingHistory
  const riseOfIx = Boolean(gameState.expansions?.riseOfIx)
  const immortality = Boolean(gameState.expansions?.immortality)
  const sandboxTechSummary = sandboxTechSetupSummary(gameState.players)
  const ixBoardReady =
    !riseOfIx || isSandboxIxBoardReady(gameState.players, gameState.ixBoard)
  const sandboxLeadersDone = areAllLeadersAssigned(gameState.players)
  const tleilaxuRowDone = !immortality || (gameState.tleilaxuRow?.length ?? 0) >= 2
  const sandboxReady =
    sandboxLeadersDone &&
    gameState.imperiumRow.length === 5 &&
    gameState.currentConflict.id > 0 &&
    ixBoardReady &&
    tleilaxuRowDone
  const sandboxEditPlayer =
    inSandboxSetup && sandboxEditPlayerId !== null
      ? gameState.players.find(p => p.id === sandboxEditPlayerId) ?? null
      : null

  const imperiumSelectionCount = Math.min(Math.max(0, 5 - gameState.imperiumRow.length), gameState.imperiumRowDeck.length)
  const needsImperiumSelection =
    gameState.phase === GamePhase.ROUND_START && imperiumSelectionCount > 0 && !gameState.sandboxSetup
  const needsFamilyAtomicsSelection =
    Boolean(gameState.pendingFamilyAtomicsRefresh) &&
    gameState.phase !== GamePhase.ROUND_START &&
    !gameState.sandboxSetup &&
    imperiumSelectionCount > 0
  const needsReplacementSelection = gameState.pendingImperiumRowReplacement !== null && gameState.imperiumRowDeck.length > 0
  const hidePlayShellFooter = needsImperiumSelection || needsFamilyAtomicsSelection || needsReplacementSelection

  const gameContainerRef = useRef<HTMLDivElement>(null)
  const playShellMainRef = useRef<HTMLDivElement>(null)
  const playShellBoardRowRef = useRef<HTMLDivElement>(null)
  const imperiumRowRef = useRef<HTMLDivElement>(null)
  const mainAreaRef = useRef<HTMLDivElement>(null)
  const turnControlsFooterRef = useRef<HTMLDivElement>(null)
  const historyBannerRef = useRef<HTMLDivElement>(null)
  /** Lock board size per viewport until window resize (play-area content must not rescale the board). */
  const lockedBoardLayoutRef = useRef<{ viewportKey: string; boardEdgePx: number } | null>(null)
  const lockedBannerHeightForBoardRef = useRef(0)
  const lockedPlayBandHeightForBoardRef = useRef(0)
  const remeasureBoardLayoutRef = useRef<((force?: boolean) => void) | null>(null)
  const remeasurePlayChromeRef = useRef<(() => void) | null>(null)

  // Keep the analytics panel width exactly in sync with the play-area column.
  useLayoutEffect(() => {
    const root = gameContainerRef.current
    if (!root) return
    const playArea = root.querySelector<HTMLElement>('.image-board__expansion-dock-column')
    if (!playArea) {
      root.style.removeProperty('--analytics-play-area-width')
      return
    }
    const update = () => {
      const width = playArea.getBoundingClientRect().width
      if (width > 0) {
        root.style.setProperty('--analytics-play-area-width', `${width}px`)
      }
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(playArea)
    return () => observer.disconnect()
  }, [isDesktopPlayView, isDockedHistoryLayout, desktopPlayAreaLayout])

  const MIN_PLAY_BAND_PX = 88
  /** Short-phone leftover so the open sheet can fit a 90px card. Invented, not a spec. */
  /** Extra space above the leader row for the open play-area sheet (invented). */
  const MOBILE_PLAY_SHEET_RESERVE_PX = 120

  const viewingEndgameHistory =
    isViewingHistory && isEndgameHistoryEntry(displayState)

  const liveCombatRewardsPhase =
    !isViewingHistory && gameState.phase === GamePhase.COMBAT_REWARDS

  const endgameOverlayState = useMemo(() => {
    if (viewingEndgameHistory && viewingTurnIndex != null) {
      return mergeEndgameHistoryRow(
        displayState,
        gameState,
        viewingTurnIndex === gameState.history.length - 1
      )
    }
    return gameState
  }, [viewingEndgameHistory, viewingTurnIndex, displayState, gameState])

  const endgameNeedsPlayerInput =
    gameState.phase === GamePhase.END_GAME &&
    !gameState.endgameWinners &&
    ((gameState.currTurn?.pendingChoices?.length ?? 0) > 0 ||
      (gameState.endgameApplyQueue?.length ?? 0) > 0 ||
      gameState.pendingRewards.some(r => !r.disabled))

  const showTurnControlsFooter =
    !isViewingHistory &&
    (gameState.sandboxSetup ||
      gameState.phase === GamePhase.PLAYER_TURNS ||
      gameState.phase === GamePhase.COMBAT ||
      liveCombatRewardsPhase ||
      endgameNeedsPlayerInput)

  const activeInfluenceBoardChoice = useMemo(() => {
    if (isViewingHistory || gameState.sandboxSetup) return null
    const choice = gameState.currTurn?.pendingChoices?.find(
      pending =>
        pending.type === ChoiceType.FIXED_OPTIONS &&
        isInfluenceBoardChoice(pending as FixedOptionsChoice)
    )
    return (choice as FixedOptionsChoice | undefined) ?? null
  }, [gameState.currTurn?.pendingChoices, gameState.sandboxSetup, isViewingHistory])

  const activeConflictInfluenceChoice = useMemo(() => {
    if (isViewingHistory) return null
    if (gameState.phase !== GamePhase.COMBAT_REWARDS) return null
    return findConflictInfluenceBoardChoice(
      gameState.pendingConflictRewardChoices,
      gameState.activePlayerId
    )
  }, [
    gameState.pendingConflictRewardChoices,
    gameState.phase,
    isViewingHistory,
  ])

  const conflictInfluenceBoardMeta =
    activeConflictInfluenceChoice
      ? getInfluenceBoardChoiceMeta(
          conflictChoiceAsFixedOptions(activeConflictInfluenceChoice),
          gameState,
          activeConflictInfluenceChoice.playerId
        )
      : null

  const influenceBoardMeta =
    activeInfluenceBoardChoice && activePlayer
      ? getInfluenceBoardChoiceMeta(
          activeInfluenceBoardChoice,
          gameState,
          activePlayer.id
        )
      : conflictInfluenceBoardMeta

  const influenceBoardSelectionActive = Boolean(
    (activeInfluenceBoardChoice && activePlayer && influenceBoardMeta) ||
      (activeConflictInfluenceChoice && conflictInfluenceBoardMeta)
  )

  useEffect(() => {
    if (!autoApplyMandatoryRewards || !activePlayer || isViewingHistory) return
    if (
      voiceSelectionRewardId ||
      masterstrokeSelectionRewardId ||
      memnonHighCouncilRewardId
    ) {
      return
    }

    const applicable = getAutoApplicableRewards(gameState).filter(reward =>
      influenceBoardSelectionActive ? reward.reward.acquireTech === undefined : true
    )
    if (applicable.length === 0) {
      autoAppliedBatchRef.current = null
      return
    }

    const batchKey = applicable
      .map(r => r.id)
      .sort()
      .join('|')
    if (autoAppliedBatchRef.current === batchKey) return
    autoAppliedBatchRef.current = batchKey

    if (influenceBoardSelectionActive) {
      for (const reward of applicable) {
        dispatch({ type: 'CLAIM_REWARD', playerId: activePlayer.id, rewardId: reward.id })
      }
      return
    }

    dispatch({ type: 'CLAIM_ALL_REWARDS', playerId: activePlayer.id })
  }, [
    autoApplyMandatoryRewards,
    activePlayer?.id,
    isViewingHistory,
    gameState.pendingRewards,
    gameState.currTurn?.pendingChoices,
    voiceSelectionRewardId,
    masterstrokeSelectionRewardId,
    memnonHighCouncilRewardId,
    influenceBoardSelectionActive,
    dispatch,
  ])

  const influenceBoardPrompt = influenceBoardMeta
    ? getInfluenceBoardPrompt(influenceBoardMeta.mode, influenceBoardMeta.amount)
    : null

  const kwisatzRecallActive =
    !isViewingHistory && isKwisatzRecallMode(gameState)
  const activeAgentRecallChoice = useMemo(() => {
    if (isViewingHistory || gameState.sandboxSetup) return null
    return findAgentRecallBoardChoice(gameState.currTurn?.pendingChoices)
  }, [gameState.currTurn?.pendingChoices, gameState.sandboxSetup, isViewingHistory])
  const kwisatzSourceChoiceActive =
    !isViewingHistory && isKwisatzSourceChoicePending(gameState)
  const agentPlacementPending =
    !isViewingHistory && isAgentPlacementPending(gameState)

  const boardPlacementPrompt = gameState.pendingGraftPartner?.requiresImperiumRow
    ? 'Usurp: select a card from the Imperium Row to graft (not acquired).'
    : gameState.pendingGraftPartner
      ? 'Graft: select a second card from your deck to play with the graft card.'
      : gameState.currTurn?.canRecallPlacedAgent
        ? 'Twisted Mentat: you may recall your Agent before ending the turn.'
        : kwisatzSourceChoiceActive
    ? 'Kwisatz Haderach: choose whether to use an Agent from your supply or recall one from the board.'
    : kwisatzRecallActive
      ? 'Recall one of your Agents — click a space where you already have an Agent.'
      : null

  const handleAgentRecallSpaceSelect = (spaceId: number) => {
    if (!activePlayer || !activeAgentRecallChoice) return
    const optionIndex = agentRecallOptionIndex(activeAgentRecallChoice, spaceId)
    if (optionIndex < 0) return
    dispatch({
      type: 'RESOLVE_CHOICE',
      playerId: activePlayer.id,
      choiceId: activeAgentRecallChoice.id,
      optionIndex,
      source: activeAgentRecallChoice.source,
    })
  }

  const handleInfluenceBoardFactionSelect = (faction: FactionType) => {
    if (activeInfluenceBoardChoice && activePlayer && influenceBoardMeta) {
      const optionIndex = influenceBoardMeta.optionIndexByFaction[faction]
      if (optionIndex == null) return
      dispatch({
        type: 'RESOLVE_CHOICE',
        playerId: activePlayer.id,
        choiceId: activeInfluenceBoardChoice.id,
        optionIndex,
        source: activeInfluenceBoardChoice.source,
      })
      return
    }
    if (activeConflictInfluenceChoice && conflictInfluenceBoardMeta) {
      const optionIndex = conflictInfluenceBoardMeta.optionIndexByFaction[faction]
      if (optionIndex == null) return
      dispatch({
        type: 'RESOLVE_CONFLICT_REWARD_CHOICE',
        choiceId: activeConflictInfluenceChoice.id,
        optionIndex,
      })
    }
  }

  const endTurnButtonState = getEndTurnButtonState({
    isHistoryView: isViewingHistory,
    canEndTurn: gameState.canEndTurn,
    pendingRewards: gameState.pendingRewards,
    opponentDiscardState: gameState.currTurn?.opponentDiscardState,
    pendingChoices: gameState.currTurn?.pendingChoices || [],
    voiceSelectionActive: Boolean(voiceSelectionRewardId),
    masterstrokeSelectionActive: Boolean(masterstrokeSelectionRewardId),
    memnonHighCouncilSelectionActive: Boolean(memnonHighCouncilRewardId),
    influenceBoardSelectionActive,
    agentPlacementPending,
    pendingResearchAdvance: gameState.pendingResearchAdvance,
  })

  const showFooterEndTurn = Boolean(
    !isViewingHistory &&
      !gameState.sandboxSetup &&
      gameState.phase === GamePhase.PLAYER_TURNS &&
      activePlayer
  )

  const showFooterPassCombat = Boolean(
    !isViewingHistory &&
      (gameState.phase === GamePhase.COMBAT || gameState.phase === GamePhase.COMBAT_REWARDS) &&
      activePlayer
  )

  const hasPlayedCombatIntrigueThisVisit =
    activePlayer != null &&
    gameState.currTurn?.playerId === activePlayer.id &&
    (gameState.currTurn?.playedIntrigueCard?.length ?? 0) > 0
  const combatFooterActionLabel =
    gameState.phase === GamePhase.COMBAT_REWARDS
      ? 'Continue'
      : hasPlayedCombatIntrigueThisVisit
        ? 'Continue'
        : 'Pass'

  // Auto-apply conflict rewards when intrigue passes finish (no Confirm modal).
  useEffect(() => {
    if (isViewingHistory) return
    if (gameState.phase !== GamePhase.COMBAT_REWARDS) return
    if ((gameState.pendingConflictRewardChoices?.length ?? 0) > 0) return
    if (gameState.combatResolutionDeferred) return
    if (
      gameState.currentConflict &&
      gameState.combatRewardsResolvedConflictId === gameState.currentConflict.id
    ) {
      return
    }
    dispatch({ type: 'RESOLVE_COMBAT' })
  }, [
    isViewingHistory,
    gameState.phase,
    gameState.pendingConflictRewardChoices,
    gameState.combatResolutionDeferred,
    gameState.combatRewardsResolvedConflictId,
    gameState.currentConflict,
    dispatch,
  ])

  const showPlayFooterToolbar = Boolean(
    !gameState.sandboxSetup &&
      turnControlsActivePlayer &&
      (gameState.phase === GamePhase.PLAYER_TURNS ||
        gameState.phase === GamePhase.COMBAT ||
        endgameNeedsPlayerInput)
  )

  useLayoutEffect(() => {
    const root = gameContainerRef.current
    if (!root) return

    const getViewportLayoutKey = () => {
      const { width: w, height: h } = getPlayViewportSize()
      const docked = window.matchMedia(DOCKED_HISTORY_LAYOUT_MQ).matches
      const desktop = window.matchMedia(DESKTOP_PLAY_LAYOUT_MQ).matches
      return `${Math.round(w)}x${Math.round(h)}:${docked ? (desktop ? 'd' : 'w') : 'm'}`
    }

    const applyBoardMaxEdge = (boardEdgePx: number) => {
      const currentRaw = getComputedStyle(root).getPropertyValue('--play-board-max-edge').trim()
      const current = Number.parseFloat(currentRaw)
      if (Number.isFinite(current) && Math.abs(current - boardEdgePx) < 2) return
      const boardEdgePxStr = `${boardEdgePx}px`
      root.style.setProperty('--play-board-max-edge', boardEdgePxStr)
      document.documentElement.style.setProperty('--play-board-max-edge', boardEdgePxStr)
    }

    const getPlayFooterReservedPx = () => {
      const raw = getComputedStyle(root).getPropertyValue('--play-footer-reserved-height').trim()
      const parsed = Number.parseFloat(raw)
      // 0 is valid (desktop overlay footer): do not fall back to 168px and shrink the board.
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 168
    }

    const readBoardLayoutChrome = () => {
      const desktop = window.matchMedia(DESKTOP_PLAY_LAYOUT_MQ).matches
      const banner = historyBannerRef.current
      const measuredNav =
        banner && !banner.hidden ? Math.max(0, Math.ceil(banner.getBoundingClientRect().height)) : 0
      if (!desktop && measuredNav > lockedBannerHeightForBoardRef.current) {
        lockedBannerHeightForBoardRef.current = measuredNav
      }
      const navHeight = desktop ? 0 : lockedBannerHeightForBoardRef.current || measuredNav
      const imperium = imperiumRowRef.current
      const topChrome = imperium
        ? Math.max(0, Math.ceil(imperium.getBoundingClientRect().height))
        : 0
      const viewportH = getPlayViewportSize().height
      const playFooterReserved = getPlayFooterReservedPx()
      const isMobileOverlayLayout =
        !desktop && window.matchMedia(COMPACT_PLAY_OVERLAY_MQ).matches
      // Stable reserve for board math only — never use the flex-expanded turn-controls container
      // (its box grows with leftover viewport and would shrink the board in a feedback loop).
      const playBandCap = Math.floor(viewportH * 0.24)
      const playBandReserve =
        playFooterReserved <= 0
          ? 0
          : Math.max(MIN_PLAY_BAND_PX, Math.min(playFooterReserved, playBandCap))
      const mobileDrawerCollapsed =
        isMobileOverlayLayout && !isPlayAreaDrawerOpenRef.current
      let playBandHeight: number
      let bottomChrome: number
      if (isMobileOverlayLayout) {
        // Mobile: footer overlays the board column. Board width fills the column;
        // leaders scroll under the board — do not shrink the square board for HUD height.
        const overlayReserveRaw = getComputedStyle(root)
          .getPropertyValue('--play-mobile-overlay-reserve')
          .trim()
        const overlayParsed = Number.parseFloat(overlayReserveRaw)
        const overlayReserve = Number.isFinite(overlayParsed)
          ? Math.ceil(overlayParsed)
          : Math.max(navHeight + 8, Math.floor(viewportH * 0.1))
        playBandHeight = 0
        bottomChrome = overlayReserve
      } else {
        playBandHeight = mobileDrawerCollapsed ? 0 : playBandReserve
        bottomChrome = navHeight + playBandHeight + 2
      }
      return { navHeight, topChrome, playFooterReserved, bottomChrome, playBandReserve, playBandHeight }
    }

    const measurePlayFooterTop = () => {
      const mainArea = mainAreaRef.current
      const boardAnchor =
        mainArea?.querySelector<HTMLElement>('.image-board__media') ??
        mainArea

      if (boardAnchor) {
        const boardRect = boardAnchor.getBoundingClientRect()
        const boardBottom = Math.max(0, Math.ceil(boardRect.bottom))
        const boardBottomStr = `${boardBottom}px`
        root.style.setProperty('--play-board-bottom', boardBottomStr)
        document.documentElement.style.setProperty('--play-board-bottom', boardBottomStr)

        const combatDockTop = Math.max(
          0,
          Math.ceil(boardRect.top + boardRect.height * (COMBAT_STRENGTH_ORIGIN.y / 100))
        )
        const combatDockTopStr = `${combatDockTop}px`
        root.style.setProperty('--combat-troop-dock-top', combatDockTopStr)
        document.documentElement.style.setProperty('--combat-troop-dock-top', combatDockTopStr)
      }

      const banner = historyBannerRef.current
      const isMobileOverlayLayout =
        !window.matchMedia(DESKTOP_PLAY_LAYOUT_MQ).matches &&
        window.matchMedia(COMPACT_PLAY_OVERLAY_MQ).matches
      if (banner && !banner.hidden) {
        const bannerRect = banner.getBoundingClientRect()
        const bannerTop = Math.max(0, Math.ceil(bannerRect.top))
        let playBandTop: number
        if (isMobileOverlayLayout) {
          const drawer = turnControlsFooterRef.current
          if (drawer && !drawer.hidden && isPlayAreaDrawerOpenRef.current) {
            playBandTop = Math.max(0, Math.ceil(drawer.getBoundingClientRect().top))
          } else {
            playBandTop = bannerTop
          }
        } else {
          playBandTop = Math.max(0, Math.ceil(bannerRect.bottom))
        }
        const bannerTopStr = `${bannerTop}px`
        const playBandTopStr = `${playBandTop}px`
        root.style.setProperty('--history-banner-top', bannerTopStr)
        document.documentElement.style.setProperty('--history-banner-top', bannerTopStr)
        root.style.setProperty('--play-footer-top', playBandTopStr)
        document.documentElement.style.setProperty('--play-footer-top', playBandTopStr)
        return
      }

      const tc = turnControlsFooterRef.current
      if (tc && !tc.hidden) {
        const playBandTop = Math.max(0, Math.ceil(tc.getBoundingClientRect().top))
        const playBandTopStr = `${playBandTop}px`
        root.style.setProperty('--play-footer-top', playBandTopStr)
        document.documentElement.style.setProperty('--play-footer-top', playBandTopStr)
      }
    }

    const measurePlayChromeInsets = () => {
      const banner = historyBannerRef.current
      let navHeight = 0
      if (banner && !banner.hidden) {
        navHeight = Math.max(0, Math.ceil(banner.getBoundingClientRect().height))
      }
      const navHeightPx = `${navHeight}px`
      root.style.setProperty('--play-nav-measured-height', navHeightPx)
      document.documentElement.style.setProperty('--play-nav-measured-height', navHeightPx)

      const isMobileOverlayLayout =
        !window.matchMedia(DESKTOP_PLAY_LAYOUT_MQ).matches &&
        window.matchMedia(COMPACT_PLAY_OVERLAY_MQ).matches

      const tc = turnControlsFooterRef.current
      let turnControlsHeight = 0
      if (
        tc &&
        !tc.hidden &&
        !(isMobileOverlayLayout && !isPlayAreaDrawerOpenRef.current)
      ) {
        turnControlsHeight = Math.max(0, Math.ceil(tc.getBoundingClientRect().height))
      }
      const turnControlsHeightPx = `${turnControlsHeight}px`
      root.style.setProperty('--turn-controls-measured-height', turnControlsHeightPx)
      document.documentElement.style.setProperty(
        '--turn-controls-measured-height',
        turnControlsHeightPx
      )

      const viewportH = getPlayViewportSize().height
      const gapBottom =
        Number.parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue('--vv-layout-gap-bottom')
        ) || 0
      const playFooterTopRaw = getComputedStyle(root).getPropertyValue('--play-footer-top').trim()
      const playFooterTop = Number.parseFloat(playFooterTopRaw)
      let footerStackHeight: number
      if (isMobileOverlayLayout) {
        footerStackHeight = navHeight + turnControlsHeight
      } else {
        footerStackHeight = Number.isFinite(playFooterTop)
          ? Math.max(0, Math.ceil(viewportH - playFooterTop - gapBottom))
          : navHeight + turnControlsHeight
        if (footerStackHeight <= 0) {
          footerStackHeight = getPlayFooterReservedPx()
        }
      }

      const heightPx = `${footerStackHeight}px`
      root.style.setProperty('--footer-measured-height', heightPx)
      document.documentElement.style.setProperty('--footer-measured-height', heightPx)

      if (isMobileOverlayLayout) {
        const hudEl = root.querySelector<HTMLElement>('.combat-area-cluster--row')
        const measuredHud = hudEl
          ? Math.max(0, Math.ceil(hudEl.getBoundingClientRect().height))
          : 0
        const hudStack = measuredHud > 0 ? measuredHud : 136
        const imperium = imperiumRowRef.current
        const topChrome = imperium
          ? Math.max(0, Math.ceil(imperium.getBoundingClientRect().height))
          : 0
        const boardEdgeRaw = getComputedStyle(root).getPropertyValue('--play-board-max-edge').trim()
        const boardEdge = Number.parseFloat(boardEdgeRaw)
        const boardEdgePx = Number.isFinite(boardEdge) ? Math.ceil(boardEdge) : 0
        const idleH = Math.max(
          0,
          Math.floor(viewportH - navHeight - topChrome - boardEdgePx - hudStack),
        )
        const hudStackPx = `${hudStack}px`
        const idlePx = `${idleH}px`
        const imperiumPx = `${topChrome}px`
        root.style.setProperty('--mobile-hud-stack', hudStackPx)
        root.style.setProperty('--play-idle-band-height', idlePx)
        root.style.setProperty('--play-imperium-height', imperiumPx)
        document.documentElement.style.setProperty('--mobile-hud-stack', hudStackPx)
        document.documentElement.style.setProperty('--play-idle-band-height', idlePx)
        document.documentElement.style.setProperty('--play-imperium-height', imperiumPx)
      } else {
        root.style.removeProperty('--mobile-hud-stack')
        root.style.removeProperty('--play-idle-band-height')
        root.style.removeProperty('--play-imperium-height')
        document.documentElement.style.removeProperty('--mobile-hud-stack')
        document.documentElement.style.removeProperty('--play-idle-band-height')
        document.documentElement.style.removeProperty('--play-imperium-height')
      }
    }

    const measureFooterStack = () => {
      const { topChrome } = readBoardLayoutChrome()
      const topChromePx = `${topChrome}px`
      root.style.setProperty('--play-top-chrome-height', topChromePx)
      document.documentElement.style.setProperty('--play-top-chrome-height', topChromePx)
      measurePlayChromeInsets()
      return { topChrome }
    }

    const measureBoardColumnWidth = () => {
      const col =
        mainAreaRef.current ?? playShellBoardRowRef.current ?? playShellMainRef.current
      if (!col) return 0
      return Math.max(0, Math.floor(col.getBoundingClientRect().width))
    }

    const computeBoardMaxEdge = () => {
      const docked = window.matchMedia(DOCKED_HISTORY_LAYOUT_MQ).matches
      const desktop = window.matchMedia(DESKTOP_PLAY_LAYOUT_MQ).matches
      const { topChrome, bottomChrome } = readBoardLayoutChrome()
      const { width: viewportW, height: viewportH } = getPlayViewportSize()
      const sidebarRaw =
        getComputedStyle(document.documentElement)
          .getPropertyValue('--play-history-sidebar-min-width')
          .trim() ||
        getComputedStyle(document.documentElement)
          .getPropertyValue('--play-history-sidebar-width')
          .trim()
      const sidebarW = Number.parseFloat(sidebarRaw)
      const dockedSidebarW =
        docked && Number.isFinite(sidebarW) && sidebarW > 0 ? Math.ceil(sidebarW) : 0

      let shellWidth = measureBoardColumnWidth()
      if (shellWidth < 80) {
        if (docked) {
          shellWidth = Math.max(160, Math.floor((viewportW - dockedSidebarW) / 2))
        } else {
          shellWidth = Math.max(0, Math.floor(viewportW))
        }
      }

      const gapBottom =
        Number.parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue('--vv-layout-gap-bottom')
        ) || 0
      const layoutGap = docked ? 0 : desktop ? 2 : 6
      const minBoardEdge = docked ? 200 : 160
      const isMobileOverlayLayout =
        !desktop && window.matchMedia(COMPACT_PLAY_OVERLAY_MQ).matches
      // Phone/tablet: fill the column width. Leaders sit under the board; user scrolls
      // vertically instead of letterboxing the square board to fit one viewport.
      if (isMobileOverlayLayout) {
        return Math.max(minBoardEdge, shellWidth)
      }
      const boardStackFoot = bottomChrome + layoutGap
      const availableH =
        viewportH - boardStackFoot - topChrome - layoutGap - gapBottom
      return Math.max(minBoardEdge, Math.min(shellWidth, Math.floor(availableH)))
    }

    const measureBoardMaxEdge = (force = false) => {
      const viewportKey = getViewportLayoutKey()
      const locked = lockedBoardLayoutRef.current
      const docked = window.matchMedia(DOCKED_HISTORY_LAYOUT_MQ).matches

      // Board edge stays locked per viewport; footer/history absorb leftover space.
      if (!force && locked?.viewportKey === viewportKey && locked.boardEdgePx > 0) {
        applyBoardMaxEdge(locked.boardEdgePx)
        requestAnimationFrame(() => {
          measurePlayFooterTop()
          measurePlayChromeInsets()
        })
        return
      }

      measureFooterStack()
      const boardEdge = computeBoardMaxEdge()

      lockedBoardLayoutRef.current = { viewportKey, boardEdgePx: boardEdge }
      applyBoardMaxEdge(boardEdge)
      requestAnimationFrame(() => {
        measurePlayFooterTop()
        measurePlayChromeInsets()
        if (!docked) return
        const refinedEdge = computeBoardMaxEdge()
        if (Math.abs(refinedEdge - boardEdge) > 2) {
          lockedBoardLayoutRef.current = { viewportKey, boardEdgePx: refinedEdge }
          applyBoardMaxEdge(refinedEdge)
          measurePlayFooterTop()
          measurePlayChromeInsets()
        }
      })
    }

    remeasureBoardLayoutRef.current = measureBoardMaxEdge

    let footerFrame = 0
    let boardFrame = 0

    const scheduleFooterMeasure = () => {
      cancelAnimationFrame(footerFrame)
      footerFrame = requestAnimationFrame(() => {
        measureFooterStack()
        requestAnimationFrame(() => {
          measurePlayFooterTop()
          measurePlayChromeInsets()
        })
      })
    }

    remeasurePlayChromeRef.current = scheduleFooterMeasure

    const scheduleBoardMeasure = (force = false) => {
      cancelAnimationFrame(boardFrame)
      boardFrame = requestAnimationFrame(() => {
        requestAnimationFrame(() => measureBoardMaxEdge(force))
      })
    }

    const onFooterResize = () => {
      scheduleFooterMeasure()
    }

    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const target = entry.target as HTMLElement
        if (target === turnControlsFooterRef.current || target === historyBannerRef.current) {
          onFooterResize()
        } else if (target === imperiumRowRef.current) {
          scheduleFooterMeasure()
          scheduleBoardMeasure(true)
        } else if (
          target === root ||
          target.classList.contains('image-board__combat-area-below')
        ) {
          scheduleBoardMeasure(true)
        }
      }
    })

    if (turnControlsFooterRef.current) ro.observe(turnControlsFooterRef.current)
    if (historyBannerRef.current) ro.observe(historyBannerRef.current)
    if (imperiumRowRef.current) ro.observe(imperiumRowRef.current)
    const combatBelow = root.querySelector('.image-board__combat-area-below')
    if (combatBelow) ro.observe(combatBelow)
    ro.observe(root)

    const desktopMq = window.matchMedia(DESKTOP_PLAY_LAYOUT_MQ)
    const dockedMq = window.matchMedia(DOCKED_HISTORY_LAYOUT_MQ)
    const onLayoutMqChange = () => {
      lockedBoardLayoutRef.current = null
      lockedBannerHeightForBoardRef.current = 0
      lockedPlayBandHeightForBoardRef.current = 0
      scheduleFooterMeasure()
      scheduleBoardMeasure(true)
    }
    desktopMq.addEventListener('change', onLayoutMqChange)
    dockedMq.addEventListener('change', onLayoutMqChange)

    const onViewportResize = () => {
      lockedBoardLayoutRef.current = null
      lockedBannerHeightForBoardRef.current = 0
      lockedPlayBandHeightForBoardRef.current = 0
      scheduleBoardMeasure(true)
    }

    scheduleFooterMeasure()
    scheduleBoardMeasure(true)

    window.addEventListener('resize', onViewportResize)
    window.visualViewport?.addEventListener('resize', onViewportResize)

    return () => {
      remeasureBoardLayoutRef.current = null
      remeasurePlayChromeRef.current = null
      cancelAnimationFrame(footerFrame)
      cancelAnimationFrame(boardFrame)
      ro.disconnect()
      desktopMq.removeEventListener('change', onLayoutMqChange)
      dockedMq.removeEventListener('change', onLayoutMqChange)
      window.removeEventListener('resize', onViewportResize)
      window.visualViewport?.removeEventListener('resize', onViewportResize)
      lockedBoardLayoutRef.current = null
      lockedBannerHeightForBoardRef.current = 0
      lockedPlayBandHeightForBoardRef.current = 0
      root.style.removeProperty('--footer-measured-height')
      root.style.removeProperty('--play-nav-measured-height')
      root.style.removeProperty('--turn-controls-measured-height')
      root.style.removeProperty('--play-top-chrome-height')
      root.style.removeProperty('--play-board-max-edge')
      root.style.removeProperty('--mobile-hud-stack')
      root.style.removeProperty('--play-idle-band-height')
      root.style.removeProperty('--play-imperium-height')
      root.style.removeProperty('--play-footer-top')
      root.style.removeProperty('--play-board-bottom')
      root.style.removeProperty('--combat-troop-dock-top')
      document.documentElement.style.removeProperty('--footer-measured-height')
      document.documentElement.style.removeProperty('--play-nav-measured-height')
      document.documentElement.style.removeProperty('--turn-controls-measured-height')
      document.documentElement.style.removeProperty('--play-top-chrome-height')
      document.documentElement.style.removeProperty('--play-board-max-edge')
      document.documentElement.style.removeProperty('--mobile-hud-stack')
      document.documentElement.style.removeProperty('--play-idle-band-height')
      document.documentElement.style.removeProperty('--play-imperium-height')
      document.documentElement.style.removeProperty('--history-banner-top')
      document.documentElement.style.removeProperty('--play-footer-top')
      document.documentElement.style.removeProperty('--play-board-bottom')
      document.documentElement.style.removeProperty('--combat-troop-dock-top')
      root.style.removeProperty('--history-banner-top')
      root.style.removeProperty('--play-footer-top')
      root.style.removeProperty('--play-board-bottom')
    }
  }, [])

  useLayoutEffect(() => {
    remeasureBoardLayoutRef.current?.(true)
  }, [
    hidePlayShellFooter,
    isMobilePlayView,
    isDesktopPlayView,
    gameState.expansions?.riseOfIx,
    gameState.sandboxSetup,
    isDockedHistoryLayout,
    desktopPlayAreaLayout,
  ])

  useLayoutEffect(() => {
    if (!isMobilePlayView || isDesktopPlayView) return
    remeasurePlayChromeRef.current?.()
  }, [isPlayAreaDrawerOpen, isMobilePlayView, isDesktopPlayView])

  useLayoutEffect(() => {
    remeasurePlayChromeRef.current?.()
  }, [
    isViewingHistory,
    showTurnControlsFooter,
    isPlayChromeHeld,
    isTurnHistoryOpen,
    viewingTurnIndex,
  ])

  const holdToHidePlayChrome = isMobilePlayView
  // Always on the image board — includes tablet 601–900 (Chrome half-window / iPad).
  const showPlayAreaDrawerToggle = true
  const isCompactPlayOverlay = !isDesktopPlayView
  const hideDockedHistory = isDesktopPlayView
  const showTurnHistoryPanel =
    (isDockedHistoryLayout || isTurnHistoryOpen) && !hideDockedHistory

  const birdseyeMode = useMemo<'mobile3b' | 'desktop6'>(() => {
    if (isDesktopPlayView) return 'desktop6'
    return 'mobile3b'
  }, [isDesktopPlayView])

  const birdseyeGainsByPlayer = useMemo(
    () => buildBirdseyeGainsByPlayer(displayState),
    [displayState]
  )
  const birdseyeTroopCounts = useMemo(
    () => birdseyeTroopDeployCounts(displayState),
    [displayState]
  )

  /** Desert Ambush agent effect: one optional enemy-troop retreat per troop or dreadnought deployed this turn. */
  const desertAmbushRetreat = useMemo((): DesertAmbushRetreatActions | undefined => {
    if (isViewingHistory || gameState.sandboxSetup || !activePlayer) return undefined
    const turn = gameState.currTurn
    if (!turn || turn.playerId !== activePlayer.id || !turn.desertAmbushActive) return undefined
    const retreatsByOpponent: Record<number, { troops: number; dreadnoughts: number }> = {}
    for (const { opponentId, unit } of turn.desertAmbushRetreats ?? []) {
      const entry = retreatsByOpponent[opponentId] ?? { troops: 0, dreadnoughts: 0 }
      if (unit === 'dreadnought') entry.dreadnoughts += 1
      else entry.troops += 1
      retreatsByOpponent[opponentId] = entry
    }
    return {
      remaining: getDesertAmbushRetreatRemaining(turn),
      retreatsByOpponent,
      onRetreatTroop: opponentId => {
        dispatch({
          type: 'FORCE_ENEMY_RETREAT',
          playerId: activePlayer.id,
          opponentId,
          unit: 'troop',
        })
      },
      onRetreatDreadnought: opponentId => {
        dispatch({
          type: 'FORCE_ENEMY_RETREAT',
          playerId: activePlayer.id,
          opponentId,
          unit: 'dreadnought',
        })
      },
      onUndoRetreatTroop: opponentId => {
        dispatch({
          type: 'UNDO_FORCE_ENEMY_RETREAT',
          playerId: activePlayer.id,
          opponentId,
          unit: 'troop',
        })
      },
      onUndoRetreatDreadnought: opponentId => {
        dispatch({
          type: 'UNDO_FORCE_ENEMY_RETREAT',
          playerId: activePlayer.id,
          opponentId,
          unit: 'dreadnought',
        })
      },
    }
  }, [activePlayer, dispatch, gameState.currTurn, gameState.sandboxSetup, isViewingHistory])

  const [birdseyeInteractionsHost, setBirdseyeInteractionsHost] = useState<HTMLDivElement | null>(
    null
  )

  const birdseyeActions = useMemo((): BirdseyeSeatActions | null => {
    const player = turnControlsActivePlayer
    if (!player) return null
    if (gameState.sandboxSetup) return null
    if (
      !isViewingHistory &&
      turnControlsState.phase !== GamePhase.PLAYER_TURNS &&
      turnControlsState.phase !== GamePhase.COMBAT &&
      turnControlsState.phase !== GamePhase.COMBAT_REWARDS
    ) {
      return null
    }

    if (turnControlsState.phase === GamePhase.COMBAT_REWARDS && !isViewingHistory) {
      const mandatory = hasMandatoryConflictRewardUi(gameState, player.id)
      return {
        playDisabled: true,
        revealDisabled: true,
        intrigueDisabled: true,
        intrigueCount: player.intrigueCount,
        techCount: birdseyeTechCount(player),
        techDisabled: true,
        showTech: false,
        hidePlayReveal: true,
        showEndTurn: true,
        endTurnDisabled: mandatory,
        endTurnTitle: mandatory
          ? 'Resolve this seat\'s reward choice first.'
          : 'Continue to the next player',
        endTurnLabel: 'Continue',
        agents: player.agents,
        handCount: player.handCount,
        onPlay: () => {},
        onReveal: () => {},
        onIntrigue: () => {},
        onEndTurn: () => handlePassCombat(player.id),
      }
    }

    const agentPlaced = Boolean(turnControlsState.currTurn?.agentSpace)
    const selectedCard = getSelectedCard(gameState)
    const isRevealTurn = turnControlsState.currTurn?.type === TurnType.REVEAL
    const isChangingSelectedCard = Boolean(
      selectedCard && !agentPlaced && !player.revealed && !isRevealTurn
    )
    const canEnd = Boolean(gameState.canEndTurn)
    const isCombatPhase = turnControlsState.phase === GamePhase.COMBAT
    const showEndTurn =
      (turnControlsState.phase === GamePhase.PLAYER_TURNS && (canEnd || agentPlaced)) ||
      isCombatPhase
    const combatVisitPlayedIntrigue =
      isCombatPhase && (turnControlsState.currTurn?.playedIntrigueCard?.length ?? 0) > 0
    const combatHasPendingChoices =
      isCombatPhase && (turnControlsState.currTurn?.pendingChoices?.length ?? 0) > 0
    const techCount = birdseyeTechCount(player)
    const showTech =
      Boolean(gameState.expansions?.riseOfIx) && turnControlsState.phase !== GamePhase.COMBAT
    const intrigueCount = player.intrigueCount
    const hasOpponentDiscard = Boolean(turnControlsState.currTurn?.opponentDiscardState)
    const hasMandatoryRewards = (turnControlsState.pendingRewards ?? []).some(
      r => !r.disabled && !r.isTrash
    )
    const hasRecallableAgent = Object.values(turnControlsState.occupiedSpaces ?? {}).some(ids =>
      ids.includes(player.id)
    )
    const canPlayKwisatzWithNoAgents =
      player.agents === 0 &&
      hasRecallableAgent &&
      player.deck.some(isKwisatzHaderachCard)

    // Match TurnControls play/reveal disable rules — do NOT use endTurnButtonState.disabled
    // (that is true whenever !canEndTurn, which would permanently disable Play).
    const liveActions: BirdseyeSeatActions = {
      playDisabled:
        !canEdit ||
        (player.agents === 0 && !canPlayKwisatzWithNoAgents) ||
        player.handCount === 0 ||
        canEnd ||
        agentPlaced ||
        hasOpponentDiscard ||
        hasMandatoryRewards,
      playTitle: !canEdit
        ? viewOnlyTitle
        : agentPlaced
        ? 'You have already placed an agent this turn'
        : hasMandatoryRewards
          ? 'Claim pending rewards before taking new actions.'
          : hasOpponentDiscard
            ? 'Resolve opponent discard before taking new actions.'
            : player.handCount === 0
              ? 'No cards in hand.'
              : player.agents === 0 && !canPlayKwisatzWithNoAgents
                ? 'No agents remaining.'
                : undefined,
      revealDisabled:
        !canEdit ||
        canEnd ||
        agentPlaced ||
        turnControlsState.phase === GamePhase.COMBAT ||
        hasOpponentDiscard ||
        hasMandatoryRewards,
      revealTitle: !canEdit
        ? viewOnlyTitle
        : agentPlaced
        ? 'You have already placed an agent this turn'
        : hasMandatoryRewards
          ? 'Claim pending rewards before taking new actions.'
          : hasOpponentDiscard
            ? 'Resolve opponent discard before taking new actions.'
            : undefined,
      intrigueDisabled:
        intrigueCount === 0 || combatVisitPlayedIntrigue || combatHasPendingChoices,
      intrigueTitle: combatHasPendingChoices
        ? 'Resolve the pending intrigue choice first.'
        : combatVisitPlayedIntrigue
          ? 'One intrigue per combat turn — Continue when done.'
          : intrigueCount === 0
            ? 'No intrigue cards.'
            : undefined,
      intrigueCount,
      techCount,
      techDisabled: techCount === 0,
      techTitle: techCount === 0 ? 'No tech tiles.' : undefined,
      showTech,
      showFamilyAtomics: Boolean(gameState.expansions?.immortality),
      familyAtomicsUsed: Boolean(player.familyAtomicsUsed),
      familyAtomicsDisabled: !canEdit || Boolean(player.familyAtomicsUsed),
      showEndTurn,
      endTurnDisabled: isCombatPhase
        ? combatHasPendingChoices
        : endTurnButtonState.disabled,
      endTurnTitle: isCombatPhase
        ? combatHasPendingChoices
          ? 'Resolve pending intrigue choices first.'
          : hasPlayedCombatIntrigueThisVisit
            ? 'Continue to the next combat seat'
            : 'Pass combat intrigue'
        : endTurnButtonState.title,
      endTurnLabel: isCombatPhase ? combatFooterActionLabel : 'End Turn',
      agents: player.agents,
      handCount: player.handCount,
      isChangingSelectedCard,
      selectedCardImage: isChangingSelectedCard ? selectedCard?.image : undefined,
      selectedCardName: isChangingSelectedCard ? selectedCard?.name : undefined,
      onPlay: () => turnControlsRef.current?.openPlayCardPicker(),
      onReveal: () => turnControlsRef.current?.openRevealPicker(),
      onIntrigue: () =>
        turnControlsState.phase === GamePhase.COMBAT
          ? turnControlsRef.current?.openCombatIntriguePicker()
          : turnControlsRef.current?.openIntriguePicker(),
      onEndTurn: () => {
        if (!activePlayer) return
        if (isCombatPhase) {
          handlePassCombat(activePlayer.id)
          return
        }
        handleEndTurn(activePlayer.id)
      },
      onActivateTech: isViewingHistory
        ? undefined
        : (playerId, tileId) => {
            turnControlsRef.current?.activateTech(playerId, tileId)
          },
      onUseFamilyAtomics: () => {
        if (player) handleUseFamilyAtomics(player.id)
      },
    }
    if (!isViewingHistory) return liveActions
    return {
      ...liveActions,
      playDisabled: true,
      revealDisabled: true,
      intrigueDisabled: true,
      techDisabled: true,
      familyAtomicsDisabled: true,
      showEndTurn: false,
      endTurnDisabled: true,
      onPlay: () => {},
      onReveal: () => {},
      onIntrigue: () => {},
      onEndTurn: () => {},
      onActivateTech: undefined,
      onUseFamilyAtomics: () => {},
    }
  }, [
    turnControlsActivePlayer,
    birdseyeMode,
    isViewingHistory,
    canEdit,
    viewOnlyTitle,
    gameState.sandboxSetup,
    gameState.canEndTurn,
    gameState.expansions?.riseOfIx,
    gameState.expansions?.immortality,
    turnControlsActivePlayer?.familyAtomicsUsed,
    turnControlsState.phase,
    turnControlsState.currTurn?.agentSpace,
    turnControlsState.currTurn?.type,
    turnControlsState.currTurn?.opponentDiscardState,
    turnControlsState.currTurn?.playedIntrigueCard?.length,
    turnControlsState.currTurn?.pendingChoices?.length,
    gameState.selectedCard,
    gameState.selectedCardDeckIndex,
    turnControlsState.pendingRewards,
    turnControlsState.occupiedSpaces,
    endTurnButtonState.disabled,
    endTurnButtonState.title,
    activePlayer,
    handleEndTurn,
    handlePassCombat,
    handleUseFamilyAtomics,
    combatFooterActionLabel,
    hasPlayedCombatIntrigueThisVisit,
    gameState.pendingConflictRewardChoices,
    gameState.pendingRewards,
    gameState.activePlayerId,
  ])


  const renderImageBoard = useCallback(
    (imperiumRowSlot?: ReactNode, playAreaTopSlot?: ReactNode) => (
        <ImageBoard
          currentPlayer={displayState.currTurn?.playerId ?? displayState.activePlayerId}
          highlightedAreas={isViewingHistory ? [] : getSelectedCardAgentIcons(gameState)}
          infiltrate={isViewingHistory ? false : getInfiltrate(gameState)}
          onSpaceClick={isViewingHistory ? () => {} : handlePlaceAgent}
          occupiedSpaces={displayState.occupiedSpaces}
          canPlaceAgent={
            isViewingHistory || gameState.sandboxSetup ? false : canPlaceAgentOnBoard(gameState)
          }
          combatTroops={displayState.combatTroops}
          players={displayState.players}
          factionInfluence={displayState.factionInfluence}
          currentConflict={displayState.currentConflict}
          bonusSpice={displayState.bonusSpice}
          recallMode={isViewingHistory ? false : kwisatzRecallActive}
          agentRecallSpaceIds={
            isViewingHistory || !activeAgentRecallChoice
              ? undefined
              : agentRecallSpaceIds(activeAgentRecallChoice)
          }
          onAgentRecallSpaceSelect={handleAgentRecallSpaceSelect}
          placementPrompt={isViewingHistory ? null : boardPlacementPrompt}
          ignoreSpaceRequirements={
            isViewingHistory
              ? false
              : isKwisatzHaderachCard(getSelectedCard(gameState))
          }
          voiceSelectionActive={isViewingHistory ? false : Boolean(voiceSelectionRewardId)}
          onVoiceSpaceSelect={handleVoiceSpaceSelect}
          blockedSpaces={displayState.blockedSpaces || []}
          gameStateForMarkers={displayState}
          combatStrength={displayState.combatStrength ?? gameState.combatStrength}
          controlMarkers={displayState.controlMarkers}
          historyHighlightSpaceId={historyHighlightSpaceId}
          redoReminderSpaceId={redoReminderSpaceId}
          troopDeploy={
            deployEdit
              ? {
                  canDeploy: true,
                  deployableTroops: troopDeployRoom(deployEdit).deployable,
                  deployedThisTurn: deployEdit.troops,
                  garrisonTroops: troopDeployRoom(deployEdit).garrisonLeft,
                  onDeploy: () => changeDeployEdit({ troopDelta: 1 }),
                  onUndeploy: () => changeDeployEdit({ troopDelta: -1 }),
                }
              : isViewingHistory || gameState.sandboxSetup || !activePlayer
              ? undefined
              : (() => {
                  const canDeployTroops = Boolean(gameState.currTurn?.canDeployTroops)
                  const garrisonTroops = activePlayer.troops || 0
                  const retreatedThisEffect = gameState.currTurn?.effectRetreatsUsed ?? 0
                  const retreatable = Math.min(
                    getEffectRetreatRemaining(gameState.currTurn),
                    gameState.combatTroops[activePlayer.id] || 0
                  )
                  const retreatOnly =
                    !canDeployTroops && (retreatable > 0 || retreatedThisEffect > 0)
                  return {
                    canDeploy: canDeployTroops || retreatOnly,
                    deployableTroops: canDeployTroops
                      ? Math.min(getRemainingTroopDeploySlots(gameState), garrisonTroops)
                      : Math.min(retreatedThisEffect, garrisonTroops),
                    deployedThisTurn: retreatOnly
                      ? retreatable
                      : gameState.currTurn?.removableTroops || 0,
                    garrisonTroops,
                    onDeploy: () => handleAddTroop(activePlayer.id),
                    onUndeploy: () =>
                      retreatOnly
                        ? handleEffectRetreatTroop(activePlayer.id)
                        : handleUndeployTroop(activePlayer.id),
                  }
                })()
          }
          dreadnoughtDeploy={
            deployEdit && (gameState.expansions?.riseOfIx || deployEdit.garrisonDreadnoughts > 0)
              ? {
                  canDeploy: true,
                  deployableDreadnoughts: dreadnoughtDeployRoom(deployEdit).deployable,
                  deployedThisTurn: deployEdit.dreadnoughts,
                  garrisonDreadnoughts: dreadnoughtDeployRoom(deployEdit).garrisonLeft,
                  onDeploy: () => changeDeployEdit({ dreadnoughtDelta: 1 }),
                  onUndeploy: () => changeDeployEdit({ dreadnoughtDelta: -1 }),
                }
              : isViewingHistory ||
                  gameState.sandboxSetup ||
                  !activePlayer ||
                  !gameState.expansions?.riseOfIx
                ? undefined
                : {
                  canDeploy: Boolean(gameState.currTurn?.canDeployTroops),
                  deployableDreadnoughts: Math.min(
                    getRemainingDeploySlots(gameState),
                    activePlayer.dreadnoughts?.garrison ?? 0
                  ),
                  deployedThisTurn: gameState.currTurn?.removableDreadnoughts || 0,
                  garrisonDreadnoughts: activePlayer.dreadnoughts?.garrison ?? 0,
                  onDeploy: () => handleAddDreadnought(activePlayer.id),
                  onUndeploy: () => handleUndeployDreadnought(activePlayer.id),
                }
          }
          onEditDeployment={deployEditSeed ? openDeployEdit : undefined}
          deployEditFooter={
            deployEdit ? (
              <div className="combat-deploy-dock__edit-actions">
                <button
                  type="button"
                  className="combat-deploy-dock__edit-apply"
                  onClick={applyDeployEdit}
                >
                  Apply
                </button>
              </div>
            ) : undefined
          }
          sandboxSetup={
            inSandboxSetup
              ? {
                  onConflictClick: () => setSandboxConflictOpen(true),
                  onPlayerClick: (playerId: number) => setSandboxEditPlayerId(playerId),
                  onTechTilesClick:
                    riseOfIx && sandboxTechSummary.tilesForBoard > 0
                      ? () => setSandboxTechOpen(true)
                      : undefined,
                  sandboxTechRequiredFilledStacks: sandboxTechSummary.requiredFilledStacks,
                }
              : undefined
          }
          onConflictDiscardClick={
            inSandboxSetup
              ? () => setSandboxConflictDiscardOpen(true)
              : displayState.conflictsDiscard.length > 0
                ? () => setConflictDiscardViewOpen(true)
                : undefined
          }
          influenceSelection={
            !isViewingHistory && influenceBoardMeta
              ? {
                  mode: influenceBoardMeta.mode,
                  amount: influenceBoardMeta.amount,
                  selectableFactions: influenceBoardMeta.selectableFactions,
                  disabledFactions: influenceBoardMeta.disabledFactions,
                  prompt: influenceBoardPrompt,
                  onFactionSelect: handleInfluenceBoardFactionSelect,
                }
              : undefined
          }
          showBoardInfoTips={showBoardInfoTips}
          ixBoardPlacement="embedded"
          combatAreaPlacement={isDesktopPlayView ? 'dock' : 'below'}
          pendingAcquireTech={
            activePlayer && techAcquireSources.length > 0
              ? {
                  playerId: activePlayer.id,
                  discount:
                    techAcquireSources.find(s => s.kind === 'board-space')?.discount ??
                    techAcquireSources[0]!.discount,
                  paySolariInsteadOfSpice: techAcquireSources[0]!.paySolariInsteadOfSpice,
                }
              : undefined
          }
          onTechTileAcquire={handleTechTileAcquireClick}
          birdseyeMode={birdseyeMode}
          birdseyeActions={birdseyeActions}
          birdseyeGainsByPlayer={birdseyeGainsByPlayer}
          birdseyeTroopsDeployed={birdseyeTroopCounts.deployed}
          birdseyeDreadnoughtsDeployed={birdseyeTroopCounts.dreadnoughts}
          birdseyeSpecimensDeployed={birdseyeTroopCounts.specimens}
          birdseyeTroopsRetreated={birdseyeTroopCounts.retreated}
          birdseyeIsHistoryView={isViewingHistory}
          birdseyeInteractionsHostRef={setBirdseyeInteractionsHost}
          imperiumRowSlot={imperiumRowSlot}
          playAreaTopSlot={playAreaTopSlot}
          desktopPlayAreaLayout={desktopPlayAreaLayout}
          onDesktopPlayAreaLayoutChange={setDesktopPlayAreaLayout}
          onRevealEndgameIntrigue={handleOpenEndgamePicker}
          onConfirmEndgameReveal={handleConfirmEndgameReveal}
          boardVisitHeatmapState={
            isEndgameAnalyticsOpen && analyticsSection === 'board-visits' ? gameState : null
          }
          desertAmbush={desertAmbushRetreat}
          testOfHumanity={
            humanityPromptOpen
              ? {
                  selectingPlayerId: humanityDiscardOpponentId,
                  onDiscard: opponentId => setHumanityDiscardOpponentId(opponentId),
                  onLoseTroop: opponentId => {
                    if (!activePlayer) return
                    dispatch({
                      type: 'OPPONENT_DISCARD_CHOICE',
                      playerId: activePlayer.id,
                      opponentId,
                      choice: 'loseTroop',
                    })
                  },
                  onSelectCard: (opponentId, cardId) => {
                    if (!activePlayer) return
                    dispatch({
                      type: 'OPPONENT_DISCARD_CARD',
                      playerId: activePlayer.id,
                      opponentId,
                      cardId,
                    })
                    setHumanityDiscardOpponentId(null)
                  },
                  onCancelSelect: () => setHumanityDiscardOpponentId(null),
                }
              : null
          }
        />
    ),
    [
      displayState,
      isViewingHistory,
      gameState,
      voiceSelectionRewardId,
      activePlayer,
      handlePlaceAgent,
      handleVoiceSpaceSelect,
      historyHighlightSpaceId,
      redoReminderSpaceId,
      deployEdit,
      deployEditSeed,
      openDeployEdit,
      changeDeployEdit,
      applyDeployEdit,
      handleAddTroop,
      handleUndeployTroop,
      handleAddDreadnought,
      handleUndeployDreadnought,
      handleAcquireTechTile,
      techAcquireSources,
      handleTechTileAcquireClick,
      inSandboxSetup,
      riseOfIx,
      immortality,
      sandboxTechSummary,
      kwisatzRecallActive,
      activeAgentRecallChoice,
      handleAgentRecallSpaceSelect,
      boardPlacementPrompt,
      influenceBoardMeta,
      activeInfluenceBoardChoice,
      handleInfluenceBoardFactionSelect,
      isDesktopPlayView,
      showBoardInfoTips,
      birdseyeMode,
      birdseyeActions,
      birdseyeGainsByPlayer,
      birdseyeTroopCounts,
      desktopPlayAreaLayout,
      humanityPromptOpen,
      humanityDiscardOpponentId,
      desertAmbushRetreat,
      handleOpenEndgamePicker,
      handleConfirmEndgameReveal,
      isEndgameAnalyticsOpen,
      analyticsSection,
    ]
  )

  useEffect(() => {
    if (inSandboxSetup && !isDockedHistoryLayout) {
      setIsTurnHistoryOpen(false)
    }
  }, [inSandboxSetup, isDockedHistoryLayout])

  const sandboxSetupControls = (compact = false) =>
    inSandboxSetup ? (
      <SandboxSetupControls
        compact={compact}
        ready={sandboxReady}
        riseOfIx={riseOfIx}
        immortality={immortality}
        leadersDone={sandboxLeadersDone}
        imperiumRowDone={gameState.imperiumRow.length === 5}
        tleilaxuRowDone={tleilaxuRowDone}
        techTilesDone={ixBoardReady}
        conflictDone={gameState.currentConflict.id > 0}
        onCommit={() => {
          dispatch({ type: 'SANDBOX_COMMIT_SETUP' })
          onSandboxBegun?.(exportSaveDoc())
        }}
      />
    ) : null

  const dockImperiumAboveBoard = isDesktopPlayView
  const imperiumRowEl = (
      <div
        ref={imperiumRowRef}
        className="imperium-row-container"
      >
        <div
          className={[
            'imperium-row-container__column',
            inSandboxSetup ? 'imperium-row-container__column--sandbox-setup' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <div className="imperium-row-container__main">
            <ImperiumRow
              canAcquire={isViewingHistory ? false : gameState.canAcquireIR}
              canAcquireToTop={
                !isViewingHistory &&
                Boolean(activePlayer && playerCanAcquireToTop(gameState, activePlayer.id))
              }
              cards={displayState.imperiumRow}
              alCount={displayState.arrakisLiaisonDeck.length}
              smfCount={displayState.spiceMustFlowDeck.length}
              persuasion={isViewingHistory ? 0 : activePlayer?.persuasion || 0}
              onAcquireArrakisLiaison={handleAcquireArrakisLiaison}
              onAcquireSpiceMustFlow={handleAcquireSpiceMustFlow}
              onAcquireCard={handleAcquireCard}
              helenaRemovedCard={displayState.helenaRemovedCard ?? null}
              activePlayerId={displayState.activePlayerId}
              sandboxSetup={
                inSandboxSetup
                  ? {
                      onConfigure: () => setSandboxImperiumOpen(true),
                      requiredCount: 5,
                    }
                  : undefined
              }
            />
            {gameState.expansions?.immortality ? (
              <ImmortalityRow
                canAcquire={!isViewingHistory}
                sandboxSetup={
                  inSandboxSetup
                    ? {
                        onConfigure: () => setSandboxTleilaxuOpen(true),
                        requiredCount: 2,
                      }
                    : undefined
                }
              />
            ) : null}
          </div>
        </div>
      </div>
  )

  const sandboxBarInHistoryDock =
    isSandboxGame && isDockedHistoryLayout && showTurnHistoryPanel
  const sandboxBarInPlayAreaDock = isSandboxGame && hideDockedHistory
  const sandboxSessionBarEl = isSandboxGame ? (
    <SandboxSessionBar
      gamePackId={gamePackId}
      hasProgress={sandboxHasProgress}
      compact={!isDesktopPlayView || sandboxBarInHistoryDock}
      docked={sandboxBarInHistoryDock}
      onRestart={onRestartSandbox}
      onStartNew={onStartNewSandbox}
      onLoadSave={onLoadSave}
      round={inSandboxSetup ? (gameState.sandboxSetupPosition?.round ?? null) : null}
      onSetRound={
        inSandboxSetup
          ? round => dispatch({ type: 'SANDBOX_SET_POSITION', round, playerTurn: null })
          : undefined
      }
      setupSlot={sandboxSetupControls(true)}
      showKit={inSandboxSetup}
      canEdit={canEdit}
      showHistoryActions={sandboxBarInPlayAreaDock}
      onOpenEndgameAnalytics={() => setIsEndgameAnalyticsOpen(true)}
    />
  ) : null

  return (
    <TurnHistoryUndoProvider value={turnHistoryUndoProps}>
    <TurnHistoryEditProvider value={turnHistoryEditProps}>
    <div
      ref={gameContainerRef}
      className={[
        'game-container',
        'game-container--play',
        isDesktopPlayView ? 'game-container--desktop-play' : '',
        birdseyeMode === 'desktop6' ? 'game-container--birdseye-desktop' : '',
        isDockedHistoryLayout ? 'game-container--history-docked' : '',
        hideDockedHistory ? 'game-container--history-panel-hidden' : '',
        isViewingHistory ? 'viewing-history' : '',
        isPlayChromeHeld ? 'play-chrome-held' : '',
        showPlayAreaDrawerToggle && !isPlayAreaDrawerOpen ? 'play-area-collapsed' : '',
        showPlayAreaDrawerToggle ? 'play-footer-overlay' : '',
        isDesktopPlayView && showPlayAreaDrawerToggle ? 'play-footer-overlay--desktop' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <PlayBoardModalProvider
        boardContainerRef={mainAreaRef}
        scopeModalsToBoard={isDesktopPlayView}
      >
      {!sandboxBarInHistoryDock && !sandboxBarInPlayAreaDock ? sandboxSessionBarEl : null}
      <AltImagePreviewProvider>
      <div ref={playShellMainRef} className="play-shell-main">
        <div className="play-board-column">
      <div className="play-board-scroll">
      {!dockImperiumAboveBoard ? imperiumRowEl : null}
      <div
        ref={playShellBoardRowRef}
        className={[
          'play-board-and-history',
          isDockedHistoryLayout && showTurnHistoryPanel ? 'play-board-and-history--with-history' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div
          ref={mainAreaRef}
          className={[
            'main-area',
            'play-shell-board',
            isDockedHistoryLayout ? 'play-shell-board--fill' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {endgamePickerPlayerId != null ? (
            <div className="endgame-reveal-picker">
              <CardSearch
                embedded
                isOpen
                cards={gameState.intrigueDeck}
                selectionCount={1}
                onSelect={handlePickEndgameIntrigue}
                onCancel={() => setEndgamePickerPlayerId(null)}
                isRevealTurn={false}
                text="Reveal an intrigue card"
                cancelButtonText="Cancel"
              />
            </div>
          ) : null}
          {renderImageBoard(
              dockImperiumAboveBoard ? imperiumRowEl : undefined,
              sandboxBarInPlayAreaDock ? sandboxSessionBarEl : undefined
            )}
        </div>
      </div>
        {showTurnHistoryPanel && isDockedHistoryLayout && (
          <TurnHistory
            layout="docked"
            turns={gameState.history}
            viewingTurnIndex={viewingTurnIndex}
            players={gameState.players}
            currentGameState={gameState}
            onTurnChange={goToTurn}
            onReturnToCurrent={returnToCurrent}
            onLoadSave={onLoadSave}
            hideLiveTurn={hideLiveTurn}
            topSlot={sandboxBarInHistoryDock ? sandboxSessionBarEl : undefined}
            onOpenEndgameAnalytics={() => setIsEndgameAnalyticsOpen(true)}
            {...turnHistoryUndoProps}
          />
        )}
        {needsImperiumSelection && (
          <ImperiumRowSelect
            cards={gameState.imperiumRowDeck}
            requiredCount={imperiumSelectionCount}
            onConfirm={handleImperiumRowSetup}
          />
        )}
        {needsFamilyAtomicsSelection && (
          <ImperiumRowSelect
            cards={gameState.imperiumRowDeck}
            requiredCount={imperiumSelectionCount}
            onConfirm={handleImperiumRowSetup}
          />
        )}
        {needsReplacementSelection && (
          <ImperiumRowSelect
            cards={gameState.imperiumRowDeck}
            requiredCount={1}
            onConfirm={handleImperiumRowReplacement}
          />
        )}
        {gameState.phase === GamePhase.ROUND_START &&
          !isViewingHistory &&
          !needsImperiumSelection &&
          !gameState.sandboxSetup && (
          <div className="round-start-container">
            <ConflictSelect
              conflicts={(() => {
                const tierForRound = gameState.currentRound === 1 ? 1 : gameState.currentRound <= 6 ? 2 : 3
                return getConflictPool(gameState.expansions).filter(
                  c => c.tier === tierForRound && !isConflictInDiscard(gameState.conflictsDiscard, c.id)
                )
              })()}
              currentRound={gameState.currentRound}
              handleConflictSelect={handleConflictSelect}
            />
          </div>
        )}
        {inSandboxSetup && sandboxImperiumOpen && (
          <ImperiumRowSelect
            cards={[...gameState.imperiumRow, ...gameState.imperiumRowDeck]}
            requiredCount={5}
            initialSelectedCards={gameState.imperiumRow}
            onConfirm={(cardIds) => {
              dispatch({ type: 'SANDBOX_SET_IMPERIUM_ROW', cardIds })
              setSandboxImperiumOpen(false)
            }}
            onCancel={() => setSandboxImperiumOpen(false)}
          />
        )}
        {inSandboxSetup && sandboxTleilaxuOpen && immortality && (
          <ImperiumRowSelect
            cards={[...(gameState.tleilaxuRow ?? []), ...(gameState.tleilaxuRowDeck ?? [])]}
            requiredCount={2}
            title="Select 2 Tleilaxu Row Cards"
            initialSelectedCards={gameState.tleilaxuRow}
            onConfirm={(cardIds) => {
              dispatch({ type: 'SANDBOX_SET_TLEILAXU_ROW', cardIds })
              setSandboxTleilaxuOpen(false)
            }}
            onCancel={() => setSandboxTleilaxuOpen(false)}
          />
        )}
        {inSandboxSetup && sandboxTechOpen && riseOfIx && (
          <TechTileSelect
            tiles={TECH_TILES}
            players={gameState.players}
            tilesForBoard={sandboxTechSummary.tilesForBoard}
            requiredFilledStacks={sandboxTechSummary.requiredFilledStacks}
            allowedEmptyStacks={sandboxTechSummary.allowedEmptyStacks}
            blockedTileIds={playerTechTileIds(gameState.players)}
            initialStackTops={sandboxStackTopsFromIxBoard(gameState.ixBoard)}
            onConfirm={stackTops => {
              dispatch({ type: 'SANDBOX_SET_IX_BOARD_TOP', stackTops })
              setSandboxTechOpen(false)
            }}
            onCancel={() => setSandboxTechOpen(false)}
          />
        )}
        {(isViewingHistory ? turnControlsActivePlayer : activePlayer) &&
          (isViewingHistory ? displayState.ixBoard?.stacks : gameState.ixBoard?.stacks) &&
          (techAcquireStackIndex != null || techAcquireSourceId != null) && (
            <TechAcquireModal
              isOpen
              stackIndex={techAcquireStackIndex}
              initialSourceId={techAcquireSourceId}
              stacks={
                (isViewingHistory ? displayState.ixBoard?.stacks : gameState.ixBoard?.stacks) ?? [[], [], []]
              }
              players={isViewingHistory ? displayState.players : gameState.players}
              player={(isViewingHistory ? turnControlsActivePlayer : activePlayer)!}
              canAcquire={!isViewingHistory && techAcquireSources.length > 0}
              acquireSources={techAcquireSources}
              onAcquire={handleAcquireTechTile}
              onClose={() => {
                setTechAcquireStackIndex(null)
                setTechAcquireSourceId(null)
              }}
            />
          )}
        {inSandboxSetup && sandboxConflictOpen && (
          <ConflictSelect
            conflicts={getConflictPool(gameState.expansions)}
            currentRound={gameState.currentRound}
            title="Select Conflict Card"
            handleConflictSelect={(conflictId) => {
              dispatch({ type: 'SANDBOX_SET_CONFLICT', conflictId })
              setSandboxConflictOpen(false)
            }}
            onCancel={() => setSandboxConflictOpen(false)}
          />
        )}
        {inSandboxSetup && sandboxConflictDiscardOpen && (
          <ConflictSelect
            conflicts={getConflictPool(gameState.expansions).filter(
              card => card.id !== gameState.currentConflict.id
            )}
            currentRound={gameState.currentRound}
            title="Select previous conflict cards"
            multiSelect
            allowEmptyConfirm
            initialSelectedIds={gameState.conflictsDiscard.map(card => card.id)}
            handleConflictsSelect={conflictIds => {
              dispatch({ type: 'SANDBOX_SET_CONFLICTS_DISCARD', conflictIds })
              setSandboxConflictDiscardOpen(false)
            }}
            onCancel={() => setSandboxConflictDiscardOpen(false)}
          />
        )}
        {conflictDiscardViewOpen && displayState.conflictsDiscard.length > 0 && (
          <ConflictSelect
            conflicts={displayState.conflictsDiscard}
            currentRound={displayState.currentRound}
            title="Conflict discard"
            readOnly
            onCancel={() => setConflictDiscardViewOpen(false)}
          />
        )}
        {sandboxEditPlayer && (
          <SandboxPlayerEditor
            player={sandboxEditPlayer}
            expansions={gameState.expansions}
            usedLeaderNames={gameState.players
              .filter(p => p.id !== sandboxEditPlayer.id && !isUnassignedLeader(p.leader))
              .map(p => p.leader.name)}
            imperiumDeckCards={gameState.imperiumRowDeck}
            arrakisLiaisonCards={gameState.arrakisLiaisonDeck}
            spiceMustFlowCards={gameState.spiceMustFlowDeck}
            foldspaceCards={gameState.foldspaceDeck}
            controlMarkers={gameState.controlMarkers}
            dreadnoughtCover={gameState.dreadnoughtCover}
            mentatOwner={gameState.mentatOwner}
            playerInfluence={{
              [FactionType.EMPEROR]:
                gameState.factionInfluence[FactionType.EMPEROR]?.[sandboxEditPlayer.id] ?? 0,
              [FactionType.SPACING_GUILD]:
                gameState.factionInfluence[FactionType.SPACING_GUILD]?.[sandboxEditPlayer.id] ?? 0,
              [FactionType.BENE_GESSERIT]:
                gameState.factionInfluence[FactionType.BENE_GESSERIT]?.[sandboxEditPlayer.id] ?? 0,
              [FactionType.FREMEN]:
                gameState.factionInfluence[FactionType.FREMEN]?.[sandboxEditPlayer.id] ?? 0,
            }}
            players={gameState.players}
            tleilaxuTrackBonusSpice={gameState.tleilaxuTrackBonusSpice}
            tleilaxuTrackBonusClaimed={gameState.tleilaxuTrackBonusClaimed}
            onUpdate={(patch) =>
              dispatch({ type: 'SANDBOX_UPDATE_PLAYER', playerId: sandboxEditPlayer.id, patch })
            }
            onInfluenceUpdate={(faction, value) =>
              dispatch({
                type: 'SANDBOX_SET_PLAYER_INFLUENCE',
                playerId: sandboxEditPlayer.id,
                faction,
                value,
              })
            }
            onSetControl={(space, playerId) =>
              dispatch({ type: 'SANDBOX_SET_CONTROL_MARKER', space, playerId })
            }
            onSetDreadnoughtControl={(space, playerId) =>
              dispatch({ type: 'SANDBOX_SET_DREADNOUGHT_CONTROL', space, playerId })
            }
            onSetMentatOwner={playerId =>
              dispatch({ type: 'SANDBOX_SET_MENTAT_OWNER', playerId })
            }
            blockedTechTileIds={sandboxBlockedTechIdsForPlayer(
              gameState.players,
              sandboxEditPlayer.id,
              gameState.ixBoard
            )}
            onClose={() => setSandboxEditPlayerId(null)}
          />
        )}
      </div>
      <div
        className={[
          'play-shell-footer',
          isDockedHistoryLayout ? 'play-shell-footer--docked' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        hidden={hidePlayShellFooter}
      >
        <div
          id="play-area-drawer"
          ref={turnControlsFooterRef}
          className={[
            'play-area-drawer',
            showPlayAreaDrawerToggle && !isPlayAreaDrawerOpen
              ? 'play-area-drawer--closed'
              : 'play-area-drawer--open',
          ]
            .filter(Boolean)
            .join(' ')}
          hidden={
            inSandboxSetup ||
            (turnControlsState.phase !== GamePhase.PLAYER_TURNS &&
              turnControlsState.phase !== GamePhase.COMBAT)
          }
          {...(showPlayAreaDrawerToggle && !isPlayAreaDrawerOpen ? { inert: '' } : {})}
          aria-hidden={showPlayAreaDrawerToggle && !isPlayAreaDrawerOpen}
        >
          <div className="play-area-drawer__inner">
            <div className="turn-controls-container play-shell-footer--play-band">
              <TurnControls
                ref={turnControlsRef}
                activePlayer={turnControlsActivePlayer}
                canEndTurn={isViewingHistory ? false : gameState.canEndTurn}
                onPlayCard={handleCardSelect}
                onCompleteGraftPair={handleCompleteGraftPair}
                onPlayIntrigue={handlePlayIntrigue}
                onMobilizeGarrison={handleMobilizeGarrison}
                onPlayCombatIntrigue={handlePlayCombatIntrigue}
                onReveal={handleRevealCards}
                isCombatPhase={turnControlsState.phase === GamePhase.COMBAT}
                players={turnControlsState.players}
                factionInfluence={turnControlsState.factionInfluence}
                factionAlliances={turnControlsState.factionAlliances}
                controlMarkers={turnControlsState.controlMarkers}
                firstPlayerMarker={turnControlsState.firstPlayerMarker}
                mentatOwner={turnControlsState.mentatOwner}
                optionalEffects={isViewingHistory ? [] : gameState.currTurn?.optionalEffects || []}
                pendingChoices={
                  isViewingHistory
                    ? []
                    : [
                        ...(gameState.currTurn?.pendingChoices || []),
                        ...conflictRewardChoicesForActiveSeat(gameState),
                      ]
                }
                onResolveChoice={handleResolveChoice}
                onResolveCardSelect={handleResolveCardSelect}
                onResolveCounterChoice={handleResolveCounterChoice}
                onActivateTechDiscard={handleActivateTechDiscard}
                onPayCost={handlePayCost}
                selectedCard={isViewingHistory ? null : getSelectedCard(gameState)}
                recallMode={!isViewingHistory && kwisatzRecallActive}
                placementPrompt={!isViewingHistory ? boardPlacementPrompt : null}
                pendingRewards={
                  isViewingHistory ? [] : conflictRewardsPendingForActiveSeat(gameState)
                }
                onClaimReward={handleClaimReward}
                onClaimAllRewards={handleClaimAllRewards}
                onAutoApplyRewards={handleAutoApplyRewards}
                autoApplyMandatoryRewards={autoApplyMandatoryRewards}
                agentPlaced={Boolean(turnControlsState.currTurn?.agentSpace)}
                opponentDiscardState={isViewingHistory ? undefined : gameState.currTurn?.opponentDiscardState}
                onOpponentDiscardChoice={handleOpponentDiscardChoice}
                onOpponentDiscardCard={handleOpponentDiscardCard}
                onOpponentDiscardCards={handleOpponentDiscardCards}
                combatTroops={turnControlsState.combatTroops}
                desertAmbush={isViewingHistory ? undefined : desertAmbushRetreat}
                onVoiceSelectionStart={handleVoiceSelectionStart}
                voiceSelectionActive={!isViewingHistory && Boolean(voiceSelectionRewardId)}
                onMasterstrokeSelectionStart={handleMasterstrokeSelectionStart}
                masterstrokeSelectionActive={!isViewingHistory && Boolean(masterstrokeSelectionRewardId)}
                onMemnonHighCouncilSelectionStart={handleMemnonHighCouncilSelectionStart}
                memnonHighCouncilSelectionActive={!isViewingHistory && Boolean(memnonHighCouncilRewardId)}
                influenceBoardSelectionActive={!isViewingHistory && influenceBoardSelectionActive}
                onOpponentNoCardAck={handleOpponentNoCardAck}
                intrigueDeck={turnControlsState.intrigueDeck}
                gamePhase={turnControlsState.phase}
                activeIntrigueThisRound={turnControlsActivePlayer ? (turnControlsState.activeIntrigueThisRound?.[turnControlsActivePlayer.id] || []) : []}
                gameState={turnControlsState}
                isHistoryView={isViewingHistory}
                canEdit={canEdit}
                showDesktopPlayBar={false}
                hidePrimaryTurnActions={birdseyeMode === 'desktop6'}
                birdseyeInteractionsHost={
                  birdseyeMode === 'desktop6' ? birdseyeInteractionsHost : null
                }
                showEndTurnButton={
                  showFooterEndTurn && !isViewingHistory && birdseyeMode !== 'desktop6'
                }
                showPassCombatButton={showFooterPassCombat && !isViewingHistory}
                onEndTurn={
                  activePlayer ? () => handleEndTurn(activePlayer.id) : undefined
                }
                onRecallPlacedAgent={
                  !isViewingHistory && gameState.currTurn?.canRecallPlacedAgent
                    ? handleRecallPlacedAgent
                    : undefined
                }
                onCancelGraftSelection={
                  !isViewingHistory && gameState.pendingGraftPartner
                    ? handleCancelGraftSelection
                    : undefined
                }
                onPassCombat={
                  activePlayer ? () => handlePassCombat(activePlayer.id) : undefined
                }
                endTurnDisabled={endTurnButtonState.disabled}
                endTurnTitle={endTurnButtonState.title}
                passCombatLabel={combatFooterActionLabel}
                onActivateTech={isViewingHistory ? undefined : handleActivateTech}
                onOpenTechAcquire={isViewingHistory ? undefined : handleOpenTechAcquire}
                onUseFamilyAtomics={isViewingHistory ? undefined : handleUseFamilyAtomics}
              />
            </div>
          </div>
        </div>
      {isCompactPlayOverlay && showPlayAreaDrawerToggle && !inSandboxSetup && (
        <button
          type="button"
          className={[
            'play-area-collapse-handle',
            isPlayAreaDrawerOpen
              ? 'play-area-collapse-handle--open'
              : 'play-area-collapse-handle--closed',
          ].join(' ')}
          onClick={() => setPlayAreaDrawerOpen(!isPlayAreaDrawerOpenRef.current)}
          title={isPlayAreaDrawerOpen ? 'Hide play area' : 'Show play area'}
          aria-label={isPlayAreaDrawerOpen ? 'Hide play area' : 'Show play area'}
          aria-expanded={isPlayAreaDrawerOpen}
          aria-controls="play-area-drawer"
        >
          <span className="play-area-collapse-handle__chevron" aria-hidden="true">
            {isPlayAreaDrawerOpen ? '▾' : '▴'}
          </span>
          <span className="play-area-collapse-handle__label">
            {isPlayAreaDrawerOpen ? 'Hide play area' : 'Show play area'}
          </span>
        </button>
      )}
      {/* Navigator / status strip — directly under the board; play band fills below. */}
      <div
        ref={historyBannerRef}
        className={[
          'history-viewing-banner',
          'play-shell-nav',
          isTurnHistoryOpen && !isDockedHistoryLayout ? 'history-viewing-banner--panel-open' : '',
          isViewingHistory ? 'history-viewing-banner--scrubbing' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        hidden={isDesktopPlayView}
      >
        <div className="history-banner-leading">
          {showPlayFooterToolbar && turnControlsActivePlayer && !isDesktopPlayView && (
            <PlayFooterToolbar
              player={turnControlsActivePlayer}
              onOpenPlayerOverview={() => setIsPlayerOverviewOpen(true)}
              onTurnHistoryToggle={() => setIsTurnHistoryOpen(open => !open)}
              isTurnHistoryOpen={showTurnHistoryPanel}
              hideTurnHistoryToggle={isDockedHistoryLayout}
              showPlayAreaDrawerToggle={showPlayAreaDrawerToggle}
              isPlayAreaDrawerOpen={isPlayAreaDrawerOpen}
              onPlayAreaDrawerToggle={() =>
                setPlayAreaDrawerOpen(!isPlayAreaDrawerOpenRef.current)
              }
              showBoardPeekButton={holdToHidePlayChrome}
              isBoardPeekActive={isPlayChromeHeld}
              onBoardPeekHoldChange={setPlayChromeHeld}
            />
          )}
        </div>
        <div className="history-banner-center">
          {!isDockedHistoryLayout && (
            <span className="history-banner-turn-label">
              {viewingTurnIndex === null
                ? gameState.sandboxSetup
                  ? 'Setup'
                  : gameState.phase === GamePhase.END_GAME
                    ? 'Endgame'
                    : ''
                    // formatTurnRoundHeader(
                    //     getLivePlayerTurnNumber(
                    //       gameState.history,
                    //       gameState.playerTurnNumberOffset ?? 0
                    //     ),
                    //     getDisplayRound(gameState)
                    //   )
                : (() => {
                    const snapshot = gameState.history[viewingTurnIndex]
                    if (viewingTurnIndex === 0 || snapshot?.historyEntryKind === 'setup') return 'Setup'
                    if (snapshot?.historyEntryKind === 'round-start') {
                      return `Round ${snapshot.currentRound}`
                    }
                    if (snapshot?.historyEntryKind === 'combat') {
                      return getCombatHistoryLabel(snapshot)
                    }
                    if (snapshot && isCombatIntrigueHistoryEntry(snapshot)) {
                      return getCombatIntrigueCardsLabel()
                    }
                    if (snapshot?.historyEntryKind === 'conflict-rewards') {
                      return getConflictRewardsHistoryLabel()
                    }
                    if (snapshot?.historyEntryKind === 'final-standings') return 'Final standing'
                    if (snapshot?.historyEntryKind === 'endgame') return 'Endgame'
                    const turnNum = getPlayerTurnNumber(gameState.history, viewingTurnIndex)
                    const totalPlayerTurns = countPlayerTurns(gameState.history)
                    return turnNum != null
                      ? `Turn ${turnNum} of ${totalPlayerTurns}`
                      : `Turn ${viewingTurnIndex} of ${gameState.history.length}`
                  })()}
            </span>
          )}
        </div>
        <div className="history-banner-actions">
          {!isDockedHistoryLayout && isMobilePlayView && (
            <TurnHistoryNav
              className="history-banner-turn-nav"
              viewingTurnIndex={viewingTurnIndex}
              historyLength={gameState.history.length}
              inSandboxSetup={Boolean(gameState.sandboxSetup)}
              isViewingHistory={isViewingHistory}
              onTurnChange={goToTurn}
              onReturnToCurrent={returnToCurrent}
              hideLiveTurn={hideLiveTurn}
              lastSlotWidthLabel={
                showFooterEndTurn
                  ? 'End Turn'
                  : showFooterPassCombat
                    ? combatFooterActionLabel
                    : undefined
              }
              lastSlotWidthClassName={
                showFooterEndTurn
                  ? 'footer-end-turn-button footer-nav-slot-button'
                  : showFooterPassCombat
                    ? 'footer-pass-combat-button footer-nav-slot-button'
                    : undefined
              }
              lastSlot={
                showFooterEndTurn ? (
                  <button
                    type="button"
                    className="footer-end-turn-button footer-nav-slot-button"
                    onClick={() => handleEndTurn(activePlayer!.id)}
                    disabled={endTurnButtonState.disabled}
                    title={endTurnButtonState.title}
                  >
                    End Turn
                  </button>
                ) : showFooterPassCombat ? (
                  <button
                    type="button"
                    className="footer-pass-combat-button footer-nav-slot-button"
                    onClick={() => handlePassCombat(activePlayer!.id)}
                    disabled={
                      gameState.phase === GamePhase.COMBAT_REWARDS &&
                      hasMandatoryConflictRewardUi(gameState, activePlayer!.id)
                    }
                    aria-label={combatFooterActionLabel}
                  >
                    {combatFooterActionLabel}
                  </button>
                ) : undefined
              }
            />
          )}
        </div>
      </div>
      </div>

      </div>
      </div>
      {showTurnHistoryPanel && !isDockedHistoryLayout && (
        <TurnHistory
          layout="overlay"
          turns={gameState.history}
          viewingTurnIndex={viewingTurnIndex}
          players={gameState.players}
          currentGameState={gameState}
          onTurnChange={goToTurn}
          onReturnToCurrent={returnToCurrent}
          onLoadSave={onLoadSave}
          hideLiveTurn={hideLiveTurn}
          onOpenEndgameAnalytics={() => setIsEndgameAnalyticsOpen(true)}
          onClose={() => {
            setIsTurnHistoryOpen(false)
            if (!inSandboxSetup) {
              returnToCurrent()
            }
          }}
          {...turnHistoryUndoProps}
        />
      )}
      <EndgameAnalyticsModal
        gameState={endgameOverlayState}
        analyticsSourceState={gameState}
        gameName={gameTitle}
        isVisible={isEndgameAnalyticsOpen}
        onClose={() => setIsEndgameAnalyticsOpen(false)}
        onSelectTurn={handleAnalyticsSelectTurn}
        section={analyticsSection}
        onSectionChange={setAnalyticsSection}
        activeTurnIndex={viewingTurnIndex}
      />
      <UndoConfirmDialog
        isOpen={undoToSetup || undoTargetIndex !== null}
        targetTurnIndex={undoToSetup ? 0 : (undoTargetIndex ?? 0)}
        undoSourceRowIndex={undoSourceRowIndex ?? 0}
        undoToSetup={undoToSetup}
        currentHistoryLength={gameState.history.length}
        targetState={getUndoTargetState()}
        currentState={gameState}
        onConfirm={handleUndoConfirm}
        onCancel={clearUndoState}
      />
      {redoConfirmIndex != null && !gameState.redoConflict ? (
        <EditConflictModal
          mode="confirm"
          turnLabel={getHistoryRowLabel(gameState.history, redoConfirmIndex)}
          conflict={null}
          onConfirm={confirmRedoEdit}
          onTruncate={() => setRedoConfirmIndex(null)}
          onCancel={() => setRedoConfirmIndex(null)}
        />
      ) : null}
      {gameState.redoConflict ? (
        <EditConflictModal
          mode="conflict"
          turnLabel="This turn"
          conflict={gameState.redoConflict}
          onConfirm={() => dispatch({ type: 'RESOLVE_REDO_CONFLICT', choice: 'truncate' })}
          onTruncate={() => dispatch({ type: 'RESOLVE_REDO_CONFLICT', choice: 'truncate' })}
          onBackToEdit={() => dispatch({ type: 'RESOLVE_REDO_CONFLICT', choice: 'backToEdit' })}
          onCancel={() => dispatch({ type: 'RESOLVE_REDO_CONFLICT', choice: 'restore' })}
        />
      ) : null}
      {masterstrokeSelectionRewardId && (
        <MasterstrokeFactionModal
          open={true}
          onConfirm={handleMasterstrokeFactionConfirm}
          onCancel={handleMasterstrokeSelectionCancel}
        />
      )}
      {memnonHighCouncilRewardId && (
        <MasterstrokeFactionModal
          open={true}
          onConfirm={handleMemnonHighCouncilFactionConfirm}
          onCancel={handleMemnonHighCouncilCancel}
          maxSelections={1}
        />
      )}
      {isPlayerOverviewOpen && (
        <PlayerOverviewModal
          players={displayState.players}
          factionInfluence={displayState.factionInfluence}
          factionAlliances={displayState.factionAlliances}
          gameState={displayState}
          controlMarkers={gameState.controlMarkers}
          combatTroops={displayState.combatTroops}
          combatStrength={displayState.combatStrength ?? gameState.combatStrength}
          combatPasses={gameState.combatPasses}
          activePlayerId={displayState.activePlayerId}
          firstPlayerMarker={gameState.firstPlayerMarker}
          mentatOwner={gameState.mentatOwner}
          isCombatPhase={gameState.phase === GamePhase.COMBAT}
          onClose={() => setIsPlayerOverviewOpen(false)}
        />
      )}
      </AltImagePreviewProvider>
      </PlayBoardModalProvider>
    </div>
    </TurnHistoryEditProvider>
    </TurnHistoryUndoProvider>
  )
}

function getInfiltrate(gameState: GameState): boolean {
  if (gameState.infiltrateIgnoreOccupancyOnce?.[gameState.activePlayerId]) {
    return true
  }
  return Boolean(getSelectedCard(gameState)?.infiltrate)
}

/** While choosing a board space the card stays in deck; after PLACE_AGENT it lives in playArea — check both */
function getSelectedCard(gameState: GameState): Card | null {
  const id = gameState.selectedCard
  if (id === null || id === undefined) return null
  const player = gameState.players[gameState.activePlayerId]
  if (!player) return null
  const deckIndex = gameState.selectedCardDeckIndex
  if (typeof deckIndex === 'number') {
    const atIndex = player.deck[deckIndex]
    if (atIndex?.id === id) return atIndex
  }
  return player.deck.find(c => c.id === id) ?? player.playArea.find(c => c.id === id) ?? null
}

/** Board hotspots: only while picking a space — not after agent is placed for this action (`currTurn.agentSpace`). */
function getSelectedCardAgentIcons(gameState: GameState): AgentIcon[] {
  if (gameState.currTurn?.agentSpace) return []
  if (isKwisatzSourceChoicePending(gameState)) return []
  if (gameState.expansions?.immortality && gameState.graftPair) {
    const player = gameState.players[gameState.activePlayerId]
    if (player) {
      const cards = resolveGraftCards(gameState, player)
      if (cards.length >= 2) {
        const base = computeGraftAgentIcons(cards)
        if (gameState.dispatchEnvoyActive?.[gameState.activePlayerId]) {
          return mergeDispatchEnvoyIcons(base)
        }
        return base
      }
    }
  }
  const card = getSelectedCard(gameState)
  if (!card) return []
  const base = [...card.agentIcons]
  if (gameState.dispatchEnvoyActive?.[gameState.activePlayerId]) {
    return mergeDispatchEnvoyIcons(base)
  }
  return base
}

function packIdFromSaveDoc(doc: SaveDoc): string | null {
  if (doc.setup.gamePackId) return doc.setup.gamePackId
  if (doc.setup.expansions) {
    return doc.setup.expansions.riseOfIx ? 'official/base+riseOfIx@1' : 'official/base@1'
  }
  return null
}

function App() {
  const [autoApplyMandatoryRewards] = useState(() => {
    return localStorage.getItem('myMentat.autoApplyMandatoryRewards') !== 'false'
  })
  const [showBoardInfoTips] = useState(() => getPlayBoardInfoTipsEnabled())
  const [gamePackId, setGamePackId] = useState<string>(() => resolveStoredGamePackId())
  const [gameInput, setGameInput] = useState<SaveDoc | null>(null)
  const [gameSessionKey, setGameSessionKey] = useState(0)
  const [localGameId, setLocalGameId] = useState<string | null>(null)
  const [canEdit, setCanEdit] = useState(true)
  const localGameIdRef = useRef(localGameId)
  localGameIdRef.current = localGameId
  const loadGenRef = useRef(0)

  const applySaveDoc = useCallback((doc: SaveDoc) => {
    const packId = packIdFromSaveDoc(doc)
    if (packId) setGamePackId(packId)
    setGameInput(doc)
    setGameSessionKey(k => k + 1)
  }, [])

  const adoptLocalDraft = useCallback(
    (draftId: string | null, doc: SaveDoc, editable = true) => {
      setLocalGameId(draftId)
      setActiveLocalGameId(draftId)
      setCanEdit(editable)
      applySaveDoc(doc)
    },
    [applySaveDoc]
  )

  const handleLoadSaveDoc = useCallback<LoadSaveFn>(
    (doc, source) => {
      const gen = ++loadGenRef.current
      void (async () => {
        if (source?.localGameId) {
          if (gen !== loadGenRef.current) return
          adoptLocalDraft(source.localGameId, doc, true)
          return
        }

        if (source?.serverGameId != null) {
          if (gen !== loadGenRef.current) return
          adoptLocalDraft(null, doc, source.canEdit === true)
          return
        }

        // Imported JSON → new local draft
        try {
          const record = await persistLocalDraft(doc)
          if (gen !== loadGenRef.current) return
          if (!record) return
          adoptLocalDraft(record.id, doc, true)
        } catch {
          if (gen !== loadGenRef.current) return
          adoptLocalDraft(null, doc, true)
        }
      })()
    },
    [adoptLocalDraft]
  )

  useEffect(() => {
    const ac = new AbortController()
    void (async () => {
      const activeLocalId = getActiveLocalGameId()
      if (activeLocalId) {
        try {
          const local = await getLocalGame(activeLocalId)
          if (ac.signal.aborted) return
          if (local) {
            adoptLocalDraft(local.id, local.doc, true)
            return
          }
        } catch {
          if (ac.signal.aborted) return
        }
      }

      const created = createSandboxGameInput(resolveStoredGamePackId())
      if (ac.signal.aborted) return
      adoptLocalDraft(null, created, true)
    })()
    return () => ac.abort()
  }, [adoptLocalDraft])

  useEffect(() => {
    localStorage.setItem('myMentat.autoApplyMandatoryRewards', autoApplyMandatoryRewards ? 'true' : 'false')
  }, [autoApplyMandatoryRewards])

  useEffect(() => {
    setPlayBoardInfoTipsEnabled(showBoardInfoTips)
  }, [showBoardInfoTips])

  useEffect(() => {
    localStorage.setItem(GAME_PACK_STORAGE_KEY, gamePackId)
  }, [gamePackId])

  // iOS Safari (in-browser): fixed bottom UIs anchor to the layout viewport, which extends below
  // the visible area when chrome shows. Installed PWAs must not apply that gap — it recreates
  // the browser letterboxing. Shift up only while running in a browser tab.
  useLayoutEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    let frame = 0
    const sync = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (isFillScreenDisplay()) {
          document.documentElement.style.setProperty('--vv-layout-gap-bottom', '0px')
          return
        }
        // iOS Chrome sometimes reports transient visualViewport sizes; absurd gaps break fixed footers
        // and can leave the playing area blank after closing a modal.
        if (!vv.height || vv.height < 80) {
          document.documentElement.style.setProperty('--vv-layout-gap-bottom', '0px')
          return
        }
        const raw = Math.max(0, window.innerHeight - vv.offsetTop - vv.height)
        const gapBottom =
          raw > window.innerHeight * 0.34 ? 0 : Math.min(raw, 160)
        document.documentElement.style.setProperty('--vv-layout-gap-bottom', `${gapBottom}px`)
      })
    }
    sync()
    vv.addEventListener('resize', sync)
    vv.addEventListener('scroll', sync)
    window.addEventListener('resize', sync)
    window.addEventListener('orientationchange', sync)
    return () => {
      cancelAnimationFrame(frame)
      vv.removeEventListener('resize', sync)
      vv.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
      window.removeEventListener('orientationchange', sync)
      document.documentElement.style.removeProperty('--vv-layout-gap-bottom')
    }
  }, [])

  const replaceCurrentSandbox = (selectedGamePackId: string, _mode: 'reset' | 'new' = 'reset') => {
    setGamePackId(selectedGamePackId)
    const doc = createSandboxGameInput(selectedGamePackId, {
      id: gameInput?.meta.id,
    })
    const previousId = localGameIdRef.current
    if (previousId) {
      void deleteLocalGame(previousId).catch(() => {
        /* ignore */
      })
    }
    adoptLocalDraft(null, doc, true)
  }

  const handleSandboxBegun = useCallback((doc: SaveDoc) => {
    void (async () => {
      const gen = ++loadGenRef.current
      try {
        const record = await persistLocalDraft(doc, localGameIdRef.current)
        if (gen !== loadGenRef.current) return
        if (!record) return
        setLocalGameId(record.id)
        setActiveLocalGameId(record.id)
      } catch {
        /* quota / private mode: keep playing in memory */
      }
    })()
  }, [])

  return (
    <div className="app">
      <PwaPrompt />
      <WelcomeModal />

      {!gameInput && (
        <p className="app-loading-game">Loading game…</p>
      )}

      {gameInput && (
        <GameProvider key={gameSessionKey} gameInput={gameInput} canEdit={canEdit}>
          <LocalGameAutosave localGameId={canEdit ? localGameId : null} />
          <GameContent
            autoApplyMandatoryRewards={autoApplyMandatoryRewards}
            showBoardInfoTips={showBoardInfoTips}
            gamePackId={gamePackId}
            onRestartSandbox={packId => replaceCurrentSandbox(packId, 'reset')}
            onStartNewSandbox={() => replaceCurrentSandbox(gamePackId, 'new')}
            onLoadSave={handleLoadSaveDoc}
            onSandboxBegun={handleSandboxBegun}
            canEdit={canEdit}
          />
        </GameProvider>
      )}
    </div>
  )
}

export default App
