/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module 'virtual:image-manifest' {
  /** Every preloadable image under `public/`, as root-relative URLs. */
  export const ALL_IMAGE_URLS: readonly string[]
}
