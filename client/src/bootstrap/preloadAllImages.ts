import { ALL_IMAGE_URLS } from 'virtual:image-manifest'
import { preloadBoardImages } from './preloadBoardImages'
import { preloadDeckCardImages } from './preloadDeckCardImages'
import { preloadIntrigueCardImages } from './preloadIntrigueCardImages'
import { schedulePreloadImageUrls } from './preloadImages'

type PreloadTier = 'boot' | 'critical' | 'thumbs' | 'warm' | 'background'

function isThumb(url: string): boolean {
  return url.includes('/thumbs/')
}

function isExpansionArt(url: string): boolean {
  return (
    url.startsWith('/imperium_row/rise_of_ix/') ||
    url.startsWith('/imperium_row/immortality/') ||
    url.startsWith('/intrigue/rise_of_ix/') ||
    url.startsWith('/intrigue/immortality/') ||
    url.startsWith('/tleilaxu_row/') ||
    url.startsWith('/leaders/rise_of_ix/')
  )
}

function tierFor(url: string): PreloadTier {
  // Thumbs are small and shared by every picker, so they warm before full expansion art.
  if (isThumb(url)) return 'thumbs'
  // Base-game art is more likely to be seen first than expansion art.
  if (isExpansionArt(url)) return 'warm'
  // Large expansion boards and tech tiles are only needed once those packs are active.
  if (
    url.startsWith('/board/uprising/') ||
    url.startsWith('/board/immortality/') ||
    url.startsWith('/technologies/')
  ) {
    return 'warm'
  }
  if (
    url.startsWith('/board/') ||
    url.startsWith('/icon/') ||
    url.startsWith('/leaders/') ||
    url.startsWith('/conflicts/cards/') ||
    url.startsWith('/starter_deck/')
  ) {
    return 'boot'
  }
  if (url.startsWith('/imperium_row/') || url.startsWith('/intrigue/')) {
    return 'critical'
  }
  return 'background'
}

const TIER_OPTIONS: Record<
  PreloadTier,
  { concurrency: number; idleTimeoutMs: number; fetchPriority: 'high' | 'low' | 'auto' }
> = {
  boot: { concurrency: 4, idleTimeoutMs: 0, fetchPriority: 'high' },
  critical: { concurrency: 6, idleTimeoutMs: 1000, fetchPriority: 'auto' },
  thumbs: { concurrency: 6, idleTimeoutMs: 2000, fetchPriority: 'low' },
  warm: { concurrency: 5, idleTimeoutMs: 4000, fetchPriority: 'low' },
  background: { concurrency: 3, idleTimeoutMs: 8000, fetchPriority: 'low' },
}

/**
 * Warm every image shipped under `public/` while the app is idle.
 *
 * Tiers keep the first game view responsive: board/icons/leaders/conflicts
 * start immediately, base card art follows, then picker thumbs, expansion
 * art, and finally anything else. The legacy targeted warmers run last as a
 * safety net (the manifest normally claims their URLs first).
 */
export function preloadAllImages(): void {
  const tiers: Record<PreloadTier, string[]> = {
    boot: [],
    critical: [],
    thumbs: [],
    warm: [],
    background: [],
  }
  for (const url of ALL_IMAGE_URLS) {
    tiers[tierFor(url)].push(url)
  }

  for (const tier of ['boot', 'critical', 'thumbs', 'warm', 'background'] as const) {
    schedulePreloadImageUrls(tiers[tier], TIER_OPTIONS[tier])
  }

  preloadBoardImages()
  preloadIntrigueCardImages()
  preloadDeckCardImages()
}
