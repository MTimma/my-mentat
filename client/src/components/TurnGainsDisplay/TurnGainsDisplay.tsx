import React, { useMemo } from 'react'
import { Card, Gain, GainSource, PlayerColor, RewardType } from '../../types/GameTypes'
import {
  ACQUIRE_GROUP_TITLE,
  aggregateInfluenceGains,
  aggregateResourceGains,
  computeTurnGainTotals,
  discardedOrTrashedCardLabel,
  freighterAdvanceIconCount,
  freighterRecallStepOrdinal,
  getGainGroupAgentIcon,
  getGainGroupIcon,
  getCombatSourceContributions,
  getPersuasionSourceContributions,
  getRepeatedIconDisplay,
  compactBirdseyeGainTitle,
  groupGainsForDisplay,
  INLINE_DISCARDS_GROUP_KEY,
  isRevealPooledRewardType,
  isSelfTrashedTechTileGain,
  peelFreighterRecallsFromCosts,
  placementRankFromGainName,
  resolveFreighterMoveGroupTitle,
  splitGainsByCostAndReward,
  splitRevealPooledGains,
  type AggregatedResourceGain,
  type CardTypeTotal,
  type InfluenceTypeTotal,
  type PooledSourceContribution,
  type ResourceTypeTotal,
  type TurnGainSourceGroup,
} from '../../utils/turnGainsDisplay'
import {
  factionFromInfluenceGainName,
  getAnyFactionInfluenceGainIcon,
  getAnyFactionInfluenceLossIcon,
  getFactionBumpIcon,
} from '../../utils/influenceDisplay'
import { getRewardDisplayName, getRewardIcon } from '../../utils/rewardIcons'
import { getAgentIconImage } from '../../utils/agentIconDisplay'
import { getTechTileByName } from '../../data/techTiles'
import { getLeaderImage } from '../../data/leaders'
import AgentIcon from '../AgentIcon/AgentIcon'
import DreadnoughtIcon from '../DreadnoughtIcon/DreadnoughtIcon'
import FreighterIcon from '../FreighterIcon/FreighterIcon'
import TechTileFlipBadge from '../TechTileFlipBadge/TechTileFlipBadge'
import PlacementMedal from '../PlacementMedal/PlacementMedal'
import { catalogDeckCardImageById } from '../../utils/cardCatalogLookup'
import { withImageZoomHint } from '../AltImagePreview/imageZoomHint'
import './TurnGainsDisplay.css'

const TECH_GAIN_TITLE_PREFIX = 'Tech: '

/** Immortality specimen icon, used for specimens deployed to the Conflict. */
const SPECIMEN_ICON = 'icon/specimen.png'

/** Tech acquire discount badges: −1 (Tech Negotiation) and −2 (Shipping level 3). */
const TECH_DISCOUNT_ICON = '/icon/tech_discount.png'
const TECH_DISCOUNT_2_ICON = '/icon/tech_discount_shipping.png'

function techDiscountIcon(amount: number): string {
  return Math.abs(amount) >= 2 ? TECH_DISCOUNT_2_ICON : TECH_DISCOUNT_ICON
}

function techTileFromGroupTitle(title: string) {
  if (!title.startsWith(TECH_GAIN_TITLE_PREFIX)) return undefined
  return getTechTileByName(title.slice(TECH_GAIN_TITLE_PREFIX.length))
}

function sourceTitleText(title: string) {
  if (title.startsWith(TECH_GAIN_TITLE_PREFIX)) return title.slice(TECH_GAIN_TITLE_PREFIX.length)
  return title
}

function distinctCardCopyCount(gains: Gain[]): number {
  const ids = new Set<number>()
  for (const gain of gains) {
    if (gain.source !== GainSource.CARD) continue
    if (gain.sourceId) ids.add(gain.sourceId)
  }
  return ids.size
}

function renderSourceGroupTitle(
  group: TurnGainSourceGroup,
  title: string,
  leader?: { name: string; image?: string }
) {
  const groupIcon = getGainGroupIcon({ ...group, title })
  const agentIcon = getAgentIconImage(getGainGroupAgentIcon(group))
  // The signet ring icon stands in for the leader's ability — zoom to the leader card.
  const ringLeaderImage = groupIcon === '/icon/ring.png' ? leader?.image : undefined
  const ringTitle = ringLeaderImage ? withImageZoomHint(leader?.name) : title
  return (
    <span className="turn-gain-source-title" title={ringTitle}>
      {agentIcon ? (
        <img
          src={agentIcon}
          alt=""
          className="turn-gain-source-title-icon turn-gain-source-title-icon--agent"
          aria-hidden="true"
        />
      ) : null}
      {groupIcon ? (
        <img
          src={groupIcon}
          alt=""
          className="turn-gain-source-title-icon"
          aria-hidden="true"
          data-preview-src={ringLeaderImage}
        />
      ) : null}
      <span className="turn-gain-source-title-text">{sourceTitleText(title)}</span>
    </span>
  )
}

