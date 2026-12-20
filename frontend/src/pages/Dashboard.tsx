import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowRight, QrCode } from 'lucide-react'
import { api } from '@/services/api'
import {
  actionLabel,
  formatDate,
  formatShortSum,
  formatUzs,
} from '@/lib/utils'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/components/ui/primitives'

const CHART_COLORS = ['#175CD3', '#067647', '#B54708', '#475467', '#102A43']
const COND_COLORS: Record<string, string> = {
  NEW: '#175CD3',
  WORKING: '#067647',
  NEEDS_REPAIR: '#B54708',
  IN_REPAIR: '#667085',
  UNUSABLE: '#B42318',
}

export function Dashboard({ onOpenScan }: { onOpenScan?: (sessionId: number) => void }) {
  const navigate = useNavigate()
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.getDashboard(),
  })

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    )
  }

  if (isError || !data) {
    return <ErrorState message={(error as Error)?.message || 'Xatolik yuz berdi'} onRetry={refetch} />
  }

  const sess = data.session

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold text-[#182230] leading-tight">Bosh sahifa</h1>
          <p className="text-[13px] text-[#475467] mt-0.5">
            Umumiy reyestr va joriy inventarizatsiya ko‘rsatkichlari alohida ko‘rsatiladi.
          </p>
        </div>
        {sess && sess.state !== 'CLOSED' && (
          <Button onClick={() => onOpenScan ? onOpenScan(sess.id) : navigate('/inventory')}>
            <QrCode className="h-4 w-4" />
            QR skanerlash
          </Button>
        )}
      </div>

      {/* 4 KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Link to="/assets" className="block group">
          <Card className="p-5 h-full group-hover:border-[#175CD3] transition-colors">
            <div className="text-[13px] font-medium text-[#475467]">Umumiy reyestr (jami jihoz)</div>
            <div className="mt-2 text-[30px] font-semibold text-[#182230] tabular-nums leading-tight">
              {data.registry.total_assets} ta
            </div>
            <div className="mt-1.5 text-[12px] text-[#175CD3] inline-flex items-center gap-1">
              Reyestrni ochish <ArrowRight className="h-3.5 w-3.5" />
            </div>
          </Card>
        </Link>

        <Link to="/assets" className="block group">
          <Card className="p-5 h-full group-hover:border-[#175CD3] transition-colors">
            <div className="text-[13px] font-medium text-[#475467]">Jami qoldiq qiymati</div>
            <div className="mt-2 text-[22px] font-semibold text-[#182230] tabular-nums leading-tight">
              {formatUzs(data.registry.total_residual_uzs)}
            </div>
            <div className="mt-1.5 text-[12px] text-[#475467]">
              {data.registry.unknown_residual_count > 0
                ? `Qiymati noma’lum: ${data.registry.unknown_residual_count} ta`
                : 'Barcha qiymatlar kiritilgan'}
            </div>
          </Card>
        </Link>

        <Link to="/inventory" className="block group">
          <Card className="p-5 h-full group-hover:border-[#175CD3] transition-colors">
            <div className="text-[13px] font-medium text-[#475467]">
              Faol sessiyada ko‘rilgan
            </div>
            <div className="mt-2 text-[30px] font-semibold text-[#067647] tabular-nums leading-tight">
              {sess ? `${sess.seen} / ${sess.expected}` : 'Ma’lumot yo‘q'}
            </div>
            <div className="mt-1.5 text-[12px] text-[#475467]">
              {sess
                ? `Jismoniy qamrov: ${sess.progress_pct !== null ? `${sess.progress_pct}%` : 'Ma’lumot yo‘q'}`
                : 'Faol sessiya yo‘q'}
            </div>
          </Card>
        </Link>

        <Link to="/discrepancies?status=UNVERIFIED" className="block group">
          <Card className="p-5 h-full group-hover:border-[#B54708] transition-colors">
            <div className="text-[13px] font-medium text-[#475467]">
              Sessiyada tekshirilmagan
            </div>
            <div className="mt-2 text-[30px] font-semibold text-[#B54708] tabular-nums leading-tight">
              {sess ? `${sess.unverified} ta` : '0 ta'}
            </div>
            <div className="mt-1.5 text-[12px] text-[#B54708] inline-flex items-center gap-1">
              Nomuvofiqliklarga o‘tish <ArrowRight className="h-3.5 w-3.5" />
            </div>
          </Card>
        </Link>
      </div>

      {/* Active session progress bar */}
      {sess && (
        <Card>
          <CardHeader className="pb-2">
            <div>
              <CardTitle>{sess.name}</CardTitle>
              <p className="text-[12px] text-[#475467] mt-0.5">
                Boshlangan: {formatDate(sess.started_at)} · Holat: {sess.state}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">Joyida: {sess.verified}</Badge>
              <Badge variant="warning">Boshqa xonada: {sess.misplaced}</Badge>
              <Badge variant="neutral">Tekshirilmagan: {sess.unverified}</Badge>
              {sess.missing > 0 && <Badge variant="danger">Kamomad: {sess.missing}</Badge>}
              {sess.extra > 0 && <Badge variant="info">EXTRA: {sess.extra}</Badge>}
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-3 w-full bg-[#E4E7EC] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#175CD3] transition-all"
                style={{ width: `${Math.min(Math.max(sess.progress_pct ?? 0, 0), 100)}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[12px] text-[#475467]">
              <span>
                Ko‘rilgan (VERIFIED + MISPLACED): <b className="text-[#182230]">{sess.seen}</b> / {sess.expected}
              </span>
              <span className="tabular-nums font-semibold text-[#182230]">
                {sess.progress_pct !== null ? `${sess.progress_pct}%` : 'Ma’lumot yo‘q'}
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Kategoriyalar bo‘yicha jihozlar (dona)</CardTitle>
          </CardHeader>
          <CardContent>
            {data.categories.length === 0 ? (
              <EmptyState title="Ma’lumot yo‘q" />
            ) : (
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.categories}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                      onClick={(entry) =>
                        navigate(`/assets?category=${encodeURIComponent(entry.name)}`)
                      }
                      style={{ cursor: 'pointer' }}
                    >
                      {data.categories.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => [`${v} ta`, 'Jihoz soni']} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="grid grid-cols-2 gap-1.5 mt-2 text-[12px]">
              {data.categories.map((c, idx) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => navigate(`/assets?category=${encodeURIComponent(c.name)}`)}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-[#F5F7FA] text-left"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                    />
                    <span className="truncate text-[#475467]">{c.name}</span>
                  </span>
                  <span className="font-semibold tabular-nums text-[#182230]">{c.count}</span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bo‘limlar bo‘yicha qoldiq qiymati (so‘m)</CardTitle>
          </CardHeader>
          <CardContent>
            {data.departments.length === 0 ? (
              <EmptyState title="Ma’lumot yo‘q" />
            ) : (
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.departments} margin={{ top: 8, right: 8, left: 0, bottom: 32 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#475467' }}
                      angle={-20}
                      textAnchor="end"
                      interval={0}
                      height={56}
                    />
                    <YAxis tickFormatter={(v) => formatShortSum(v)} tick={{ fontSize: 11, fill: '#475467' }} width={58} />
                    <Tooltip formatter={(v: number) => [formatUzs(v), 'Qoldiq qiymati']} />
                    <Bar
                      dataKey="residual_uzs"
                      fill="#175CD3"
                      radius={[4, 4, 0, 0]}
                      cursor="pointer"
                      onClick={(entry) =>
                        navigate(`/assets?department=${encodeURIComponent(entry.name)}`)
                      }
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Texnik holat (reyestr bo‘yicha)</CardTitle>
          </CardHeader>
          <CardContent>
            {data.conditions.length === 0 ? (
              <EmptyState title="Ma’lumot yo‘q" />
            ) : (
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.conditions}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                      onClick={(entry) =>
                        navigate(`/assets?condition=${encodeURIComponent(entry.code)}`)
                      }
                      style={{ cursor: 'pointer' }}
                    >
                      {data.conditions.map((entry) => (
                        <Cell key={entry.code} fill={COND_COLORS[entry.code] || '#475467'} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => [`${v} ta`, 'Jihoz soni']} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="grid grid-cols-2 gap-1.5 mt-2 text-[12px]">
              {data.conditions.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => navigate(`/assets?condition=${encodeURIComponent(c.code)}`)}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-[#F5F7FA] text-left"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: COND_COLORS[c.code] || '#475467' }}
                    />
                    <span className="truncate text-[#475467]">{c.name}</span>
                  </span>
                  <span className="font-semibold tabular-nums text-[#182230]">{c.count}</span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent actions (full width) */}
      <Card>
        <CardHeader>
          <CardTitle>So‘nggi harakatlar</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-[#E4E7EC] pt-0">
          {data.recent_actions.length === 0 ? (
            <EmptyState title="Harakatlar tarixi bo‘sh" />
          ) : (
            data.recent_actions.map((act) => (
              <div key={act.id} className="py-3 flex items-start justify-between gap-3 text-[13px]">
                <div className="min-w-0">
                  <div className="font-medium text-[#182230] truncate">
                    {act.inventory_no} — {actionLabel(act.action)}
                  </div>
                  <div className="text-[12px] text-[#475467] truncate">
                    {act.asset_name} · {act.reason || act.actor}
                  </div>
                </div>
                <span className="text-[12px] text-[#667085] whitespace-nowrap tabular-nums">
                  {formatDate(act.created_at)}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
