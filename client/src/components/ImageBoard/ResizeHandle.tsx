import React, { useCallback, useRef, useState } from 'react'
import './ResizeHandle.css'

export interface ResizeHandleProps {
  /** Drag axis. `y` resizes a horizontal boundary (row heights). */
  axis?: 'x' | 'y'
  className?: string
  style?: React.CSSProperties
  /** Accessible name, e.g. "Resize turn history". */
  label: string
  /** Current size in px, read once at drag start. */
  getSize: () => number
  /** Called with the next size in px while dragging / using the keyboard. */
  onResize: (nextSize: number) => void
  min?: number
  max?: number
  onResizeEnd?: () => void
}

/**
 * Thin draggable separator. Uses pointer capture so the drag keeps tracking even
 * when the cursor leaves the handle, and supports arrow-key resizing.
 */
export function ResizeHandle({
  axis = 'y',
  className,
  style,
  label,
  getSize,
  onResize,
  min = 0,
  max = Number.POSITIVE_INFINITY,
  onResizeEnd,
}: ResizeHandleProps) {
  const dragRef = useRef<{ startPos: number; startSize: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  const clamp = useCallback(
    (value: number) => Math.min(max, Math.max(min, value)),
    [max, min]
  )

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return
      event.preventDefault()
      event.stopPropagation()
      event.currentTarget.setPointerCapture(event.pointerId)
      dragRef.current = {
        startPos: axis === 'y' ? event.clientY : event.clientX,
        startSize: getSize(),
      }
      setDragging(true)
    },
    [axis, getSize]
  )

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current
      if (!drag) return
      const pos = axis === 'y' ? event.clientY : event.clientX
      onResize(clamp(drag.startSize + (pos - drag.startPos)))
    },
    [axis, clamp, onResize]
  )

  const endDrag = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!dragRef.current) return
      dragRef.current = null
      setDragging(false)
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      onResizeEnd?.()
    },
    [onResizeEnd]
  )

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const step = event.shiftKey ? 24 : 8
      let delta = 0
      if (axis === 'y') {
        if (event.key === 'ArrowUp') delta = -step
        else if (event.key === 'ArrowDown') delta = step
      } else {
        if (event.key === 'ArrowLeft') delta = -step
        else if (event.key === 'ArrowRight') delta = step
      }
      if (delta === 0) return
      event.preventDefault()
      onResize(clamp(getSize() + delta))
    },
    [axis, clamp, getSize, onResize]
  )

  return (
    <div
      role="separator"
      aria-orientation={axis === 'y' ? 'horizontal' : 'vertical'}
      aria-label={label}
      tabIndex={0}
      className={[
        'resize-handle',
        `resize-handle--${axis}`,
        dragging ? 'resize-handle--dragging' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={style}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={handleKeyDown}
    />
  )
}

export default ResizeHandle
