import { AgentIcon } from '../types/GameTypes'
import { BOARD_SPACES } from '../data/boardSpaces'

/**
 * Board-space agent symbols. The three generic shapes (green hexagon, yellow
 * triangle, blue circle) are cut from the card art; the four faction symbols
 * reuse the existing influence icons.
 */
const AGENT_ICON_IMAGE: Record<AgentIcon, string> = {
  [AgentIcon.LANDSRAAD]: '/icon/agent-landsraad.png',
  [AgentIcon.SPICE_TRADE]: '/icon/agent-spice-trade.png',
  [AgentIcon.CITY]: '/icon/agent-city.png',
  [AgentIcon.EMPEROR]: '/icon/emperor.png',
  [AgentIcon.SPACING_GUILD]: '/icon/spacing-guild.png',
  [AgentIcon.BENE_GESSERIT]: '/icon/bene-gesserit.png',
  [AgentIcon.FREMEN]: '/icon/fremen.png',
}

/** Image path for an agent icon (board-space requirement symbol). */
export function getAgentIconImage(icon: AgentIcon | null | undefined): string | null {
  return icon ? AGENT_ICON_IMAGE[icon] ?? null : null
}

/** Agent icon required by a board space, by space id. */
export function getBoardSpaceAgentIcon(spaceId: number | null | undefined): AgentIcon | null {
  if (spaceId == null) return null
  return BOARD_SPACES.find(space => space.id === spaceId)?.agentIcon ?? null
}
