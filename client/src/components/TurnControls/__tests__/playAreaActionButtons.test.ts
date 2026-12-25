import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Play-area action buttons: compact graphics, Play/Reveal on the top line,
 * tech opens the shared PlayerTechModal instead of inline tiles.
 */
describe('Play area action buttons', () => {
  const root = resolve(__dirname, '../../..')
  const turnControls = readFileSync(
    resolve(root, 'components/TurnControls/TurnControls.tsx'),
    'utf8'
  )
  const turnCss = readFileSync(resolve(root, 'components/TurnControls/TurnControls.css'), 'utf8')
  const appCss = readFileSync(resolve(root, 'App.css'), 'utf8')
  const techModal = readFileSync(
    resolve(root, 'components/PlayerTechModal/PlayerTechModal.tsx'),
    'utf8'
  )
  const seatChrome = readFileSync(
    resolve(root, 'components/ImageBoard/CombatSeatTurnChrome.tsx'),
    'utf8'
  )
  const seatChromeCss = readFileSync(
    resolve(root, 'components/ImageBoard/CombatSeatTurnChrome.css'),
    'utf8'
  )

  it('disables Play, Reveal, and undo when the session cannot edit the loaded game', () => {
    const app = readFileSync(resolve(root, 'App.tsx'), 'utf8')
    expect(app).toContain('hideLiveTurn={hideLiveTurn}')
    expect(app).toContain('canEdit={canEdit}')
    expect(app).toContain('canEdit &&')
    expect(app).toContain('!canEdit ||')
    expect(app).toContain("Viewing another player's game")
    expect(app).toContain('source.canEdit === true')
    expect(app).toContain('localGameId={canEdit ? localGameId : null}')
    expect(turnControls).toContain('canEdit = true')
    expect(turnControls).toContain('!canEdit ||')
  })

  it('puts Play and Reveal labels on the top line of the button', () => {
    const playIdx = turnControls.indexOf('renderPlayCardPlaceholder')
    const playBlock = turnControls.slice(playIdx, playIdx + 900)
    expect(playBlock).toContain('selected-card-action-label--play">{actionLabel}')
    const revealIdx = turnControls.indexOf('selected-card-action-placeholder--reveal')
    const revealBlock = turnControls.slice(revealIdx, revealIdx + 700)
    expect(revealBlock.indexOf('selected-card-action-label--play">Reveal')).toBeLessThan(
      revealBlock.indexOf('RevealCardsIcon')
    )
    expect(turnCss).toMatch(
      /\.selected-card-action-label--play \{[\s\S]*?white-space:\s*nowrap/
    )
    expect(turnCss).toMatch(
      /\.selected-card-action-placeholder--reveal \.selected-card-action-reveal-cards \{[\s\S]*?top:\s*1\.15em/
    )
    expect(turnCss).toMatch(
      /@media \(min-width: 901px\)[\s\S]*?\.selected-card-action-placeholder--reveal \.selected-card-action-reveal-cards \{[\s\S]*?bottom:\s*5px/
    )
  })

  it('keeps overlay play-button graphics inside the slot', () => {
    expect(appCss).toMatch(
      /\.play-area-drawer--open \.selected-card-action-placeholder--play[\s\S]*?overflow:\s*hidden/
    )
    expect(appCss).toContain('max-height: 4.25rem')
    expect(appCss).not.toContain('width: 36px;\n    min-width: 36px;\n    height: 48px;')
    expect(turnCss).toMatch(
      /\.selected-card-action-placeholder--tech \.selected-card-action-tech-icon \{[\s\S]*?object-fit:\s*contain/
    )
  })

  it('styles freighter advance/recall choices in the turn-history grey', () => {
    expect(turnControls).toContain('isFreighterMoveChoice')
    expect(turnControls).toContain('fixed-choice-options--freighter')
    expect(turnControls).toContain('card-effects-inline-choice--freighter')
    expect(turnControls).toContain("freighterMoveChoice ? 'or' : 'OR'")
    expect(turnCss).toMatch(
      /\.fixed-choice-options--freighter \.or-separator \{[\s\S]*?color:\s*var\(--chrome-text-muted\)/
    )
    expect(turnCss).toMatch(
      /\.fixed-choice-options--freighter \.freighter-icon \{[\s\S]*?color:\s*var\(--chrome-text-muted\)/
    )
    expect(turnCss).toMatch(
      /\.card-effects-inline-choice--freighter \{[\s\S]*?background:\s*transparent/
    )
    expect(seatChromeCss).toMatch(
      /\.birdseye-interactions-strip \.effect-chip-group--freighter \{[\s\S]*?border-color:\s*rgba\(255,\s*255,\s*255,\s*0\.1\)/
    )
  })

  it('splits shipping recall chips by step and uses a compact source title', () => {
    expect(turnControls).toContain('effectSourceGroupKey')
    expect(turnControls).toContain('effect-chip-group--shipping')
    expect(turnCss).toMatch(
      /\.effect-chip-group--shipping \{[\s\S]*?flex-direction:\s*column/
    )
    expect(turnCss).toMatch(
      /\.effect-chip-group--shipping \.effect-chip-source \{[\s\S]*?font-size:\s*0\.34rem/
    )
  })

  it('caps pay-cost resource icons so 300px PNGs do not overflow compact chips', () => {
    expect(turnCss).toMatch(/(?:^|\n)\.effect-resource-cost-icon \{[\s\S]*?width:\s*20px/)
    expect(turnCss).toMatch(
      /\.effect-btn--compact \.effect-resource-cost-icon[\s\S]*?width:\s*18px/
    )
    expect(seatChromeCss).toMatch(
      /\.birdseye-interactions-strip \.effect-btn--compact \.effect-resource-cost-icon[\s\S]*?width:\s*14px/
    )
    expect(turnControls).not.toContain('optionalFrameOnly')
    expect(turnCss).toMatch(
      /\.card-effects-dialog \.effect-btn--overlay\.optional[\s\S]*?width:\s*auto/
    )
  })

  it('does not repeat Tech Negotiation or Signet Ring as a title inside the play-area OR button', () => {
    expect(turnControls).toContain('const hideInlinePromptTitle = isPlayAreaInlineTechOrSignetChoice(fixedChoice)')
    expect(turnControls).toContain('!hideInlinePromptTitle &&')
  })

  it('shows small source titles on desktop birdseye pending chips', () => {
    expect(turnControls).toContain('compactBirdseye: true')
    expect(turnControls).not.toContain('hideSourceTitles: true')
    expect(seatChromeCss).toMatch(
      /\.birdseye-interactions-strip \.effect-chip-source \{[\s\S]*?font-size:\s*0\.51rem/
    )
    expect(seatChromeCss).toMatch(
      /\.birdseye-interactions-strip \.effect-chip-group \{[\s\S]*?flex-direction:\s*column/
    )
  })

  it('keeps pending-gain chip groups equal height and hides influence board choices from play area', () => {
    expect(turnCss).toMatch(/\.effects-inline-panel \{[\s\S]*?align-items:\s*stretch/)
    expect(turnCss).toMatch(/\.effect-chip-group \{[\s\S]*?align-self:\s*stretch/)
    expect(turnControls).not.toContain('influenceBoardChoiceDisplayReward')
    expect(turnControls).toContain(
      'Influence gain/lose is chosen on the board tracks, not in the play area.'
    )
    expect(turnControls).toContain('return !isInfluenceBoardChoice(choice as FixedOptionsChoice)')
    expect(turnControls).toContain('isAgentRecallBoardChoice')
    expect(turnControls).toContain('Agent recall is chosen on the board spaces, not in the play area.')
  })

  it('renders mandatory card choices on top of the glowing play-area card', () => {
    expect(turnCss).toMatch(
      /\.turn-card-frame__pending-effects \{[\s\S]*?top:\s*64%/
    )
    expect(turnCss).toMatch(
      /\.turn-card-frame__pending-effects \{[\s\S]*?bottom:\s*3%/
    )
    expect(turnControls).toContain('[data-birdseye-card-effects]')
    expect(turnControls).toContain('birdseyeOnCardEffectKeys')
    expect(turnControls).toContain('birdseye-seat-play-area__card-effects-inner')
    expect(seatChrome).toContain('data-birdseye-card-effects={effectsHostKey}')
    expect(seatChromeCss).toMatch(
      /\.combat-area-cluster--column \.birdseye-seat-play-area__stack \{[\s\S]*?overflow-y:\s*auto/
    )
  })

  it('opens owned techs in PlayerTechModal instead of inline tiles', () => {
    expect(turnControls).toContain('renderTechActionButton')
    expect(turnControls).toContain('selected-card-action-placeholder--tech')
    expect(turnControls).toContain('<PlayerTechModal')
    expect(turnControls).not.toContain('{techControlsRow}')
    expect(techModal).toContain('TurnControlsTechRow')
    expect(seatChrome).toContain('<PlayerTechModal')
  })

  it('renders the Foldspace draw as the green card icon instead of text', () => {
    expect(turnControls).toContain(
      "renderRepeatedIconReward('foldspace-draw', 'draw', 1, 'Draw')"
    )
  })

  it('routes birdseye tech activation through TurnControls discard-aware activateTech', () => {
    const app = readFileSync(resolve(root, 'App.tsx'), 'utf8')
    expect(turnControls).toContain('activateTech:')
    expect(turnControls).toContain('activateTechRef.current = handlePlayAreaActivateTech')
    expect(turnControls).toContain('techActivationRequiresDiscard')
    expect(app).toContain('turnControlsRef.current?.activateTech(playerId, tileId)')
  })

  it('shows "no troops in pool" over a disabled tech-negotiator button', () => {
    expect(turnControls).toContain('techNegotiatorDisabledReason')
    expect(turnControls).toContain("'no troops in pool'")
    expect(turnControls).toContain('effect-btn--disabled-reason')
    expect(turnControls).toContain('effect-btn-disabled-reason')
    expect(turnCss).toMatch(/\.effect-btn-disabled-reason \{[\s\S]*?position:\s*absolute/)
  })

  it('does not set native title tooltips while a selection modal is open', () => {
    expect(turnControls).toContain("variant === 'compact' && (selectionActive || activeCardPreviewId !== null)")
    expect(turnControls).not.toContain(
      "'Finish the current selection before resolving other effects.'"
    )
    expect(turnControls).not.toContain(
      "'Finish the current selection before resolving other choices.'"
    )
    expect(turnControls).not.toContain(
      "'Finish the current selection before claiming rewards.'"
    )
  })
})