export interface TurnGainsDisplayProps {
  gains: Gain[]
  className?: string
  /** Player seat for colored dreadnought / agent gain icons. */
  playerId?: number
  /** When set, tints agent/dreadnought icons by assigned seat color. */
  playerColor?: PlayerColor
  /** Leader name for the seat — the signet ring source icon zooms to this leader card. */
  leaderName?: string
  /** Each source group shows a short title above its cost → reward row. */
  showSourceTitles?: boolean
  /** Net summary row (turn history). */
  showTotals?: boolean
  /** Only render the totals row (and combat troop counts), not per-source groups. */
  totalsOnly?: boolean
  /**
   * Reveal turn: persuasion + swords as a totals row; other effects keep
   * their card/source title.
   */
  revealPooledTotals?: boolean
  /** Resolve acquired/gained cards for thumbnails. */
  resolveCard?: (cardId: number, name: string) => Card | undefined
  /** Troops sent to the Conflict this turn (shown after source groups). */
  troopsDeployedToConflict?: number
  /** Dreadnoughts sent to the Conflict this turn (same Deployed row as troops). */
  dreadnoughtsDeployedToConflict?: number
  /** Immortality — specimens deployed from the Axolotl tanks this turn (Deployed row). */
  specimensDeployedToConflict?: number
  /** Troops retreated from the Conflict this turn. */
  troopsRetreatedFromConflict?: number
  /** Opponent discards: one thumbnail row, no card-name titles. */
  inlineDiscards?: boolean
  /** Trashed cards: trash icon + card thumb, no red cost background (turn history). */
  inlineTrash?: boolean
  /** Totals row: show plain amounts for gains (e.g. 2 spice) without a leading +. */
  omitPositiveSign?: boolean
  /** Leader strip during conflict rewards: "1st"/"2nd"/"3rd", no card name. */
  compactConflictTitles?: boolean
  /** Past turn: pencil on Deployed opens the play-area deploy controls. */
  onEditDeployment?: () => void
}

/** Solari/spice/troop retreat: icon + count beside it (matches effect labels). */
const usesIconWithAmountLabel = (type: RewardType): boolean =>
  type === RewardType.SOLARI || type === RewardType.SPICE || type === RewardType.RETREAT

const usesStackedRepeatIcons = (type: RewardType): boolean =>
  type === RewardType.TROOPS ||
  type === RewardType.CARD ||
  type === RewardType.DRAW ||
  type === RewardType.WATER ||
  type === RewardType.DREADNOUGHT

