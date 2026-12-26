import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/motion.css'
import './styles/global.css'
import './styles/themes.css'
import { App } from './app/App'
import { Backdrop } from './app/components/Backdrop'
import { registerServiceWorker } from './registerSW'

registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Backdrop />
    <App />
  </StrictMode>,
)
