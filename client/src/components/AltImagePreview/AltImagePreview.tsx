import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { isImageZoomHintEnabled, splitImageZoomHint, withImageZoomHint } from './imageZoomHint'
import './AltImagePreview.css'

type ImagePreviewState = {
  kind: 'image'
  src: string
  alt: string
  x: number
  y: number
}

type GainsPreviewState = {
  kind: 'gains'
  html: string
  x: number
  y: number
  anchorTop: number
  anchorBottom: number
  anchorLeft: number
  anchorRight: number
}

type PreviewState = ImagePreviewState | GainsPreviewState

type ZoomHintState = {
  label: string
  hint: string
  x: number
  y: number
}

const ZOOM_HINT_DELAY_MS = 400
const TITLE_BACKUP_ATTR = 'data-zoom-title-backup'

/** Modal surfaces that should hide hover previews for content behind them. */
const MODAL_DIALOG_SELECTOR = [
  '[role="dialog"]',
  '[aria-modal="true"]',
  '.modal-overlay',
  '.dialog-overlay',
  '.imperium-preview-overlay',
  '.imperium-select-overlay',
  '.combat-phase-overlay',
  '.combat-results-overlay',
  '.conflict-select-overlay',
  '.card-selection-dialog-overlay',
  '.card-selection-dialog-overlay-standalone',
  '.tech-acquire-overlay',
  '.tech-stacks-overlay',
  '.sell-melange-popup',
  '.sandbox-player-editor-overlay',
  '.endgame-overlay',
  '.player-overview-overlay',
  '.player-tech-overlay',
  '.leader-image-overlay',
  '.masterstroke-faction-overlay',
  '.combat-player-detail-overlay',
  '.undo-confirm-overlay',
  '.card-trashing-dialog-overlay',
  '.selective-breeding-dialog-overlay',
  '.immortality-modal',
].join(', ')

const GAIN_ZOOM_GROUP_SELECTOR = '.turn-gain-source-group, .turn-gain-totals-group'

/** Acquired card / tech titles zoom to the full art, even when nested in a gain chip. */
const CARD_TITLE_ZOOM_SELECTOR =
  '.turn-gain-card-title, .turn-gain-tech-title, .reveal-turn-acquired-card'

/** Containers where hover may hit padding/chrome but a preview image lives inside. */
const PREVIEW_FRAME_SELECTOR = [
  '.birdseye-seat-play-area__card',
  '.turn-card-frame',
  '.turn-history-card-thumb',
  '.turn-history-player-badge',
  '.combat-area-cluster__leader',
  '.turn-gain-card-thumb',
  '.turn-gain-card-title',
  '.turn-gain-tech-title',
  '.reveal-turn-revealed-card',
  '.reveal-turn-acquired-card',
  '.player-tech-tiles__tile',
  '.tech-tile-flip-badge',
  '.imperium-card',
  '.conflict-card',
  '.conflict-card-image',
  '.tech-market-tile',
  '.tech-tile-select-tile',
  '.ix-board-overlay__tech-slot',
  '.tech-stacks-modal__column',
  '.tech-acquire-modal__stack-slot',
  '.image-board__conflict-panel',
  '.immortality-modal__option',
].join(', ')

function isVisiblePreviewTarget(img: HTMLImageElement): boolean {
  const rect = img.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return false

  // checkVisibility is O(1); the ancestor walk below forces a style read per
  // ancestor and made the hover scan expensive on boards with many images.
  if (typeof img.checkVisibility === 'function') {
    return img.checkVisibility({ checkVisibilityCSS: true })
  }

  let node: Element | null = img
  while (node && node !== document.body) {
    const style = window.getComputedStyle(node)
    if (style.display === 'none' || style.visibility === 'hidden') return false
    node = node.parentElement
  }
  return true
}

function pointInRect(x: number, y: number, rect: DOMRect): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
}

/** Topmost visible modal surface, or null when no modal is open. */
function openModalDialog(): Element | null {
  const dialogs = document.querySelectorAll(MODAL_DIALOG_SELECTOR)
  let top: Element | null = null
  let topZ = -Infinity
  for (const dialog of dialogs) {
    if (!(dialog instanceof HTMLElement)) continue
    const style = window.getComputedStyle(dialog)
    if (style.display === 'none' || style.visibility === 'hidden') continue
    const z = Number.parseInt(style.zIndex, 10)
    const zIndex = Number.isFinite(z) ? z : 0
    if (zIndex >= topZ) {
      top = dialog
      topZ = zIndex
    }
  }
  return top
}

