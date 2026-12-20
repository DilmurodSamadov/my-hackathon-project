import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Edit3, History, Image as ImageIcon, QrCode } from 'lucide-react'
import { api, ApiError } from '@/services/api'
import { useInvalidateAllData } from '@/hooks/useAppQueries'
import { actionLabel, formatDate, formatUzs, statusBadgeVariant } from '@/lib/utils'
import {
  Alert,
  Badge,
  Button,
  Input,
  Label,
  Select,
  Sheet,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives'
import { QrPreview } from '@/components/qr/QrPreview'

interface AssetDrawerProps {
  assetId: string | null
  onClose: () => void
}

export function AssetDrawer({ assetId, onClose }: AssetDrawerProps) {
  const invalidateAll = useInvalidateAllData()
  const [tab, setTab] = useState<'passport' | 'qr' | 'edit' | 'history'>('passport')
  const [editError, setEditError] = useState<string | null>(null)
  const [editSuccess, setEditSuccess] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [locationId, setLocationId] = useState('')
  const [responsibleId, setResponsibleId] = useState('')
  const [condition, setCondition] = useState('')
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')

  const { data: asset, isLoading, isError, error } = useQuery({
    queryKey: ['asset', assetId],
    queryFn: () => api.getAsset(assetId!),
    enabled: Boolean(assetId),
  })

  const { data: lookups } = useQuery({
    queryKey: ['lookups'],
    queryFn: api.getLookups,
    enabled: Boolean(assetId),
  })

  const { data: history } = useQuery({
    queryKey: ['asset-history', assetId],
    queryFn: () => api.getAssetHistory(assetId!),
    enabled: Boolean(assetId && (tab === 'history' || tab === 'passport')),
  })

  useEffect(() => {
    if (asset) {
      setLocationId(String(asset.location_id))
      setResponsibleId(String(asset.responsible_id))
      setCondition(asset.condition)
      setNote(asset.note || '')
      setReason('')
      setEditError(null)
      setEditSuccess(null)
    }
  }, [asset])

  useEffect(() => {
    if (assetId) setTab('passport')
  }, [assetId])

  const handleSaveEdit = async () => {
    if (!asset || saving) return
    setSaving(true)
    setEditError(null)
    setEditSuccess(null)
    try {
      await api.updateAsset(asset.id, {
        location_id: Number(locationId),
        responsible_id: Number(responsibleId),
        condition,
        note: note.trim() || null,
        reason: reason.trim() || 'Pasport panelidan tahrirlandi',
      })
      invalidateAll()
      setEditSuccess('O‘zgarishlar saqlandi va biriktirish tarixiga yozildi.')
      setReason('')
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Saqlashda xatolik yuz berdi')
    } finally {
      setSaving(false)
    }
  }

  const handleImageUpload = async (file: File | undefined) => {
    if (!file || !asset) return
    try {
      await api.uploadAssetImage(asset.id, file)
      invalidateAll()
      setEditSuccess('Rasm muvaffaqiyatli yuklandi.')
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Rasm yuklab bo‘lmadi')
    }
  }

  return (
    <Sheet
      open={Boolean(assetId)}
      onClose={onClose}
      title={asset ? `${asset.inventory_no} — ${asset.name}` : 'Jihoz pasporti'}
      subtitle={asset ? asset.location_label : undefined}
    >
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : isError ? (
        <Alert variant="danger">{(error as Error)?.message || 'Jihoz topilmadi'}</Alert>
      ) : asset ? (
        <div className="space-y-5">
          {/* Tabs */}
          <div className="flex flex-wrap gap-1 border-b border-[#E4E7EC] pb-3">
            {([
              ['passport', 'Pasport', null],
              ['qr', 'QR yorliq', QrCode],
              ['edit', 'Tahrirlash', Edit3],
              ['history', 'Tarix', History],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`min-h-[40px] px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-1.5 ${
                  tab === key
                    ? 'bg-[#EFF6FF] text-[#175CD3]'
                    : 'text-[#475467] hover:bg-[#F5F7FA]'
                }`}
              >
                {Icon && <Icon className="h-4 w-4" />}
                {label}
              </button>
            ))}
          </div>

          {editSuccess && <Alert variant="success">{editSuccess}</Alert>}
          {editError && <Alert variant="danger">{editError}</Alert>}

          {tab === 'passport' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={statusBadgeVariant(asset.condition)}>{asset.condition_label}</Badge>
                {asset.session_status && (
                  <Badge variant={statusBadgeVariant(asset.session_status)}>
                    Faol sessiya: {asset.session_status_label}
                  </Badge>
                )}
                {asset.purchase_lot_no && (
                  <Badge variant="info">Lot: {asset.purchase_lot_no} · Shartli bog‘lanish</Badge>
                )}
              </div>

              {asset.image_url && (
                <img
                  src={asset.image_url}
                  alt={asset.name}
                  className="w-full max-h-52 object-cover rounded-[8px] border border-[#E4E7EC]"
                />
              )}

              <dl className="grid grid-cols-2 gap-3 text-[13px] bg-[#F5F7FA] p-4 rounded-[10px] border border-[#E4E7EC]">
                <div>
                  <dt className="text-[#475467]">Inventar raqami</dt>
                  <dd className="font-semibold text-[#182230]">{asset.inventory_no}</dd>
                </div>
                <div>
                  <dt className="text-[#475467]">Kategoriya / turi</dt>
                  <dd className="font-medium text-[#182230]">{asset.category_name} · {asset.type}</dd>
                </div>
                <div>
                  <dt className="text-[#475467]">Ishlab chiqaruvchi / model</dt>
                  <dd className="font-medium text-[#182230]">
                    {[asset.manufacturer, asset.model].filter(Boolean).join(' ') || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#475467]">Seriya raqami</dt>
                  <dd className="font-mono text-[#182230]">{asset.serial_no || '—'}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[#475467]">Joylashuv</dt>
                  <dd className="font-medium text-[#182230]">{asset.location_label}</dd>
                </div>
                <div>
                  <dt className="text-[#475467]">Moddiy javobgar</dt>
                  <dd className="font-medium text-[#182230]">{asset.responsible_name}</dd>
                  <dd className="text-[12px] text-[#475467]">{asset.responsible_position}</dd>
                </div>
                <div>
                  <dt className="text-[#475467]">Biriktirilgan sana</dt>
                  <dd className="font-medium text-[#182230]">{formatDate(asset.assigned_on)}</dd>
                </div>
                <div>
                  <dt className="text-[#475467]">Xarid qiymati</dt>
                  <dd className="font-medium tabular-nums text-[#182230]">{formatUzs(asset.cost_uzs)}</dd>
                </div>
                <div>
                  <dt className="text-[#475467]">Qoldiq qiymati</dt>
                  <dd className="font-semibold tabular-nums text-[#182230]">{formatUzs(asset.residual_uzs)}</dd>
                </div>
                <div>
                  <dt className="text-[#475467]">Xarid sanasi</dt>
                  <dd className="font-medium text-[#182230]">{formatDate(asset.purchase_date)}</dd>
                </div>
                <div>
                  <dt className="text-[#475467]">Manba</dt>
                  <dd className="font-medium text-[#182230]">{asset.funding_label || 'Ma’lumot yo‘q'}</dd>
                </div>
                {asset.note && (
                  <div className="col-span-2">
                    <dt className="text-[#475467]">Izoh</dt>
                    <dd className="text-[#182230]">{asset.note}</dd>
                  </div>
                )}
              </dl>

              {asset.last_inspection && (
                <div className="rounded-[10px] border border-[#E4E7EC] p-4 space-y-1 text-[13px]">
                  <div className="font-semibold text-[#182230]">Oxirgi tekshiruv</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusBadgeVariant(asset.last_inspection.status)}>
                      {asset.last_inspection.status_label}
                    </Badge>
                    <span className="text-[#475467]">{formatDate(asset.last_inspection.checked_at)}</span>
                  </div>
                  <div className="text-[#475467]">
                    Sessiya: {asset.last_inspection.session_name}
                  </div>
                  {asset.last_inspection.observed_location_label && (
                    <div className="text-[#475467]">
                      Ko‘rilgan joy: {asset.last_inspection.observed_location_label}
                    </div>
                  )}
                </div>
              )}

              <div>
                <Label htmlFor="drawer-img" className="inline-flex items-center gap-1.5">
                  <ImageIcon className="h-4 w-4" />
                  Rasm yuklash / yangilash
                </Label>
                <Input
                  id="drawer-img"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="pt-2"
                  onChange={(e) => handleImageUpload(e.target.files?.[0])}
                />
              </div>
            </div>
          )}

          {tab === 'qr' && (
            <QrPreview
              assetId={asset.id}
              inventoryNo={asset.inventory_no}
              name={asset.name}
              qrPayload={asset.qr_payload}
              shortId={asset.short_id}
            />
          )}

          {tab === 'edit' && (
            <div className="space-y-4">
              <Alert variant="info">
                Xona yoki mas’ul o‘zgartirilsa eski va yangi qiymatlar tarixga yoziladi.
                Oldingi inventarizatsiya sessiyalaridagi nusxa (snapshot) o‘zgarmaydi.
              </Alert>
              <div>
                <Label htmlFor="ed-loc">Xona / Joylashuv</Label>
                <Select
                  id="ed-loc"
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                >
                  {lookups?.locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.label}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="ed-resp">Moddiy javobgar</Label>
                <Select
                  id="ed-resp"
                  value={responsibleId}
                  onChange={(e) => setResponsibleId(e.target.value)}
                >
                  {lookups?.employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.full_name} ({e.position})</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="ed-cond">Texnik holat</Label>
                <Select
                  id="ed-cond"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                >
                  {lookups?.conditions.map((c) => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="ed-note">Izoh</Label>
                <Textarea id="ed-note" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="ed-reason">O‘zgartirish sababi</Label>
                <Input
                  id="ed-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Masalan: 305-xonadan 306-xonaga ko‘chirildi"
                />
              </div>
              <Button onClick={handleSaveEdit} disabled={saving} className="w-full">
                {saving ? 'Saqlanmoqda...' : 'O‘zgarishlarni saqlash'}
              </Button>
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-3">
              {!history?.items.length ? (
                <p className="text-[13px] text-[#475467]">Tarix yozuvlari topilmadi.</p>
              ) : (
                history.items.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-[8px] border border-[#E4E7EC] p-3.5 text-[13px] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#182230]">{actionLabel(h.action)}</span>
                      <span className="text-[12px] text-[#475467]">{formatDate(h.created_at)}</span>
                    </div>
                    {h.reason && <div className="text-[#475467]">{h.reason}</div>}
                    {(h.before || h.after) && (
                      <div className="text-[12px] text-[#475467] pt-1 space-y-0.5">
                        {Boolean(h.before?.location_label || h.after?.location_label) && (
                          <div>
                            Xona: {String(h.before?.location_label || '—')} →{' '}
                            <b>{String(h.after?.location_label || '—')}</b>
                          </div>
                        )}
                        {Boolean(h.before?.responsible_name || h.after?.responsible_name) && (
                          <div>
                            Mas’ul: {String(h.before?.responsible_name || '—')} →{' '}
                            <b>{String(h.after?.responsible_name || '—')}</b>
                          </div>
                        )}
                        {Boolean(h.before?.status || h.after?.status) && (
                          <div>
                            Holat: {String(h.before?.status || '—')} → <b>{String(h.after?.status || '—')}</b>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="text-[11px] text-[#667085]">Ijrochi: {h.actor}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      ) : null}
    </Sheet>
  )
}
