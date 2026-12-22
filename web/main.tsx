import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AskEngineer } from './engineer'

const root = document.getElementById('root')
if (!root) throw new Error('The page has no #root element')

createRoot(root).render(
  <StrictMode>
    <main>
      <h1>RacePace</h1>
      <p className="quiet">Being rebuilt. This page only tests the connection to the engineer.</p>
      <AskEngineer />
    </main>
  </StrictMode>,
)