/**
 * True when `el` sits behind an open modal. Previews and tooltips for background
 * content must not render above the modal that covers it.
 */
function isBehindOpenModal(el: Element): boolean {
  const modal = openModalDialog()
  if (!modal || modal.contains(el)) return false
  // The analytics panel is a side sheet: keep the image board zoomable behind it.
  if (
    modal.classList.contains('endgame-analytics-overlay') &&
    el.closest('[data-alt-preview-behind-modal="true"]')
  ) {
    return false
  }
  return true
}

function setAltPreviewHeld(held: boolean) {
  document.documentElement.classList.toggle('alt-preview-held', held)
}

function findGainZoomTarget(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null
  const group = target.closest(GAIN_ZOOM_GROUP_SELECTOR)
  if (group instanceof HTMLElement) return group
  const root = target.closest('.turn-gains-display-root')
  if (root instanceof HTMLElement) return root
  const seat = target.closest('.birdseye-seat-gains')
  if (seat instanceof HTMLElement) {
    const inner = seat.querySelector('.turn-gains-display-root')
    if (inner instanceof HTMLElement) return inner
  }
  return null
}

/** Overlay zoom-src images are opacity:0; use data-preview-src even when the img itself has no hit box. */
function titlePreviewImageIn(el: Element | null): HTMLImageElement | null {
  if (!el) return null
  const img = el.querySelector('img[data-preview-src]')
  if (!(img instanceof HTMLImageElement)) return null
  return img.getAttribute('data-preview-src') ? img : null
}

function findCardTitlePreviewImage(target: EventTarget | null): HTMLImageElement | null {
  if (!(target instanceof Element)) return null
  const fromTitle = titlePreviewImageIn(target.closest(CARD_TITLE_ZOOM_SELECTOR))
  if (fromTitle) return fromTitle
  const group = target.closest('.turn-gain-source-group')
  return titlePreviewImageIn(
    group?.querySelector('.turn-gain-card-title, .turn-gain-tech-title') ?? null
  )
}

function previewImageContainedBy(el: Element, x: number, y: number): HTMLImageElement | null {
  const imgs = el.querySelectorAll('img[data-preview-src]')
  let best: HTMLImageElement | null = null
  let bestArea = Infinity
  imgs.forEach(node => {
    if (!(node instanceof HTMLImageElement)) return
    if (!node.getAttribute('data-preview-src')) return
    if (!isVisiblePreviewTarget(node)) return
    const rect = node.getBoundingClientRect()
    if (!pointInRect(x, y, rect)) return
    const area = rect.width * rect.height
    if (area < bestArea) {
      best = node
      bestArea = area
    }
  })
  return best
}

function findPreviewImageFromTarget(target: EventTarget | null, x?: number, y?: number): HTMLImageElement | null {
  if (!(target instanceof Element)) return null

  const direct = target.closest('[data-preview-src]')
  if (direct instanceof HTMLImageElement) {
    const src = direct.getAttribute('data-preview-src')
    if (src) return direct
  }

  const frame = target.closest(PREVIEW_FRAME_SELECTOR)
  if (frame) {
    const nested = frame.querySelector('img[data-preview-src]')
    if (nested instanceof HTMLImageElement) return nested
  }

  // Seat portraits can sit under a button that receives the hit. A still
  // cursor has to resolve the leader image inside that button.
  if (x != null && y != null) {
    const contained = previewImageContainedBy(target, x, y)
    if (contained) return contained
  }

  return null
}

/** Hit-test preview images by geometry (works through pointer-events: none ancestors). */
function findPreviewImageAtPoint(x: number, y: number, target: EventTarget | null): HTMLImageElement | null {
  const fromTarget = findPreviewImageFromTarget(target, x, y)
  if (fromTarget) {
    const rect = fromTarget.getBoundingClientRect()
    if (pointInRect(x, y, rect) && isVisiblePreviewTarget(fromTarget)) {
      return fromTarget
    }
  }

  let best: HTMLImageElement | null = null
  let bestArea = Infinity
  let bestZ = -Infinity

  document.querySelectorAll<HTMLImageElement>('img[data-preview-src]').forEach(img => {
    if (!isVisiblePreviewTarget(img)) return
    const rect = img.getBoundingClientRect()
    if (!pointInRect(x, y, rect)) return

    const area = rect.width * rect.height
    const z = Number.parseInt(window.getComputedStyle(img).zIndex, 10)
    const zIndex = Number.isFinite(z) ? z : 0

    if (area < bestArea || (area === bestArea && zIndex > bestZ)) {
      best = img
      bestArea = area
      bestZ = zIndex
    }
  })

  return best
}

