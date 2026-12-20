import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ExternalLink, Sparkles } from 'lucide-react'
import { api, ApiError } from '@/services/api'
import type { AnalysisResult } from '@/types'
import { formatDate, formatShortSum, formatUzs } from '@/lib/utils'
import {
  Alert,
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

const COLORS = ['#175CD3', '#067647', '#B54708', '#475467', '#102A43']

export function Analytics() {
  const navigate = useNavigate()
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [analysisBusy, setAnalysisBusy] = useState(false)
  const [analysisError, setAnalysisError] = useState<string | null>(null)

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['analytics'],
    queryFn: () => api.getAnalytics(),
  })

  const { data: purchases } = useQuery({
    queryKey: ['purchases'],
    queryFn: api.getPurchases,
  })

  const runAnalysis = async (mode: 'ai' | 'statistics') => {
    if (analysisBusy) return
    setAnalysisBusy(true)
    setAnalysisError(null)
    try {
      const res = await api.runAnalysis(mode, data?.session?.id ?? null)
      setAnalysis(res)
    } catch (err) {
      setAnalysisError(err instanceof ApiError ? err.message : 'Tahlilni ishga tushirib bo‘lmadi')
    } finally {
      setAnalysisBusy(false)
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-48" />
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    )
  }

  if (isError || !data) {
    return <ErrorState message={(error as Error)?.message || 'Xatolik'} onRetry={refetch} />
  }

  const sess = data.session

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold text-[#182230] leading-tight">Tahlil</h1>
          <p className="text-[13px] text-[#475467] mt-0.5">
            Reyestr va sessiya kesimidagi jonli grafiklar, ochiq davlat xaridlari hamda agregat xulosa.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => runAnalysis('statistics')} disabled={analysisBusy}>
            Statistik xulosa
          </Button>
          <Button onClick={() => runAnalysis('ai')} disabled={analysisBusy}>
            <Sparkles className="h-4 w-4" />
            {analysisBusy ? 'Tahlil qilinmoqda...' : 'AI orqali tahlil qilish'}
          </Button>
        </div>
      </div>

      {/* AI / Statistical Summary Panel */}
      {analysisError && <Alert variant="danger">{analysisError}</Alert>}
      {analysis && (
        <Card className="border-[#BFDBFE] bg-[#EFF6FF]/40">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{analysis.label}</CardTitle>
              <Badge variant={analysis.mode === 'ai' ? 'info' : 'neutral'}>
                {analysis.mode === 'ai' ? 'AI rejimi' : 'Statistik rejim'}
              </Badge>
            </div>
            {analysis.fallback_used && analysis.fallback_reason && (
              <Badge variant="warning">{analysis.fallback_reason}</Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-3 text-[13px]">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-white p-3.5 rounded-[8px] border border-[#E4E7EC]">
                <div className="text-[12px] font-semibold text-[#102A43] mb-1">1. Natija</div>
                <p className="text-[#182230]">{analysis.sections.result}</p>
              </div>
              <div className="bg-white p-3.5 rounded-[8px] border border-[#E4E7EC]">
                <div className="text-[12px] font-semibold text-[#B54708] mb-1">2. Tekshiriladigan holat</div>
                <p className="text-[#182230]">{analysis.sections.review_items}</p>
              </div>
              <div className="bg-white p-3.5 rounded-[8px] border border-[#E4E7EC]">
                <div className="text-[12px] font-semibold text-[#067647] mb-1">3. Keyingi amal</div>
                <p className="text-[#182230]">{analysis.sections.next_action}</p>
              </div>
            </div>
            <div className="text-[12px] text-[#475467]">{analysis.privacy_note}</div>
          </CardContent>
        </Card>
      )}

      {/* Charts grid (all 7 visuals from Section 08) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* 1. Category donut */}
        <Card>
          <CardHeader>
            <CardTitle>Kategoriya bo‘yicha jihoz soni (dona)</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            {data.by_category.length === 0 ? (
              <EmptyState title="Ma’lumot yo‘q" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.by_category}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={88}
                    onClick={(e) => navigate(`/assets?category=${encodeURIComponent(e.name)}`)}
                    style={{ cursor: 'pointer' }}
                  >
                    {data.by_category.map((entry, idx) => (
                      <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => [`${v} ta`, 'Soni']} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* 2. Department residual value */}
        <Card>
          <CardHeader>
            <CardTitle>Bo‘limlar bo‘yicha qoldiq qiymati (so‘m)</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_department_value} margin={{ bottom: 28 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475467' }} angle={-18} textAnchor="end" interval={0} height={52} />
                <YAxis tickFormatter={(v) => formatShortSum(v)} tick={{ fontSize: 11, fill: '#475467' }} width={58} />
                <Tooltip formatter={(v: number) => [formatUzs(v), 'Qoldiq qiymati']} />
                <Bar
                  dataKey="residual_uzs"
                  fill="#175CD3"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  onClick={(e) => navigate(`/assets?department=${encodeURIComponent(e.name)}`)}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* 3. Session progress */}
        <Card>
          <CardHeader>
            <CardTitle>Faol sessiya progressi (ko‘rilgan / N)</CardTitle>
            {sess && (
              <Button variant="ghost" size="sm" onClick={() => navigate('/inventory')}>
                Tekshiruvga o‘tish
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            {!sess || sess.expected === 0 ? (
              <EmptyState title="Ma’lumot yo‘q" />
            ) : (
              <>
                <div className="text-[13px] font-medium text-[#182230]">{sess.name}</div>
                <div className="h-4 bg-[#E4E7EC] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#067647]"
                    style={{ width: `${Math.min(Math.max(sess.progress_pct ?? 0, 0), 100)}%` }}
                  />
                </div>
                <div className="flex flex-wrap justify-between text-[13px] text-[#475467] tabular-nums">
                  <span>Ko‘rilgan: <b className="text-[#182230]">{sess.seen}</b> / {sess.expected}</span>
                  <span>Tekshirilmagan: <b className="text-[#B54708]">{sess.unverified}</b></span>
                  <span className="font-semibold text-[#182230]">{sess.progress_pct ?? 'Ma’lumot yo‘q'}%</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* 4. Purchase year spend line */}
        <Card>
          <CardHeader>
            <CardTitle>Xarid yili bo‘yicha xarid summasi (so‘m)</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            {data.by_year.length === 0 ? (
              <EmptyState title="Ma’lumot yo‘q" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={data.by_year}
                  onClick={(state) => {
                    if (state?.activeLabel) {
                      navigate(`/assets?purchase_year=${encodeURIComponent(String(state.activeLabel))}`)
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                  <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#475467' }} />
                  <YAxis tickFormatter={(v) => formatShortSum(v)} tick={{ fontSize: 11, fill: '#475467' }} width={58} />
                  <Tooltip formatter={(v: number) => [formatUzs(v), 'Xarid summasi']} />
                  <Line
                    type="monotone"
                    dataKey="cost_uzs"
                    stroke="#175CD3"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* 5. Technical condition donut */}
        <Card>
          <CardHeader>
            <CardTitle>Texnik holat bo‘yicha jihozlar (dona)</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.by_condition}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={88}
                  onClick={(e) => navigate(`/assets?condition=${encodeURIComponent(e.code)}`)}
                  style={{ cursor: 'pointer' }}
                >
                  {data.by_condition.map((entry, idx) => (
                    <Cell key={entry.code} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => [`${v} ta`, 'Soni']} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* 6. Snapshot department MISSING horizontal bar */}
        <Card>
          <CardHeader>
            <CardTitle>Snapshot bo‘limi bo‘yicha tasdiqlangan kamomad (MISSING)</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            {data.missing_by_department.length === 0 ? (
              <EmptyState
                title="Joriy sessiyada tasdiqlangan kamomad yo‘q"
                description="Oldingi yopilgan sessiyadagi kamomad misollarini Nomuvofiqliklar sahifasida ko‘rish mumkin."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.missing_by_department} layout="vertical" margin={{ left: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11, fill: '#475467' }} />
                  <Tooltip formatter={(v: number) => [`${v} ta`, 'MISSING']} />
                  <Bar
                    dataKey="missing_count"
                    fill="#B42318"
                    radius={[0, 4, 4, 0]}
                    cursor="pointer"
                    onClick={(e) =>
                      navigate(`/discrepancies?status=MISSING&department=${encodeURIComponent(e.name)}`)
                    }
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* 7. Funding source spend */}
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Moliyalashtirish manbasi bo‘yicha xarid summasi (so‘m)</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_funding}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475467' }} />
                <YAxis tickFormatter={(v) => formatShortSum(v)} tick={{ fontSize: 11, fill: '#475467' }} width={60} />
                <Tooltip formatter={(v: number) => [formatUzs(v), 'Xarid summasi']} />
                <Bar
                  dataKey="cost_uzs"
                  fill="#102A43"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  onClick={(e) =>
                    e.code !== 'UNKNOWN' && navigate(`/assets?funding=${encodeURIComponent(e.code)}`)
                  }
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Open Data Public Procurement Section */}
      {purchases && (
        <Card>
          <CardHeader className="flex-wrap">
            <div>
              <CardTitle>Ochiq ma’lumotlar • Davlat xaridlari lotlari</CardTitle>
              <p className="text-[12px] text-[#475467] mt-0.5">
                Gov.uz portalidagi ikki hisobotdan olingan ({purchases.totals.lot_count} ta lot).
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[13px] tabular-nums">
              <Badge variant="neutral">Jami lotlar: {purchases.total}</Badge>
              <Badge variant="info">Jami xarid: {formatUzs(purchases.totals.paid_uzs)}</Badge>
              <Badge variant="neutral">Taqqoslanadigan lotlar: {purchases.totals.comparable_count}</Badge>
              <Badge variant="warning">Ularning narx farqi: {formatUzs(purchases.totals.difference_uzs)}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert variant="warning">{purchases.disclaimer}</Alert>
            <h3 className="font-semibold">Boshlang‘ich va amalga oshirilgan xarid qiymatlari · ikkala narxi mavjud lotlar</h3>

            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={purchases.items.filter(p => p.initial_uzs != null)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                  <XAxis dataKey="lot_no" tick={{ fontSize: 12, fill: '#475467' }} />
                  <YAxis tickFormatter={(v) => formatShortSum(v)} tick={{ fontSize: 11, fill: '#475467' }} width={60} />
                  <Tooltip formatter={(v: number) => formatUzs(v)} />
                  <Legend />
                  <Bar dataKey="initial_uzs" name="Boshlang‘ich qiymat" fill="#98A2B3" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="paid_uzs" name="Amalga oshirilgan qiymat" fill="#175CD3" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto border border-[#E4E7EC] rounded-[8px]">
              <table className="w-full text-[13px]">
                <thead className="bg-[#F5F7FA] border-b border-[#E4E7EC]">
                  <tr>
                    <th className="text-left px-4 py-2.5 text-[#475467] font-semibold">Lot raqami</th>
                    <th className="text-left px-4 py-2.5 text-[#475467] font-semibold">Buyurtmachi STIR</th>
                    <th className="text-left px-4 py-2.5 text-[#475467] font-semibold">Predmet</th>
                    {['Miqdori','Bir birlik narxi','Moliyalashtirish'].map(h=><th key={h} className="px-3 text-left text-[#475467]">{h}</th>)}
                    <th className="text-left px-4 py-2.5 text-[#475467] font-semibold">Sana</th>
                    <th className="text-right px-4 py-2.5 text-[#475467] font-semibold">Boshlang‘ich</th>
                    <th className="text-right px-4 py-2.5 text-[#475467] font-semibold">Amalga oshirilgan</th>
                    <th className="text-left px-4 py-2.5 text-[#475467] font-semibold">Bog‘lanish</th>
                    <th className="text-left px-4 py-2.5 text-[#475467] font-semibold">Manba</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {purchases.items.map((p) => (
                    <tr key={p.lot_no}>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/assets?purchase_lot=${encodeURIComponent(p.lot_no)}`)}
                          className="font-mono text-[#175CD3] hover:underline font-medium"
                        >
                          {p.lot_no}
                        </button>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[#475467]">{p.buyer_stir ?? 'Ko‘rsatilmagan'}</td>
                      <td className="px-4 py-2.5 text-[#182230]">{p.subject}</td>
                      <td className="px-3">{p.quantity == null ? 'Ko‘rsatilmagan' : p.quantity+' '+p.unit}</td>
                      <td className="px-3">{p.unit_uzs == null ? 'Ko‘rsatilmagan' : formatUzs(p.unit_uzs)}</td>
                      <td className="px-3">{p.funding}</td>
                      <td className="px-4 py-2.5 tabular-nums text-[#475467]">{p.contract_date ? formatDate(p.contract_date) : 'Ko‘rsatilmagan'}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{p.initial_uzs == null ? 'Ko‘rsatilmagan' : formatUzs(p.initial_uzs)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-medium">{formatUzs(p.paid_uzs)}</td>
                      <td className="px-4 py-2.5">
                        <Badge variant={p.linked_assets_count > 0 ? 'info' : 'neutral'}>
                          {p.link_note} ({p.linked_assets_count})
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        <a
                          href={p.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#175CD3] hover:underline"
                        >
                          PDF <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
