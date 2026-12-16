import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './api'
import { Board } from './pages/Board'
import { Guest } from './pages/Guest'
import './index.css'

// Two routes only, so no router: /guest for guests, everything else is the board.
const Page = location.pathname.startsWith('/guest') ? Guest : Board

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Page />
    </QueryClientProvider>
  </StrictMode>,
)