function findTitleHost(img: HTMLImageElement): Element {
  if (img.getAttribute('title') || img.hasAttribute(TITLE_BACKUP_ATTR)) return img
  const frame = img.closest(PREVIEW_FRAME_SELECTOR)
  let node: Element | null = img.parentElement
  while (node && node !== document.body) {
    if (node.getAttribute('title') || node.hasAttribute(TITLE_BACKUP_ATTR)) return node
    if (frame && node === frame) break
    node = node.parentElement
  }
  return frame ?? img
}

function ensureZoomHintTitle(img: HTMLImageElement) {
  const host = findTitleHost(img)
  const current = host.getAttribute(TITLE_BACKUP_ATTR) ?? host.getAttribute('title')
  const next = withImageZoomHint(current)
  if (host.getAttribute(TITLE_BACKUP_ATTR)) {
    if (host.getAttribute(TITLE_BACKUP_ATTR) !== next) {
      host.setAttribute(TITLE_BACKUP_ATTR, next)
    }
    return host
  }
  if (host.getAttribute('title') !== next) {
    host.setAttribute('title', next)
  }
  return host
}

function suppressNativeTitle(host: Element) {
  if (host.hasAttribute(TITLE_BACKUP_ATTR)) return
  const current = host.getAttribute('title')
  if (current == null) return
  host.setAttribute(TITLE_BACKUP_ATTR, current)
  host.removeAttribute('title')
}

function restoreNativeTitle(host: Element | null) {
  if (!host) return
  const backup = host.getAttribute(TITLE_BACKUP_ATTR)
  if (backup == null) return
  host.setAttribute('title', backup)
  host.removeAttribute(TITLE_BACKUP_ATTR)
}

function collectTitledAncestors(img: HTMLImageElement): Element[] {
  const hosts: Element[] = []
  const frame = img.closest(PREVIEW_FRAME_SELECTOR)
  let node: Element | null = img
  while (node && node !== document.body) {
    if (node.getAttribute('title') || node.hasAttribute(TITLE_BACKUP_ATTR)) {
      hosts.push(node)
    }
    if (frame && node === frame) break
    node = node.parentElement
  }
  return hosts
}

function zoomHintPanelStyle(hint: ZoomHintState): React.CSSProperties {
  const pad = 8
  const left = Math.min(hint.x + 14, window.innerWidth - pad - 160)
  const top = Math.min(hint.y + 18, window.innerHeight - pad - 48)
  return { left: Math.max(pad, left), top: Math.max(pad, top) }
}

function cardPreviewPanelStyle(x: number, y: number): React.CSSProperties {
  const pad = 12
  const maxW = Math.min(window.innerWidth * 0.92, 720)
  const maxH = window.innerHeight * 0.9
  let left = x + 20
  let top = y + 16
  if (left + maxW > window.innerWidth - pad) {
    left = Math.max(pad, x - maxW - 16)
  }
  if (top + maxH > window.innerHeight - pad) {
    top = Math.max(pad, window.innerHeight - maxH - pad)
  }
  return { left, top }
}

/** Sit just above the gain chip / cursor; flip below if the top edge is tight. */
function gainsPreviewPanelStyle(preview: GainsPreviewState): React.CSSProperties {
  const pad = 8
  const gap = 6
  const maxW = Math.min(window.innerWidth * 0.92, 420)
  const centerX = (preview.anchorLeft + preview.anchorRight) / 2 || preview.x
  const half = maxW / 2
  const left = Math.min(
    Math.max(pad + half, centerX),
    window.innerWidth - pad - half
  )
  const spaceAbove = preview.anchorTop - pad
  const placeAbove = spaceAbove >= 72
  if (placeAbove) {
    return {
      left,
      top: preview.anchorTop - gap,
      transform: 'translate(-50%, -100%)',
    }
  }
  return {
    left,
    top: preview.anchorBottom + gap,
    transform: 'translate(-50%, 0)',
  }
}

/** Full leader cards have a light edge. Head icons do not. */
function isAltKeyboardEvent(event: KeyboardEvent): boolean {
  return event.key === 'Alt' || event.code === 'AltLeft' || event.code === 'AltRight'
}

function isLeaderCardPreviewSrc(src: string): boolean {
  return src.includes('/leaders/') && !src.includes('/icons/')
}

function previewPanelStyle(preview: PreviewState): React.CSSProperties {
  return preview.kind === 'gains'
    ? gainsPreviewPanelStyle(preview)
    : cardPreviewPanelStyle(preview.x, preview.y)
}

