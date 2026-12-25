import React, { useEffect, useRef, useState } from 'react'
import './EditableTurnNumber.css'

export interface EditableTurnNumberProps {
  /** 1-based player turn number currently shown. */
  value: number
  /** Highest valid player turn number. Invalid input navigates to turn 1. */
  total: number
  /** Called with the validated 1-based player turn number. */
  onNavigate: (turnNumber: number) => void
  ariaLabel?: string
  className?: string
}

/**
 * Turn number that looks like plain text until hovered/focused, then edits like
 * the game title field. Only digits are accepted; invalid input falls back to
 * turn 1.
 */
const EditableTurnNumber: React.FC<EditableTurnNumberProps> = ({
  value,
  total,
  onNavigate,
  ariaLabel = 'Turn number',
  className,
}) => {
  const [draft, setDraft] = useState(String(value))
  const focusedRef = useRef(false)
  const skipCommitRef = useRef(false)
  const draftRef = useRef(draft)
  draftRef.current = draft
  const onNavigateRef = useRef(onNavigate)
  onNavigateRef.current = onNavigate

  useEffect(() => {
    if (focusedRef.current) return
    setDraft(String(value))
  }, [value])

  const commit = () => {
    const parsed = Number.parseInt(draftRef.current, 10)
    const target = Number.isFinite(parsed) && parsed >= 1 && parsed <= total ? parsed : 1
    setDraft(String(target))
    onNavigateRef.current(target)
  }

  return (
    <input
      type="text"
      className={['editable-turn-number', className].filter(Boolean).join(' ')}
      value={draft}
      inputMode="numeric"
      pattern="[0-9]*"
      aria-label={ariaLabel}
      spellCheck={false}
      autoComplete="off"
      style={{ width: `calc(${Math.max(1, draft.length)}ch + 0.25em)` }}
      onFocus={event => {
        focusedRef.current = true
        event.currentTarget.select()
      }}
      onChange={event => {
        setDraft(event.target.value.replace(/\D/g, ''))
      }}
      onBlur={() => {
        focusedRef.current = false
        if (skipCommitRef.current) {
          skipCommitRef.current = false
          return
        }
        commit()
      }}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault()
          event.currentTarget.blur()
        }
        if (event.key === 'Escape') {
          event.preventDefault()
          skipCommitRef.current = true
          setDraft(String(value))
          event.currentTarget.blur()
        }
      }}
    />
  )
}

export default EditableTurnNumber
