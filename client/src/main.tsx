import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './polyfills/cryptoRandomUUID'
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import '@fontsource/ibm-plex-sans/latin-700.css'
import './index.css'
import './theme-arrakis-sun.css'
import { preloadAllImages } from './bootstrap/preloadAllImages'
import { bootstrapGamePacks } from './bootstrap/bootstrapGamePacks'
import { installPwaSafeAreaInsets } from './pwa/safeArea'
import { applyPlayChromeTheme, getPlayChromeTheme } from './utils/playChromeTheme'
import App from './App.tsx'

installPwaSafeAreaInsets()
applyPlayChromeTheme(getPlayChromeTheme())
preloadAllImages()

void bootstrapGamePacks().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