const TurnGainsDisplay: React.FC<TurnGainsDisplayProps> = ({
  gains,
  className = '',
  playerId = 0,
  playerColor,
  leaderName,
  showSourceTitles = true,
  showTotals = false,
  totalsOnly = false,
  revealPooledTotals = false,
  resolveCard,
  troopsDeployedToConflict = 0,
  dreadnoughtsDeployedToConflict = 0,
  specimensDeployedToConflict = 0,
  troopsRetreatedFromConflict = 0,
  inlineDiscards = false,
  inlineTrash = false,
  omitPositiveSign = false,
  compactConflictTitles = false,
  onEditDeployment,
}) => {
  const leader = useMemo(
    () => (leaderName ? { name: leaderName, image: getLeaderImage(leaderName) } : undefined),
    [leaderName]
  )
  const deployedCount = Math.max(0, troopsDeployedToConflict)
  const dreadnoughtsDeployed = Math.max(0, dreadnoughtsDeployedToConflict)
  const specimensDeployed = Math.max(0, specimensDeployedToConflict)
  const retreatedCount = Math.max(0, troopsRetreatedFromConflict)
  const totals = useMemo(() => {
    if (revealPooledTotals) {
      return computeTurnGainTotals(splitRevealPooledGains(gains).pooled)
    }
    if (showTotals || totalsOnly) return computeTurnGainTotals(gains)
    return null
  }, [gains, revealPooledTotals, showTotals, totalsOnly])
  const persuasionContributions = useMemo(
    () =>
      revealPooledTotals ? getPersuasionSourceContributions(splitRevealPooledGains(gains).pooled) : [],
    [gains, revealPooledTotals]
  )
  const combatContributions = useMemo(
    () =>
      revealPooledTotals ? getCombatSourceContributions(splitRevealPooledGains(gains).pooled) : [],
    [gains, revealPooledTotals]
  )
  const groups = useMemo(() => {
    if (totalsOnly) return []
    const sourceGains = revealPooledTotals ? splitRevealPooledGains(gains).specifics : gains
    return groupGainsForDisplay(sourceGains, { inlineDiscards })
  }, [gains, inlineDiscards, revealPooledTotals, totalsOnly])
  const hasTotals =
    totals != null &&
    (totals.resources.length > 0 || totals.influence.length > 0 || totals.cards.length > 0)

  if (
    !hasTotals &&
    groups.length === 0 &&
    deployedCount === 0 &&
    dreadnoughtsDeployed === 0 &&
    specimensDeployed === 0 &&
    retreatedCount === 0 &&
    !onEditDeployment
  ) {
    return null
  }
  const troopIcon = getRewardIcon(RewardType.TROOPS)
  const troopDisplayName = getRewardDisplayName(RewardType.TROOPS)

  const renderGainMultiplier = (amount: number) => {
    const absAmount = Math.abs(amount)
    if (absAmount < 2) return null
    return <span className="gain-multiplier">{absAmount}</span>
  }

  const iconSrc = (iconPath: string) =>
    iconPath.startsWith('/') ? iconPath : `/${iconPath}`

  const renderDreadnoughtGainIcon = (className = 'gain-icon') => (
    <DreadnoughtIcon playerId={playerId} color={playerColor} className={className} />
  )

  const renderAgentGainIcon = (className = 'turn-gain-agent-icon') => (
    <AgentIcon playerId={playerId} color={playerColor} className={className} />
  )

  const renderFreighterMove = (
    direction: 'up' | 'down',
    stepAmount: number,
    className = 'turn-gain-freighter-icon'
  ) => {
    if (direction === 'up') {
      const count = freighterAdvanceIconCount(stepAmount)
      const title = count > 1 ? `Advance ${count}` : 'Advance'
      return (
        <span className="turn-gain-freighter-moves" title={title}>
          {Array.from({ length: count }, (_, index) => (
            <span key={index} className="turn-gain-freighter-move">
              <FreighterIcon direction="up" size="sm" className={className} title="Advance" />
            </span>
          ))}
        </span>
      )
    }

    const ordinal = freighterRecallStepOrdinal(stepAmount)
    const title = ordinal ? `Recall ${ordinal}` : 'Recall'
    return (
      <span className="turn-gain-freighter-move" title={title}>
        <FreighterIcon direction="down" size="sm" className={className} title={title} />
        {ordinal ? <span className="turn-gain-freighter-step">{ordinal}</span> : null}
      </span>
    )
  }

  const renderGainIcon = (iconPath: string, displayName: string, className = 'gain-icon') => {
    if (iconPath.includes('dreadnought')) {
      return renderDreadnoughtGainIcon(className)
    }

    return (
    <img
      src={iconSrc(iconPath)}
      alt=""
      className={className}
      aria-hidden="true"
      onError={e => {
        e.currentTarget.style.display = 'none'
        const parent = e.currentTarget.parentElement
        if (!parent || parent.querySelector('.gain-text-fallback')) return
        const textSpan = document.createElement('span')
        textSpan.className = 'gain-text-fallback'
        textSpan.textContent = displayName
        parent.appendChild(textSpan)
      }}
    />
    )
  }

  const renderRepeatedIcons = (iconPath: string, displayName: string, amount: number) => {
    const { iconCount, showTotalMultiplier } = getRepeatedIconDisplay(amount)
    return (
      <>
        {Array.from({ length: iconCount }, (_, i) => (
          <React.Fragment key={i}>{renderGainIcon(iconPath, displayName)}</React.Fragment>
        ))}
        {showTotalMultiplier ? renderGainMultiplier(amount) : null}
      </>
    )
  }

  const renderCardThumb = (cardId: number, name: string, count: number, key: string) => {
    const card = resolveCard?.(cardId, name)
    const image = card?.image
    const label = card?.name ?? name
    const absCount = Math.abs(count)
    if (!image) {
      return (
        <span key={key} className="turn-gain-card-thumb turn-gain-card-thumb--fallback" title={label}>
          <span className="turn-gain-card-thumb-fallback-text">{label}</span>
          {absCount > 1 ? <span className="gain-multiplier">×{absCount}</span> : null}
        </span>
      )
    }
    const { iconCount, showTotalMultiplier } = getRepeatedIconDisplay(absCount)
    return (
      <span key={key} className="turn-gain-card-thumb" title={withImageZoomHint(label)}>
        {Array.from({ length: iconCount }, (_, i) => (
          <img
            key={i}
            src={image}
            alt=""
            className="turn-gain-card-thumb-img"
            draggable={false}
            data-preview-src={image}
          />
        ))}
        {showTotalMultiplier ? renderGainMultiplier(absCount) : null}
      </span>
    )
  }

  const renderTechTileGain = (name: string | undefined, key: string) => {
    const tile = name ? getTechTileByName(name) : undefined
    const label = tile?.name ?? name ?? 'Tech'
    const image = tile?.image
    return (
      <span
        key={key}
        className="turn-gain-tech-title"
        title={image ? withImageZoomHint(label) : label}
      >
        {image ? (
          <img
            src={image}
            alt=""
            className="turn-gain-tech-title-icon"
            draggable={false}
            data-preview-src={image}
          />
        ) : null}
        <span className="turn-gain-tech-title-label">{label}</span>
      </span>
    )
  }

  const renderAcquiredCardTitle = (cardId: number | undefined, name: string | undefined, key: string) => {
    const card = cardId != null ? resolveCard?.(cardId, name ?? '') : undefined
    const label = card?.name ?? name ?? 'Card'
    const image = card?.image || (cardId != null ? catalogDeckCardImageById(cardId) : undefined)
    return (
      <span
        key={key}
        className="turn-gain-card-title"
        title={image ? withImageZoomHint(label) : label}
      >
        {image ? (
          <img
            src={image}
            alt=""
            className="turn-gain-card-title-zoom-src"
            draggable={false}
            data-preview-src={image}
          />
        ) : null}
        {label}
      </span>
    )
  }

  const renderCardGains = (cardId: number | undefined, name: string | undefined, amount: number, key: string) => {
    if (cardId != null && name && resolveCard) {
      return renderCardThumb(cardId, name, amount, key)
    }
    const iconPath = getRewardIcon(RewardType.CARD)
    const displayName = getRewardDisplayName(RewardType.CARD, name)
    if (iconPath && Math.abs(amount) >= 2) {
      return (
        <span key={key} className="gain-item gain-item--reward">
          {renderRepeatedIcons(iconPath, displayName, amount)}
        </span>
      )
    }
    return (
      <span key={key} className="gain-text-fallback">
        {name ?? displayName}
        {Math.abs(amount) > 1 ? ` ×${Math.abs(amount)}` : ''}
      </span>
    )
  }

  const renderResourceWithAmount = (
    iconPath: string,
    amount: number,
    displayName: string,
    side: 'cost' | 'reward',
    hideAmountWhenOne = false
  ) => {
    const absAmount = Math.abs(amount)
    return (
      <span
        className={`turn-gain-resource-token turn-gain-resource-token--${side}`}
        title={displayName}
        aria-hidden="true"
      >
        {renderGainIcon(iconPath, displayName, 'turn-gain-resource-icon')}
        {absAmount > 1 || !hideAmountWhenOne ? (
          <span className="turn-gain-resource-amt">{absAmount}</span>
        ) : null}
      </span>
    )
  }

  const cardLabelForTrashOrDiscard = (gain: AggregatedResourceGain) => {
    const resolved =
      gain.cardId != null ? resolveCard?.(gain.cardId, gain.name ?? '') : undefined
    return discardedOrTrashedCardLabel(gain, resolved?.name)
  }

  const renderInlineTrashGain = (gain: AggregatedResourceGain, index: number) => {
    const iconPath = getRewardIcon(RewardType.TRASH)
    const label = cardLabelForTrashOrDiscard(gain)
    return (
      <div
        key={`trash-inline-${index}`}
        className="gain-item gain-item--trash-inline"
        aria-label={`Trashed ${label}`}
      >
        {iconPath ? renderGainIcon(iconPath, 'Trash', 'turn-gain-trash-icon') : null}
        {renderAcquiredCardTitle(gain.cardId, label, `trash-inline-card-${index}`)}
      </div>
    )
  }

  const renderInlineDiscardGain = (gain: AggregatedResourceGain, index: number) => {
    const iconPath = getRewardIcon(RewardType.DISCARD)
    const label = cardLabelForTrashOrDiscard(gain)
    return (
      <div
        key={`discard-inline-${index}`}
        className="gain-item gain-item--discard-inline"
        aria-label={`Discarded ${label}`}
      >
        {iconPath ? renderGainIcon(iconPath, 'Discard', 'turn-gain-discard-icon') : null}
        {renderCardGains(gain.cardId, label, gain.amount, `discard-inline-card-${index}`)}
      </div>
    )
  }

  const renderResourceGain = (
    gain: AggregatedResourceGain,
    index: number,
    side: 'cost' | 'reward',
    acquiredCardTitle = false
  ) => {
    const rewardType = gain.type as RewardType
    const iconPath =
      rewardType === RewardType.RETREAT
        ? getRewardIcon(RewardType.TROOPS)
        : getRewardIcon(rewardType)
    const isCost = side === 'cost'
    const displayName =
      rewardType === RewardType.FREIGHTER
        ? isCost
          ? 'Recall'
          : 'Advance'
        : rewardType === RewardType.SWORDMASTER
          ? 'Agent'
          : rewardType === RewardType.RETREAT
            ? getRewardDisplayName(RewardType.TROOPS)
            : getRewardDisplayName(rewardType, gain.name)
    const absAmount = Math.abs(gain.amount)
    const freighterOrdinal = rewardType === RewardType.FREIGHTER && isCost
      ? freighterRecallStepOrdinal(absAmount)
      : null
    const ariaLabel =
      rewardType === RewardType.FREIGHTER
        ? isCost
          ? freighterOrdinal
            ? `Recall ${freighterOrdinal}`
            : 'Recall'
          : absAmount > 1
            ? `Advance ${absAmount}`
            : 'Advance'
        : absAmount === 1
          ? `${isCost ? 'Paid' : 'Gained'} 1 ${displayName}`
          : `${isCost ? 'Paid' : 'Gained'} ${absAmount} ${displayName}`

    return (
      <div
        key={`${side}-${index}`}
        className={`gain-item gain-item--${side}`}
        aria-label={ariaLabel}
      >
        {rewardType === RewardType.FREIGHTER ? (
          renderFreighterMove(isCost ? 'down' : 'up', absAmount)
        ) : rewardType === RewardType.SWORDMASTER ? (
          <span className="turn-gain-agent" title={displayName}>
            {renderAgentGainIcon()}
          </span>
        ) : rewardType === RewardType.CARD ? (
          acquiredCardTitle
            ? renderAcquiredCardTitle(gain.cardId, gain.name, `${side}-card-${index}`)
            : renderCardGains(gain.cardId, gain.name, gain.amount, `${side}-card-${index}`)
        ) : rewardType === RewardType.TECH ? (
          renderTechTileGain(gain.name, `${side}-tech-${index}`)
        ) : rewardType === RewardType.TECH_DISCOUNT ? (
          renderGainIcon(techDiscountIcon(absAmount), displayName, 'gain-icon gain-icon--tech-discount')
        ) : rewardType === RewardType.TRASH ? (
          renderInlineTrashGain(gain, index)
        ) : rewardType === RewardType.DISCARD ? (
          renderInlineDiscardGain(gain, index)
        ) : rewardType === RewardType.RECALL && gain.name ? (
          <span className="turn-gain-recall" title={`Recalled from ${gain.name}`}>
            <span className="turn-gain-recall-label">RECALL</span>
            <span className="turn-gain-recall-space">{gain.name}</span>
          </span>
        ) : rewardType === RewardType.PLACEMENT ? (
          <PlacementMedal rank={placementRankFromGainName(gain.name)} title={displayName} />
        ) : rewardType === RewardType.PERSUASION ? (
          <span className="gain-persuasion-badge" title={displayName} aria-hidden="true">
            <span className="gain-persuasion-diamond" />
            <span className="gain-persuasion-count">{isCost ? `−${absAmount}` : absAmount}</span>
          </span>
        ) : iconPath && rewardType === RewardType.INTRIGUE ? (
          renderResourceWithAmount(iconPath, gain.amount, displayName, side, true)
        ) : iconPath && usesStackedRepeatIcons(rewardType) && absAmount >= 2 ? (
          renderRepeatedIcons(iconPath, displayName, gain.amount)
        ) : iconPath && usesIconWithAmountLabel(rewardType) ? (
          renderResourceWithAmount(iconPath, gain.amount, displayName, side)
        ) : iconPath ? (
          <>
            {renderGainIcon(iconPath, displayName)}
            {renderGainMultiplier(gain.amount)}
          </>
        ) : (
          <span className="gain-text-fallback">{displayName}</span>
        )}
      </div>
    )
  }

  const renderInfluenceGain = (name: string, amount: number, index: number, side: 'cost' | 'reward') => {
    const isCost = side === 'cost'
    const absAmount = Math.abs(amount)
    const faction = factionFromInfluenceGainName(name)
    const iconPath = isCost
      ? faction
        ? `/icon/${faction}.png`
        : getAnyFactionInfluenceLossIcon()
      : faction
        ? getFactionBumpIcon(faction)
        : getAnyFactionInfluenceGainIcon(absAmount)

    return (
      <div
        key={`inf-${side}-${index}`}
        className={`gain-item gain-item--${side}`}
        aria-label={
          absAmount === 1
            ? `${isCost ? 'Lost' : 'Gained'} 1 influence`
            : `${isCost ? 'Lost' : 'Gained'} ${absAmount} influence`
        }
      >
        <img src={iconPath} alt="" className="gain-icon gain-icon--influence" aria-hidden="true" />
        {renderGainMultiplier(amount)}
      </div>
    )
  }

  const sortResourceGainsForDisplay = (resourceGains: AggregatedResourceGain[]) =>
    [...resourceGains].sort((a, b) => {
      const rank = (type: RewardType | string) => (type === RewardType.PERSUASION ? 0 : 1)
      return rank(a.type) - rank(b.type)
    })

  const renderGainSide = (sideGains: Gain[], side: 'cost' | 'reward', acquiredCardTitle = false) => {
    const resourceGains = sortResourceGainsForDisplay(aggregateResourceGains(sideGains))
    const influenceGains = aggregateInfluenceGains(sideGains)
    const trashGains =
      inlineTrash ? resourceGains.filter(g => g.type === RewardType.TRASH) : []
    const discardGains =
      inlineDiscards ? resourceGains.filter(g => g.type === RewardType.DISCARD) : []
    const nonSpecialResourceGains = resourceGains.filter(g => {
      if (inlineTrash && g.type === RewardType.TRASH) return false
      if (inlineDiscards && g.type === RewardType.DISCARD) return false
      if (g.type === RewardType.PLACEMENT) {
        const rank = placementRankFromGainName(g.name)
        if (rank < 1 || rank > 3) return false
      }
      return true
    })

    if (
      nonSpecialResourceGains.length === 0 &&
      influenceGains.length === 0 &&
      trashGains.length === 0 &&
      discardGains.length === 0
    ) {
      return null
    }

    return (
      <>
        {trashGains.length > 0 ? (
          <div className="turn-gains-side turn-gains-side--trash-inline">
            {trashGains.map((gain, idx) => renderInlineTrashGain(gain, idx))}
          </div>
        ) : null}
        {discardGains.length > 0 ? (
          <div className="turn-gains-side turn-gains-side--discard-inline">
            {discardGains.map((gain, idx) => renderInlineDiscardGain(gain, idx))}
          </div>
        ) : null}
        {nonSpecialResourceGains.length > 0 || influenceGains.length > 0 ? (
          <div className={`turn-gains-side turn-gains-side--${side}`}>
            {nonSpecialResourceGains.map((gain, idx) =>
              renderResourceGain(gain, idx, side, acquiredCardTitle)
            )}
            {influenceGains.map((gain, idx) => renderInfluenceGain(gain.name, gain.amount, idx, side))}
          </div>
        ) : null}
      </>
    )
  }

  const renderCombatUnitToken = (
    count: number,
    variant: 'deployed' | 'retreated',
    icon: React.ReactNode
  ) => (
    <span className={`turn-gain-combat-token turn-gain-combat-token--${variant}`}>
      {icon}
      <span className="turn-gain-combat-count">{count}</span>
    </span>
  )

  const renderCombatTroopCount = (
    count: number,
    variant: 'deployed' | 'retreated',
    title: string,
    iconPath: string | null,
    displayName: string
  ) => {
    if (count === 0) return null
    return (
      <div className={`turn-gain-source-group turn-gain-combat-group turn-gain-combat-group--${variant}`}>
        <span className="turn-gain-source-title turn-gain-source-title--combat" title={title}>
          {title}
        </span>
        <div
          className="turn-gain-source-flow"
          title={`${title}: ${count}`}
          aria-label={`${title}: ${count} troop${count === 1 ? '' : 's'}`}
        >
          <div className={`turn-gains-side turn-gains-side--${variant}`}>
            {iconPath ? (
              renderCombatUnitToken(
                count,
                variant,
                renderGainIcon(iconPath, displayName, 'turn-gain-combat-icon')
              )
            ) : (
              <span className="gain-text-fallback">{count}</span>
            )}
          </div>
        </div>
      </div>
    )
  }

  const renderDeployedUnits = () => {
    if (
      deployedCount === 0 &&
      dreadnoughtsDeployed === 0 &&
      specimensDeployed === 0 &&
      !onEditDeployment
    ) {
      return null
    }
    const parts: string[] = []
    if (deployedCount > 0) parts.push(`${deployedCount} troop${deployedCount === 1 ? '' : 's'}`)
    if (dreadnoughtsDeployed > 0) {
      parts.push(`${dreadnoughtsDeployed} dreadnought${dreadnoughtsDeployed === 1 ? '' : 's'}`)
    }
    if (specimensDeployed > 0) {
      parts.push(`${specimensDeployed} specimen${specimensDeployed === 1 ? '' : 's'}`)
    }
    const summary = parts.join(', ')
    return (
      <div
        className={[
          'turn-gain-source-group',
          'turn-gain-combat-group',
          'turn-gain-combat-group--deployed',
          onEditDeployment ? 'turn-gain-combat-group--editable' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <span className="turn-gain-source-title turn-gain-source-title--combat" title="Deployed">
          Deployed
        </span>
        <div
          className="turn-gain-source-flow turn-gain-source-flow--deployed"
          title={`Deployed: ${summary}`}
          aria-label={`Deployed: ${summary}`}
        >
          <div className="turn-gains-side turn-gains-side--deployed">
            {deployedCount > 0 && troopIcon
              ? renderCombatUnitToken(
                  deployedCount,
                  'deployed',
                  renderGainIcon(troopIcon, troopDisplayName, 'turn-gain-combat-icon')
                )
              : deployedCount > 0
                ? <span className="gain-text-fallback">{deployedCount}</span>
                : null}
            {dreadnoughtsDeployed > 0
              ? renderCombatUnitToken(
                  dreadnoughtsDeployed,
                  'deployed',
                  renderDreadnoughtGainIcon('turn-gain-combat-icon')
                )
              : null}
            {specimensDeployed > 0
              ? renderCombatUnitToken(
                  specimensDeployed,
                  'deployed',
                  renderGainIcon(SPECIMEN_ICON, 'Specimen', 'turn-gain-combat-icon')
                )
              : null}
          </div>
          {onEditDeployment ? (
            <button
              type="button"
              className="turn-gain-edit-btn"
              onClick={event => {
                event.stopPropagation()
                onEditDeployment()
              }}
              title="Edit how many units were deployed"
              aria-label="Edit how many units were deployed"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M12 20h9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path
                  d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ) : null}
        </div>
      </div>
    )
  }

  const formatSignedTotal = (value: number) => {
    if (value === 0) return '0'
    if (value < 0) return `−${Math.abs(value)}`
    return omitPositiveSign ? String(value) : `+${value}`
  }

  const renderTotalAmount = (value: number) => {
    if (value === 0) return null
    const isGain = value > 0
    return (
      <span className={`turn-gain-total-amt turn-gain-total-amt--${isGain ? 'gain' : 'cost'}`}>
        {formatSignedTotal(value)}
      </span>
    )
  }

  /** Single-unit gains where the icon alone is sufficient (matches effect labels). */
  const renderTotalIconOnlyAmount = (value: number) => {
    if (Math.abs(value) === 1) return null
    return renderTotalAmount(value)
  }

  const renderTotalInfluenceAmount = renderTotalIconOnlyAmount

  const renderPooledRevealLabel = () => (
    <span className="turn-gain-total-pooled-label">{`Revealed:`}</span>
  )

  const renderTotalPersuasionAmount = (value: number, revealedTotal = false) => {
    if (value === 0) return null
    const absAmount = Math.abs(value)
    const isCost = value < 0
    const signed = isCost ? `−${absAmount}` : String(absAmount)
    return (
      <span
        className="gain-persuasion-badge turn-gain-total-persuasion"
        title={revealedTotal ? `Persuasion revealed: ${signed}` : `Persuasion: ${signed}`}
        aria-label={
          revealedTotal
            ? `Persuasion revealed: ${absAmount}`
            : `Persuasion ${isCost ? 'spent' : 'gained'} ${absAmount}`
        }
      >
        <span className="gain-persuasion-diamond" aria-hidden="true" />
        <span className="gain-persuasion-count">{signed}</span>
      </span>
    )
  }

  /**
   * One source chip in the reveal-pooled breakdown rows (persuasion / combat). The thumb/title
   * layout is shared; only the amount badge differs per row.
   */
  const renderPooledSourceContribution = (
    source: PooledSourceContribution,
    variant: 'persuasion' | 'combat'
  ) => {
    const resolvedImage =
      source.kind === 'card' && source.cardId != null
        ? resolveCard?.(source.cardId, source.title)?.image || source.image
        : source.image
    const signed = source.amount < 0 ? `−${Math.abs(source.amount)}` : String(source.amount)
    const showThumb = (source.kind === 'card' || source.kind === 'intrigue') && Boolean(resolvedImage)
    const showTechThumb = source.kind === 'tech' && Boolean(resolvedImage)
    const showText = !showThumb
    const swordIcon = getRewardIcon(RewardType.COMBAT)

    return (
      <div
        key={source.key}
        className={`turn-gain-${variant}-source`}
        title={
          showThumb || showTechThumb
            ? withImageZoomHint(`${source.title}: ${signed}`)
            : `${source.title}: ${signed}`
        }
      >
        {showThumb ? (
          <img
            src={iconSrc(resolvedImage!)}
            alt=""
            className={`turn-gain-${variant}-source-thumb`}
            draggable={false}
            data-preview-src={iconSrc(resolvedImage!)}
          />
        ) : null}
        {showTechThumb ? (
          <img
            src={iconSrc(resolvedImage!)}
            alt=""
            className={`turn-gain-${variant}-source-tech`}
            draggable={false}
            data-preview-src={iconSrc(resolvedImage!)}
          />
        ) : null}
        {showText ? (
          <span className={`turn-gain-${variant}-source-text`}>{source.title}</span>
        ) : null}
        {variant === 'persuasion' ? (
          <span className="gain-persuasion-badge turn-gain-persuasion-source-amt" aria-hidden="true">
            <span className="gain-persuasion-diamond" />
            <span className="gain-persuasion-count">{signed}</span>
          </span>
        ) : (
          <span className="turn-gain-combat-badge turn-gain-combat-source-amt" aria-hidden="true">
            {swordIcon ? (
              <img src={iconSrc(swordIcon)} alt="" className="turn-gain-combat-icon" />
            ) : null}
            <span className="turn-gain-combat-count">{signed}</span>
          </span>
        )}
      </div>
    )
  }

  const renderPersuasionContribution = (source: PooledSourceContribution) =>
    renderPooledSourceContribution(source, 'persuasion')

  const renderCombatContribution = (source: PooledSourceContribution) =>
    renderPooledSourceContribution(source, 'combat')

  const renderTotalResource = (total: ResourceTypeTotal) => {
    const iconPath = getRewardIcon(total.type)
    const displayName = getRewardDisplayName(total.type)
    const hasBoth = total.gained > 0 && total.spent > 0
    const isPersuasion = total.type === RewardType.PERSUASION
    const isPooledRevealTotal = revealPooledTotals && isRevealPooledRewardType(total.type)
    const isFreighter = total.type === RewardType.FREIGHTER
    const isSwordmaster = total.type === RewardType.SWORDMASTER
    const usesIconOnlyForSingleUnit =
      total.type === RewardType.VICTORY_POINTS ||
      total.type === RewardType.WATER ||
      isSwordmaster
    const renderAmount = usesIconOnlyForSingleUnit ? renderTotalIconOnlyAmount : renderTotalAmount

    if (isFreighter) {
      const recallOrdinal = total.spent > 0 ? freighterRecallStepOrdinal(total.spent) : null
      const title = [
        total.gained > 1 ? `Advance ${total.gained}` : total.gained > 0 ? 'Advance' : null,
        total.spent > 0 ? (recallOrdinal ? `Recall ${recallOrdinal}` : 'Recall') : null,
      ]
        .filter(Boolean)
        .join(' ')
      return (
        <div
          key={total.type}
          className="turn-gain-total-item"
          title={title || 'Freighter'}
          aria-label={title || 'Freighter'}
        >
          {hasBoth ? (
            <span className="turn-gain-total-flow">
              {renderFreighterMove('up', total.gained, 'turn-gain-total-icon')}
              {renderFreighterMove('down', total.spent, 'turn-gain-total-icon')}
            </span>
          ) : total.spent > 0 ? (
            renderFreighterMove('down', total.spent, 'turn-gain-total-icon')
          ) : (
            renderFreighterMove('up', total.gained, 'turn-gain-total-icon')
          )}
        </div>
      )
    }

    if (isSwordmaster) {
      return (
        <div
          key={total.type}
          className="turn-gain-total-item"
          title={`${displayName}: ${formatSignedTotal(total.net)}`}
          aria-label={`${displayName} net ${total.net}`}
        >
          {renderAgentGainIcon('turn-gain-agent-icon turn-gain-total-icon')}
          {renderAmount(total.net)}
        </div>
      )
    }

    return (
      <div
        key={total.type}
        className={[
          'turn-gain-total-item',
          isPooledRevealTotal ? 'turn-gain-total-item--pooled-reveal' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        title={
          isPersuasion && revealPooledTotals
            ? `Persuasion total: ${formatSignedTotal(total.net)}`
            : `${displayName}: ${formatSignedTotal(total.net)}`
        }
        aria-label={
          isPersuasion && revealPooledTotals
            ? `Persuasion total ${total.net}`
            : `${displayName} net ${total.net}`
        }
      >
        {isPersuasion ? null : iconPath ? renderGainIcon(iconPath, displayName, 'turn-gain-total-icon') : null}
        {isPersuasion ? (
          hasBoth ? (
            <span className="turn-gain-total-flow">
              <span className="turn-gain-total-spent">{renderTotalPersuasionAmount(-total.spent)}</span>
              <span className="turn-gain-flow-arrow" aria-hidden="true">
                →
              </span>
              <span className="turn-gain-total-gained">
                {renderTotalPersuasionAmount(total.gained, revealPooledTotals && total.gained > 0)}
              </span>
            </span>
          ) : (
            renderTotalPersuasionAmount(total.net, revealPooledTotals && total.net > 0)
          )
        ) : hasBoth ? (
          <span className="turn-gain-total-flow">
            <span className="turn-gain-total-spent">{renderAmount(-total.spent)}</span>
            <span className="turn-gain-flow-arrow" aria-hidden="true">
              →
            </span>
            <span className="turn-gain-total-gained">{renderAmount(total.gained)}</span>
          </span>
        ) : (
          renderAmount(total.net)
        )}
      </div>
    )
  }

  const renderTotalInfluence = (total: InfluenceTypeTotal) => {
    const faction = factionFromInfluenceGainName(total.faction)
    const hasBoth = total.gained > 0 && total.lost > 0
    const iconPath = faction
      ? getFactionBumpIcon(faction)
      : getAnyFactionInfluenceGainIcon(Math.max(total.gained, total.lost, 1))

    return (
      <div
        key={total.faction}
        className="turn-gain-total-item"
        title={`Influence (${total.faction}): ${formatSignedTotal(total.net)}`}
      >
        <img src={iconPath} alt="" className="turn-gain-total-icon turn-gain-total-icon--influence" />
        {hasBoth ? (
          <span className="turn-gain-total-flow">
            <span className="turn-gain-total-spent">{renderTotalInfluenceAmount(-total.lost)}</span>
            <span className="turn-gain-flow-arrow" aria-hidden="true">
              →
            </span>
            <span className="turn-gain-total-gained">{renderTotalInfluenceAmount(total.gained)}</span>
          </span>
        ) : (
          renderTotalInfluenceAmount(total.net)
        )}
      </div>
    )
  }

  const renderTotalCards = (cards: CardTypeTotal[]) => {
    if (cards.length === 0) return null
    return (
      <div className="turn-gain-total-cards">
        {cards.map(card => renderCardThumb(card.cardId, card.name, card.count, `total-card-${card.cardId}`))}
      </div>
    )
  }

  const renderTotalsRow = () => {
    if (!hasTotals) return null
    const resourceTotals = revealPooledTotals
      ? totals!.resources.filter(total => isRevealPooledRewardType(total.type))
      : totals!.resources
    const influenceTotals = revealPooledTotals ? [] : totals!.influence
    const cardTotals = revealPooledTotals ? [] : totals!.cards
    if (resourceTotals.length === 0 && influenceTotals.length === 0 && cardTotals.length === 0) {
      return null
    }
    return (
      <div
        className={[
          'turn-gain-totals-group',
          revealPooledTotals && persuasionContributions.length > 0
            ? 'turn-gain-totals-group--persuasion-breakdown'
            : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {revealPooledTotals ? null : (
          <span className="turn-gain-source-title turn-gain-source-title--totals">Total</span>
        )}
        <div
          className={[
            'turn-gain-totals-row',
            revealPooledTotals && resourceTotals.length > 0 ? 'turn-gain-totals-row--pooled-reveal' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {revealPooledTotals && resourceTotals.length > 0 ? renderPooledRevealLabel() : null}
          {resourceTotals.map(renderTotalResource)}
          {influenceTotals.map(renderTotalInfluence)}
          {renderTotalCards(cardTotals)}
        </div>
        {revealPooledTotals && persuasionContributions.length > 0 ? (
          <div className="turn-gain-persuasion-sources" aria-label="Persuasion sources">
            {persuasionContributions.map(renderPersuasionContribution)}
          </div>
        ) : null}
        {revealPooledTotals && combatContributions.length > 0 ? (
          <div className="turn-gain-combat-sources" aria-label="Combat sources">
            {combatContributions.map(renderCombatContribution)}
          </div>
        ) : null}
      </div>
    )
  }

  const hasCombatSection =
    deployedCount > 0 ||
    dreadnoughtsDeployed > 0 ||
    specimensDeployed > 0 ||
    retreatedCount > 0

  return (
    <div
      className={[
        'turn-gains-display-root',
        showTotals || totalsOnly || (revealPooledTotals && hasTotals)
          ? 'turn-gains-display-root--with-totals'
          : '',
        totalsOnly ? 'turn-gains-display-root--totals-only' : '',
        revealPooledTotals ? 'turn-gains-display-root--reveal-pooled' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {renderTotalsRow()}
      <div className="turn-gains-display">
      {groups.map(group => {
        const isInlineDiscards = group.key === INLINE_DISCARDS_GROUP_KEY
        const groupTitle = resolveFreighterMoveGroupTitle(group, cardId =>
          resolveCard?.(cardId, '')?.name
        )
        const isAcquireGroup = groupTitle === ACQUIRE_GROUP_TITLE
        const selfTrashGains = group.gains.filter(isSelfTrashedTechTileGain)
        const flowGains =
          selfTrashGains.length > 0
            ? group.gains.filter(gain => !isSelfTrashedTechTileGain(gain))
            : group.gains
        const { costs, rewards } = splitGainsByCostAndReward(flowGains)
        // The tech-acquire discount badge belongs next to the tech name, not in the cost box.
        const discountGains = costs.filter(gain => gain.type === RewardType.TECH_DISCOUNT)
        const paidCostSource = costs.filter(gain => gain.type !== RewardType.TECH_DISCOUNT)
        const { paidCosts, freighterRecalls } = peelFreighterRecallsFromCosts(paidCostSource)
        const costContent = renderGainSide(paidCosts, 'cost', isAcquireGroup)
        const rewardContent = renderGainSide([...discountGains, ...rewards], 'reward', isAcquireGroup)
        const recallContent = renderGainSide(freighterRecalls, 'cost', isAcquireGroup)
        if (!costContent && !rewardContent && !recallContent && selfTrashGains.length === 0) {
          return null
        }
        const displayedTitle = compactConflictTitles
          ? compactBirdseyeGainTitle({ ...group, title: groupTitle })
          : groupTitle
        const techTile = techTileFromGroupTitle(displayedTitle ?? groupTitle)
        const copyCount = distinctCardCopyCount(group.gains)
        const showCopyCount =
          copyCount > 1 && !group.gains.some(g => g.type === RewardType.CARD)

        return (
          <div
            key={group.key}
            className={[
              'turn-gain-source-group',
              isInlineDiscards ? 'turn-gain-source-group--inline-discards' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {(showSourceTitles || revealPooledTotals) && displayedTitle && !isInlineDiscards
              ? renderSourceGroupTitle(group, displayedTitle, leader)
              : null}
            {selfTrashGains.length > 0 ? (
              <div className="turn-gains-side turn-gains-side--trash-inline turn-gain-self-trash-row">
                {aggregateResourceGains(selfTrashGains).map((gain, index) =>
                  renderInlineTrashGain(gain, index)
                )}
              </div>
            ) : null}
            {costContent || rewardContent || recallContent || techTile || showCopyCount ? (
              <div
                className={[
                  'turn-gain-source-flow',
                  isInlineDiscards ? 'turn-gain-source-flow--inline-discards' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                title={isInlineDiscards ? 'Discarded cards' : displayedTitle ?? groupTitle}
                aria-label={isInlineDiscards ? 'Discarded cards' : displayedTitle ?? groupTitle}
              >
                {isInlineDiscards ? (
                  costContent
                ) : (
                  <>
                    {techTile || showCopyCount || costContent ? (
                      <div className="turn-gain-source-flow__before">
                        {techTile ? (
                          <TechTileFlipBadge
                            image={techTile.image}
                            alt={techTile.name}
                            size="gain"
                            className="turn-gain-source-flow__tech-badge"
                          />
                        ) : null}
                        {showCopyCount ? (
                          <span className="gain-multiplier">×{copyCount}</span>
                        ) : null}
                        {costContent}
                        {costContent && (rewardContent || recallContent) ? (
                          <span className="turn-gain-flow-arrow" aria-hidden="true">
                            →
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    {rewardContent || recallContent ? (
                      <div className="turn-gain-source-flow__after">
                        {rewardContent}
                        {recallContent}
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            ) : null}
          </div>
        )
      })}
      {hasCombatSection ? (
        <>
          {renderDeployedUnits()}
          {renderCombatTroopCount(
            retreatedCount,
            'retreated',
            'Retreated',
            troopIcon,
            getRewardDisplayName(RewardType.TROOPS)
          )}
        </>
      ) : null}
      </div>
    </div>
  )
}

export default TurnGainsDisplay
