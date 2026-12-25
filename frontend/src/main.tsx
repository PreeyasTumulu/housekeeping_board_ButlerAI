import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './api'
import { Board } from './pages/Board'
import { Guest } from './pages/Guest'
import { Manager } from './pages/Manager'
import './index.css'

// Three routes only, so no router: /guest for guests, /manager for the whole hotel, everything else is the board.
const at = (path: string) => location.pathname.startsWith(path)
const Page = at('/guest') ? Guest : at('/manager') ? Manager : Board

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Page />
    </QueryClientProvider>
  </StrictMode>,
)
