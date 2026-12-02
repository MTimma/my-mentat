import type { BoardSetId, ExpansionBoardLayer, InnerPoint, InnerRect } from '../types'

/**
 * Immortality board anchors, **keyed by board set** so the same module works on
 * any base. Values are local 0–100 within `bene_tleilax_board.png`.
 * Tune with `?markerDebug=1`.
 *
 * Layout (per `.cursor/immortality` and printed art):
 * - **Top-left** — Axolotl tanks (2×2 circles, one per player)
 * - **Top** — linear Tleilaxu (beetle) track
 * - **Bottom** — branching research hex grid
 */

/** Research Station overlay (`board/immortality/research_station.png`) per base. */
const RESEARCH_STATION_OVERLAY_RECT: Partial<Record<BoardSetId, InnerRect>> = {
  imperium: { left: 42, top: 36, width: 15.5, height: 9 },
}

/**
 * Per-player lane offsets on the Bene Tleilax panel (local % within the image).
 * Index by sorted player id (0–3).
 */
export interface ImmortalityPanelAnchors {
  panelRect: InnerRect
  /** Vertical lane offset for each player on the top Tleilaxu strip. */
  tleilaxuLaneY: number[]
  /**
   * Per-player offset (local %) added to a research cell so cubes sharing a hex
   * stay distinct. Indexed by sorted player id (0–3); the four entries form the
   * corners of a rectangle around the hex center.
   */
  researchLaneOffset: InnerPoint[]
}

const PANEL_ANCHORS: Partial<Record<BoardSetId, ImmortalityPanelAnchors>> = {
  imperium: {
    panelRect: { left: 2, top: 50, width: 30, height: 30 },
    tleilaxuLaneY: [5, 10, 15, 20],
    // Rectangle corners: top-left, top-right, bottom-left, bottom-right.
    researchLaneOffset: [
      { x: -2.5, y: -3.0 },
      { x: 2.5, y: -3.0 },
      { x: -2.5, y: 3.0 },
      { x: 2.5, y: 3.0 },
    ],
  },
}

export function researchStationOverlayRect(boardSet: BoardSetId): InnerRect | undefined {
  return RESEARCH_STATION_OVERLAY_RECT[boardSet]
}

export function immortalityPanelAnchors(boardSet: BoardSetId): ImmortalityPanelAnchors | undefined {
  return PANEL_ANCHORS[boardSet]
}

export const BENE_TLEILAX_BOARD_SRC = 'board/immortality/bene_tleilax_board.avif'

/**
 * Research hex centers on `bene_tleilax_board.avif`, local 0–100.
 * Measured from the printed art (reward icon sits in the upper half of the hex).
 *
 * The node graph is a simplified stand-in for the full printed path. r2a / r2b
 * are the up-right and down-right cells beside the first specimen. Later nodes
 * sit on real hexes further right; double-check that mapping against the board.
 */
export const RESEARCH_NODE_POSITIONS: Record<string, InnerPoint> = {
  r0: { x: 4, y: 50 },
  r1: { x: 14.5, y: 52 },
  r2a: { x: 25.3, y: 43 },
  r2b: { x: 25.3, y: 61 },
  r3a: { x: 36.3, y: 34 },
  r3b: { x: 36.3, y: 52 },
  r3c: { x: 36.3, y: 70 },
  r4a: { x: 47.3, y: 43.3 },
  r4b: { x: 47.3, y: 61.3 },
  r4c: { x: 47.3, y: 79.1 },
  r5a: { x: 58.4, y: 34.5 },
  r5b: { x: 58.4, y: 52.4 },
  r5c: { x: 58.4, y: 70.3 },
  r6a: { x: 69.4, y: 43.3 },
  r6b: { x: 69.4, y: 61.3 },
  r6c: { x: 69.4, y: 79.1 },
  r7a: { x: 80.3, y: 34.5 },
  r7b: { x: 80.3, y: 52.4 },
  r7c: { x: 80.3, y: 70.3 },
  r8a: { x: 92.0, y: 44.0 },
  r8b: { x: 92.0, y: 61.5 },
  r8c: { x: 92.0, y: 79.0 },
  
}

/** Flat-top hex hit size, local % of the Bene Tleilax board. */
// export const RESEARCH_CELL_HIT = { width: 8.6, height: 11.2 }
export const RESEARCH_CELL_HIT = { width: 12, height: 17 }

