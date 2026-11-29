import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('Alt / Option card zoom', () => {
  const root = resolve(__dirname, '../../..')
  const tsx = readFileSync(resolve(root, 'components/AltImagePreview/AltImagePreview.tsx'), 'utf8')
  const css = readFileSync(resolve(root, 'components/AltImagePreview/AltImagePreview.css'), 'utf8')

  it('treats Alt (Windows/Linux) and Option (Mac) as the zoom modifier', () => {
    expect(tsx).toContain('isAltKeyboardEvent')
    expect(tsx).toContain("event.code === 'AltLeft' || event.code === 'AltRight'")
  })

  it('zooms gains as a full-content clone, not a scaled compact chip', () => {
    expect(tsx).toContain("kind: 'gains'")
    expect(tsx).toContain('findGainZoomTarget')
    expect(tsx).toContain('alt-gain-preview')
    expect(css).toContain('.alt-gain-preview .turn-gain-source-title')
    expect(css).toContain('.alt-gain-preview .turn-gain-persuasion-sources')
    expect(css).toContain('.alt-gain-preview .turn-gain-combat-sources')
    expect(css).toContain('-webkit-line-clamp: unset')
    expect(css).not.toContain('transform: scale(1.55)')
  })

  it('pins the gains zoom just above the chip, not offset below the cursor', () => {
    expect(tsx).toContain('gainsPreviewPanelStyle')
    expect(tsx).toContain("transform: 'translate(-50%, -100%)'")
    expect(tsx).toContain('anchorTop')
  })

  it('shows a large card preview, not the old 400px cap', () => {
    expect(css).toMatch(/max-width:\s*min\(90vw, 700px\)/)
    expect(css).toMatch(/max-height:\s*min\(88vh, 860px\)/)
    expect(css).not.toMatch(/max-width:\s*min\(88vw, 400px\)/)
  })

  it('adds a Hold Alt/Option zoom hint to preview image tooltips', () => {
    expect(tsx).toContain('isImageZoomHintEnabled')
    expect(tsx).toContain('withImageZoomHint')
    expect(tsx).toContain('ensureZoomHintTitle')
    expect(tsx).toContain('findTitleHost')
    expect(tsx).toContain('alt-image-zoom-hint')
    expect(tsx).toContain('alt-image-zoom-hint__hint')
    expect(css).toContain('.alt-image-zoom-hint__hint')
    expect(css).toContain('display: block')
  })

  it('includes seat play-area cards in the hover hit targets', () => {
    expect(tsx).toContain("'.birdseye-seat-play-area__card'")
  })

  it('zooms acquired card titles to the full card image', () => {
    expect(tsx).toContain("'.turn-gain-card-title'")
    expect(tsx).toContain('CARD_TITLE_ZOOM_SELECTOR')
    expect(tsx).toContain('findCardTitlePreviewImage')
    expect(tsx).toContain('titlePreviewImageIn')
    expect(tsx).toContain("group?.querySelector('.turn-gain-card-title, .turn-gain-tech-title')")
  })

  it('zooms acquired tech and Shipping 3 titles to the tile image, not the gain chip', () => {
    expect(tsx).toContain("'.turn-gain-tech-title'")
    expect(tsx).toContain("group?.querySelector('.turn-gain-card-title, .turn-gain-tech-title')")
    expect(tsx).toContain('titlePreviewImageIn')
  })

  it('zooms Tleilaxu row cards but not the Bene Tleilax board', () => {
    const row = readFileSync(resolve(root, 'expansions/immortality/components/ImmortalityRow.tsx'), 'utf8')
    const board = readFileSync(resolve(root, 'components/ImageBoard/BeneTleilaxBoardPanel.tsx'), 'utf8')
    const overlay = readFileSync(resolve(root, 'components/ImageBoard/BeneTleilaxBoardOverlay.tsx'), 'utf8')
    expect(row).toContain('data-preview-src={card.image}')
    expect(row).toContain('data-preview-src={reclaimedForces.image}')
    expect(board).not.toContain('data-preview-src')
    expect(board).not.toContain('withImageZoomHint')
    expect(overlay).not.toContain('withImageZoomHint')
    expect(tsx).toContain("'.immortality-modal__option'")
    expect(tsx).not.toContain("'.bene-tleilax-board'")
    expect(tsx).not.toContain("'.bene-tleilax-board__open'")
  })

  it('zooms turn-history and seat leader portraits to the leader card', () => {
    const history = readFileSync(resolve(root, 'components/TurnHistory.tsx'), 'utf8')
    const seats = readFileSync(resolve(root, 'components/ImageBoard/CombatAreaCluster.tsx'), 'utf8')
    expect(history).toContain('data-preview-src={previewSrc}')
    expect(history).toContain('withImageZoomHint(leaderName)')
    expect(seats).toContain('data-preview-src={leaderImage}')
    expect(seats).toContain('withImageZoomHint(player.leader.name)')
    expect(tsx).toContain("'.turn-history-player-badge'")
    expect(tsx).toContain("'.combat-area-cluster__leader'")
    expect(tsx).toContain('isLeaderCardPreviewSrc')
    expect(tsx).toContain('alt-image-preview__img--leader')
    expect(css).toContain('transform: scale(1.045)')
  })

  it('zooms on Alt / Option keydown without requiring a mouse move', () => {
    expect(tsx).toContain('pointerRef')
    expect(tsx).toContain('document.elementFromPoint')
    expect(tsx).toContain('if (event.repeat) return')
    expect(tsx).toContain('applyPreview(x, y, document.elementFromPoint(x, y), true)')
    expect(tsx).toContain('requestAnimationFrame')
    expect(tsx).toContain("event.getModifierState('Alt')")
    expect(tsx).toContain('altDownRef')
  })

  it('coalesces hover scans into one per animation frame', () => {
    expect(tsx).toContain('pendingEvent')
    expect(tsx).toContain('window.requestAnimationFrame(flush)')
    expect(tsx).toContain('window.cancelAnimationFrame(frame)')
  })

  it('uses checkVisibility instead of walking every ancestor', () => {
    expect(tsx).toContain('checkVisibility')
    expect(tsx).toContain('checkVisibilityCSS: true')
  })

  it('does not show hover previews or tooltips above an open modal', () => {
    expect(tsx).toContain('MODAL_DIALOG_SELECTOR')
    expect(tsx).toContain('isBehindOpenModal')
    expect(tsx).toContain('if (isBehindOpenModal(img)) return null')
    expect(tsx).toContain('if (isBehindOpenModal(titleImg)) return null')
    expect(tsx).toContain('if (isBehindOpenModal(gainEl)) return null')
    expect(tsx).toContain('if (isBehindOpenModal(img)) {')
  })
})
