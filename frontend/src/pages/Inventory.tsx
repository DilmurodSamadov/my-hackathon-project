import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Lock, Plus, QrCode, SearchCheck } from 'lucide-react'
import { api, ApiError } from '@/services/api'
import { useInvalidateAllData } from '@/hooks/useAppQueries'
import { formatDate, statusBadgeVariant } from '@/lib/utils'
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

interface InventoryProps {
  onOpenScan: (sessionId: number) => void
}

export function Inventory({ onOpenScan }: InventoryProps) {
  const invalidateAll = useInvalidateAllData()
  const { data: sessionsData, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['sessions'],
    queryFn: api.listSessions,
  })
  const { data: lookups } = useQuery({
    queryKey: ['lookups'],
    queryFn: api.getLookups,
  })

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [confirmUnv, setConfirmUnv] = useState(false)
  const [closeNote, setCloseNote] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // New session form
  const [sName, setSName] = useState('')
  const [sScope, setSScope] = useState<'all' | 'department' | 'location'>('all')
  const [sDept, setSDept] = useState('')
  const [sLocId, setSLocId] = useState('')
  const [sNote, setSNote] = useState('')

  const sessions = sessionsData?.items || []
  const activeSession = sessions.find((s) => s.state === 'OPEN' || s.state === 'REVIEW')
  const currentId = selectedId ?? activeSession?.id ?? sessions[0]?.id ?? null

  const { data: detail } = useQuery({
    queryKey: ['session', currentId],
    queryFn: () => api.getSession(currentId!),
    enabled: Boolean(currentId),
  })

  const handleCreateSession = async () => {
    if (!sName.trim() || busy) return
    setBusy(true)
    setActionError(null)
    try {
      const created = await api.createSession({
        name: sName.trim(),
        scope_type: sScope,
        department: sScope === 'department' ? sDept || null : null,
        location_id: sScope === 'location' && sLocId ? Number(sLocId) : null,
        note: sNote.trim() || null,
      })
      invalidateAll()
      setSelectedId(created.id)
      setCreateOpen(false)
      setSName('')
      setSNote('')
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Sessiya yaratib bo‘lmadi')
    } finally {
      setBusy(false)
    }
  }

  const handleMoveToReview = async () => {
    if (!detail || busy) return
    setBusy(true)
    setActionError(null)
    try {
      await api.moveSessionToReview(detail.id)
      invalidateAll()
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Bosqichni o‘zgartirib bo‘lmadi')
    } finally {
      setBusy(false)
    }
  }

  const handleCloseSession = async () => {
    if (!detail || busy) return
    setBusy(true)
    setActionError(null)
    try {
      await api.closeSession(detail.id, confirmUnv || detail.unverified === 0, closeNote.trim() || undefined)
      invalidateAll()
      setCloseOpen(false)
      setConfirmUnv(false)
      setCloseNote('')
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Sessiyani yopib bo‘lmadi')
    } finally {
      setBusy(false)
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-44 w-full" />
      </div>
    )
  }

  if (isError) {
    return <ErrorState message={(error as Error)?.message || 'Xatolik'} onRetry={refetch} />
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold text-[#182230] leading-tight">Inventarizatsiya</h1>
          <p className="text-[13px] text-[#475467] mt-0.5">
            Bir vaqtda bitta faol sessiya ishlaydi. Startda olingan nusxa (snapshot) keyingi tahrirlardan o‘zgarmaydi.
          </p>
        </div>
        <Button
          onClick={() => {
            setActionError(null)
            setCreateOpen(true)
          }}
          disabled={Boolean(activeSession)}
          title={activeSession ? 'Avval faol sessiyani yoping' : 'Yangi sessiya boshlash'}
        >
          <Plus className="h-4 w-4" />
          Yangi sessiya
        </Button>
      </div>

      {actionError && <Alert variant="danger">{actionError}</Alert>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Session list */}
        <Card className="xl:col-span-1">
          <CardHeader>
            <CardTitle>Sessiyalar</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {sessions.length === 0 ? (
              <EmptyState title="Sessiya mavjud emas" />
            ) : (
              sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  className={`w-full text-left rounded-[10px] border p-3.5 transition-colors ${
                    currentId === s.id
                      ? 'bg-[#EFF6FF] border-[#175CD3]'
                      : 'bg-white border-[#E4E7EC] hover:bg-[#F5F7FA]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-[14px] text-[#182230]">{s.name}</span>
                    <Badge variant={statusBadgeVariant(s.state)}>{s.state_label}</Badge>
                  </div>
                  <div className="mt-1.5 text-[12px] text-[#475467] tabular-nums">
                    Ko‘rilgan: <b>{s.seen}</b> / {s.expected} ({s.progress_pct ?? '—'}%)
                  </div>
                  <div className="text-[11px] text-[#667085] mt-0.5">
                    Boshlangan: {formatDate(s.started_at)}
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* Selected session detail */}
        <div className="xl:col-span-2 space-y-5">
          {!detail ? (
            <Card>
              <EmptyState title="Sessiyani tanlang" />
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader className="flex-wrap">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-[18px]">{detail.name}</CardTitle>
                      <Badge variant={statusBadgeVariant(detail.state)}>{detail.state_label}</Badge>
                    </div>
                    <p className="text-[12px] text-[#475467] mt-1">
                      Qamrov:{' '}
                      {detail.scope.type === 'all'
                        ? 'Barcha jihozlar'
                        : detail.scope.type === 'department'
                          ? `Bo‘lim: ${detail.scope.department}`
                          : `Xona: ${detail.scope.location_label}`}
                      {' · '}Boshlangan: {formatDate(detail.started_at)}
                      {detail.closed_at && ` · Yopilgan: ${formatDate(detail.closed_at)}`}
                    </p>
                  </div>

                  {detail.state !== 'CLOSED' && (
                    <Button size="lg" onClick={() => onOpenScan(detail.id)}>
                      <QrCode className="h-5 w-5" />
                      QR skanerlash
                    </Button>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Progress bar */}
                  <div>
                    <div className="flex justify-between text-[13px] mb-1.5">
                      <span className="font-medium text-[#182230]">
                        Jismoniy qamrov: {detail.seen} / {detail.expected}
                      </span>
                      <span className="font-semibold tabular-nums text-[#175CD3]">
                        {detail.progress_pct !== null ? `${detail.progress_pct}%` : 'Ma’lumot yo‘q'}
                      </span>
                    </div>
                    <div className="h-3.5 bg-[#E4E7EC] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#175CD3] transition-all"
                        style={{ width: `${Math.min(Math.max(detail.progress_pct ?? 0, 0), 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* 5 core statuses + EXTRA separately */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
                    <div className="rounded-[8px] border border-[#ABEFC6] bg-[#ECFDF3] p-2.5">
                      <div className="text-[20px] font-semibold text-[#067647] tabular-nums">{detail.verified}</div>
                      <div className="text-[11px] text-[#067647]">Joyida</div>
                    </div>
                    <div className="rounded-[8px] border border-[#FEDF89] bg-[#FFFAEB] p-2.5">
                      <div className="text-[20px] font-semibold text-[#B54708] tabular-nums">{detail.misplaced}</div>
                      <div className="text-[11px] text-[#B54708]">Boshqa xonada</div>
                    </div>
                    <div className="rounded-[8px] border border-[#E4E7EC] bg-[#F5F7FA] p-2.5">
                      <div className="text-[20px] font-semibold text-[#344054] tabular-nums">{detail.unverified}</div>
                      <div className="text-[11px] text-[#475467]">Tekshirilmagan</div>
                    </div>
                    <div className="rounded-[8px] border border-[#FEDF89] bg-[#FFFAEB] p-2.5">
                      <div className="text-[20px] font-semibold text-[#B54708] tabular-nums">{detail.under_review}</div>
                      <div className="text-[11px] text-[#B54708]">Ko‘rib chiqishda</div>
                    </div>
                    <div className="rounded-[8px] border border-[#FECDCA] bg-[#FEF3F2] p-2.5">
                      <div className="text-[20px] font-semibold text-[#B42318] tabular-nums">{detail.missing}</div>
                      <div className="text-[11px] text-[#B42318]">Kamomad</div>
                    </div>
                    <div className="rounded-[8px] border border-[#BFDBFE] bg-[#EFF6FF] p-2.5">
                      <div className="text-[20px] font-semibold text-[#175CD3] tabular-nums">{detail.extra}</div>
                      <div className="text-[11px] text-[#175CD3]">EXTRA (alohida)</div>
                    </div>
                  </div>

                  {/* Lifecycle transitions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E4E7EC]">
                    <div className="text-[12px] text-[#475467]">
                      Bosqichlar: OPEN → REVIEW → CLOSED
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {detail.state === 'OPEN' && (
                        <Button variant="outline" onClick={handleMoveToReview} disabled={busy}>
                          <SearchCheck className="h-4 w-4" />
                          REVIEW bosqichiga o‘tkazish
                        </Button>
                      )}
                      {detail.state !== 'CLOSED' && (
                        <Button
                          variant="outline"
                          onClick={() => {
                            setActionError(null)
                            setCloseOpen(true)
                          }}
                          disabled={busy}
                        >
                          <Lock className="h-4 w-4" />
                          Sessiyani yopish
                        </Button>
                      )}
                      {detail.state === 'CLOSED' && (
                        <Badge variant="neutral">
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                          Yopilgan (faqat o‘qish)
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Recent scans */}
              <Card>
                <CardHeader>
                  <CardTitle>Oxirgi skanerlash natijalari</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  {!detail.recent_scans?.length ? (
                    <EmptyState title="Bu sessiyada hali skan yozuvi yo‘q" />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-[13px]">
                        <thead className="bg-[#F5F7FA] border-y border-[#E4E7EC]">
                          <tr>
                            <th className="text-left px-4 py-2.5 text-[#475467] font-medium">Kod / Jihoz</th>
                            <th className="text-left px-4 py-2.5 text-[#475467] font-medium">Usul</th>
                            <th className="text-left px-4 py-2.5 text-[#475467] font-medium">Natija</th>
                            <th className="text-left px-4 py-2.5 text-[#475467] font-medium">Vaqt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E4E7EC]">
                          {detail.recent_scans.map((sc) => (
                            <tr key={sc.id}>
                              <td className="px-4 py-2.5">
                                <div className="font-medium text-[#182230]">
                                  {sc.inventory_no || sc.raw_code}
                                </div>
                                <div className="text-[12px] text-[#667085]">{sc.asset_name}</div>
                              </td>
                              <td className="px-4 py-2.5 text-[#475467]">{sc.method}</td>
                              <td className="px-4 py-2.5">
                                <Badge variant={statusBadgeVariant(sc.result)}>{sc.result_label}</Badge>
                              </td>
                              <td className="px-4 py-2.5 text-[#475467] tabular-nums whitespace-nowrap">
                                {formatDate(sc.scanned_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>

      {/* Create session modal */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Yangi inventarizatsiya sessiyasi"
        description="Startda tanlangan qamrov bo‘yicha jihozlar nusxasi (snapshot) olinadi."
      >
        <div className="space-y-4">
          {actionError && <Alert variant="danger">{actionError}</Alert>}
          <div>
            <Label htmlFor="ns-name" required>Sessiya nomi</Label>
            <Input
              id="ns-name"
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              placeholder="Masalan: 2026-yil 4-chorak nazorat"
            />
          </div>
          <div>
            <Label htmlFor="ns-scope" required>Qamrov</Label>
            <Select
              id="ns-scope"
              value={sScope}
              onChange={(e) => setSScope(e.target.value as 'all' | 'department' | 'location')}
            >
              <option value="all">Barcha jihozlar</option>
              <option value="department">Muayyan bo‘lim</option>
              <option value="location">Muayyan xona</option>
            </Select>
          </div>
          {sScope === 'department' && (
            <div>
              <Label htmlFor="ns-dept" required>Bo‘lim</Label>
              <Select id="ns-dept" value={sDept} onChange={(e) => setSDept(e.target.value)}>
                <option value="">Tanlang...</option>
                {lookups?.departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </Select>
            </div>
          )}
          {sScope === 'location' && (
            <div>
              <Label htmlFor="ns-loc" required>Xona</Label>
              <Select id="ns-loc" value={sLocId} onChange={(e) => setSLocId(e.target.value)}>
                <option value="">Tanlang...</option>
                {lookups?.locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.label}</option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="ns-note">Izoh</Label>
            <Textarea id="ns-note" value={sNote} onChange={(e) => setSNote(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E7EC]">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Bekor qilish</Button>
            <Button onClick={handleCreateSession} disabled={busy || !sName.trim()}>
              {busy ? 'Yaratilmoqda...' : 'Sessiyani boshlash'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Close session confirmation */}
      <Dialog
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        title="Sessiyani yopish"
        size="sm"
      >
        <div className="space-y-4">
          {actionError && <Alert variant="danger">{actionError}</Alert>}
          {detail && detail.unverified > 0 ? (
            <Alert variant="warning" title={`Diqqat: ${detail.unverified} ta tekshirilmagan jihoz bor`}>
              Ular avtomatik kamomadga aylantirilmaydi. Yopilgandan keyin sessiya faqat o‘qish rejimida qoladi.
            </Alert>
          ) : (
            <Alert variant="info">
              Barcha qamrovdagi jihozlar ko‘rib chiqilgan. Yopilgan sessiyaga yangi o‘zgartirish kiritib bo‘lmaydi.
            </Alert>
          )}
          {detail && detail.unverified > 0 && (
            <label className="flex items-start gap-2.5 text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={confirmUnv}
                onChange={(e) => setConfirmUnv(e.target.checked)}
                className="mt-1 h-4 w-4"
              />
              <span>
                Tekshirilmagan {detail.unverified} ta jihozni kamomadga aylantirmasdan sessiyani yopishni tasdiqlayman.
              </span>
            </label>
          )}
          <div>
            <Label htmlFor="cl-note">Yakuniy izoh</Label>
            <Textarea id="cl-note" value={closeNote} onChange={(e) => setCloseNote(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E7EC]">
            <Button variant="outline" onClick={() => setCloseOpen(false)}>Bekor qilish</Button>
            <Button
              variant="danger"
              onClick={handleCloseSession}
              disabled={busy || (Boolean(detail?.unverified) && !confirmUnv)}
            >
              {busy ? 'Yopilmoqda...' : 'Sessiyani yopish'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  )
}