function resolvePreview(
  x: number,
  y: number,
  target: EventTarget | null
): PreviewState | null {
  const fromPoint = document.elementFromPoint(x, y)
  const titleImg = findCardTitlePreviewImage(target) ?? findCardTitlePreviewImage(fromPoint)
  if (titleImg) {
    if (isBehindOpenModal(titleImg)) return null
    return {
      kind: 'image',
      src: titleImg.getAttribute('data-preview-src') ?? titleImg.src,
      alt: titleImg.alt || 'Preview',
      x,
      y,
    }
  }

  const gainEl = findGainZoomTarget(target) ?? findGainZoomTarget(fromPoint)
  if (gainEl) {
    if (isBehindOpenModal(gainEl)) return null
    const rect = gainEl.getBoundingClientRect()
    return {
      kind: 'gains',
      html: gainEl.outerHTML,
      x,
      y,
      anchorTop: rect.top,
      anchorBottom: rect.bottom,
      anchorLeft: rect.left,
      anchorRight: rect.right,
    }
  }

  const img = findPreviewImageAtPoint(x, y, target ?? fromPoint)
  if (!img) return null
  if (isBehindOpenModal(img)) return null
  return {
    kind: 'image',
    src: img.getAttribute('data-preview-src') ?? img.src,
    alt: img.alt || 'Preview',
    x,
    y,
  }
}

