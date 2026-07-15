import { ThemeProvider } from 'next-themes'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/styles/tailwind.css'
import '@/styles/public.css'

import { QuickAddPopup } from './components/QuickAddPopup'

createRoot(document.getElementById('popup-root')!).render(
  <StrictMode>
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      storageKey="desk-tab-theme"
    >
      <QuickAddPopup />
    </ThemeProvider>
  </StrictMode>,
)
