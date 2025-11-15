import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import './style.css'

import { App } from './app/App'

const ROOT = createRoot(document.getElementById('root')!)

ROOT.render(
  <StrictMode>
    <App />
  </StrictMode>,
)