/** Gene-unlock indicator positions on the research grid. */
export const RESEARCH_GENE_MARKERS: Record<1 | 2, InnerPoint> = {
  1: { x: 34, y: 72 },
  2: { x: 68, y: 72 },
}

/** Tleilaxu linear track — step index → local % on the top strip. */
export const TLEILAXU_STEP_POSITIONS: Record<number, InnerPoint> = {
  0: { x: 8.5, y: 12 },
  1: { x: 20, y: 12 },
  2: { x: 33, y: 12 },
  3: { x: 43, y: 12 },
  4: { x: 55, y: 12 },
  5: { x: 75, y: 12 },
  6: { x: 84.5, y: 12 },
  7: { x: 93.5, y: 12 },
}

export const TLEILAXU_VP_STEP = 4

/**
 * Axolotl tank circles on `bene_tleilax_board.avif`, local 0–100.
 * Index by sorted player id: top-left, top-right, bottom-left, bottom-right.
 * The printed circles are not color-coded; this order is a layout choice.
 */
export const SPECIMEN_TANK_ANCHORS: InnerPoint[] = [
  { x: 5, y: 80 },
  { x: 10, y: 80 },
  { x: 17, y: 80 },
  { x: 22.5, y: 80 },
]

const DEFAULT_TLEILAXU_LANES = [9, 12, 15, 18]

/** Rectangle corners used when a board set has no research-lane anchors. */
const DEFAULT_RESEARCH_LANE_OFFSET: InnerPoint[] = [
  { x: -2.5, y: -3.0 },
  { x: 2.5, y: -3.0 },
  { x: -2.5, y: 3.0 },
  { x: 2.5, y: 3.0 },
]

/**
 * The start node (r0) sits against the left edge, so its lanes stack vertically
 * with a wider gap instead of forming a rectangle.
 */
const RESEARCH_START_LANE_OFFSET: InnerPoint[] = [
  { x: 0, y: -11.0 },
  { x: 0, y: -2.5 },
  { x: 0, y: 6.5 },
  { x: 0, y: 15.0 },
]

/**
 * Step 0 is the shared start, so players there form a 2×2 square around the
 * printed start point instead of stacking in a vertical column.
 */
const TLEILAXU_START_LANE_OFFSET: InnerPoint[] = [
  { x: -3, y: -4 },
  { x: 3.5, y: -4 },
  { x: -3, y: 4.5 },
  { x: 3.5, y: 4.5 },
]

export function researchTokenPosition(
  nodeId: string | undefined,
  playerLaneIndex = 0,
  boardSet: BoardSetId = 'imperium'
): InnerPoint {
  const id = nodeId ?? 'r0'
  const base = RESEARCH_NODE_POSITIONS[id] ?? RESEARCH_NODE_POSITIONS.r0
  const anchors = immortalityPanelAnchors(boardSet)
  const offsets =
    id === 'r0'
      ? RESEARCH_START_LANE_OFFSET
      : anchors?.researchLaneOffset ?? DEFAULT_RESEARCH_LANE_OFFSET
  const offset = offsets[playerLaneIndex] ?? { x: 0, y: 0 }
  return { x: base.x + offset.x, y: base.y + offset.y }
}

export function tleilaxuTokenPosition(
  step: number | undefined,
  playerLaneIndex = 0,
  boardSet: BoardSetId = 'imperium'
): InnerPoint {
  const clamped = Math.max(0, Math.min(8, step ?? 0))
  const base = TLEILAXU_STEP_POSITIONS[clamped] ?? TLEILAXU_STEP_POSITIONS[0]
  if (clamped === 0) {
    const offset = TLEILAXU_START_LANE_OFFSET[playerLaneIndex] ?? { x: 0, y: 0 }
    return { x: base.x + offset.x, y: base.y + offset.y }
  }
  const anchors = immortalityPanelAnchors(boardSet)
  const laneY = anchors?.tleilaxuLaneY[playerLaneIndex] ?? DEFAULT_TLEILAXU_LANES[playerLaneIndex] ?? base.y
  return { x: base.x, y: laneY }
}

/** Board layer (main-board overlays) for a board set. */
export function immortalityBoardLayer(boardSet: BoardSetId): ExpansionBoardLayer {
  const overlays = []
  const researchRect = RESEARCH_STATION_OVERLAY_RECT[boardSet]
  if (researchRect) {
    overlays.push({
      id: 'immortality-research-station',
      src: 'board/immortality/research_station.avif',
      rect: researchRect,
    })
  }
  return { overlays }
}
