import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import './style.css'

import { App } from './app/App'

// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
const ROOT = createRoot(document.getElementById('root')!)

ROOT.render(
  <StrictMode>
    <App />
  </StrictMode>,
)