export function AltImagePreviewProvider({ children }: { children: React.ReactNode }) {
  const [altHeld, setAltHeld] = useState(false)
  const [preview, setPreview] = useState<PreviewState | null>(null)
  const [zoomHint, setZoomHint] = useState<ZoomHintState | null>(null)
  const pointerRef = useRef({ x: 0, y: 0 })
  const altDownRef = useRef(false)
  const hintTimerRef = useRef<number | null>(null)
  const hintHostRef = useRef<Element | null>(null)
  const suppressedTitlesRef = useRef<Element[]>([])
  const hintShownRef = useRef(false)

  const clearZoomHint = useCallback(() => {
    if (hintTimerRef.current != null) {
      window.clearTimeout(hintTimerRef.current)
      hintTimerRef.current = null
    }
    restoreNativeTitle(hintHostRef.current)
    suppressedTitlesRef.current.forEach(restoreNativeTitle)
    suppressedTitlesRef.current = []
    hintHostRef.current = null
    hintShownRef.current = false
    setZoomHint(null)
  }, [])

  const applyPreview = useCallback((x: number, y: number, target: EventTarget | null, altActive: boolean) => {
    if (!altActive) {
      setPreview(null)
      return
    }
    setPreview(resolvePreview(x, y, target))
  }, [])

  useEffect(() => {
    const showAtPointer = () => {
      const { x, y } = pointerRef.current
      applyPreview(x, y, document.elementFromPoint(x, y), true)
    }
    const hideZoom = () => {
      altDownRef.current = false
      setAltPreviewHeld(false)
      setAltHeld(false)
      setPreview(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isAltKeyboardEvent(event) && !event.altKey && !event.getModifierState('Alt')) return
      altDownRef.current = true
      setAltPreviewHeld(true)
      setAltHeld(true)
      clearZoomHint()
      if (event.repeat) return
      showAtPointer()
      // Alt can blur the page in the same turn and wipe the preview.
      // Show again after that, while Option is still held and the mouse is still.
      requestAnimationFrame(() => {
        if (altDownRef.current) showAtPointer()
      })
    }
    const onKeyUp = (event: KeyboardEvent) => {
      // Keyup of Option itself reports altKey false. Any keyup while the
      // modifier is already up must hide the zoom, without waiting for a move.
      // A keyup while Option is still held keeps it open.
      if (event.altKey || event.getModifierState('Alt')) return
      hideZoom()
    }
    const onPointerMove = (event: PointerEvent) => {
      pointerRef.current = { x: event.clientX, y: event.clientY }
    }
    const onBlur = () => {
      if (altDownRef.current) return
      hideZoom()
      clearZoomHint()
    }

    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('blur', onBlur)
    window.addEventListener('pointermove', onPointerMove, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pointermove', onPointerMove, true)
      setAltPreviewHeld(false)
    }
  }, [applyPreview, clearZoomHint])

  useEffect(() => {
    if (!isImageZoomHintEnabled()) return

    const processMove = (event: MouseEvent) => {
      const altActive = altHeld || event.altKey
      const img = findPreviewImageAtPoint(event.clientX, event.clientY, event.target)
      if (!img || altActive) {
        if (hintHostRef.current) clearZoomHint()
        applyPreview(event.clientX, event.clientY, event.target, altActive)
        return
      }

      // A modal is covering this image: keep its native tooltip from popping
      // above the modal, and do not show the zoom hint or preview.
      if (isBehindOpenModal(img)) {
        if (hintHostRef.current) clearZoomHint()
        const host = ensureZoomHintTitle(img)
        suppressNativeTitle(host)
        collectTitledAncestors(img).forEach(node => {
          suppressNativeTitle(node)
          if (!suppressedTitlesRef.current.includes(node)) {
            suppressedTitlesRef.current.push(node)
          }
        })
        applyPreview(event.clientX, event.clientY, event.target, false)
        return
      }

      const host = ensureZoomHintTitle(img)
      if (hintHostRef.current !== host) {
        restoreNativeTitle(hintHostRef.current)
        suppressedTitlesRef.current.forEach(restoreNativeTitle)
        suppressedTitlesRef.current = []
        hintHostRef.current = host
        hintShownRef.current = false
        setZoomHint(null)
        if (hintTimerRef.current != null) {
          window.clearTimeout(hintTimerRef.current)
          hintTimerRef.current = null
        }
      }
      suppressNativeTitle(host)
      collectTitledAncestors(img).forEach(node => {
        suppressNativeTitle(node)
        if (!suppressedTitlesRef.current.includes(node)) {
          suppressedTitlesRef.current.push(node)
        }
      })
      if (!hintShownRef.current && hintTimerRef.current == null) {
        const title = host.getAttribute(TITLE_BACKUP_ATTR) ?? host.getAttribute('title')
        const parts = splitImageZoomHint(title)
        hintTimerRef.current = window.setTimeout(() => {
          hintTimerRef.current = null
          hintShownRef.current = true
          setZoomHint({
            ...parts,
            x: pointerRef.current.x,
            y: pointerRef.current.y,
          })
        }, ZOOM_HINT_DELAY_MS)
      }

      applyPreview(event.clientX, event.clientY, event.target, false)
    }

    // Coalesce mousemove into one scan per frame. The scan reads layout for
    // every preview image, so running it per raw event janks the whole UI.
    let frame = 0
    let pendingEvent: MouseEvent | null = null
    const flush = () => {
      frame = 0
      const event = pendingEvent
      pendingEvent = null
      if (event) processMove(event)
    }
    const onMouseMove = (event: MouseEvent) => {
      pointerRef.current = { x: event.clientX, y: event.clientY }
      pendingEvent = event
      if (frame) return
      frame = window.requestAnimationFrame(flush)
    }
    const onMouseLeave = () => {
      if (frame) {
        window.cancelAnimationFrame(frame)
        frame = 0
      }
      pendingEvent = null
      setPreview(null)
      clearZoomHint()
    }
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseleave', onMouseLeave)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseleave', onMouseLeave)
      clearZoomHint()
    }
  }, [altHeld, applyPreview, clearZoomHint])

  const leaderCardZoom = preview?.kind === 'image' && isLeaderCardPreviewSrc(preview.src)

  const panel =
    (altHeld || preview) && preview ? (
      <div
        className={[
          'alt-image-preview',
          preview.kind === 'gains' ? 'alt-image-preview--gains' : '',
          leaderCardZoom ? 'alt-image-preview--leader' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={previewPanelStyle(preview)}
        aria-hidden="true"
      >
        {preview.kind === 'gains' ? (
          <div
            className="alt-gain-preview"
            dangerouslySetInnerHTML={{ __html: preview.html }}
          />
        ) : leaderCardZoom ? (
          <div className="alt-image-preview__leader-frame">
            <img
              src={preview.src}
              alt={preview.alt}
              className="alt-image-preview__img alt-image-preview__img--leader"
              draggable={false}
            />
          </div>
        ) : (
          <img src={preview.src} alt={preview.alt} className="alt-image-preview__img" draggable={false} />
        )}
      </div>
    ) : null

  const hintPanel =
    !preview && zoomHint ? (
      <div className="alt-image-zoom-hint" style={zoomHintPanelStyle(zoomHint)} aria-hidden="true">
        {zoomHint.label ? <span className="alt-image-zoom-hint__label">{zoomHint.label}</span> : null}
        <span className="alt-image-zoom-hint__hint">{zoomHint.hint}</span>
      </div>
    ) : null

  return (
    <>
      {children}
      {typeof document !== 'undefined' && panel ? createPortal(panel, document.body) : null}
      {typeof document !== 'undefined' && hintPanel ? createPortal(hintPanel, document.body) : null}
    </>
  )
}
