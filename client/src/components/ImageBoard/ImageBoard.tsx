import React, { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  SpaceProps,
  AgentIcon,
  Player,
  ConflictCard,
  MakerSpace,
  Card,
  GameState,
  GamePhase,
  FactionType,
  ControlMarkerType,
  PlayerColor,
} from '../../types/GameTypes'
import { BOARD_SPACES, FOLDSPACE_BOARD_SPACE_ID } from '../../data/boardSpaces'
import {
  CHOAM_OVERLAY_SRC,
  DEFAULT_BOARD_IMAGE,
  MENTAT_TAKEN_ROI_SRC,
  MENTAT_TAKEN_SRC,
} from '../../data/boardAssets'
import {
  BOARD_HOTSPOTS_FOR_EXPANSIONS,
  layoutAgentAnchorPercent,
  layoutHotspotPercent,
  layoutInnerRectPercent,
  markerAnchorsForExpansions,
} from '../../data/boardHotspots'
import {
  choamOverlayRectFor,
  dreadnoughtControlPointsFor,
  shippingTrackAnchorsFor,
} from '../../data/expansionBoardMarkers'
import {
  IX_TECH_TILE_RECTS,
  isIxOverlaySpaceId,
  layoutIxBoardOnStage,
  layoutIxLocalPointPercent,
} from '../../data/ixBoardAnchors'
import { SpiceAmountBadge } from '../SpiceAmountBadge/SpiceAmountBadge'
import {
  INFLUENCE_TRACKS,
  VP_LANES,
  BOARD_MARKER_VP_MAX_STEPS,
  HIGH_COUNCIL_SLOTS,
  CONFLICT_CARD_RECT,
  BOARD_DECKS_BUTTON_ANCHOR,
  COMBAT_RANK_STRIP_RECT,
  PLAY_CONFLICT_CARD_RECT,
  PLAY_COMBAT_RANK_STRIP_RECT,
  COMBAT_RING_ANCHORS,
  COMBAT_AREA_BOUNDS,
  CONTROL_MARKER_POINTS,
  BONUS_SPICE_ANCHORS,
  conflictCardImageSrc,
  clampInfluenceStep,
  clampVpStep,
  INFLUENCE_TRACK_AREAS,
  influenceTrackAreaRect,
  SNOOPER_TOKEN_ANCHORS,
  snooperTokenPoint,
  snooperTokenHeightPercent,
  mentatAvailabilityPoint,
  swordmasterEligibilityPoint,
  foldspaceDeckCountPoint,
  stagePoint,
  stageRect,
} from '../../data/boardMarkerAnchors'
import { isTessiaLeader, hasOnTrackSnooper } from '../../data/leaderAbilities/tessiaSnoopers'
import { listBoardDeckPiles } from '../../utils/boardDeckPiles'
import BoardDecksModal from './BoardDecksModal'
import type { InfluenceBoardMode } from '../../utils/influenceBoardChoice'
import SellMelangePopup from '../SellMelangePopup/SellMelangePopup'
import BoardAgentFigure from '../AgentIcon/AgentIcon'
import BoardVisitHeatmapOverlay from './BoardVisitHeatmapOverlay'
import ControlMarkerIcon from '../ControlMarkerIcon/ControlMarkerIcon'
import DreadnoughtIcon from '../DreadnoughtIcon/DreadnoughtIcon'
import { canPlaceDespiteOccupancy } from '../../data/leaderAbilities/helenaUnblockedAgents'
import { getEffectiveSolariCost } from '../../data/leaderAbilities/letoLandsraadDiscount'
import {
  canPlayerVisitBoardSpaceOnce,
  isBoardSpaceAvailableForExpansions,
  isMentatAvailableOnBoard,
  playersEligibleForSwordmaster,
} from '../../data/boardSpaceAvailability'
import { getTotalVictoryPoints } from '../../utils/influenceVictoryPoints'
import { highCouncilSlotAssignments } from '../../utils/highCouncilDisplay'
import BoardTracker from './BoardTracker'
import { withImageZoomHint } from '../AltImagePreview/imageZoomHint'
import CombatAreaCluster, {
  type CombatDreadnoughtDeployProps,
  type CombatSpecimenDeployProps,
  type CombatTroopDeployProps,
  type DesktopPlayAreaLayout,
} from './CombatAreaCluster'
import CombatRankStrip, { type DesertAmbushRetreatActions } from './CombatRankStrip'
import IxBoardOverlay, { type IxBoardPlacement } from './IxBoardOverlay'
import BeneTleilaxBoardOverlay from './BeneTleilaxBoardOverlay'
import SandboxSetupHint from '../SandboxSetupHint/SandboxSetupHint'
import { expansionOverlaysFor } from '../../expansions/registry'
import { DEFAULT_PLAYER_COLORS, playerColorHex, playerMarkerHex } from '../../utils/playerColors'
import { areAllLeadersAssigned } from '../../data/leaders'
import '../SandboxSessionBar/SandboxSessionBar.css'
import './ImageBoard.css'

interface SellMelangeData {
  spiceCost: number
  solariReward: number
}

type ExtraSpaceData = SellMelangeData | undefined

function BoardConflictFace({
  conflict,
  imgFailed,
  onImgError,
  emptyLabel,
}: {
  conflict?: ConflictCard | null
  imgFailed: boolean
  onImgError: () => void
  emptyLabel: string
}) {
  const hasConflict = Boolean(conflict && conflict.id > 0)
  const imgSrc = hasConflict && conflict ? conflictCardImageSrc(conflict.id) : null
  if (hasConflict && imgSrc && !imgFailed) {
    return (
      <img
        className="image-board__conflict-card-img"
        src={imgSrc}
        alt={conflict?.name}
        draggable={false}
        data-preview-src={imgSrc}
        onError={onImgError}
      />
    )
  }
  if (hasConflict && conflict) {
    return (
      <div className="image-board__conflict-fallback">
        <span className="image-board__conflict-tier">T{conflict.tier}</span>
        <span className="image-board__conflict-name">{conflict.name}</span>
      </div>
    )
  }
  return (
    <div className="image-board__conflict-placeholder">
      <span>{emptyLabel}</span>
    </div>
  )
}

