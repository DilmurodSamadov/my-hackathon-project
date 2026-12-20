import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Html5Qrcode } from 'html5-qrcode'
import { Camera, CheckCircle2, FileUp, Keyboard, Search } from 'lucide-react'
import { api, ApiError } from '@/services/api'
import { useInvalidateAllData } from '@/hooks/useAppQueries'
import type { ResolveResponse, ScanResponse } from '@/types'
import { formatUzs, generateRequestId, statusBadgeVariant } from '@/lib/utils'
import {
  Alert,
  Badge,
  Button,
  Dialog,
  Input,
  Label,
  Select,
  Textarea,
} from '@/components/ui/primitives'

interface ScanDialogProps {
  open: boolean
  sessionId: number | null
  onClose: () => void
  onScanned?: (res: ScanResponse) => void
}

const CAMERA_ELEMENT_ID = 'assetguard-qr-reader'

export function ScanDialog({ open, sessionId, onClose, onScanned }: ScanDialogProps) {
  const invalidateAll = useInvalidateAllData()
  const { data: lookups } = useQuery({
    queryKey: ['lookups'],
    queryFn: api.getLookups,
    enabled: open,
  })

  const [mode, setMode] = useState<'camera' | 'file' | 'manual'>('manual')
  const [observedLocationId, setObservedLocationId] = useState<string>('3')
  const [manualCode, setManualCode] = useState('')
  const [resolved, setResolved] = useState<ResolveResponse | null>(null)
  const [scanMethod, setScanMethod] = useState<'camera' | 'file' | 'manual'>('manual')
  const [condition, setCondition] = useState('WORKING')
  const [note, setNote] = useState('')
  const [reverifyReason, setReverifyReason] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [lastResult, setLastResult] = useState<ScanResponse | null>(null)

  const scannerRef = useRef<Html5Qrcode | null>(null)
  const isStoppingRef = useRef(false)

  const stopCamera = useCallback(async () => {
    const inst = scannerRef.current
    if (!inst || isStoppingRef.current) return
    isStoppingRef.current = true
    try {
      const st = inst.getState()
      // 2 = SCANNING, 3 = PAUSED
      if (st === 2 || st === 3) {
        await inst.stop()
      }
    } catch {
      // ignore stop errors when camera was never started
    }
    try {
      inst.clear()
    } catch {
      // ignore
    }
    scannerRef.current = null
    isStoppingRef.current = false
  }, [])

  const runResolve = useCallback(
    async (rawCode: string, method: 'camera' | 'file' | 'manual') => {
      if (!sessionId || !rawCode.trim()) return
      setBusy(true)
      setErrorMsg(null)
      setLastResult(null)
      setScanMethod(method)
      try {
        const res = await api.resolveCode(
          sessionId,
          rawCode.trim(),
          observedLocationId ? Number(observedLocationId) : null
        )
        setResolved(res)
        if (res.asset?.condition) {
          setCondition(String(res.asset.condition))
        }
      } catch (err) {
        setErrorMsg(err instanceof ApiError ? err.message : 'Kodni tekshirishda xatolik')
      } finally {
        setBusy(false)
      }
    },
    [sessionId, observedLocationId]
  )

  useEffect(() => {
    if (!open) {
      stopCamera()
      setResolved(null)
      setErrorMsg(null)
      setCameraError(null)
      setLastResult(null)
      setManualCode('')
      setNote('')
      setReverifyReason('')
    }
  }, [open, stopCamera])

  useEffect(() => {
    if (!open || mode !== 'camera' || resolved) {
      stopCamera()
      return
    }
    let cancelled = false
    const startCam = async () => {
      setCameraError(null)
      try {
        const el = document.getElementById(CAMERA_ELEMENT_ID)
        if (!el) return
        const scanner = new Html5Qrcode(CAMERA_ELEMENT_ID)
        scannerRef.current = scanner
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            if (cancelled) return
            await stopCamera()
            setManualCode(decodedText)
            await runResolve(decodedText, 'camera')
          },
          () => {
            // frame scan miss
          }
        )
      } catch {
        if (!cancelled) {
          setCameraError(
            'Kameraga ruxsat berilmadi yoki kamera topilmadi. QR faylini yuklang yoki inventar raqamini qo‘lda kiriting.'
          )
        }
      }
    }
    startCam()
    return () => {
      cancelled = true
      stopCamera()
    }
  }, [open, mode, resolved, stopCamera, runResolve])

  const handleFileScan = async (file: File | undefined) => {
    if (!file) return
    setErrorMsg(null)
    try {
      const tempId = `${CAMERA_ELEMENT_ID}-file`
      const scanner = new Html5Qrcode(tempId)
      const decoded = await scanner.scanFile(file, false)
      try {
        scanner.clear()
      } catch {
        // ignore
      }
      setManualCode(decoded)
      await runResolve(decoded, 'file')
    } catch {
      setErrorMsg('Rasm ichidan QR kodni o‘qib bo‘lmadi. Aniqroq QR PNG faylini tanlang (masalan: INV-098.png).')
    }
  }

  const handleConfirmScan = async (markUnderReview = false) => {
    if (!sessionId || !resolved || busy) return
    setBusy(true)
    setErrorMsg(null)
    try {
      const res = await api.scanCode(sessionId, {
        request_id: generateRequestId(),
        method: scanMethod,
        raw_code: resolved.raw_code,
        observed_location_id: observedLocationId ? Number(observedLocationId) : null,
        condition,
        confirmed: true,
        note: note.trim() || null,
        reverify_reason: reverifyReason.trim() || null,
        mark_under_review: markUnderReview,
      })
      invalidateAll()
      setLastResult(res)
      onScanned?.(res)
      setResolved(null)
      setManualCode('')
      setNote('')
      setReverifyReason('')
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Qayd etishda xatolik yuz berdi')
    } finally {
      setBusy(false)
    }
  }

  const handleClose = async () => {
    await stopCamera()
    onClose()
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="QR kodni skanerlash va tekshirish"
      description="Avval karta topiladi (sanoq o‘zgarmaydi). Seriya va holatni tekshirib tasdiqlang."
      size="lg"
    >
      <div className="space-y-4">
        {/* Observed room selector */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-[#F5F7FA] p-3.5 rounded-[8px] border border-[#E4E7EC]">
          <div>
            <Label htmlFor="scan-room">Tekshirilayotgan xona (kuzatilgan joy)</Label>
            <Select
              id="scan-room"
              value={observedLocationId}
              onChange={(e) => setObservedLocationId(e.target.value)}
            >
              {lookups?.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Kiritish usuli</Label>
            <div className="flex gap-1.5">
              <Button
                variant={mode === 'camera' ? 'primary' : 'outline'}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setResolved(null)
                  setMode('camera')
                }}
              >
                <Camera className="h-4 w-4" />
                Kamera
              </Button>
              <Button
                variant={mode === 'file' ? 'primary' : 'outline'}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setResolved(null)
                  setMode('file')
                }}
              >
                <FileUp className="h-4 w-4" />
                Fayl
              </Button>
              <Button
                variant={mode === 'manual' ? 'primary' : 'outline'}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setResolved(null)
                  setMode('manual')
                }}
              >
                <Keyboard className="h-4 w-4" />
                Qo‘lda
              </Button>
            </div>
          </div>
        </div>

        {/* Hidden container for file scanner */}
        <div id={`${CAMERA_ELEMENT_ID}-file`} className="hidden" />

        {lastResult && (
          <Alert variant="success" title="Tekshiruv qayd etildi">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{lastResult.message || lastResult.status_label}</span>
              <span className="font-semibold tabular-nums">
                Progress: {lastResult.seen}/{lastResult.expected} ({lastResult.progress_pct ?? '—'}%)
              </span>
            </div>
          </Alert>
        )}

        {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

        {!resolved && (
          <>
            {mode === 'camera' && (
              <div className="space-y-2">
                {cameraError ? (
                  <Alert variant="warning" title="Kamera mavjud emas">
                    {cameraError}
                  </Alert>
                ) : (
                  <div className="rounded-[8px] overflow-hidden border border-[#E4E7EC] bg-[#102A43]/5 min-h-[260px] flex items-center justify-center">
                    <div id={CAMERA_ELEMENT_ID} className="w-full max-w-[420px]" />
                  </div>
                )}
              </div>
            )}

            {mode === 'file' && (
              <div className="rounded-[8px] border border-dashed border-[#D0D5DD] p-6 text-center space-y-2">
                <FileUp className="h-7 w-7 mx-auto text-[#475467]" />
                <div className="text-[14px] font-medium text-[#182230]">QR tasvir faylini tanlang</div>
                <p className="text-[12px] text-[#475467]">
                  Masalan, demo uchun <code>data/demo_qr/INV-098.png</code> faylidan foydalanishingiz mumkin.
                </p>
                <div className="pt-2 flex justify-center">
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="max-w-xs pt-2"
                    onChange={(e) => handleFileScan(e.target.files?.[0])}
                  />
                </div>
              </div>
            )}

            {mode === 'manual' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  runResolve(manualCode, 'manual')
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <Input
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Masalan: INV-098 yoki AG:550e8400-e29b-41d4-a716-446655440000"
                  aria-label="QR kod yoki inventar raqami"
                />
                <Button type="submit" disabled={busy || !manualCode.trim()}>
                  <Search className="h-4 w-4" />
                  {busy ? 'Qidirilmoqda...' : 'Kodni topish'}
                </Button>
              </form>
            )}
          </>
        )}

        {/* Resolved card preview (count not incremented yet!) */}
        {resolved && (
          <div className="rounded-[10px] border border-[#E4E7EC] p-4 space-y-4">
            {!resolved.found ? (
              <>
                <Alert
                  variant={resolved.match_type === 'INVALID_FORMAT' ? 'danger' : 'warning'}
                  title={
                    resolved.match_type === 'INVALID_FORMAT'
                      ? 'QR formati noto‘g‘ri'
                      : 'Bazada topilmadi'
                  }
                >
                  {resolved.message}
                </Alert>
                <div className="text-[13px] text-[#475467]">
                  Kiritilgan kod: <code className="font-mono text-[#182230]">{resolved.raw_code}</code>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" onClick={() => setResolved(null)}>
                    Bekor qilish
                  </Button>
                  {resolved.match_type === 'UNKNOWN_CODE' && (
                    <Button variant="secondary" onClick={() => handleConfirmScan(false)} disabled={busy}>
                      EXTRA sifatida alohida qayd etish
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[16px] font-semibold text-[#182230]">
                      {resolved.asset?.inventory_no} — {resolved.asset?.name}
                    </div>
                    <div className="text-[12px] text-[#475467]">
                      Seriya raqami: <span className="font-mono">{resolved.asset?.serial_no || '—'}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {resolved.item && (
                      <Badge variant={statusBadgeVariant(resolved.item.status)}>
                        Avvalgi: {resolved.item.status_label}
                      </Badge>
                    )}
                    {resolved.match_type === 'OUT_OF_SCOPE' && (
                      <Badge variant="info">Qamrovdan tashqari (EXTRA)</Badge>
                    )}
                  </div>
                </div>

                <Alert
                  variant={
                    resolved.match_type === 'OUT_OF_SCOPE'
                      ? 'info'
                      : resolved.location_matches
                        ? 'success'
                        : 'warning'
                  }
                >
                  {resolved.message}
                </Alert>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px] bg-[#F5F7FA] p-3.5 rounded-[8px]">
                  <div>
                    <div className="text-[#475467]">Kutilgan xona</div>
                    <div className="font-medium text-[#182230]">
                      {resolved.item?.expected_location_label || resolved.asset?.location_label}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#475467]">Kuzatilgan xona</div>
                    <div className="font-medium text-[#182230]">
                      {resolved.observed_location_label || 'Kutilgan xona'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#475467]">Moddiy javobgar</div>
                    <div className="font-medium text-[#182230]">{resolved.asset?.responsible_name}</div>
                  </div>
                  <div>
                    <div className="text-[#475467]">Qoldiq qiymati</div>
                    <div className="font-medium tabular-nums text-[#182230]">
                      {formatUzs(resolved.asset?.residual_uzs ?? null)}
                    </div>
                  </div>
                </div>

                {resolved.in_scope && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="sc-cond">Kuzatilgan texnik holat</Label>
                      <Select
                        id="sc-cond"
                        value={condition}
                        onChange={(e) => setCondition(e.target.value)}
                      >
                        {lookups?.conditions.map((c) => (
                          <option key={c.code} value={c.code}>{c.label}</option>
                        ))}
                      </Select>
                    </div>
                    {resolved.duplicate && (
                      <div>
                        <Label htmlFor="sc-reason">Qayta tekshirish sababi</Label>
                        <Input
                          id="sc-reason"
                          value={reverifyReason}
                          onChange={(e) => setReverifyReason(e.target.value)}
                          placeholder="Sababni qayd eting"
                        />
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <Label htmlFor="sc-note">Izoh (ixtiyoriy)</Label>
                      <Textarea
                        id="sc-note"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Tekshiruv bo‘yicha qo‘shimcha qayd"
                        className="min-h-[64px]"
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[#E4E7EC]">
                  <Button variant="outline" onClick={() => setResolved(null)} disabled={busy}>
                    Boshqa kod
                  </Button>
                  <div className="flex flex-wrap gap-2">
                    {resolved.in_scope && (
                      <Button variant="outline" onClick={() => handleConfirmScan(true)} disabled={busy}>
                        Qo‘shimcha tekshiruvga
                      </Button>
                    )}
                    <Button onClick={() => handleConfirmScan(false)} disabled={busy}>
                      <CheckCircle2 className="h-4 w-4" />
                      {busy
                        ? 'Saqlanmoqda...'
                        : resolved.match_type === 'OUT_OF_SCOPE'
                          ? 'EXTRA sifatida qayd etish'
                          : resolved.location_matches
                            ? 'Joyida tasdiqlash'
                            : 'Boshqa xonada ko‘rildi deb qayd etish'}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </Dialog>
  )
}
