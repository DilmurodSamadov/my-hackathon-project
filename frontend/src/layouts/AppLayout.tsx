import React from 'react'
import { NavLink } from 'react-router-dom'
import {
  AlertTriangle,
  BarChart3,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  LayoutDashboard,
  MessageSquareText,
  Package,
  Plus,
  ShieldCheck,
} from 'lucide-react'
import { todayDisplay } from '@/lib/utils'
import { Badge, Button } from '@/components/ui/primitives'

interface AppLayoutProps {
  children: React.ReactNode
  onOpenNewAsset: () => void
}

const NAV_ITEMS = [
  { to: '/', label: 'Bosh sahifa', icon: LayoutDashboard, end: true },
  { to: '/assets', label: 'Jihozlar', icon: Package, end: false },
  { to: '/inventory', label: 'Inventarizatsiya', icon: ClipboardCheck, end: false },
  { to: '/review-required', label: 'Tekshiruv talab qiluvchi', icon: ClipboardList, end: false },
  { to: '/discrepancies', label: 'Nomuvofiqliklar', icon: AlertTriangle, end: false },
  { to: '/analytics', label: 'Tahlil', icon: BarChart3, end: false },
  { to: '/ai-chat', label: 'AI Chat', icon: MessageSquareText, end: false },
  { to: '/reports', label: 'Hisobotlar', icon: FileSpreadsheet, end: false },
]

export function AppLayout({ children, onOpenNewAsset }: AppLayoutProps) {
  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#F5F7FA] print:h-auto print:overflow-visible">
      {/* Fixed viewport sidebar: 224px, #102A43 */}
      <aside className="no-print w-[224px] h-full shrink-0 bg-[#102A43] text-white flex flex-col overflow-hidden">
        <div className="h-[64px] px-5 flex items-center gap-2.5 border-b border-white/10 shrink-0">
          <div className="h-8 w-8 rounded-[8px] bg-[#175CD3] flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold leading-tight truncate">AssetGuard AI</div>
            <div className="text-[11px] text-white/65 leading-tight">MVP 1.0</div>
          </div>
        </div>

        <nav
          className="flex-1 min-h-0 overflow-y-auto py-4 px-3 space-y-1"
          aria-label="Asosiy menyu"
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 min-h-[42px] px-3 rounded-[8px] text-[13.5px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#EFF6FF] text-[#102A43]'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="leading-tight">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 text-[12px] text-white/65 space-y-1 shrink-0">
          <div className="font-medium text-white/85">Demo operator</div>
          <div>Lokal rejim · O‘zbekcha</div>
        </div>
      </aside>

      {/* Main viewport area — only <main> scrolls vertically */}
      <div className="flex-1 min-w-0 min-h-0 h-full flex flex-col overflow-hidden print:h-auto print:overflow-visible">
        {/* Top bar: 64px */}
        <header className="no-print h-[64px] bg-white border-b border-[#E4E7EC] px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-[15px] font-semibold text-[#182230] truncate">
              Demo universitet
            </span>
            <Badge variant="info">Demo</Badge>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden lg:inline text-[13px] text-[#475467] tabular-nums">
              {todayDisplay()}
            </span>
            <Button onClick={onOpenNewAsset}>
              <Plus className="h-4 w-4" />
              Yangi jihoz
            </Button>
          </div>
        </header>

        <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden p-6 print:overflow-visible">
          {children}
        </main>
      </div>
    </div>
  )
}