interface ImageBoardProps {
  currentPlayer: number
  highlightedAreas: AgentIcon[]
  infiltrate: boolean
  onSpaceClick: (spaceId: number, extraData?: ExtraSpaceData) => void
  occupiedSpaces: { [key: number]: number[] }
  canPlaceAgent: boolean
  combatTroops: Record<number, number>
  players: Player[]
  factionInfluence: { [key: string]: { [key: number]: number } }
  currentConflict?: ConflictCard
  bonusSpice: { [key: string]: number }
  recallMode?: boolean
  /** Urgent Mission: these occupied spaces are the recall choices. */
  agentRecallSpaceIds?: number[]
  onAgentRecallSpaceSelect?: (spaceId: number) => void
  /** Shown above the board during Kwisatz recall / agent-source steps. */
  placementPrompt?: string | null
  /** Kwisatz Haderach: ignore influence requirements (not spice/solari/water costs). */
  ignoreSpaceRequirements?: boolean
  voiceSelectionActive?: boolean
  onVoiceSpaceSelect?: (spaceId: number) => void
  blockedSpaces?: Array<{ spaceId: number; playerId: number }>
  /** Full state for VP totals and High Council seat order (use display snapshot when viewing history). */
  gameStateForMarkers: GameState
  combatStrength: Record<number, number>
  controlMarkers: Record<ControlMarkerType, number | null>
  /** When viewing turn history, outline the board space where this turn's agent was placed. */
  historyHighlightSpaceId?: number | null
  /** During an edit, orange reminder of the space used on the original turn. */
  redoReminderSpaceId?: number | null
  /** Active-player troop deploy controls; rendered in seat Play/End Turn chrome. */
  troopDeploy?: CombatTroopDeployProps
  dreadnoughtDeploy?: CombatDreadnoughtDeployProps
  specimenDeploy?: CombatSpecimenDeployProps
  /** Apply / Cancel under the deploy dock while editing a past deployment. */
  deployEditFooter?: React.ReactNode
  /** Pencil on the viewed turn's Deployed gain. */
  onEditDeployment?: () => void
  /** Sandbox setup turn: conflict slot and player quadrants become configuration targets. */
  sandboxSetup?: {
    onConflictClick: () => void
    onPlayerClick: (playerId: number) => void
    onTechTilesClick?: () => void
    sandboxTechRequiredFilledStacks?: number
  }
  /** Open previous-conflict discard (sandbox edit or play viewer). */
  onConflictDiscardClick?: () => void
  /** Tap faction influence tracks (e.g. Shifting Allegiances). */
  influenceSelection?: {
    mode: InfluenceBoardMode
    amount: number
    selectableFactions: FactionType[]
    disabledFactions: FactionType[]
    prompt?: string | null
    onFactionSelect: (faction: FactionType) => void
  }
  /** Sandbox tutorial messages (SandboxSetupHint callouts on the board). */
  showBoardInfoTips?: boolean
  /** Desktop: Ix panel docked beside board; mobile: embedded on board art. */
  ixBoardPlacement?: IxBoardPlacement
  /** Desktop: leader cluster on board; mobile: horizontal strip below the board; desktop dock: under Ix. */
  combatAreaPlacement?: 'overlay' | 'below' | 'dock'
  /** Rise of Ix — player may click a face-up tech tile on the Ix board to acquire. */
  pendingAcquireTech?: GameState['pendingAcquireTech']
  onTechTileAcquire?: (stackIndex: number) => void
  /** Birds-eye turn chrome on combat seats (3b mobile / 6 desktop). */
  birdseyeMode?: 'mobile3b' | 'desktop6' | null
  birdseyeActions?: import('./CombatSeatTurnChrome').BirdseyeSeatActions | null
  birdseyeGainsByPlayer?: import('./CombatAreaCluster').BirdseyeSeatGainsMap
  birdseyeTroopsDeployed?: number
  birdseyeDreadnoughtsDeployed?: number
  /** Immortality — specimens deployed from the Axolotl tanks this turn. */
  birdseyeSpecimensDeployed?: number
  birdseyeTroopsRetreated?: number
  birdseyeIsHistoryView?: boolean
  birdseyeInteractionsHostRef?: (el: HTMLDivElement | null) => void
  /** Live Test of Humanity prompts under other leaders. */
  testOfHumanity?: import('./CombatAreaCluster').TestOfHumanitySeatPrompt | null
  /** Desert Ambush: force-retreat buttons in each opponent's play area. */
  desertAmbush?: DesertAmbushRetreatActions
  /** Desktop: Imperium row sits above the board, board-width only. */
  imperiumRowSlot?: ReactNode
  /** Horizontal play-area: expansions / setup sit above the right column only. */
  playAreaTopSlot?: ReactNode
  desktopPlayAreaLayout?: DesktopPlayAreaLayout
  onDesktopPlayAreaLayoutChange?: (layout: DesktopPlayAreaLayout) => void
  /** Endgame: show a button under "Board decks & discards" to reopen the results modal. */
  showEndgameToggle?: boolean
  onOpenEndgame?: () => void
  /** Endgame: open the intrigue reveal picker for a player. */
  onRevealEndgameIntrigue?: (playerId: number) => void
  /** Endgame: confirm a player's reveal. */
  onConfirmEndgameReveal?: (playerId: number) => void
  /** Endgame: open the analytics panel (covers the right side). */
  onOpenEndgameAnalytics?: () => void
  /** Live state for the board-visit heatmap overlay (analytics modal on Board Visits). */
  boardVisitHeatmapState?: GameState | null
}

const FACTIONS: FactionType[] = [
  FactionType.EMPEROR,
  FactionType.SPACING_GUILD,
  FactionType.BENE_GESSERIT,
  FactionType.FREMEN,
]

/** Same path as The Voice cards in `cards.ts` — small board marker for blocked spaces */
const VOICE_CARD_IMAGE_SRC = 'imperium_row/the_voice.avif'

/** Map inner-board percent rect to CSS % on the full stage. */
function percentToStyle(rect: { left: number; top: number; width: number; height: number }) {
  return {
    left: `${rect.left}%`,
    top: `${rect.top}%`,
    width: `${rect.width}%`,
    height: `${rect.height}%`,
  }
}

function playerIdMarkerHex(playerId: number, playersById: Map<number, Player>): string {
  const player = playersById.get(playerId)
  if (player) return playerMarkerHex(player)
  const fallback = DEFAULT_PLAYER_COLORS[playerId]
  return fallback ? playerColorHex(fallback) : '#888'
}

