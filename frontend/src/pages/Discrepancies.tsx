import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { RotateCcw, Search } from 'lucide-react'
import { api, ApiError } from '@/services/api'
import { useInvalidateAllData } from '@/hooks/useAppQueries'
import type { DiscrepancyItem } from '@/types'
import { formatDate, formatUzs, statusBadgeVariant } from '@/lib/utils'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Label,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives'
import { AssetDrawer } from '@/components/AssetDrawer'

export function Discrepancies() {
  const [searchParams] = useSearchParams()
  const invalidateAll = useInvalidateAllData()

  const { data: sessionsData } = useQuery({
    queryKey: ['sessions'],
    queryFn: api.listSessions,
  })
  const { data: lookups } = useQuery({
    queryKey: ['lookups'],
    queryFn: api.getLookups,
  })

  const sessions = sessionsData?.items || []
  const activeSession = sessions.find((s) => s.state !== 'CLOSED')
  const [sessionId, setSessionId] = useState<number | null>(null)
  const effectiveSessionId = sessionId ?? activeSession?.id ?? sessions[0]?.id ?? null

  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '')
  const [locationId, setLocationId] = useState('')
  const [responsibleId, setResponsibleId] = useState('')
  const [department, setDepartment] = useState(searchParams.get('department') || '')
  const [q, setQ] = useState('')

  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null)
  const [actionItem, setActionItem] = useState<{
    item: DiscrepancyItem
    targetStatus: 'VERIFIED' | 'UNDER_REVIEW' | 'MISSING'
  } | null>(null)
  const [reason, setReason] = useState('')
  const [confirmedMissing, setConfirmedMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errMsg, setErrMsg] = useState<string | null>(null)

  useEffect(() => {
    const st = searchParams.get('status')
    if (st !== null) setStatusFilter(st)
    const dept = searchParams.get('department')
    if (dept !== null) setDepartment(dept)
  }, [searchParams])

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      'discrepancies',
      effectiveSessionId,
      statusFilter,
      locationId,
      responsibleId,
      department,
      q,
    ],
    queryFn: () =>
      api.listDiscrepancies(effectiveSessionId!, {
        status: statusFilter || undefined,
        location_id: locationId || undefined,
        responsible_id: responsibleId || undefined,
        department: department || undefined,
        q: q || undefined,
      }),
    enabled: Boolean(effectiveSessionId),
  })

  const currentSession = sessions.find((s) => s.id === effectiveSessionId)
  const isClosed = currentSession?.state === 'CLOSED'

  const openAction = (
    item: DiscrepancyItem,
    targetStatus: 'VERIFIED' | 'UNDER_REVIEW' | 'MISSING'
  ) => {
    setActionItem({ item, targetStatus })
    setReason('')
    setConfirmedMissing(false)
    setErrMsg(null)
  }

  const submitAction = async () => {
    if (!effectiveSessionId || !actionItem || busy) return
    setBusy(true)
    setErrMsg(null)
    try {
      await api.updateSessionItem(effectiveSessionId, actionItem.item.id, {
        status: actionItem.targetStatus,
        note: reason.trim() || undefined,
        reason: reason.trim() || undefined,
        confirmed: actionItem.targetStatus === 'MISSING' ? confirmedMissing : true,
      })
      invalidateAll()
      setActionItem(null)
    } catch (err) {
      setErrMsg(err instanceof ApiError ? err.message : 'Saqlashda xatolik yuz berdi')
    } finally {
      setBusy(false)
    }
  }

  const clearFilters = () => {
    setStatusFilter('')
    setLocationId('')
    setResponsibleId('')
    setDepartment('')
    setQ('')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold text-[#182230] leading-tight">Nomuvofiqliklar</h1>
          <p className="text-[13px] text-[#475467] mt-0.5">
            Tekshirilmagan, boshqa xonada ko‘rilgan, qo‘shimcha tekshiruvda va kamomad qaydlar. Ortiqcha (EXTRA) buyumlar alohida guruhlangan.
          </p>
        </div>
        <Select
          value={effectiveSessionId ? String(effectiveSessionId) : ''}
          onChange={(e) => setSessionId(Number(e.target.value))}
          className="w-auto min-w-[260px]"
          aria-label="Sessiyani tanlash"
        >
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.state_label})
            </option>
          ))}
        </Select>
      </div>

      {/* Metrics summary strip */}
      {data?.metrics && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <Card className="p-3.5">
            <div className="text-[12px] text-[#475467]">Tekshirilmagan</div>
            <div className="text-[22px] font-semibold tabular-nums text-[#344054]">{data.metrics.unverified}</div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[12px] text-[#B54708]">Boshqa xonada</div>
            <div className="text-[22px] font-semibold tabular-nums text-[#B54708]">{data.metrics.misplaced}</div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[12px] text-[#B54708]">Qo‘shimcha tekshiruvda</div>
            <div className="text-[22px] font-semibold tabular-nums text-[#B54708]">{data.metrics.under_review}</div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[12px] text-[#B42318]">Kamomad (tasdiqlangan)</div>
            <div className="text-[22px] font-semibold tabular-nums text-[#B42318]">{data.metrics.missing}</div>
            <div className="text-[11px] text-[#475467] tabular-nums">
              {formatUzs(data.metrics.known_missing_uzs)}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[12px] text-[#175CD3]">EXTRA (alohida)</div>
            <div className="text-[22px] font-semibold tabular-nums text-[#175CD3]">{data.metrics.extra}</div>
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-[#667085] absolute left-3 top-3 pointer-events-none" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Inventar, nom yoki mas’ul"
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Barcha nomuvofiqliklar</option>
            <option value="UNVERIFIED">Tekshirilmagan</option>
            <option value="MISPLACED">Boshqa xonada ko‘rilgan</option>
            <option value="UNDER_REVIEW">Qo‘shimcha tekshiruvda</option>
            <option value="MISSING">Tasdiqlangan kamomad</option>
            <option value="VERIFIED">Joyida tasdiqlangan</option>
          </Select>
          <Select value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="">Barcha bo‘limlar</option>
            {lookups?.departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </Select>
          <Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">Barcha xonalar</option>
            {lookups?.locations.map((l) => (
              <option key={l.id} value={l.id}>{l.room} ({l.building})</option>
            ))}
          </Select>
          <Select value={responsibleId} onChange={(e) => setResponsibleId(e.target.value)}>
            <option value="">Barcha mas’ullar</option>
            {lookups?.employees.map((e) => (
              <option key={e.id} value={e.id}>{e.full_name}</option>
            ))}
          </Select>
        </div>
        <div className="mt-2 flex justify-end">
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <RotateCcw className="h-4 w-4" />
            Filtrni tozalash
          </Button>
        </div>
      </Card>

      {/* Main discrepancies table */}
      <Card className="overflow-hidden">
        {isClosed && (
          <div className="px-4 py-2.5 bg-[#F5F7FA] border-b border-[#E4E7EC] text-[12px] text-[#475467]">
            Bu sessiya yopilgan (faqat o‘qish rejimi). Qarorlarni o‘zgartirib bo‘lmaydi.
          </div>
        )}
        {isLoading ? (
          <div className="p-5 space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : isError ? (
          <ErrorState message={(error as Error)?.message || 'Xatolik'} onRetry={refetch} />
        ) : !data?.items.length ? (
          <EmptyState title="Tanlangan filtr bo‘yicha nomuvofiqlik topilmadi" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-[#F5F7FA] border-b border-[#E4E7EC]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold text-[#475467]">Inventar / Jihoz</th>
                  <th className="text-left px-4 py-3 font-semibold text-[#475467]">Kutilgan xona</th>
                  <th className="text-left px-4 py-3 font-semibold text-[#475467]">Haqiqiy xona</th>
                  <th className="text-left px-4 py-3 font-semibold text-[#475467]">Mas’ul</th>
                  <th className="text-left px-4 py-3 font-semibold text-[#475467]">Holat</th>
                  <th className="text-right px-4 py-3 font-semibold text-[#475467]">Qoldiq qiymati</th>
                  <th className="text-right px-4 py-3 font-semibold text-[#475467]">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {data.items.map((it) => (
                  <tr key={it.id} className="hover:bg-[#F5F7FA]/70">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedAssetId(it.asset_id)}
                        className="text-left hover:underline"
                      >
                        <div className="font-semibold text-[#102A43]">{it.inventory_no}</div>
                        <div className="text-[12px] text-[#475467]">{it.name}</div>
                      </button>
                      {it.note && <div className="text-[11px] text-[#667085] mt-0.5">{it.note}</div>}
                    </td>
                    <td className="px-4 py-3 text-[#475467]">{it.expected_location_label}</td>
                    <td className="px-4 py-3 text-[#475467]">{it.observed_location_label || '—'}</td>
                    <td className="px-4 py-3 text-[#182230]">
                      <div>{it.responsible_name}</div>
                      <div className="text-[11px] text-[#667085]">{it.responsible_position}</div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={statusBadgeVariant(it.status)}>{it.status_label}</Badge>
                      {it.checked_at && (
                        <div className="text-[11px] text-[#667085] mt-0.5">
                          {formatDate(it.checked_at)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap font-medium text-[#182230]">
                      {formatUzs(it.residual_uzs)}
                    </td>
                    <td className="px-4 py-3">
                      {!isClosed && (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {(it.status === 'UNVERIFIED' || it.status === 'MISPLACED' || it.status === 'UNDER_REVIEW') && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openAction(it, 'VERIFIED')}
                            >
                              Topildi
                            </Button>
                          )}
                          {(it.status === 'UNVERIFIED' || it.status === 'MISPLACED' || it.status === 'MISSING') && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openAction(it, 'UNDER_REVIEW')}
                            >
                              Qayta ko‘rish
                            </Button>
                          )}
                          {it.status === 'UNDER_REVIEW' && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => openAction(it, 'MISSING')}
                            >
                              Kamomadni tasdiqlash
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Separate EXTRA group */}
      <Card>
        <CardHeader>
          <CardTitle>Ortiqcha / qamrovdan tashqari buyumlar (EXTRA)</CardTitle>
          <Badge variant="info">{data?.extras?.length || 0} ta</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {!data?.extras?.length ? (
            <EmptyState
              title="EXTRA qaydlar yo‘q"
              description="Qamrovdan tashqari yoki bazada topilmagan kodlar alohida shu bo‘limda ko‘rsatiladi."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="bg-[#F5F7FA] border-y border-[#E4E7EC]">
                  <tr>
                    <th className="text-left px-4 py-2.5 text-[#475467] font-medium">Kod</th>
                    <th className="text-left px-4 py-2.5 text-[#475467] font-medium">Jihoz</th>
                    <th className="text-left px-4 py-2.5 text-[#475467] font-medium">Ko‘rilgan joy</th>
                    <th className="text-left px-4 py-2.5 text-[#475467] font-medium">Vaqt</th>
                    <th className="text-left px-4 py-2.5 text-[#475467] font-medium">Izoh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {data.extras.map((ex) => (
                    <tr key={ex.id}>
                      <td className="px-4 py-2.5 font-mono text-[12px] text-[#102A43]">{ex.raw_code}</td>
                      <td className="px-4 py-2.5">{ex.inventory_no ? `${ex.inventory_no} — ${ex.name}` : ex.name}</td>
                      <td className="px-4 py-2.5 text-[#475467]">{ex.observed_location_label || '—'}</td>
                      <td className="px-4 py-2.5 text-[#475467] tabular-nums">{formatDate(ex.scanned_at)}</td>
                      <td className="px-4 py-2.5 text-[#475467]">{ex.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Decision modal */}
      <Dialog
        open={Boolean(actionItem)}
        onClose={() => setActionItem(null)}
        title={
          actionItem?.targetStatus === 'MISSING'
            ? 'Kamomadni qo‘lda tasdiqlash'
            : actionItem?.targetStatus === 'VERIFIED'
              ? 'Topilganini qayd etish'
              : 'Qo‘shimcha tekshiruvga o‘tkazish'
        }
        size="sm"
      >
        {actionItem && (
          <div className="space-y-4">
            <div className="text-[13px] bg-[#F5F7FA] p-3 rounded-[8px] border border-[#E4E7EC]">
              <div className="font-semibold text-[#182230]">
                {actionItem.item.inventory_no} — {actionItem.item.name}
              </div>
              <div className="text-[#475467]">Kutilgan: {actionItem.item.expected_location_label}</div>
              <div className="text-[#475467]">Qoldiq qiymati: {formatUzs(actionItem.item.residual_uzs)}</div>
            </div>

            {errMsg && <Alert variant="danger">{errMsg}</Alert>}

            <div>
              <Label
                htmlFor="disc-reason"
                required={actionItem.targetStatus === 'MISSING' || actionItem.item.status === 'MISSING'}
              >
                Izoh / asos (sabab)
              </Label>
              <Textarea
                id="disc-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Tekshiruv bo‘yicha aniq izoh kiriting"
              />
            </div>

            {actionItem.targetStatus === 'MISSING' && (
              <label className="flex items-start gap-2.5 text-[13px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmedMissing}
                  onChange={(e) => setConfirmedMissing(e.target.checked)}
                  className="mt-1 h-4 w-4"
                />
                <span>
                  Bu jihozning kamomad ekanligini qo‘lda tasdiqlayman. Bu buxgalteriya zarari yoki aybdorlik haqidagi yakuniy hukm emas.
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E7EC]">
              <Button variant="outline" onClick={() => setActionItem(null)}>Bekor qilish</Button>
              <Button
                variant={actionItem.targetStatus === 'MISSING' ? 'danger' : 'primary'}
                onClick={submitAction}
                disabled={busy || (actionItem.targetStatus === 'MISSING' && (!confirmedMissing || !reason.trim()))}
              >
                {busy ? 'Saqlanmoqda...' : 'Tasdiqlash'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      <AssetDrawer assetId={selectedAssetId} onClose={() => setSelectedAssetId(null)} />
    </div>
  )
}
