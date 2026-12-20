import { ReviewRequired } from '@/pages/ReviewRequired'
import { AiChat } from '@/pages/AiChat'
import { useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { api } from '@/services/api'
import { AppLayout } from '@/layouts/AppLayout'
import { AssetWizard } from '@/components/AssetWizard'
import { ScanDialog } from '@/components/ScanDialog'
import { Dashboard } from '@/pages/Dashboard'
import { Assets } from '@/pages/Assets'
import { Inventory } from '@/pages/Inventory'
import { Discrepancies } from '@/pages/Discrepancies'
import { Analytics } from '@/pages/Analytics'
import { Reports } from '@/pages/Reports'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

function AppShell() {
  const [wizardOpen, setWizardOpen] = useState(false)
  const [scanSessionId, setScanSessionId] = useState<number | null>(null)

  const { data: sessionsData } = useQuery({
    queryKey: ['sessions'],
    queryFn: api.listSessions,
  })
  const fallbackActiveId =
    sessionsData?.items.find((s) => s.state !== 'CLOSED')?.id ?? null

  const openScan = (sid?: number) => {
    setScanSessionId(sid ?? fallbackActiveId)
  }

  return (
    <AppLayout onOpenNewAsset={() => setWizardOpen(true)}>
      <Routes>
        <Route path="/review-required" element={<ReviewRequired />} />
        <Route path="/ai-chat" element={<AiChat />} />
        <Route path="/" element={<Dashboard onOpenScan={openScan} />} />
        <Route path="/assets" element={<Assets />} />
        <Route path="/inventory" element={<Inventory onOpenScan={openScan} />} />
        <Route path="/discrepancies" element={<Discrepancies />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/reports" element={<Reports />} />
      </Routes>

      <AssetWizard open={wizardOpen} onClose={() => setWizardOpen(false)} />
      <ScanDialog
        open={Boolean(scanSessionId)}
        sessionId={scanSessionId}
        onClose={() => setScanSessionId(null)}
      />
    </AppLayout>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </QueryClientProvider>
  )
}
