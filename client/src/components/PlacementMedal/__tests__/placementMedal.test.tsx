import { describe, expect, it } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { GainSource, RewardType } from '../../../types/GameTypes'
import TurnGainsDisplay from '../../TurnGainsDisplay/TurnGainsDisplay'

const placementGain = (name: string) => ({
  round: 1,
  playerId: 0,
  sourceId: 0,
  name,
  amount: 1,
  type: RewardType.PLACEMENT,
  source: GainSource.FINAL_STANDINGS,
})

describe('Placement medal', () => {
  it('renders a medal for the podium', () => {
    for (const [name, tier] of [
      ['1st place', 'gold'],
      ['2nd place', 'silver'],
      ['3rd place', 'bronze'],
    ] as const) {
      const html = renderToStaticMarkup(
        React.createElement(TurnGainsDisplay, { gains: [placementGain(name)], playerId: 0 })
      )
      expect(html).toContain(`placement-medal--${tier}`)
    }
  })

  it('renders no medal and no reward pill for 4th place', () => {
    const html = renderToStaticMarkup(
      React.createElement(TurnGainsDisplay, { gains: [placementGain('4th place')], playerId: 0 })
    )
    expect(html).not.toContain('placement-medal')
    expect(html).not.toContain('turn-gains-side')
  })
})
