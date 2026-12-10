import { useCallback, useRef, useState } from 'react'
import type * as React from 'react'

export interface DragResizeAreaOptions {
  /** Current size in px, read once at drag start. */
  getSize: () => number
  /** Called with the next size in px while dragging. */
  onResize: (nextSize: number) => void
  min?: number
  max?: number
  /** Movement (px) required before a press becomes a drag, so clicks still work. */
  threshold?: number
}

export interface DragResizeAreaHandlers {
  onPointerDown: React.PointerEventHandler<HTMLDivElement>
  onPointerMove: React.PointerEventHandler<HTMLDivElement>
  onPointerUp: React.PointerEventHandler<HTMLDivElement>
  onPointerCancel: React.PointerEventHandler<HTMLDivElement>
  onClickCapture: React.MouseEventHandler<HTMLDivElement>
}

/**
 * Turns an existing element into a vertical drag surface without adding a
 * visible handle. A press only becomes a drag after `threshold` px, so normal
 * clicks on the element (e.g. the leader portrait) still work.
 */
export function useDragResizeArea({
  getSize,
  onResize,
  min = 0,
  max = Number.POSITIVE_INFINITY,
  threshold = 4,
}: DragResizeAreaOptions): { dragging: boolean; dragProps: DragResizeAreaHandlers } {
  const dragRef = useRef<{
    startPos: number
    startSize: number
    moved: boolean
    pointerId: number
    element: HTMLDivElement
  } | null>(null)
  const suppressClickRef = useRef(false)
  const [dragging, setDragging] = useState(false)

  const clamp = useCallback(
    (value: number) => Math.min(max, Math.max(min, value)),
    [max, min]
  )

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return
      // Do not capture yet: a plain click must still reach the leader portrait.
      dragRef.current = {
        startPos: event.clientY,
        startSize: getSize(),
        moved: false,
        pointerId: event.pointerId,
        element: event.currentTarget,
      }
    },
    [getSize]
  )

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current
      if (!drag) return
      const delta = event.clientY - drag.startPos
      if (!drag.moved) {
        if (Math.abs(delta) < threshold) return
        drag.moved = true
        drag.element.setPointerCapture(drag.pointerId)
        setDragging(true)
      }
      onResize(clamp(drag.startSize + delta))
    },
    [clamp, onResize, threshold]
  )

  const endDrag = useCallback(() => {
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null
    if (drag.moved) {
      // Swallow the click that follows a drag so the portrait doesn't open.
      suppressClickRef.current = true
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 0)
      if (drag.element.hasPointerCapture(drag.pointerId)) {
        drag.element.releasePointerCapture(drag.pointerId)
      }
    }
    setDragging(false)
  }, [])

  const onClickCapture = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      event.preventDefault()
      event.stopPropagation()
    }
  }, [])

  return {
    dragging,
    dragProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onClickCapture,
    },
  }
}
