import React, { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { CustomEffect, GamePhase, GameState, TurnType, type Gain, type Player } from '../../types/GameTypes'
import {
  getActiveIntrigueCardsForTurnView,
  getPlayAreaCardsForTurnView,
  getPlayedIntrigueCardsForTurnView,
  getRevealedCardIdsForTurnView,
  playAreaCardIdsWithPendingEffectChoice,
  playAreaIntrigueIdsWithPendingEffectChoice,
} from '../../utils/playAreaDisplay'
import { testOfHumanityOptions } from '../../utils/testOfHumanity'
import { COMBAT_AREA_SEATS } from '../../data/boardMarkerAnchors'
import { getLeaderImage, isUnassignedLeader } from '../../data/leaders'
import { withImageZoomHint } from '../AltImagePreview/imageZoomHint'
import { isTessiaLeader } from '../../data/leaderAbilities/tessiaSnoopers'
import AgentIcon from '../AgentIcon/AgentIcon'
import DreadnoughtIcon from '../DreadnoughtIcon/DreadnoughtIcon'
import TessiaLeaderOverlays from '../TessiaLeaderOverlays/TessiaLeaderOverlays'
import CombatPlayerDetailModal from './CombatPlayerDetailModal'
import { resolveCardInSnapshot, resolveCardInSnapshotByName } from '../../utils/revealTurnStats'
import {
  BirdseyeDesktopControls,
  BirdseyeSeatGains,
  BirdseyeSeatPlayArea,
  DesertAmbushSeatRetreat,
  TestOfHumanityChoice,
  type BirdseyeSeatActions,
  type BirdseyeSeatMode,
} from './CombatSeatTurnChrome'
import type { DesertAmbushRetreatActions } from './CombatRankStrip'
import CombatDeployDock, { isCombatDeployDockVisible } from './CombatDeployDock'
import { BirdseyeTurnHistoryGrid } from './BirdseyeTurnHistoryGrid'
import { ResizeHandle } from './ResizeHandle'
import { useDragResizeArea } from './useDragResizeArea'
import './CombatSeatTurnChrome.css'

type ResourceDef = {
  key: string
  title: string
  icon?: string
  renderIcon?: (player: Player) => React.ReactNode
  getValue: (player: Player) => number
}

function resourceCellsFor(riseOfIx: boolean): ResourceDef[] {
  return [
    { key: 'spice', title: 'Spice', icon: '/icon/spice.png', getValue: player => player.spice },
    { key: 'solari', title: 'Solari', icon: '/icon/solari.png', getValue: player => player.solari },
    { key: 'water', title: 'Water', icon: '/icon/water.png', getValue: player => player.water },
    {
      key: 'agents',
      title: 'Agents remaining',
      renderIcon: player => (
        <AgentIcon playerId={player.id} color={player.color} className="combat-area-cluster__agent-icon" />
      ),
      getValue: player => player.agents,
    },
    { key: 'hand', title: 'Cards in hand', icon: '/icon/draw.png', getValue: player => player.handCount },
    {
      key: 'intrigue',
      title: 'Intrigue cards',
      icon: '/icon/intrigue.png',
      getValue: player => player.intrigueCount,
    },
    { key: 'troops', title: 'Garrison troops', icon: '/icon/troop.png', getValue: player => player.troops },
    {
      key: 'dreadnoughts',
      title: 'Dreadnoughts in garrison',
      renderIcon: player => (
        <DreadnoughtIcon
          playerId={player.id}
          color={player.color}
          className="combat-area-cluster__icon combat-area-cluster__icon--dreadnought"
        />
      ),
      getValue: player => (riseOfIx ? player.dreadnoughts?.garrison ?? 0 : 0),
    },
  ]
}

/** Left / right columns: P1+P4, P2+P3 — stats sit under each leader. Seat order is by player id. */
const COMBAT_AREA_COLUMNS = COMBAT_AREA_SEATS

function renderResourceCell(resource: ResourceDef, player: Player) {
  return (
    <span
      key={resource.key}
      className="combat-area-cluster__resource"
      title={resource.title}
    >
      {resource.renderIcon ? (
        <span className="combat-area-cluster__icon-wrap" aria-hidden="true">
          {resource.renderIcon(player)}
        </span>
      ) : resource.icon ? (
        <img
          src={resource.icon}
          alt=""
          className={[
            'combat-area-cluster__icon',
            resource.key === 'dreadnoughts' ? 'combat-area-cluster__icon--dreadnought' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-hidden="true"
        />
      ) : null}
      <span className="combat-area-cluster__value">{resource.getValue(player)}</span>
    </span>
  )
}

function ResourceGrid({
  player,
  riseOfIx,
  dragProps,
  dragging,
}: {
  player: Player
  riseOfIx: boolean
  dragProps?: React.HTMLAttributes<HTMLDivElement>
  dragging?: boolean
}) {
  const cells = useMemo(() => resourceCellsFor(riseOfIx), [riseOfIx])
  return (
    <div
      className={[
        'combat-area-cluster__resources-panel',
        dragProps ? 'birdseye-drag-surface' : '',
        dragging ? 'birdseye-drag-surface--active' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      {...dragProps}
    >
      <div
        className={[
          'combat-area-cluster__resources',
          riseOfIx ? 'combat-area-cluster__resources--rise-of-ix' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {cells.map(resource => renderResourceCell(resource, player))}
      </div>
    </div>
  )
}

function LeaderPortrait({
  player,
  isFirstPlayer,
  showFamilyAtomics,
}: {
  player: Player
  isFirstPlayer: boolean
  showFamilyAtomics: boolean
}) {
  const unassigned = isUnassignedLeader(player.leader)
  const leaderImage = unassigned ? undefined : getLeaderImage(player.leader.name)
  const hasFamilyAtomics = showFamilyAtomics && player.familyAtomicsUsed !== true

  return (
    <div
      className={[
        'combat-area-cluster__leader',
        `combat-area-cluster__leader--${player.color}`,
        isTessiaLeader(player.leader) ? 'combat-area-cluster__leader--tessia' : '',
        unassigned || !leaderImage ? 'combat-area-cluster__leader--unassigned' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
    >
      {leaderImage ? (
        <img
          src={leaderImage}
          alt=""
          className="combat-area-cluster__leader-img"
          draggable={false}
          data-preview-src={leaderImage}
          title={withImageZoomHint(player.leader.name)}
        />
      ) : (
        <span className="combat-area-cluster__leader-plus">+</span>
      )}
      {leaderImage ? <TessiaLeaderOverlays leader={player.leader} /> : null}
      {isFirstPlayer ? (
        <span
          className="combat-area-cluster__status-token combat-area-cluster__first-player-badge"
          title="First player"
        >
          <img src="/icon/first_player.png" alt="" draggable={false} />
        </span>
      ) : null}
      {hasFamilyAtomics ? (
        <span
          className="combat-area-cluster__status-token combat-area-cluster__atomics-badge"
          title="Family Atomics"
        >
          <img src="/icon/atomic.png" alt="" draggable={false} />
        </span>
      ) : null}
    </div>
  )
}

function PlayerQuadrant({
  player,
  isActive,
  isFirstPlayer,
  hasMentat,
  riseOfIx,
  showFamilyAtomics,
  onSelect,
  showResources = true,
}: {
  player: Player
  isActive: boolean
  isFirstPlayer: boolean
  hasMentat: boolean
  riseOfIx: boolean
  showFamilyAtomics: boolean
  onSelect: () => void
  showResources?: boolean
}) {
  const unassigned = isUnassignedLeader(player.leader)
  const mentatSuffix = hasMentat ? ', mentat holder' : ''
  const firstPlayerSuffix = isFirstPlayer ? ' (first player)' : ''
  const atomicsSuffix =
    showFamilyAtomics && player.familyAtomicsUsed !== true ? ', Family Atomics' : ''
  const playerLabel = unassigned ? `Player ${player.id + 1}` : player.leader.name
  const actionLabel = unassigned ? 'Select leader' : 'View player details'

  return (
    <button
      type="button"
      className={[
        'combat-area-cluster__quadrant',
        `combat-area-cluster__quadrant--${player.color}`,
        isActive ? 'combat-area-cluster__quadrant--active' : '',
        unassigned ? 'combat-area-cluster__quadrant--unassigned' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-player-id={player.id}
      aria-label={`${playerLabel}${firstPlayerSuffix}${mentatSuffix}${atomicsSuffix}. ${actionLabel}.`}
      onClick={onSelect}
    >
      <LeaderPortrait
        player={player}
        isFirstPlayer={isFirstPlayer}
        showFamilyAtomics={showFamilyAtomics}
      />
      <div className="combat-area-cluster__quadrant-body">
        {hasMentat ? (
          <span
            className="combat-area-cluster__status-token combat-area-cluster__mentat-badge"
            title="Mentat (this round)"
          >
            <img src="/icon/mentat.png" alt="" draggable={false} />
          </span>
        ) : null}
        {showResources ? <ResourceGrid player={player} riseOfIx={riseOfIx} /> : null}
      </div>
    </button>
  )
}

export interface CombatTroopDeployProps {
  canDeploy: boolean
  deployableTroops: number
  deployedThisTurn: number
  garrisonTroops: number
  onDeploy: () => void
  onUndeploy: () => void
}

export interface CombatDreadnoughtDeployProps {
  canDeploy: boolean
  deployableDreadnoughts: number
  deployedThisTurn: number
  garrisonDreadnoughts: number
  onDeploy: () => void
  onUndeploy: () => void
}

export interface CombatSpecimenDeployProps {
  canDeploy: boolean
  deployableSpecimens: number
  deployedThisTurn: number
  specimensInTanks: number
  onDeploy: () => void
  onUndeploy: () => void
}

/** `grid` — 2×2 overlay on the board. `row` — horizontal strip (mobile). `column` — vertical stack (desktop dock). */
export type CombatAreaClusterLayout = 'grid' | 'row' | 'column'

/** Desktop birdseye: per-seat card stack, or chess-style turn history above leaders. */
export type DesktopPlayAreaLayout = 'vertical' | 'horizontal'

export const DESKTOP_PLAY_AREA_LAYOUT_KEY = 'myMentat.desktopPlayAreaLayout'

export function readDesktopPlayAreaLayout(): DesktopPlayAreaLayout {
  try {
    return localStorage.getItem(DESKTOP_PLAY_AREA_LAYOUT_KEY) === 'horizontal'
      ? 'horizontal'
      : 'vertical'
  } catch {
    return 'vertical'
  }
}

/**
 * User-dragged heights (px) for the desktop birdseye lanes. Missing keys fall
 * back to the CSS defaults, so a fresh install keeps the responsive clamp().
 */
export interface BirdseyeRowSizes {
  /** Gains strip above the leader portraits. */
  gains?: number
  /** Turn-history log above the seats. */
  history?: number
}

// localStorage persistence disabled for now.
// const BIRDSEYE_ROW_SIZES_KEY = 'myMentat.birdseyeRowSizes.v2'
// const BIRDSEYE_ROW_SIZES_LEGACY_KEY = 'myMentat.birdseyeRowSizes'
//
// const BIRDSEYE_ROW_SIZE_KEYS = ['gains', 'history'] as const

function readBirdseyeRowSizes(): BirdseyeRowSizes {
  // localStorage persistence disabled for now.
  /*
  try {
    const current = localStorage.getItem(BIRDSEYE_ROW_SIZES_KEY)
    const raw = current ?? localStorage.getItem(BIRDSEYE_ROW_SIZES_LEGACY_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown> | null
    const sizes: BirdseyeRowSizes = {}
    for (const key of BIRDSEYE_ROW_SIZE_KEYS) {
      // Legacy saves predate the 87px history default; drop the stale history
      // height so the new default applies, but keep the gains height.
      if (!current && key === 'history') continue
      const value = parsed?.[key]
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        sizes[key] = value
      }
    }
    return sizes
  } catch {
    return {}
  }
  */
  return {}
}

export interface TestOfHumanitySeatPrompt {
  onDiscard: (playerId: number) => void
  onLoseTroop: (playerId: number) => void
  selectingPlayerId: number | null
  onSelectCard: (playerId: number, cardId: number) => void
  onCancelSelect: () => void
}

export interface BirdseyeSeatGainsMap {
  [playerId: number]: Gain[]
}

export interface CombatAreaClusterProps {
  players: Player[]
  activePlayerId: number
  gameState?: GameState
  modalContainerRef?: RefObject<HTMLElement | null>
  /** Inner-board % height of leader grid. Ignored for `row`. */
  gridHeightPercent?: number
  /** Overrides quadrant click (sandbox setup opens the player editor instead of the detail modal). */
  onPlayerSelect?: (player: Player) => void
  riseOfIx?: boolean
  firstPlayerMarker?: number
  mentatOwner?: number | null
  layout?: CombatAreaClusterLayout
  className?: string
  style?: React.CSSProperties
  'data-marker'?: string
  /** Birds-eye turn chrome: mobile3b (row) or desktop6 (column). */
  birdseyeMode?: BirdseyeSeatMode | null
  birdseyeActions?: BirdseyeSeatActions | null
  birdseyeGainsByPlayer?: BirdseyeSeatGainsMap
  birdseyeTroopsDeployed?: number
  birdseyeDreadnoughtsDeployed?: number
  /** Immortality — specimens deployed from the Axolotl tanks this turn. */
  birdseyeSpecimensDeployed?: number
  birdseyeTroopsRetreated?: number
  birdseyeIsHistoryView?: boolean
  birdseyeInteractionsHostRef?: (el: HTMLDivElement | null) => void
  troopDeploy?: CombatTroopDeployProps
  dreadnoughtDeploy?: CombatDreadnoughtDeployProps
  specimenDeploy?: CombatSpecimenDeployProps
  /** Shown under the deploy buttons while rewriting a past turn's deployment. */
  deployEditFooter?: React.ReactNode
  /** Pencil on the viewed turn's Deployed gain. */
  onEditDeployment?: () => void
  /** Controlled desktop play-area orientation (App hides docked history when horizontal). */
  desktopPlayAreaLayout?: DesktopPlayAreaLayout
  onDesktopPlayAreaLayoutChange?: (layout: DesktopPlayAreaLayout) => void
  /** Live Test of Humanity prompts. Null when that effect is not waiting on opponents. */
  testOfHumanity?: TestOfHumanitySeatPrompt | null
  /** Desert Ambush: force one enemy unit to retreat per troop deployed this turn. */
  desertAmbush?: DesertAmbushRetreatActions
  /** Endgame: open the intrigue reveal picker for a player. */
  onRevealEndgameIntrigue?: (playerId: number) => void
  /** Endgame: confirm a player's reveal (resolves once every leader confirms). */
  onConfirmEndgameReveal?: (playerId: number) => void
  /** Endgame: open the analytics panel (covers the right side). */
  onOpenEndgameAnalytics?: () => void
}

const CombatAreaCluster: React.FC<CombatAreaClusterProps> = ({
  players,
  activePlayerId,
  gameState,
  modalContainerRef,
  gridHeightPercent,
  onPlayerSelect,
  riseOfIx = false,
  firstPlayerMarker = 0,
  mentatOwner = null,
  layout = 'grid',
  className,
  style,
  'data-marker': dataMarker,
  birdseyeMode = null,
  birdseyeActions = null,
  birdseyeGainsByPlayer,
  birdseyeTroopsDeployed = 0,
  birdseyeDreadnoughtsDeployed = 0,
  birdseyeSpecimensDeployed = 0,
  birdseyeTroopsRetreated = 0,
  birdseyeIsHistoryView = false,
  birdseyeInteractionsHostRef,
  troopDeploy,
  dreadnoughtDeploy,
  specimenDeploy,
  deployEditFooter,
  onEditDeployment,
  desktopPlayAreaLayout: desktopPlayAreaLayoutProp,
  onDesktopPlayAreaLayoutChange,
  testOfHumanity = null,
  desertAmbush,
  onRevealEndgameIntrigue,
  onConfirmEndgameReveal,
  onOpenEndgameAnalytics,
}) => {
  const [detailPlayerId, setDetailPlayerId] = useState<number | null>(null)
  const [internalPlayAreaLayout, setInternalPlayAreaLayout] = useState<DesktopPlayAreaLayout>(
    readDesktopPlayAreaLayout
  )
  const desktopPlayAreaLayout = desktopPlayAreaLayoutProp ?? internalPlayAreaLayout
  const setDesktopPlayAreaLayout = (next: DesktopPlayAreaLayout) => {
    if (desktopPlayAreaLayoutProp == null) setInternalPlayAreaLayout(next)
    onDesktopPlayAreaLayoutChange?.(next)
  }
  const playerById = new Map(players.map(p => [p.id, p]))
  const detailPlayer = detailPlayerId == null ? null : playerById.get(detailPlayerId) ?? null
  const toggleDetailPlayer = (playerId: number) => {
    setDetailPlayerId(current => (current === playerId ? null : playerId))
  }
  const isRow = layout === 'row'
  const isColumn = layout === 'column'
  const isLinear = isRow || isColumn
  const birdseyeEnabled =
    Boolean(birdseyeMode) && ((isRow && birdseyeMode === 'mobile3b') || (isColumn && birdseyeMode === 'desktop6'))
  /** Desktop birdseye is always the chess-style horizontal log. Mobile stays vertical. */
  const playAreaHorizontal = isColumn && birdseyeEnabled
  const showFamilyAtomics = gameState?.expansions?.immortality === true
  const pendingEffectCardIds = playAreaCardIdsWithPendingEffectChoice(gameState, {
    isHistoryView: birdseyeIsHistoryView,
  })
  const pendingIntrigueIds = playAreaIntrigueIdsWithPendingEffectChoice(gameState, {
    isHistoryView: birdseyeIsHistoryView,
  })

  const clusterRef = useRef<HTMLDivElement>(null)
  const stackRef = useRef<HTMLDivElement>(null)
  const [rowSizes, setRowSizes] = useState<BirdseyeRowSizes>(readBirdseyeRowSizes)
  /** Expand button: the log fills the whole stage over the gains/leader lanes. */
  const [historyExpanded, setHistoryExpanded] = useState(false)

  // localStorage persistence disabled for now.
  // useEffect(() => {
  //   if (!playAreaHorizontal) return
  //   try {
  //     localStorage.setItem(BIRDSEYE_ROW_SIZES_KEY, JSON.stringify(rowSizes))
  //   } catch {
  //     /* ignore quota / private mode */
  //   }
  // }, [rowSizes, playAreaHorizontal])

  /** Resolved px height of the gains row (leader + play area follow it). */
  const readGainsHeight = useCallback(() => {
    const el = clusterRef.current
    if (!el) return 0
    const rows = getComputedStyle(el).gridTemplateRows.split(' ').map(parseFloat)
    return Number.isFinite(rows[0]) ? rows[0] : 0
  }, [])

  const readHistoryHeight = useCallback(
    () =>
      stackRef.current
        ?.querySelector<HTMLElement>('.birdseye-turn-history')
        ?.getBoundingClientRect().height ?? 0,
    []
  )

  const setRowSize = useCallback((key: keyof BirdseyeRowSizes, next: number) => {
    setRowSizes(prev => ({ ...prev, [key]: next }))
  }, [])

  const gainsDrag = useDragResizeArea({
    getSize: readGainsHeight,
    onResize: next => setRowSize('gains', next),
    min: 40,
    max: 600,
  })

  const clusterStyle = useMemo(
    () =>
      rowSizes.gains == null
        ? undefined
        : ({ '--birdseye-gains-slot-height': `${rowSizes.gains}px` } as React.CSSProperties),
    [rowSizes.gains]
  )

  const stackStyle = useMemo(
    () =>
      rowSizes.history == null
        ? undefined
        : ({ '--birdseye-turn-history-height': `${rowSizes.history}px` } as React.CSSProperties),
    [rowSizes.history]
  )

  useEffect(() => {
    if (detailPlayerId == null) return
    if (!players.some(player => player.id === detailPlayerId)) setDetailPlayerId(null)
  }, [detailPlayerId, players])

  useEffect(() => {
    if (!isColumn || !birdseyeEnabled) return
    try {
      localStorage.setItem(DESKTOP_PLAY_AREA_LAYOUT_KEY, desktopPlayAreaLayout)
    } catch {
      /* ignore quota / private mode */
    }
  }, [desktopPlayAreaLayout, isColumn, birdseyeEnabled])

  const outerStyle = useMemo(() => {
    if (isLinear || gridHeightPercent == null) return style
    return {
      ...style,
      height: `${gridHeightPercent}%`,
    }
  }, [gridHeightPercent, isLinear, style])

  /** Endgame: reuse the conflict-rewards seat controls (intrigue slot + Continue). */
  const buildEndgameActions = (player: Player): BirdseyeSeatActions | null => {
    if (!gameState || gameState.phase !== GamePhase.END_GAME) return null
    if (gameState.endgameWinners || gameState.historyEntryKind) return null
    if (!onRevealEndgameIntrigue) return null
    const confirmed = gameState.endgameRevealDonePlayers?.has(player.id) ?? false
    return {
      playDisabled: true,
      revealDisabled: true,
      intrigueDisabled: player.intrigueCount === 0,
      intrigueCount: player.intrigueCount,
      techCount: 0,
      techDisabled: true,
      showTech: false,
      hidePlayReveal: true,
      showEndTurn: true,
      endTurnDisabled: confirmed,
      endTurnTitle: confirmed ? 'Confirmed' : 'Confirm reveal',
      endTurnLabel: confirmed ? 'Confirmed' : 'Continue',
      agents: player.agents,
      handCount: player.handCount,
      onPlay: () => {},
      onReveal: () => {},
      onIntrigue: () => onRevealEndgameIntrigue(player.id),
      onEndTurn: () => onConfirmEndgameReveal?.(player.id),
    }
  }

  const renderSeat = (playerId: number) => {
    const player = playerById.get(playerId)
    if (!player) return null

    const isActive = player.id === activePlayerId
    const humanityOptions =
      testOfHumanity &&
      !birdseyeIsHistoryView &&
      gameState?.currTurn?.opponentDiscardState?.effect === CustomEffect.TEST_OF_HUMANITY &&
      gameState.currTurn.opponentDiscardState.remainingOpponents.includes(player.id)
        ? testOfHumanityOptions(gameState, player)
        : null
    const humanityButtons =
      humanityOptions && testOfHumanity ? (
        <TestOfHumanityChoice
          canDiscard={humanityOptions.canDiscard}
          canLose={humanityOptions.canLose}
          onDiscard={() => testOfHumanity.onDiscard(player.id)}
          onLoseTroop={() => testOfHumanity.onLoseTroop(player.id)}
        />
      ) : null
    const seatGains = birdseyeGainsByPlayer?.[player.id] ?? []
    const compactConflictTitles =
      gameState?.phase === GamePhase.COMBAT_REWARDS ||
      gameState?.historyEntryKind === 'conflict-rewards'
    const isRevealSeat =
      gameState?.currTurn?.type === TurnType.REVEAL && gameState.currTurn.playerId === player.id
    const resolveSeatCard =
      gameState == null
        ? undefined
        : (cardId: number, name: string) =>
            resolveCardInSnapshot(gameState, player.id, cardId) ??
            (name ? resolveCardInSnapshotByName(gameState, player.id, name) : undefined)
    const showActiveActions = Boolean(
      birdseyeEnabled && isActive && birdseyeActions && !birdseyeIsHistoryView
    )
    const showDeployEdit = Boolean(birdseyeEnabled && isActive && deployEditFooter)
    const seatDeploy = showActiveActions || showDeployEdit
      ? { troopDeploy, dreadnoughtDeploy, specimenDeploy }
      : {}
    const seatRetreat =
      !isActive && desertAmbush ? (
        <DesertAmbushSeatRetreat
          player={player}
          combatTroops={gameState?.combatTroops?.[player.id] ?? 0}
          riseOfIx={riseOfIx}
          desertAmbush={desertAmbush}
        />
      ) : null

    const quadrant = (
      <PlayerQuadrant
        player={player}
        isActive={isActive}
        isFirstPlayer={player.id === firstPlayerMarker}
        hasMentat={player.id === mentatOwner}
        riseOfIx={riseOfIx}
        showFamilyAtomics={showFamilyAtomics}
        onSelect={() =>
          onPlayerSelect ? onPlayerSelect(player) : toggleDetailPlayer(player.id)
        }
      />
    )

    if (!birdseyeEnabled) {
      return (
        <div
          key={playerId}
          className={[
            'combat-area-cluster__seat',
            `combat-area-cluster__seat--${player.color}`,
            isActive ? 'combat-area-cluster__seat--active' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {quadrant}
        </div>
      )
    }

    if (birdseyeMode === 'mobile3b') {
      return (
        <div
          key={playerId}
          className={[
            'combat-area-cluster__seat',
            'combat-area-cluster__seat--birdseye',
            `combat-area-cluster__seat--${player.color}`,
            isActive ? 'combat-area-cluster__seat--active' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <div className="combat-area-cluster__seat-main">
            <div className="combat-area-cluster__seat-chrome">
              <PlayerQuadrant
                player={player}
                isActive={isActive}
                isFirstPlayer={player.id === firstPlayerMarker}
                hasMentat={player.id === mentatOwner}
                riseOfIx={riseOfIx}
                showFamilyAtomics={showFamilyAtomics}
                showResources={false}
                onSelect={() =>
                  onPlayerSelect ? onPlayerSelect(player) : toggleDetailPlayer(player.id)
                }
              />
            </div>
            <div className="combat-area-cluster__seat-meta">
              <ResourceGrid player={player} riseOfIx={riseOfIx} />
              <BirdseyeSeatGains
                playerId={player.id}
                playerColor={player.color}
                leaderName={player.leader.name}
                gains={seatGains}
                resolveCard={resolveSeatCard}
                troopsDeployed={isActive ? birdseyeTroopsDeployed : 0}
                dreadnoughtsDeployed={isActive ? birdseyeDreadnoughtsDeployed : 0}
                specimensDeployed={isActive ? birdseyeSpecimensDeployed : 0}
                troopsRetreated={isActive ? birdseyeTroopsRetreated : 0}
                /* Totals hidden for now (mobile + desktop); keep prop wiring. */
                showTotals={false}
                showSourceTitles={false}
                compactConflictTitles={compactConflictTitles}
                revealPooledTotals={isRevealSeat}
                onEditDeployment={isActive ? onEditDeployment : undefined}
              />
              {seatRetreat}
              {humanityButtons}
            </div>
          </div>
        </div>
      )
    }

    /* desktop6 */
    const seatPlayAreaCards = gameState
      ? getPlayAreaCardsForTurnView(gameState, player)
      : (player.playArea ?? [])
    const endgameActions = buildEndgameActions(player)

    return (
      <div
        key={playerId}
        className={[
          'combat-area-cluster__seat',
          'combat-area-cluster__seat--birdseye',
          `combat-area-cluster__seat--${player.color}`,
          isActive ? 'combat-area-cluster__seat--active' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="combat-area-cluster__seat-main">
          <div className="combat-area-cluster__seat-head">
            <div className="combat-area-cluster__seat-gains-slot">
              <BirdseyeSeatGains
                playerId={player.id}
                playerColor={player.color}
                leaderName={player.leader.name}
                gains={seatGains}
                resolveCard={resolveSeatCard}
                troopsDeployed={isActive ? birdseyeTroopsDeployed : 0}
                dreadnoughtsDeployed={isActive ? birdseyeDreadnoughtsDeployed : 0}
                specimensDeployed={isActive ? birdseyeSpecimensDeployed : 0}
                troopsRetreated={isActive ? birdseyeTroopsRetreated : 0}
                showTotals={false}
                showSourceTitles
                compactConflictTitles={compactConflictTitles}
                revealPooledTotals={isRevealSeat}
                onEditDeployment={isActive ? onEditDeployment : undefined}
              />
            </div>
            <div
              className={[
                'combat-area-cluster__seat-leader-stack',
                playAreaHorizontal ? 'birdseye-drag-surface' : '',
                playAreaHorizontal && gainsDrag.dragging ? 'birdseye-drag-surface--active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              {...(playAreaHorizontal ? gainsDrag.dragProps : {})}
            >
              <div className="combat-area-cluster__seat-leader">
                <div className="combat-area-cluster__seat-chrome">
                  <PlayerQuadrant
                    player={player}
                    isActive={isActive}
                    isFirstPlayer={player.id === firstPlayerMarker}
                    hasMentat={player.id === mentatOwner}
                    riseOfIx={riseOfIx}
                    showFamilyAtomics={showFamilyAtomics}
                    showResources={false}
                    onSelect={() =>
                      onPlayerSelect ? onPlayerSelect(player) : toggleDetailPlayer(player.id)
                    }
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="combat-area-cluster__seat-meta">
            <ResourceGrid
              player={player}
              riseOfIx={riseOfIx}
              dragProps={playAreaHorizontal ? gainsDrag.dragProps : undefined}
              dragging={playAreaHorizontal && gainsDrag.dragging}
            />
            <BirdseyeSeatPlayArea
              cards={seatPlayAreaCards}
              isActive={isActive}
              revealedCardIds={getRevealedCardIdsForTurnView(gameState, player)}
              pendingEffectCardIds={isActive ? pendingEffectCardIds : undefined}
              playedIntrigues={getPlayedIntrigueCardsForTurnView(gameState, player)}
              activeIntrigues={getActiveIntrigueCardsForTurnView(gameState, player)}
              pendingIntrigueIds={isActive ? pendingIntrigueIds : undefined}
              interactionsHostRef={
                showActiveActions && birdseyeActions ? birdseyeInteractionsHostRef : undefined
              }
            />
            {endgameActions ? (
              <BirdseyeDesktopControls
                player={player}
                actions={endgameActions}
                gameState={gameState}
                isHistoryView={birdseyeIsHistoryView}
              />
            ) : showActiveActions && birdseyeActions ? (
              <BirdseyeDesktopControls
                player={player}
                actions={birdseyeActions}
                gameState={gameState}
                isHistoryView={birdseyeIsHistoryView}
                {...seatDeploy}
              />
            ) : showDeployEdit ? (
              <BirdseyeDesktopControls
                player={player}
                gameState={gameState}
                isHistoryView
                deployOnly
                deployEditFooter={deployEditFooter}
                {...seatDeploy}
              />
            ) : seatRetreat || humanityButtons ? (
              <div className="birdseye-seat__controls-row">
                <div className="birdseye-seat__controls-stack">
                  {seatRetreat}
                  {humanityButtons}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    )
  }

  /** Seat order by player id: P1 (former top-left) → P2 → P3 → P4 — turn sequence. */
  const linearPlayerIds = useMemo(
    () =>
      COMBAT_AREA_COLUMNS.flatMap(columnPlayerIds => columnPlayerIds).sort((a, b) => a - b),
    []
  )

  const activePlayer = playerById.get(activePlayerId)
  const showMobileDeploy =
    birdseyeEnabled &&
    birdseyeMode === 'mobile3b' &&
    !birdseyeIsHistoryView &&
    Boolean(activePlayer) &&
    isCombatDeployDockVisible(troopDeploy, dreadnoughtDeploy, specimenDeploy)

  return (
    <>
      <div
        className={className}
        style={outerStyle}
        data-marker={dataMarker}
      >
        <div
          ref={stackRef}
          className={[
            'combat-area-cluster-stack',
            isRow ? 'combat-area-cluster-stack--row' : '',
            isColumn ? 'combat-area-cluster-stack--column' : '',
            playAreaHorizontal ? 'combat-area-cluster-stack--play-horizontal' : '',
            rowSizes.history != null ? 'birdseye-turn-history-resized' : '',
            historyExpanded ? 'birdseye-turn-history-expanded' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={stackStyle}
        >
          {isRow && birdseyeEnabled ? (
            <div
              className="combat-area-cluster__gains-dir"
              role="group"
              aria-label="Play area orientation"
            >
              <button
                type="button"
                className="combat-area-cluster__gains-dir-btn"
                aria-pressed
                hidden={true}
                onClick={() => setDesktopPlayAreaLayout('vertical')}
              >
                Turn log vertical
              </button>
            </div>
          ) : null}
          {showMobileDeploy && activePlayer ? (
            <div className="combat-area-cluster__mobile-deploy" onClick={e => e.stopPropagation()}>
              <CombatDeployDock
                troopDeploy={troopDeploy}
                dreadnoughtDeploy={dreadnoughtDeploy}
                specimenDeploy={specimenDeploy}
                activePlayerId={activePlayer.id}
                activePlayerColor={activePlayer.color}
              />
            </div>
          ) : null}
          {playAreaHorizontal ? (
            <>
              <BirdseyeTurnHistoryGrid
                playerIds={linearPlayerIds}
                players={players}
                onOpenEndgameAnalytics={onOpenEndgameAnalytics}
                expanded={historyExpanded}
                onToggleExpanded={() => setHistoryExpanded(value => !value)}
              />
              <ResizeHandle
                className="birdseye-resize-handle birdseye-resize-handle--history"
                label="Resize turn history"
                getSize={readHistoryHeight}
                onResize={next => setRowSize('history', next)}
                min={48}
                max={800}
              />
            </>
          ) : null}
          <div
            ref={clusterRef}
            style={clusterStyle}
            className={[
              'combat-area-cluster',
              'combat-area-cluster--with-status-inline',
              isRow ? 'combat-area-cluster--row' : '',
              isColumn ? 'combat-area-cluster--column' : '',
              birdseyeEnabled ? 'combat-area-cluster--birdseye' : '',
              playAreaHorizontal ? 'combat-area-cluster--play-horizontal' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {isLinear
              ? linearPlayerIds.map(renderSeat)
              : COMBAT_AREA_COLUMNS.map((columnPlayerIds, columnIndex) => (
                  <div key={columnIndex} className="combat-area-cluster__column">
                    {columnPlayerIds.map(renderSeat)}
                  </div>
                ))}
          </div>
        </div>
      </div>

      {(() => {
        const promptedPlayer =
          testOfHumanity?.selectingPlayerId == null
            ? null
            : playerById.get(testOfHumanity.selectingPlayerId) ?? null
        const modalPlayer = promptedPlayer ?? detailPlayer
        if (!modalPlayer) return null
        return (
          <CombatPlayerDetailModal
            key={promptedPlayer ? `discard-${modalPlayer.id}` : modalPlayer.id}
            player={modalPlayer}
            gameState={gameState}
            containerRef={modalContainerRef}
            onSelectDeckCard={
              promptedPlayer && testOfHumanity
                ? card => testOfHumanity.onSelectCard(promptedPlayer.id, card.id)
                : undefined
            }
            onClose={
              promptedPlayer && testOfHumanity
                ? testOfHumanity.onCancelSelect
                : () => setDetailPlayerId(null)
            }
          />
        )
      })()}
    </>
  )
}

export default CombatAreaCluster