const ImageBoard: React.FC<ImageBoardProps> = ({
  currentPlayer,
  highlightedAreas,
  infiltrate,
  onSpaceClick,
  occupiedSpaces,
  canPlaceAgent,
  combatTroops,
  players,
  factionInfluence,
  currentConflict,
  bonusSpice,
  recallMode = false,
  agentRecallSpaceIds,
  onAgentRecallSpaceSelect,
  placementPrompt = null,
  ignoreSpaceRequirements = false,
  voiceSelectionActive = false,
  onVoiceSpaceSelect,
  blockedSpaces = [],
  gameStateForMarkers,
  combatStrength,
  controlMarkers,
  historyHighlightSpaceId = null,
  redoReminderSpaceId = null,
  troopDeploy,
  dreadnoughtDeploy,
  specimenDeploy,
  deployEditFooter,
  onEditDeployment,
  sandboxSetup,
  influenceSelection,
  showBoardInfoTips = true,
  ixBoardPlacement = 'embedded',
  combatAreaPlacement = 'overlay',
  pendingAcquireTech,
  onTechTileAcquire,
  birdseyeMode = null,
  birdseyeActions = null,
  birdseyeGainsByPlayer,
  birdseyeTroopsDeployed = 0,
  birdseyeDreadnoughtsDeployed = 0,
  birdseyeSpecimensDeployed = 0,
  birdseyeTroopsRetreated = 0,
  birdseyeIsHistoryView = false,
  birdseyeInteractionsHostRef,
  testOfHumanity = null,
  desertAmbush,
  imperiumRowSlot,
  playAreaTopSlot,
  desktopPlayAreaLayout,
  onDesktopPlayAreaLayoutChange,
  showEndgameToggle = false,
  onOpenEndgame,
  onRevealEndgameIntrigue,
  onConfirmEndgameReveal,
  onOpenEndgameAnalytics,
  boardVisitHeatmapState = null,
}) => {
  const boardMediaRef = useRef<HTMLDivElement>(null)
  const boardStageRef = useRef<HTMLDivElement>(null)
  const [showSellMelangePopup, setShowSellMelangePopup] = useState(false)
  const [selectedSpaceId, setSelectedSpaceId] = useState<number | null>(null)
  const [imgError, setImgError] = useState(false)
  const [conflictImgFailed, setConflictImgFailed] = useState(false)
  const [boardDecksOpen, setBoardDecksOpen] = useState(false)

  useEffect(() => {
    setConflictImgFailed(false)
  }, [currentConflict?.id])

  const blockedSpaceMap = new Map<number, number>()
  blockedSpaces.forEach(entry => blockedSpaceMap.set(entry.spaceId, entry.playerId))

  const riseOfIx = Boolean(gameStateForMarkers.expansions?.riseOfIx)
  const immortality = Boolean(gameStateForMarkers.expansions?.immortality)
  const expansions = gameStateForMarkers.expansions
  const boardSet = gameStateForMarkers.boardSet ?? 'imperium'
  const expansionOverlays = expansions ? expansionOverlaysFor(expansions, boardSet) : []
  const choamOverlayRect = choamOverlayRectFor(expansions)
  const shippingTrackAnchors = shippingTrackAnchorsFor(expansions)
  const dreadnoughtControlPoints = dreadnoughtControlPointsFor(expansions)
  const ixBoardDocked = riseOfIx && ixBoardPlacement === 'docked'
  const combatAreaDocked = combatAreaPlacement === 'dock'
  const combatAreaBelow = combatAreaPlacement === 'below'
  const sidePanelDocked = ixBoardDocked || combatAreaDocked
  const showSandboxSetupHints = Boolean(showBoardInfoTips && sandboxSetup)
  const sandboxImperiumRequiredCount = 5
  const showImperiumRowSandboxHint = Boolean(
    showSandboxSetupHints &&
      gameStateForMarkers.imperiumRow.length < sandboxImperiumRequiredCount
  )
  const showTleilaxuRowSandboxHint = Boolean(
    showSandboxSetupHints &&
      immortality &&
      (gameStateForMarkers.tleilaxuRow?.length ?? 0) < 2
  )
  /** Immortality: hints sit under each row, not the full board. */
  const alignRowHintsToCards = immortality
  const [rowHintLayout, setRowHintLayout] = useState<{
    imperiumLeft: string
    imperiumMaxWidth: string
    tleilaxuLeft: string
    tleilaxuMaxWidth: string
    tleilaxuOneLine: boolean
  } | null>(null)

  useLayoutEffect(() => {
    if (!alignRowHintsToCards) {
      setRowHintLayout(null)
      return
    }
    const stage = boardStageRef.current
    if (!stage) return

    const measure = () => {
      const root = stage.closest('.game-container') ?? document
      const layer = stage.querySelector('.image-board__tutorial-messages-layer')
      const imperium = root.querySelector('.imperium-section:not(.immortality-row)')
      const tleilaxu = root.querySelector('.immortality-row')
      if (!imperium || !layer) return
      const layerRect = layer.getBoundingClientRect()
      if (layerRect.width <= 0) return
      const visibleRight = Math.min(layerRect.right, window.innerWidth)
      const imperiumRect = imperium.getBoundingClientRect()
      const tleilaxuRect = tleilaxu?.getBoundingClientRect()
      const rowLeft = tleilaxuRect ? tleilaxuRect.left : visibleRight
      const roomFromRow = Math.max(0, visibleRight - rowLeft)
      const tleilaxuOneLine = roomFromRow >= 240
      const tleilaxuRoom = tleilaxuOneLine ? roomFromRow : Math.min(148, Math.max(roomFromRow, 132))
      const tleilaxuLeftPx = tleilaxuOneLine
        ? rowLeft
        : Math.max(layerRect.left, visibleRight - tleilaxuRoom - 4)
      const pct = (px: number) => `${((px - layerRect.left) / layerRect.width) * 100}%`
      // The imperium section can be narrow (the Tleilaxu row shares the strip), which
      // squeezed the centred hint into a tall, skinny box. Size it to the room around
      // its centre instead, capped so a long label never spans the whole board.
      const imperiumCenterPx = imperiumRect.left + imperiumRect.width / 2
      const imperiumRoomPx = Math.max(
        0,
        2 * Math.min(imperiumCenterPx - layerRect.left, visibleRight - imperiumCenterPx) - 8
      )
      const next = {
        imperiumLeft: pct(imperiumCenterPx),
        imperiumMaxWidth: `${Math.min(imperiumRoomPx, 420)}px`,
        tleilaxuLeft: pct(tleilaxuLeftPx),
        tleilaxuMaxWidth: `${tleilaxuRoom}px`,
        tleilaxuOneLine,
      }
      setRowHintLayout(prev =>
        prev?.imperiumLeft === next.imperiumLeft &&
        prev.imperiumMaxWidth === next.imperiumMaxWidth &&
        prev.tleilaxuLeft === next.tleilaxuLeft &&
        prev.tleilaxuMaxWidth === next.tleilaxuMaxWidth &&
        prev.tleilaxuOneLine === next.tleilaxuOneLine
          ? prev
          : next
      )
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    const root = stage.closest('.game-container') ?? document
    const imperium = root.querySelector('.imperium-section:not(.immortality-row)')
    const tleilaxu = root.querySelector('.immortality-row')
    if (imperium) observer.observe(imperium)
    if (tleilaxu) observer.observe(tleilaxu)
    const tleilaxuHint = stage.querySelector('.sandbox-setup-hint--tleilaxu-row')
    if (tleilaxuHint) observer.observe(tleilaxuHint)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [alignRowHintsToCards, showImperiumRowSandboxHint, showTleilaxuRowSandboxHint])
  const boardHotspots = BOARD_HOTSPOTS_FOR_EXPANSIONS(gameStateForMarkers.expansions)
  const markerAnchors = markerAnchorsForExpansions(gameStateForMarkers.expansions).filter(
    anchor => !ixBoardDocked || !isIxOverlaySpaceId(anchor.spaceId)
  )

  const agentRecallSpaceIdSet = new Set(agentRecallSpaceIds ?? [])
  const agentRecallActive = agentRecallSpaceIdSet.size > 0
  const boardRecallActive = recallMode || agentRecallActive
  const isRecallTargetSpace = (spaceId: number): boolean => {
    if (agentRecallActive) return agentRecallSpaceIdSet.has(spaceId)
    if (recallMode) return Boolean(occupiedSpaces[spaceId]?.includes(currentPlayer))
    return false
  }

  const canPayCosts = (space: SpaceProps): boolean => {
    if (boardRecallActive) return isRecallTargetSpace(space.id)
    const player = players.find(p => p.id === currentPlayer)
    if (!player) return false
    if (!isBoardSpaceAvailableForExpansions(space, gameStateForMarkers.expansions)) {
      return false
    }
    if (!canPlayerVisitBoardSpaceOnce(space, player)) return false
    if (occupiedSpaces[space.id]?.length > 0 && !infiltrate && !canPlaceDespiteOccupancy(space, player)) return false
    if (space.requiresInfluence && !ignoreSpaceRequirements) {
      const playerInfluence = factionInfluence[space.requiresInfluence.faction]?.[currentPlayer] || 0
      if (playerInfluence < space.requiresInfluence.amount) return false
    }
    if (space.cost) {
      const effectiveSolari = getEffectiveSolariCost(space, player)
      if (effectiveSolari > 0 && player.solari < effectiveSolari) return false
      if (space.cost.spice && player.spice < space.cost.spice) return false
      if (space.cost.water && player.water < space.cost.water) return false
    }
    return true
  }

  const handleSpaceClick = (spaceId: number) => {
    if (influenceSelection) return
    if (agentRecallActive) {
      if (agentRecallSpaceIdSet.has(spaceId)) onAgentRecallSpaceSelect?.(spaceId)
      return
    }
    if (voiceSelectionActive && onVoiceSpaceSelect) {
      onVoiceSpaceSelect(spaceId)
      return
    }

    const space = BOARD_SPACES.find(s => s.id === spaceId)
    if (space?.specialEffect === 'sellMelange') {
      if (riseOfIx) return
      setSelectedSpaceId(spaceId)
      setShowSellMelangePopup(true)
      return
    }
    onSpaceClick(spaceId)
  }

  const handleSellMelangeOptionSelect = (option: { spiceCost: number; solariReward: number }) => {
    if (selectedSpaceId) {
      onSpaceClick(selectedSpaceId, option)
      setShowSellMelangePopup(false)
      setSelectedSpaceId(null)
    }
  }

  const isSpaceEnabled = (space: SpaceProps): boolean => {
    if (influenceSelection) return false
    if (boardRecallActive) return isRecallTargetSpace(space.id)
    if (voiceSelectionActive) return true
    const blockedBy = blockedSpaceMap.get(space.id)
    const isBlockedForCurrent = typeof blockedBy === 'number' && blockedBy !== currentPlayer
    if (isBlockedForCurrent) return false
    return Boolean(canPayCosts(space) && canPlaceAgent && highlightedAreas?.includes(space.agentIcon))
  }

  const spaceMap = new Map<number, SpaceProps>()
  BOARD_SPACES.forEach(s => spaceMap.set(s.id, s))

  const boardImageSrc =
    (import.meta.env.VITE_BOARD_IMAGE as string | undefined)?.trim() || DEFAULT_BOARD_IMAGE

  const hotspotDebug =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).has('hotspotDebug')

  const markerDebug =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).has('markerDebug')

  const playersSorted = [...players].sort((a, b) => a.id - b.id)
  const playerById = new Map(players.map(p => [p.id, p]))
  const handleInfluenceFactionPick = (faction: FactionType) => {
    if (!influenceSelection) return
    influenceSelection.onFactionSelect(faction)
  }

  const seatSlots = highCouncilSlotAssignments(
    players,
    gameStateForMarkers.highCouncilSeatOrder
  )

  const loggingLayout = !sandboxSetup
  const boardDecksPoint = stagePoint(BOARD_DECKS_BUTTON_ANCHOR.x, BOARD_DECKS_BUTTON_ANCHOR.y)
  const conflictBox = stageRect(loggingLayout ? PLAY_CONFLICT_CARD_RECT : CONFLICT_CARD_RECT)
  const rankStripBox = stageRect(loggingLayout ? PLAY_COMBAT_RANK_STRIP_RECT : COMBAT_RANK_STRIP_RECT)
  const hasConflict = Boolean(currentConflict && currentConflict.id > 0)
  const inActivePlay =
    players.length > 0 &&
    !gameStateForMarkers.sandboxSetup &&
    gameStateForMarkers.phase !== GamePhase.ROUND_START
  const showConflictPanel = hasConflict || Boolean(sandboxSetup)
  const showCombatArea = showConflictPanel || inActivePlay
  const combatAreaOffBoard = combatAreaBelow || combatAreaDocked

  const ixHistoryHighlightSpaceId =
    riseOfIx &&
    historyHighlightSpaceId != null &&
    isIxOverlaySpaceId(historyHighlightSpaceId)
      ? historyHighlightSpaceId
      : null
  const ixRedoReminderSpaceId =
    riseOfIx &&
    redoReminderSpaceId != null &&
    isIxOverlaySpaceId(redoReminderSpaceId)
      ? redoReminderSpaceId
      : null
  const historyHighlightHotspot =
    historyHighlightSpaceId != null && ixHistoryHighlightSpaceId == null
      ? boardHotspots.find(h => h.spaceId === historyHighlightSpaceId)
      : undefined
  const historyHighlightBox = historyHighlightHotspot
    ? layoutHotspotPercent(historyHighlightHotspot)
    : null
  const redoReminderHotspot =
    redoReminderSpaceId != null && !isIxOverlaySpaceId(redoReminderSpaceId)
      ? boardHotspots.find(h => h.spaceId === redoReminderSpaceId)
      : undefined
  const redoReminderBox = redoReminderHotspot ? layoutHotspotPercent(redoReminderHotspot) : null

  const trackerInspectMode = hotspotDebug || markerDebug
  const agentPlacedThisTurn = Boolean(
    gameStateForMarkers.currTurn?.agentSpaceId ?? gameStateForMarkers.currTurn?.agentSpace
  )

  const rootClass = [
    'image-board',
    sidePanelDocked ? 'image-board--with-side-dock' : '',
    ixBoardDocked ? 'image-board--with-ix-dock' : '',
    agentPlacedThisTurn && !agentRecallActive ? 'image-board--agent-placed' : '',
    hotspotDebug ? 'image-board--hotspot-debug' : '',
    markerDebug ? 'image-board--marker-debug' : '',
    trackerInspectMode ? 'image-board--tracker-inspect' : '',
  ]
    .filter(Boolean)
    .join(' ')

  /**
   * Embedded sandbox tech-tile hint. It floats just above the Ix board, but the Bene
   * Tleilax preview (Immortality) overlaps that spot and paints above the Ix overlay.
   * Render it in the board tutorial layer instead so it stays in front of the preview
   * while keeping its Y position just above the RoI board.
   */
  const techTileRequiredStacks = sandboxSetup?.sandboxTechRequiredFilledStacks ?? 3
  const techTileFaceUpCount = (gameStateForMarkers.ixBoard?.stacks ?? []).filter(
    stack => stack[0]
  ).length
  const showEmbeddedTechTileSandboxHint = Boolean(
    showSandboxSetupHints &&
      sandboxSetup?.onTechTilesClick &&
      !ixBoardDocked &&
      techTileRequiredStacks > 0 &&
      techTileFaceUpCount < techTileRequiredStacks
  )
  const techTileHintPoint = layoutIxLocalPointPercent(
    (IX_TECH_TILE_RECTS[0]?.left ?? 56) + 35,
    (IX_TECH_TILE_RECTS[0]?.top ?? 5) - 25
  )

  const ixBoardOverlay =
    riseOfIx ? (
      <IxBoardOverlay
        players={players}
        occupiedSpaces={occupiedSpaces}
        stacks={gameStateForMarkers.ixBoard?.stacks ?? [[], [], []]}
        onSpaceClick={handleSpaceClick}
        isSpaceEnabled={space => isSpaceEnabled(space)}
        recallActive={boardRecallActive}
        agentRecallActive={agentRecallActive}
        isRecallTargetSpace={isRecallTargetSpace}
        highlightedAreas={highlightedAreas}
        canPlaceAgent={canPlaceAgent}
        hotspotDebug={hotspotDebug}
        blockedSpaceMap={blockedSpaceMap}
        placement={ixBoardPlacement}
        historyHighlightSpaceId={ixHistoryHighlightSpaceId}
        redoReminderSpaceId={ixRedoReminderSpaceId}
        sandboxTechSetup={
          sandboxSetup?.onTechTilesClick
            ? {
                onConfigure: sandboxSetup.onTechTilesClick,
                requiredFilledStacks: sandboxSetup.sandboxTechRequiredFilledStacks ?? 3,
                showSetupHint: showSandboxSetupHints,
                renderHint: ixBoardDocked,
              }
            : undefined
        }
        currentPlayerId={currentPlayer}
        techAcquire={
          pendingAcquireTech
            ? {
                playerId: pendingAcquireTech.playerId,
                discount: pendingAcquireTech.discount,
                paySolariInsteadOfSpice: pendingAcquireTech.paySolariInsteadOfSpice,
              }
            : undefined
        }
        onTechTileAcquire={onTechTileAcquire}
      />
    ) : null

  const beneTleilaxBoardOverlay = immortality ? (
    <BeneTleilaxBoardOverlay currentPlayerId={currentPlayer} placement="embedded" markerDebug={markerDebug} />
  ) : null

  /**
   * Bene Tleilax preview sits on the board art (not the side dock).
   * - Immortality only: reuse the Rise of Ix panel slot.
   * - With Rise of Ix: sit just above the embedded Ix board, centred on it.
   */
  const beneTleilaxEmbedRect = (() => {
    const aspect = 1676 / 1184
    const ix = layoutIxBoardOnStage()
    if (!riseOfIx) {
      return { left: ix.left, top: ix.top, width: ix.width, height: ix.width / aspect }
    }
    const width = 20
    const height = width / aspect
    return {
      left: ix.left + (ix.width - width),
      top: ix.top - height,
      width,
      height,
    }
  })()

  const combatAreaCluster =
    showCombatArea ? (
      <CombatAreaCluster
        players={players}
        activePlayerId={currentPlayer}
        gameState={gameStateForMarkers}
        modalContainerRef={boardMediaRef}
        riseOfIx={riseOfIx}
        firstPlayerMarker={gameStateForMarkers.firstPlayerMarker}
        mentatOwner={gameStateForMarkers.mentatOwner}
        layout={combatAreaBelow ? 'row' : combatAreaDocked ? 'column' : 'grid'}
        gridHeightPercent={combatAreaOffBoard ? undefined : COMBAT_AREA_BOUNDS.height}
        onPlayerSelect={
          sandboxSetup ? player => sandboxSetup.onPlayerClick(player.id) : undefined
        }
        birdseyeMode={birdseyeMode}
        birdseyeActions={birdseyeActions}
        birdseyeGainsByPlayer={birdseyeGainsByPlayer}
        birdseyeTroopsDeployed={birdseyeTroopsDeployed}
        birdseyeDreadnoughtsDeployed={birdseyeDreadnoughtsDeployed}
        birdseyeSpecimensDeployed={birdseyeSpecimensDeployed}
        birdseyeTroopsRetreated={birdseyeTroopsRetreated}
        birdseyeIsHistoryView={birdseyeIsHistoryView}
        birdseyeInteractionsHostRef={birdseyeInteractionsHostRef}
        testOfHumanity={testOfHumanity}
        desertAmbush={desertAmbush}
        onRevealEndgameIntrigue={onRevealEndgameIntrigue}
        onConfirmEndgameReveal={onConfirmEndgameReveal}
        onOpenEndgameAnalytics={onOpenEndgameAnalytics}
        troopDeploy={troopDeploy}
        dreadnoughtDeploy={dreadnoughtDeploy}
        specimenDeploy={specimenDeploy}
        deployEditFooter={deployEditFooter}
        onEditDeployment={onEditDeployment}
        desktopPlayAreaLayout={desktopPlayAreaLayout}
        onDesktopPlayAreaLayoutChange={onDesktopPlayAreaLayoutChange}
        className={[
          'image-board__combat-area-cluster',
          combatAreaBelow ? 'image-board__combat-area-cluster--below' : '',
          combatAreaDocked ? 'image-board__combat-area-cluster--docked' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        data-marker="combat-area"
        style={
          combatAreaOffBoard
            ? undefined
            : (() => {
                const area = stageRect(COMBAT_AREA_BOUNDS)
                return {
                  left: `${area.left}%`,
                  top: `${area.top}%`,
                  width: `${area.width}%`,
                  height: `${area.height}%`,
                }
              })()
        }
      />
    ) : null

  const combatRankStripProps = {
    players,
    troops: combatTroops,
    specimens: immortality ? (gameStateForMarkers.combatSpecimens ?? {}) : undefined,
    strength: combatStrength,
    activePlayerId: currentPlayer,
    riseOfIx,
  }

  // Ranking boxes start once logging begins. Setup keeps the conflict picker only.
  const combatRankStrip =
    showCombatArea && loggingLayout ? (
      <CombatRankStrip
        {...combatRankStripProps}
        className="image-board__combat-rank-strip"
        style={percentToStyle(rankStripBox)}
      />
    ) : null

  const boardStage = (
    <div className="image-board__stage" ref={boardStageRef}>
      <div className="image-board__media" ref={boardMediaRef}>
          {imgError ? (
            <div
              className="image-board__fallback"
              role="img"
              aria-label="Game board (no image file)"
            />
          ) : (
            <img
              className="image-board__img"
              src={boardImageSrc}
              alt="Dune: Imperium game board"
              draggable={false}
              fetchPriority="high"
              decoding="async"
              onError={() => setImgError(true)}
            />
          )}

          {choamOverlayRect && (
            <img
              className="image-board__choam-overlay"
              src={CHOAM_OVERLAY_SRC}
              alt="CHOAM overlay"
              draggable={false}
              style={percentToStyle(layoutInnerRectPercent(choamOverlayRect))}
            />
          )}

          {riseOfIx && !ixBoardDocked && ixBoardOverlay}

          {expansionOverlays.map(overlay => (
            <img
              key={overlay.id}
              className="image-board__expansion-overlay"
              src={`/${overlay.src}`}
              alt=""
              draggable={false}
              style={percentToStyle(layoutInnerRectPercent(overlay.rect))}
            />
          ))}

          {immortality ? (
            <div
              className="image-board__immortality-embed"
              style={percentToStyle(beneTleilaxEmbedRect)}
              aria-label=""
            >
              {beneTleilaxBoardOverlay}
            </div>
          ) : null}

          <div className="image-board__overlay">
          {boardVisitHeatmapState ? (
            <BoardVisitHeatmapOverlay gameState={boardVisitHeatmapState} />
          ) : null}
          <button
            type="button"
            className="sandbox-session-bar__btn image-board__board-decks-btn"
            data-marker="board-decks"
            style={{ left: `${boardDecksPoint.x}%`, top: `${boardDecksPoint.y}%` }}
            onClick={event => {
              event.stopPropagation()
              setBoardDecksOpen(true)
            }}
          >
            Board decks & discards
          </button>
          {showEndgameToggle && onOpenEndgame ? (
            <button
              type="button"
              className="sandbox-session-bar__btn image-board__endgame-toggle-btn"
              style={{
                left: `${boardDecksPoint.x}%`,
                top: `calc(${boardDecksPoint.y}% + 2.4rem)`,
              }}
              onClick={event => {
                event.stopPropagation()
                onOpenEndgame()
              }}
            >
              Endgame results
            </button>
          ) : null}
          {boardDecksOpen ? (
            <BoardDecksModal
              piles={listBoardDeckPiles(gameStateForMarkers)}
              onClose={() => setBoardDecksOpen(false)}
            />
          ) : null}
          {boardHotspots.map(hotspot => {
            const space = spaceMap.get(hotspot.spaceId)
            if (!space) return null

            const enabled = isSpaceEnabled(space)
            const isHighlighted = highlightedAreas?.includes(space.agentIcon) || false
            const isRecallTarget = isRecallTargetSpace(space.id)
            const isCombat = space.conflictMarker
            const blockedBy = blockedSpaceMap.get(space.id)
            const isVoiceBlocked = typeof blockedBy === 'number'

            const classes = [
              'image-board__hotspot',
              isRecallTarget && !agentRecallActive ? 'recall-selectable' : '',
              (agentRecallActive && isRecallTarget) || (canPlaceAgent && isHighlighted && enabled)
                ? 'highlighted'
                : '',
              boardRecallActive && !isRecallTarget ? 'recall-dimmed' : '',
              !enabled ? 'disabled' : '',
              isCombat ? 'combat-space' : '',
              voiceSelectionActive ? 'voice-selectable' : '',
              isVoiceBlocked ? 'voice-blocked' : '',
              agentPlacedThisTurn && hotspot.spaceId === gameStateForMarkers.currTurn?.agentSpaceId
                ? 'agent-placed'
                : '',
            ].filter(Boolean).join(' ')

            const box = layoutHotspotPercent(hotspot)

            return (
              <button
                key={hotspot.spaceId}
                className={classes}
                style={{
                  left: `${box.left}%`,
                  top: `${box.top}%`,
                  width: `${box.width}%`,
                  height: `${box.height}%`,
                }}
                title={isRecallTarget ? `Recall agent from ${space.name}` : space.name}
                aria-label={isRecallTarget ? `Recall agent from ${space.name}` : space.name}
                data-space-id={hotspot.spaceId}
                data-space-name={space.name}
                onClick={() => handleSpaceClick(space.id)}
                disabled={!enabled}
              />
            )
          })}

          {historyHighlightBox && (
            <div
              className="image-board__history-space-highlight"
              style={{
                left: `${historyHighlightBox.left}%`,
                top: `${historyHighlightBox.top}%`,
                width: `${historyHighlightBox.width}%`,
                height: `${historyHighlightBox.height}%`,
              }}
              aria-hidden
            />
          )}

          {redoReminderBox && (
            <div
              className="image-board__redo-space-highlight"
              style={{
                left: `${redoReminderBox.left}%`,
                top: `${redoReminderBox.top}%`,
                width: `${redoReminderBox.width}%`,
                height: `${redoReminderBox.height}%`,
              }}
              aria-hidden
            />
          )}

          {hotspotDebug &&
            boardHotspots.map(h => {
              const anchor = layoutAgentAnchorPercent(h)
              return (
                <div
                  key={`agent-anchor-${h.spaceId}`}
                  className="image-board__agent-anchor-debug"
                  data-space-id={h.spaceId}
                  style={{
                    left: `${anchor.x}%`,
                    top: `${anchor.y}%`,
                  }}
                  title={`Agent anchor ${h.spaceId}: ${h.agentX}%, ${h.agentY}%`}
                />
              )
            })}

          {/* The Voice — same anchor as agent figures; drawn under agents so figures stay visible when occupied */}
          {[...blockedSpaceMap.entries()].map(([spaceId, blockerPlayerId]) => {
            const anchor = markerAnchors.find(a => a.spaceId === spaceId)
            if (!anchor) return null
            const ring = playerIdMarkerHex(blockerPlayerId, playerById)
            return (
              <div
                key={`voice-thumb-${spaceId}`}
                className="image-board__voice-block-thumb"
                style={{
                  left: `${anchor.x}%`,
                  top: `${anchor.y}%`,
                  transform: 'translate(-50%, -50%)',
                  boxShadow: `0 0 0 2px ${ring}, 0 2px 8px rgba(0,0,0,0.5)`,
                }}
                title="Blocked by The Voice this round"
              >
                <img src={VOICE_CARD_IMAGE_SRC} alt="" draggable={false} />
              </div>
            )
          })}

          {markerAnchors.map(anchor => {
            if (riseOfIx && isIxOverlaySpaceId(anchor.spaceId)) return null
            const occupied = occupiedSpaces[anchor.spaceId] || []
            if (occupied.length === 0) return null

            return occupied.map((playerId, idx) => {
              const offsetX = idx * 2.2
              return (
                <div
                  key={`${anchor.spaceId}-${playerId}-${idx}`}
                  className="image-board__marker"
                  style={{
                    left: `${anchor.x + offsetX}%`,
                    top: `${anchor.y}%`,
                  }}
                >
                  <BoardAgentFigure
                    playerId={playerId}
                    color={playerById.get(playerId)?.color}
                    variant={anchor.spaceId === 23 ? 'dreadnought' : 'troop'}
                    className="image-board__agent-figure"
                  />
                </div>
              )
            })
          })}

          {(Object.keys(BONUS_SPICE_ANCHORS) as MakerSpace[]).map(makerKey => {
            const count = bonusSpice[makerKey] ?? 0
            if (count <= 0) return null
            const anchor = BONUS_SPICE_ANCHORS[makerKey]
            const st = stagePoint(anchor.x, anchor.y)

            return (
              <div
                key={makerKey}
                className="image-board__bonus-spice-anchor"
                data-marker="bonus-spice"
                data-maker={makerKey}
                style={{
                  left: `${st.x}%`,
                  top: `${st.y}%`,
                }}
              >
                <SpiceAmountBadge
                  amount={count}
                  className="image-board__bonus-spice"
                  title={`Bonus spice: ${count}`}
                />
              </div>
            )
          })}

          {(() => {
            const foldspaceCount = gameStateForMarkers.foldspaceDeck.length
            if (foldspaceCount <= 0) return null
            const foldspaceHotspot = boardHotspots.find(h => h.spaceId === FOLDSPACE_BOARD_SPACE_ID)
            if (!foldspaceHotspot) return null
            const pt = foldspaceDeckCountPoint(foldspaceHotspot)
            return (
              <div
                className="image-board__foldspace-deck-anchor"
                data-marker="foldspace-deck"
                style={{
                  left: `${pt.x}%`,
                  top: `${pt.y}%`,
                }}
              >
                <span
                  className="image-board__foldspace-deck-count"
                  title={`Foldspace cards remaining: ${foldspaceCount}`}
                >
                  {foldspaceCount}
                </span>
              </div>
            )
          })()}

          {/* Faction influence — four player columns per faction */}
          {FACTIONS.map(faction => {
            const track = INFLUENCE_TRACKS[faction]
            return playersSorted.map((player, laneIdx) => {
              const raw = factionInfluence[faction]?.[player.id] ?? 0
              const step = clampInfluenceStep(raw)
              const cx = track.laneCenterX[laneIdx]
              const cy = track.baselineY + track.stepY * step
              const st = stagePoint(cx, cy)
              return (
                <BoardTracker
                  key={`inf-${faction}-${player.id}`}
                  kind="influence"
                  player={player}
                  left={`${st.x}%`}
                  top={`${st.y}%`}
                  title={`${faction} influence ${step} (${player.leader.name})`}
                  marker="influence"
                  dataAttrs={{ 'data-faction': faction, 'data-player-id': player.id }}
                />
              )
            })
          })}

          {/* Tessia Vernius — snooper tokens on influence tracks (RoI only) */}
          {riseOfIx &&
            playersSorted.flatMap(player => {
              if (!isTessiaLeader(player.leader)) return []
              return FACTIONS.flatMap(faction => {
                if (!hasOnTrackSnooper(player, faction)) return []
                const inner = snooperTokenPoint(faction, INFLUENCE_TRACKS)
                const st = stagePoint(inner.x, inner.y)
                const tokenHeight = snooperTokenHeightPercent(faction, INFLUENCE_TRACKS)
                return (
                  <div
                    key={`snooper-${player.id}-${faction}`}
                    className="image-board__snooper-token"
                    data-marker="snooper"
                    data-faction={faction}
                    data-player-id={player.id}
                    style={{
                      left: `${st.x}%`,
                      top: `${st.y}%`,
                      ['--snooper-token-height' as string]: `${tokenHeight}%`,
                    }}
                    title={`Snooper on ${faction} (${player.leader.name})`}
                  >
                    <img src="/icon/snooper.png" alt="" aria-hidden="true" />
                  </div>
                )
              })
            })}

          {/* VP lanes */}
          {playersSorted.map((player, laneIdx) => {
            const lane = VP_LANES[laneIdx]
            if (!lane) return null
            const vp = clampVpStep(getTotalVictoryPoints(player, gameStateForMarkers))
            const innerY = lane.baselineY + lane.stepY * vp
            const st = stagePoint(lane.x, innerY)
            return (
              <BoardTracker
                key={`vp-${player.id}`}
                kind="vp"
                player={player}
                left={`${st.x}%`}
                top={`${st.y}%`}
                title={`VP ${vp} (${player.leader.name})`}
                marker="vp"
                dataAttrs={{ 'data-player-id': player.id }}
              />
            )
          })}

          {/* High Council seats */}
          {seatSlots.map((pid, i) => {
            if (pid === null) return null
            const p = playerById.get(pid)
            if (!p) return null
            const slot = HIGH_COUNCIL_SLOTS[i]
            if (!slot) return null
            const st = stagePoint(slot.x, slot.y)
            return (
              <BoardTracker
                key={`hc-${i}-${pid}`}
                kind="high-council"
                player={p}
                left={`${st.x}%`}
                top={`${st.y}%`}
                title={`High Council seat ${i + 1} (${p.leader.name})`}
                marker="high-council"
                dataAttrs={{ 'data-seat-index': i, 'data-player-id': pid }}
              />
            )
          })}

          {/* Mentat — icon when available; board-texture patch when held by a player */}
          {(() => {
            const mentatHotspot = boardHotspots.find(h => h.spaceId === 10)
            if (!mentatHotspot) return null
            const pt = mentatAvailabilityPoint(mentatHotspot)
            const available = isMentatAvailableOnBoard(gameStateForMarkers.mentatOwner)
            return (
              <div
                className="image-board__mentat-marker"
                data-marker={available ? 'mentat-available' : 'mentat-taken'}
                style={{
                  left: `${pt.x}%`,
                  top: `${pt.y}%`,
                }}
                title={available ? 'Mentat available on board' : 'Mentat taken'}
              >
                {available ? (
                  <img src="/icon/mentat.png" alt="" className="image-board__mentat-marker-img" draggable={false} />
                ) : (
                  <img
                    src={riseOfIx ? MENTAT_TAKEN_ROI_SRC : MENTAT_TAKEN_SRC}
                    alt=""
                    className="image-board__mentat-marker-img image-board__mentat-marker-img--taken"
                    draggable={false}
                  />
                )}
              </div>
            )
          })()}

          {/* Swordmaster — player colors for those who can still visit once */}
          {(() => {
            const swordHotspot = boardHotspots.find(h => h.spaceId === 13)
            if (!swordHotspot) return null
            const eligible = playersEligibleForSwordmaster(players)
            return eligible.map((player, idx) => {
              const pt = swordmasterEligibilityPoint(swordHotspot, idx, eligible.length)
              return (
                <div
                  key={`sm-eligible-${player.id}`}
                  className="image-board__marker"
                  data-marker="swordmaster-eligibility"
                  data-player-id={player.id}
                  style={{
                    left: `${pt.x}%`,
                    top: `${pt.y}%`,
                  }}
                  title={`${player.leader.name} can still take Swordmaster`}
                >
                  <BoardAgentFigure
                    playerId={player.id}
                    color={player.color}
                    className="image-board__agent-figure"
                  />
                </div>
              )
            })
          })()}

          {/* Control markers */}
          {(Object.keys(CONTROL_MARKER_POINTS) as ControlMarkerType[]).map(key => {
            const pid = controlMarkers[key]
            if (pid === null || pid === undefined) return null
            const p = playerById.get(pid)
            if (!p) return null
            const pt = CONTROL_MARKER_POINTS[key]
            const st = stagePoint(pt.x, pt.y)
            return (
              <div
                key={`ctl-${key}`}
                className="image-board__control-marker"
                data-marker="control"
                data-control={key}
                data-player-id={pid}
                style={{
                  left: `${st.x}%`,
                  top: `${st.y}%`,
                }}
                title={`Control ${key} (${p.leader.name})`}
              >
                <ControlMarkerIcon
                  playerId={pid}
                  color={p.color}
                  className="image-board__control-marker-icon"
                />
              </div>
            )
          })}

          {/* Dreadnought control — overlays control bonus; may exist without a control marker */}
          {riseOfIx &&
            dreadnoughtControlPoints &&
            (Object.keys(CONTROL_MARKER_POINTS) as ControlMarkerType[]).map(key => {
              const dreadOwnerId = gameStateForMarkers.dreadnoughtCover?.[key]
              const dreadOwner =
                dreadOwnerId != null ? playerById.get(dreadOwnerId) : undefined
              const dreadnoughtOnControl =
                dreadOwner?.dreadnoughts?.control?.some(entry => entry.space === key) ??
                players.some(pl => pl.dreadnoughts?.control?.some(entry => entry.space === key))
              if (!dreadnoughtOnControl) return null
              const dreadPlayer =
                dreadOwner ??
                players.find(pl => pl.dreadnoughts?.control?.some(entry => entry.space === key))
              const dreadPt = dreadnoughtControlPoints[key]
              if (!dreadPlayer || !dreadPt) return null
              const dreadSt = stagePoint(dreadPt.x, dreadPt.y)
              return (
                <div
                  key={`dread-ctl-${key}`}
                  className="image-board__dreadnought-control-marker"
                  data-marker="dreadnought-control"
                  data-control={key}
                  data-player-id={dreadPlayer.id}
                  style={{
                    left: `${dreadSt.x}%`,
                    top: `${dreadSt.y}%`,
                  }}
                  title={`Dreadnought on ${key} (${dreadPlayer.leader.name})`}
                >
                  <DreadnoughtIcon
                    playerId={dreadPlayer.id}
                    color={dreadPlayer.color}
                    appearance="control"
                    className="image-board__dreadnought-control-icon"
                  />
                </div>
              )
            })}

          {riseOfIx && shippingTrackAnchors && (
            <>
              {playersSorted.map((player, laneIdx) => {
                const step = player.freighterStep ?? 0
                const laneAnchor = shippingTrackAnchors.find(a => a.player === laneIdx)
                if (!laneAnchor) return null
                const cy = laneAnchor.laneCenterY[step]
                if (cy === undefined) return null
                const st = stagePoint(laneAnchor.x, cy)
                return (
                  <BoardTracker
                    key={`freighter-${player.id}`}
                    kind="shipping"
                    player={player}
                    left={`${st.x}%`}
                    top={`${st.y}%`}
                    title={`Freighter step ${step} (${player.leader.name})`}
                    marker="shipping"
                    dataAttrs={{ 'data-player-id': player.id }}
                  />
                )
              })}
            </>
          )}

          {/* Conflict card: hidden until selected (sandbox shows a picker target).
              Discard pile sits to the right. Combat area: also shown during active play after sandbox commit. */}
          {showConflictPanel && (
            <>
              {(() => {
                const conflictContent = (
                  <BoardConflictFace
                    conflict={currentConflict}
                    imgFailed={conflictImgFailed}
                    onImgError={() => setConflictImgFailed(true)}
                    emptyLabel="Current conflict"
                  />
                )

                const panelStyle = {
                  left: `${conflictBox.left}%`,
                  top: `${conflictBox.top}%`,
                  width: `${conflictBox.width}%`,
                  height: `${conflictBox.height}%`,
                }

                return sandboxSetup ? (
                  <button
                    type="button"
                    className="image-board__conflict-panel image-board__conflict-panel--sandbox"
                    data-marker="conflict-card"
                    style={panelStyle}
                    title={withImageZoomHint(hasConflict ? 'Change conflict card' : 'Select conflict card')}
                    onClick={sandboxSetup.onConflictClick}
                  >
                    {conflictContent}
                  </button>
                ) : (
                  <div
                    className="image-board__conflict-panel"
                    data-marker="conflict-card"
                    style={panelStyle}
                    title={withImageZoomHint(currentConflict?.name)}
                  >
                    {conflictContent}
                  </div>
                )
              })()}
            </>
          )}

          {showCombatArea && !combatAreaOffBoard ? combatAreaCluster : null}

          {combatRankStrip}

          {influenceSelection ? (
            <div className="image-board__influence-selection-layer" aria-hidden={false}>
              {FACTIONS.map(faction => {
                const isSelectable = influenceSelection.selectableFactions.includes(faction)
                const isDisabled = influenceSelection.disabledFactions.includes(faction)
                if (!isSelectable && !isDisabled) return null

                const box = stageRect(influenceTrackAreaRect(faction))
                const factionLabel = faction
                  .split('-')
                  .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                  .join(' ')

                return (
                  <React.Fragment key={`inf-select-${faction}`}>
                    <div
                      className={[
                        'image-board__influence-track-highlight',
                        isSelectable ? 'image-board__influence-track-highlight--active' : '',
                        isDisabled ? 'image-board__influence-track-highlight--disabled' : '',
                        `image-board__influence-track-highlight--${influenceSelection.mode}`,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={{
                        left: `${box.left}%`,
                        top: `${box.top}%`,
                        width: `${box.width}%`,
                        height: `${box.height}%`,
                      }}
                      aria-hidden="true"
                    />
                    {isSelectable ? (
                      <button
                        type="button"
                        className={[
                          'image-board__influence-track-target',
                          `image-board__influence-track-target--${influenceSelection.mode}`,
                        ].join(' ')}
                        style={{
                          left: `${box.left}%`,
                          top: `${box.top}%`,
                          width: `${box.width}%`,
                          height: `${box.height}%`,
                        }}
                        title={
                          influenceSelection.mode === 'lose'
                            ? `Lose ${influenceSelection.amount} ${factionLabel} influence`
                            : `Gain ${influenceSelection.amount} ${factionLabel} influence`
                        }
                        aria-label={
                          influenceSelection.mode === 'lose'
                            ? `Lose ${influenceSelection.amount} influence with ${factionLabel}`
                            : `Gain ${influenceSelection.amount} influence with ${factionLabel}`
                        }
                        onPointerDown={event => event.stopPropagation()}
                        onClick={() => handleInfluenceFactionPick(faction)}
                      />
                    ) : null}
                  </React.Fragment>
                )
              })}
            </div>
          ) : null}

          {markerDebug && (
            <div className="image-board__marker-debug-layer" aria-hidden>
              <div
                className="image-board__marker-debug-dot image-board__marker-debug-dot--board-decks"
                style={{ left: `${boardDecksPoint.x}%`, top: `${boardDecksPoint.y}%` }}
              />
              <div
                className="image-board__marker-debug-rect"
                style={{
                  left: `${conflictBox.left}%`,
                  top: `${conflictBox.top}%`,
                  width: `${conflictBox.width}%`,
                  height: `${conflictBox.height}%`,
                }}
              />
              <div
                className="image-board__marker-debug-rect image-board__marker-debug-rect--combat-rank-strip"
                style={percentToStyle(rankStripBox)}
              />
              {HIGH_COUNCIL_SLOTS.map((s, i) => {
                const st = stagePoint(s.x, s.y)
                return (
                  <div
                    key={`db-hc-${i}`}
                    className="image-board__marker-debug-dot"
                    style={{ left: `${st.x}%`, top: `${st.y}%` }}
                  />
                )
              })}
              {(() => {
                const mentatHotspot = boardHotspots.find(h => h.spaceId === 10)
                if (!mentatHotspot) return null
                const pt = mentatAvailabilityPoint(mentatHotspot)
                return (
                  <div
                    key="db-mentat"
                    className="image-board__marker-debug-dot image-board__marker-debug-dot--mentat"
                    style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  />
                )
              })()}
              {(() => {
                const swordHotspot = boardHotspots.find(h => h.spaceId === 13)
                if (!swordHotspot) return null
                return playersSorted.map((player, idx) => {
                  const pt = swordmasterEligibilityPoint(swordHotspot, idx, playersSorted.length)
                  return (
                    <div
                      key={`db-sm-${player.id}`}
                      className="image-board__marker-debug-dot image-board__marker-debug-dot--swordmaster"
                      data-player-id={player.id}
                      style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                    />
                  )
                })
              })()}
              {(Object.keys(INFLUENCE_TRACK_AREAS) as FactionType[]).map(faction => {
                const areaBox = stageRect(INFLUENCE_TRACK_AREAS[faction])
                return (
                  <div
                    key={`db-inf-area-${faction}`}
                    className="image-board__marker-debug-rect image-board__marker-debug-rect--influence-area"
                    data-faction={faction}
                    style={{
                      left: `${areaBox.left}%`,
                      top: `${areaBox.top}%`,
                      width: `${areaBox.width}%`,
                      height: `${areaBox.height}%`,
                    }}
                  />
                )
              })}
              {FACTIONS.flatMap(faction =>
                INFLUENCE_TRACKS[faction].laneCenterX.map((cx, li) => {
                  const tr = INFLUENCE_TRACKS[faction]
                  const y0 = tr.baselineY + tr.stepY * 6
                  const y1 = tr.baselineY
                  const st0 = stagePoint(cx, y0)
                  const st1 = stagePoint(cx, y1)
                  const top = Math.min(st0.y, st1.y)
                  const h = Math.abs(st1.y - st0.y)
                  return (
                    <div
                      key={`db-inf-${faction}-${li}`}
                      className="image-board__marker-debug-line"
                      style={{
                        left: `${st0.x}%`,
                        top: `${top}%`,
                        width: '0.5%',
                        height: `${h}%`,
                      }}
                    />
                  )
                })
              )}
              {VP_LANES.map((lane, li) => {
                const yMaxVp = lane.baselineY + lane.stepY * BOARD_MARKER_VP_MAX_STEPS
                const yBase = lane.baselineY
                const stMax = stagePoint(lane.x, yMaxVp)
                const stBase = stagePoint(lane.x, yBase)
                const topPct = Math.min(stMax.y, stBase.y)
                const heightPct = Math.abs(stBase.y - stMax.y)
                return (
                  <div
                    key={`db-vp-${li}`}
                    className="image-board__marker-debug-line"
                    style={{
                      left: `${stBase.x}%`,
                      top: `${topPct}%`,
                      width: '0.45%',
                      height: `${heightPct}%`,
                    }}
                  />
                )
              })}
              {SNOOPER_TOKEN_ANCHORS.map(anchor => {
                const inner = snooperTokenPoint(anchor.faction, INFLUENCE_TRACKS)
                const st = stagePoint(inner.x, inner.y)
                return (
                  <div
                    key={`db-snooper-${anchor.faction}`}
                    className="image-board__marker-debug-dot image-board__marker-debug-dot--snooper"
                    data-faction={anchor.faction}
                    style={{ left: `${st.x}%`, top: `${st.y}%` }}
                  />
                )
              })}
              {(Object.keys(CONTROL_MARKER_POINTS) as ControlMarkerType[]).map(key => {
                const pt = CONTROL_MARKER_POINTS[key]
                const st = stagePoint(pt.x, pt.y)
                return (
                  <div
                    key={`db-ctl-${key}`}
                    className="image-board__marker-debug-dot image-board__marker-debug-dot--lg"
                    style={{ left: `${st.x}%`, top: `${st.y}%` }}
                  />
                )
              })}
              {(() => {
                const area = stageRect(COMBAT_AREA_BOUNDS)
                return (
                  <div
                    key="db-cmb-area"
                    className="image-board__marker-debug-rect image-board__marker-debug-rect--combat-area"
                    data-combat-area
                    style={{
                      left: `${area.left}%`,
                      top: `${area.top}%`,
                      width: `${area.width}%`,
                      height: `${area.height}%`,
                    }}
                  />
                )
              })()}
              {(Object.values(PlayerColor) as PlayerColor[]).map(color => {
                const pt = COMBAT_RING_ANCHORS[color]
                const st = stagePoint(pt.x, pt.y)
                return (
                  <div
                    key={`db-cmb-ring-${color}`}
                    className="image-board__marker-debug-dot image-board__marker-debug-dot--ring"
                    data-combat-ring={color}
                    style={{ left: `${st.x}%`, top: `${st.y}%` }}
                  />
                )
              })}
              {(Object.keys(BONUS_SPICE_ANCHORS) as MakerSpace[]).map(key => {
                const pt = BONUS_SPICE_ANCHORS[key]
                const st = stagePoint(pt.x, pt.y)
                return (
                  <div
                    key={`db-spice-${key}`}
                    className="image-board__marker-debug-dot"
                    data-marker="bonus-spice"
                    data-maker={key}
                    style={{ left: `${st.x}%`, top: `${st.y}%` }}
                  />
                )
              })}
              {(() => {
                const foldspaceHotspot = boardHotspots.find(h => h.spaceId === FOLDSPACE_BOARD_SPACE_ID)
                if (!foldspaceHotspot) return null
                const pt = foldspaceDeckCountPoint(foldspaceHotspot)
                return (
                  <div
                    key="db-foldspace-deck"
                    className="image-board__marker-debug-dot image-board__marker-debug-dot--foldspace-deck"
                    data-marker="foldspace-deck"
                    style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  />
                )
              })()}
            </div>
          )}
          </div>

          <div className="image-board__tutorial-messages-layer" aria-hidden={false}>
            {showImperiumRowSandboxHint ? (
              <SandboxSetupHint
                anchor="center"
                size="large"
                label="Pick 5 cards for the Imperium row"
                className="sandbox-setup-hint--imperium-row"
                style={
                  alignRowHintsToCards && rowHintLayout
                    ? { left: rowHintLayout.imperiumLeft, top: '3%', maxWidth: rowHintLayout.imperiumMaxWidth }
                    : { left: '50%', top: '3%' }
                }
              />
            ) : null}
            {showTleilaxuRowSandboxHint ? (
              <SandboxSetupHint
                size="large"
                label="Pick 2 cards for the Tleilaxu row"
                className={[
                  'sandbox-setup-hint--tleilaxu-row',
                  alignRowHintsToCards && rowHintLayout?.tleilaxuOneLine ? 'sandbox-setup-hint--oneline' : '',
                  alignRowHintsToCards && rowHintLayout && !rowHintLayout.tleilaxuOneLine
                    ? 'sandbox-setup-hint--stacked'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={
                  alignRowHintsToCards && rowHintLayout
                    ? {
                        left: rowHintLayout.tleilaxuLeft,
                        top: '3%',
                        maxWidth: rowHintLayout.tleilaxuMaxWidth,
                      }
                    : { left: 'calc(50% + 19ch)', top: '3%' }
                }
              />
            ) : null}
            {showEmbeddedTechTileSandboxHint ? (
              <SandboxSetupHint
                label={`Pick ${techTileRequiredStacks} face-up tech tile${techTileRequiredStacks === 1 ? '' : 's'}`}
                anchor="left"
                size="large"
                className="sandbox-setup-hint--tech-tiles"
                style={{ left: `${techTileHintPoint.x}%`, top: `${techTileHintPoint.y}%` }}
              />
            ) : null}
            {showBoardInfoTips && sandboxSetup && showConflictPanel && !hasConflict ? (
              <SandboxSetupHint
                anchor="center"
                placement="above"
                size="large"
                label="Pick the conflict card"
                className="sandbox-setup-hint--conflict"
                style={{
                  left: `${conflictBox.left + conflictBox.width / 2 + 5}%`,
                  top: `${Math.max(8, conflictBox.top )}%`,
                }}
              />
            ) : null}
            {showBoardInfoTips && influenceSelection?.prompt ? (
              <div role="status" aria-live="polite">
                <SandboxSetupHint
                  label={`${influenceSelection.prompt}.`}
                  style={{
                    left: `${INFLUENCE_TRACK_AREAS[FactionType.EMPEROR].left + INFLUENCE_TRACK_AREAS[FactionType.EMPEROR].width}%`,
                    top: `${INFLUENCE_TRACK_AREAS[FactionType.EMPEROR].top}%`,
                  }}
                  className="sandbox-setup-hint--influence"
                />
              </div>
            ) : null}
          </div>
        </div>
    </div>
  )

  return (
    <div className={rootClass} data-alt-preview-behind-modal="true">
      {placementPrompt ? (
        <div className="image-board__placement-prompt" role="status" aria-live="polite">
          {placementPrompt}
        </div>
      ) : null}
      {sidePanelDocked ? (
        <div
          className={[
            'image-board__desktop-shell',
            ixBoardDocked ? 'image-board__desktop-shell--stack-below' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <div className="image-board__board-stack">
            {imperiumRowSlot ? (
              <div className="image-board__imperium-dock">{imperiumRowSlot}</div>
            ) : null}
            {boardStage}
          </div>
          <aside
            className={[
              'image-board__expansion-dock-column',
              ixBoardDocked ? 'image-board__expansion-dock-column--below-board' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-label="Expansion boards"
          >
            {ixBoardDocked ? (
              <div className="image-board__ix-dock" aria-label="Ix board">
                {ixBoardOverlay}
              </div>
            ) : null}
            {combatAreaDocked && (combatAreaCluster || playAreaTopSlot) ? (
              <div className="image-board__combat-area-dock" aria-label="Player leaders">
                {playAreaTopSlot ? (
                  <div className="image-board__play-area-top-slot">{playAreaTopSlot}</div>
                ) : null}
                {showSandboxSetupHints && !areAllLeadersAssigned(players) ? (
                  <SandboxSetupHint
                    label="Pick a leader for each player"
                    size="large"
                    className="sandbox-setup-hint--leaders"
                  />
                ) : null}
                {combatAreaCluster}
              </div>
            ) : null}
          </aside>
        </div>
      ) : (
        <>
          {boardStage}
          {combatAreaBelow && combatAreaCluster ? (
            <div className="image-board__combat-area-below" aria-label="Player leaders">
              {showSandboxSetupHints && !areAllLeadersAssigned(players) ? (
                <SandboxSetupHint
                  label="Pick a leader for each player"
                  placement="inline"
                  size="large"
                  className="sandbox-setup-hint--leaders-mobile"
                />
              ) : null}
              {combatAreaCluster}
            </div>
          ) : null}
        </>
      )}

      {showSellMelangePopup && !riseOfIx && (
        <SellMelangePopup
          playerSpice={players.find(p => p.id === currentPlayer)?.spice || 0}
          onOptionSelect={handleSellMelangeOptionSelect}
          onClose={() => {
            setShowSellMelangePopup(false)
            setSelectedSpaceId(null)
          }}
        />
      )}

    </div>
  )
}

export default ImageBoard
