import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ALL_IMAGE_URLS } from 'virtual:image-manifest'
import { preloadAllImages } from '../preloadAllImages'

describe('preloadAllImages', () => {
  beforeEach(() => {
    const created: string[] = []
    vi.stubGlobal('window', {
      requestIdleCallback: (cb: () => void) => {
        cb()
        return 1
      },
    })
    vi.stubGlobal(
      'Image',
      class {
        onload: (() => void) | null = null
        onerror: (() => void) | null = null
        set src(v: string) {
          created.push(v)
          queueMicrotask(() => this.onload?.())
        }
      }
    )
    ;(globalThis as unknown as { __preloadAllCreated?: string[] }).__preloadAllCreated = created
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('warms every image in the public manifest', async () => {
    preloadAllImages()
    await new Promise(resolve => setTimeout(resolve, 0))

    const created = (globalThis as unknown as { __preloadAllCreated: string[] }).__preloadAllCreated
    expect(created.length).toBeGreaterThan(0)
    for (const url of ALL_IMAGE_URLS) {
      expect(created).toContain(url)
    }
  })
})
