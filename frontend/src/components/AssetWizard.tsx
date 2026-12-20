import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import { api, ApiError } from '@/services/api'
import { useInvalidateAllData } from '@/hooks/useAppQueries'
import type { AssetItem } from '@/types'
import { todayIso } from '@/lib/utils'
import {
  Alert,
  Button,
  Dialog,
  Input,
  Label,
  Select,
  Textarea,
} from '@/components/ui/primitives'
import { QrPreview } from '@/components/qr/QrPreview'

interface AssetWizardProps {
  open: boolean
  onClose: () => void
  onCreated?: (asset: AssetItem) => void
}

interface FormState {
  name: string
  category_id: string
  type: string
  manufacturer: string
  model: string
  serial_no: string
  inventory_no: string
  condition: string
  purchase_date: string
  cost_uzs: string
  residual_uzs: string
  funding: string
  contract_no: string
  purchase_id: string
  useful_months: string
  warranty_months: string
  location_id: string
  responsible_id: string
  user_employee_id: string
  assigned_on: string
  note: string
}

const emptyForm = (nextInv = ''): FormState => ({
  name: '',
  category_id: '',
  type: '',
  manufacturer: '',
  model: '',
  serial_no: '',
  inventory_no: nextInv,
  condition: 'WORKING',
  purchase_date: '',
  cost_uzs: '',
  residual_uzs: '',
  funding: '',
  contract_no: '',
  purchase_id: '',
  useful_months: '',
  warranty_months: '',
  location_id: '',
  responsible_id: '',
  user_employee_id: '',
  assigned_on: todayIso(),
  note: '',
})

export function AssetWizard({ open, onClose, onCreated }: AssetWizardProps) {
  const invalidateAll = useInvalidateAllData()
  const { data: lookups } = useQuery({
    queryKey: ['lookups'],
    queryFn: api.getLookups,
    enabled: open,
  })

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [form, setForm] = useState<FormState>(() => emptyForm())
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [createdAsset, setCreatedAsset] = useState<AssetItem | null>(null)

  useEffect(() => {
    if (open && !createdAsset && lookups && !form.inventory_no) {
      setForm((prev) => ({
        ...prev,
        inventory_no: lookups.next_inventory_no,
      }))
    }
  }, [open, lookups, createdAsset, form.inventory_no])

  const resetAndClose = () => {
    setStep(1)
    setForm(emptyForm(lookups?.next_inventory_no || ''))
    setImageFile(null)
    setErrors({})
    setServerError(null)
    setSubmitting(false)
    setCreatedAsset(null)
    onClose()
  }

  const updateField = (key: keyof FormState, val: string) => {
    setForm((prev) => ({ ...prev, [key]: val }))
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
    setServerError(null)
  }

  const fillDemoSample = () => {
    if (!lookups) return
    const compCat = lookups.categories.find((c) => c.name === 'Kompyuter') || lookups.categories[0]
    const room305 = lookups.locations.find((l) => l.id === 3) || lookups.locations[0]
    const emp = lookups.employees.find((e) => e.full_name.includes('Rahimov')) || lookups.employees[0]
    setForm({
      name: 'Noutbuk Lenovo ThinkPad E14 Gen 5',
      category_id: String(compCat?.id || ''),
      type: 'Noutbuk',
      manufacturer: 'Lenovo',
      model: 'ThinkPad E14 Gen 5',
      serial_no: `SN-DEMO-${lookups.next_inventory_no.replace(/\D/g, '') || '101'}`,
      inventory_no: lookups.next_inventory_no,
      condition: 'NEW',
      purchase_date: todayIso(),
      cost_uzs: '10990000',
      residual_uzs: '10990000',
      funding: 'STATE_BUDGET',
      contract_no: 'SH-2026-DEMO',
      purchase_id: lookups.purchases[0] ? String(lookups.purchases[0].id) : '',
      useful_months: '60',
      warranty_months: '24',
      location_id: String(room305?.id || ''),
      responsible_id: String(emp?.id || ''),
      user_employee_id: String(emp?.id || ''),
      assigned_on: todayIso(),
      note: 'Demo uchun namuna asosida to‘ldirildi. Saqlash operator tasdig‘i bilan bajariladi.',
    })
    setErrors({})
    setServerError(null)
  }

  const selectedCategory = lookups?.categories.find((c) => String(c.id) === form.category_id)
  const selectedLocation = lookups?.locations.find((l) => String(l.id) === form.location_id)

  const validateStep = (s: 1 | 2 | 3): boolean => {
    const e: Record<string, string> = {}
    if (s === 1) {
      if (!form.name.trim()) e.name = 'Jihoz nomini kiriting'
      if (!form.category_id) e.category_id = 'Kategoriyani tanlang'
      if (!form.type.trim()) e.type = 'Jihoz turini kiriting'
      if (selectedCategory?.serial_required && !form.serial_no.trim()) {
        e.serial_no = 'Texnika jihozlari uchun seriya raqami majburiy'
      }
      if (!form.inventory_no.trim()) e.inventory_no = 'Inventar raqamini kiriting'
      if (!form.condition) e.condition = 'Texnik holatni tanlang'
    } else if (s === 2) {
      if (form.cost_uzs && (Number.isNaN(Number(form.cost_uzs)) || Number(form.cost_uzs) < 0)) {
        e.cost_uzs = 'Xarid qiymati manfiy bo‘lishi mumkin emas'
      }
      if (form.residual_uzs && (Number.isNaN(Number(form.residual_uzs)) || Number(form.residual_uzs) < 0)) {
        e.residual_uzs = 'Qoldiq qiymati manfiy bo‘lishi mumkin emas'
      }
      if (form.useful_months && (Number.isNaN(Number(form.useful_months)) || Number(form.useful_months) < 0)) {
        e.useful_months = 'Oy soni manfiy bo‘lmasin'
      }
      if (form.warranty_months && (Number.isNaN(Number(form.warranty_months)) || Number(form.warranty_months) < 0)) {
        e.warranty_months = 'Oy soni manfiy bo‘lmasin'
      }
    } else if (s === 3) {
      if (!form.location_id) e.location_id = 'Bino, bo‘lim va xonani tanlang'
      if (!form.responsible_id) e.responsible_id = 'Moddiy javobgar xodimni tanlang'
      if (!form.assigned_on) e.assigned_on = 'Biriktirish sanasini kiriting'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const handleSubmit = async () => {
    if (!validateStep(1)) {
      setStep(1)
      return
    }
    if (!validateStep(2)) {
      setStep(2)
      return
    }
    if (!validateStep(3) || submitting) return

    setSubmitting(true)
    setServerError(null)
    try {
      const payload = {
        name: form.name.trim(),
        category_id: Number(form.category_id),
        type: form.type.trim(),
        manufacturer: form.manufacturer.trim() || null,
        model: form.model.trim() || null,
        serial_no: form.serial_no.trim() || null,
        inventory_no: form.inventory_no.trim(),
        condition: form.condition,
        purchase_date: form.purchase_date || null,
        cost_uzs: form.cost_uzs !== '' ? Math.round(Number(form.cost_uzs)) : null,
        residual_uzs: form.residual_uzs !== '' ? Math.round(Number(form.residual_uzs)) : null,
        funding: form.funding || null,
        contract_no: form.contract_no.trim() || null,
        purchase_id: form.purchase_id ? Number(form.purchase_id) : null,
        useful_months: form.useful_months !== '' ? Math.round(Number(form.useful_months)) : null,
        warranty_months: form.warranty_months !== '' ? Math.round(Number(form.warranty_months)) : null,
        location_id: Number(form.location_id),
        responsible_id: Number(form.responsible_id),
        user_employee_id: form.user_employee_id ? Number(form.user_employee_id) : null,
        assigned_on: form.assigned_on,
        note: form.note.trim() || null,
      }
      const created = await api.createAsset(payload)
      if (imageFile) {
        try {
          const imgRes = await api.uploadAssetImage(created.id, imageFile)
          created.image_url = imgRes.image_url
        } catch {
          // Image upload failure should not discard created asset
        }
      }
      invalidateAll()
      setCreatedAsset(created)
      onCreated?.(created)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.field) {
          setErrors((prev) => ({ ...prev, [err.field!]: err.message }))
          if (['name', 'category_id', 'type', 'serial_no', 'inventory_no', 'condition'].includes(err.field)) {
            setStep(1)
          } else if (['cost_uzs', 'residual_uzs', 'purchase_date', 'funding'].includes(err.field)) {
            setStep(2)
          } else {
            setStep(3)
          }
        }
        setServerError(err.message)
      } else {
        setServerError('Saqlashda kutilmagan xatolik yuz berdi. Kiritilgan ma’lumotlar saqlanib qoldi.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={resetAndClose}
      title={createdAsset ? 'Jihoz ro‘yxatga olindi va QR tayyor' : 'Yangi jihoz qo‘shish'}
      description={
        createdAsset
          ? `${createdAsset.inventory_no} — ${createdAsset.name}`
          : 'Har bir fizik birlik uchun bitta karta va o‘zgarmas QR identifikator yaratiladi.'
      }
      size="lg"
    >
      {createdAsset ? (
        <div className="space-y-4">
          {createdAsset.warnings && createdAsset.warnings.length > 0 && (
            <Alert variant="warning" title="Ogohlantirish">
              {createdAsset.warnings.map((w, idx) => (
                <div key={idx}>{w}</div>
              ))}
            </Alert>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px] bg-[#F5F7FA] p-4 rounded-[8px] border border-[#E4E7EC]">
            <div>
              <div className="text-[#475467]">Inventar raqami</div>
              <div className="font-semibold text-[#182230]">{createdAsset.inventory_no}</div>
            </div>
            <div>
              <div className="text-[#475467]">Biriktirilgan xona</div>
              <div className="font-medium text-[#182230]">{createdAsset.location_label}</div>
            </div>
            <div>
              <div className="text-[#475467]">Moddiy javobgar</div>
              <div className="font-medium text-[#182230]">{createdAsset.responsible_name}</div>
            </div>
            <div>
              <div className="text-[#475467]">Texnik holat</div>
              <div className="font-medium text-[#182230]">{createdAsset.condition_label}</div>
            </div>
          </div>
          <QrPreview
            assetId={createdAsset.id}
            inventoryNo={createdAsset.inventory_no}
            name={createdAsset.name}
            qrPayload={createdAsset.qr_payload}
            shortId={createdAsset.short_id}
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E7EC]">
            <Button onClick={resetAndClose}>Tayyor</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Stepper */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {([
                [1, '1. Jihoz'],
                [2, '2. Moliya'],
                [3, '3. Joylashuv'],
              ] as const).map(([num, label]) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setStep(num)}
                  className={`min-h-[40px] px-3 rounded-[8px] text-[13px] font-medium border flex items-center gap-1.5 ${
                    step === num
                      ? 'bg-[#EFF6FF] border-[#175CD3] text-[#175CD3]'
                      : step > num
                        ? 'bg-[#ECFDF3] border-[#ABEFC6] text-[#067647]'
                        : 'bg-white border-[#E4E7EC] text-[#475467]'
                  }`}
                >
                  {step > num && <Check className="h-3.5 w-3.5" />}
                  {label}
                </button>
              ))}
            </div>
            <Button variant="secondary" size="sm" onClick={fillDemoSample}>
              <Sparkles className="h-4 w-4" />
              Namuna bilan to‘ldirish
            </Button>
          </div>

          {serverError && (
            <Alert variant="danger" title="Saqlashda xatolik">
              {serverError}
            </Alert>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Label htmlFor="aw-name" required>Jihoz nomi</Label>
                <Input
                  id="aw-name"
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="Masalan: Noutbuk HP ProBook 450 G10"
                />
                {errors.name && <p className="text-[12px] text-[#B42318] mt-1">{errors.name}</p>}
              </div>

              <div>
                <Label htmlFor="aw-cat" required>Kategoriya</Label>
                <Select
                  id="aw-cat"
                  value={form.category_id}
                  onChange={(e) => updateField('category_id', e.target.value)}
                >
                  <option value="">Tanlang...</option>
                  {lookups?.categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
                {errors.category_id && <p className="text-[12px] text-[#B42318] mt-1">{errors.category_id}</p>}
              </div>

              <div>
                <Label htmlFor="aw-type" required>Turi</Label>
                <Input
                  id="aw-type"
                  value={form.type}
                  onChange={(e) => updateField('type', e.target.value)}
                  placeholder="Masalan: Noutbuk, Lazer printer"
                />
                {errors.type && <p className="text-[12px] text-[#B42318] mt-1">{errors.type}</p>}
              </div>

              <div>
                <Label htmlFor="aw-mfg">Ishlab chiqaruvchi</Label>
                <Input
                  id="aw-mfg"
                  value={form.manufacturer}
                  onChange={(e) => updateField('manufacturer', e.target.value)}
                  placeholder="Masalan: Lenovo, HP, Dell"
                />
              </div>

              <div>
                <Label htmlFor="aw-model">Model</Label>
                <Input
                  id="aw-model"
                  value={form.model}
                  onChange={(e) => updateField('model', e.target.value)}
                  placeholder="Masalan: ThinkPad E14"
                />
              </div>

              <div>
                <Label htmlFor="aw-serial" required={Boolean(selectedCategory?.serial_required)}>
                  Seriya raqami
                </Label>
                <Input
                  id="aw-serial"
                  value={form.serial_no}
                  onChange={(e) => updateField('serial_no', e.target.value)}
                  placeholder="Masalan: SN-2026-001"
                />
                {errors.serial_no && <p className="text-[12px] text-[#B42318] mt-1">{errors.serial_no}</p>}
              </div>

              <div>
                <Label htmlFor="aw-inv" required>Inventar raqami</Label>
                <Input
                  id="aw-inv"
                  value={form.inventory_no}
                  onChange={(e) => updateField('inventory_no', e.target.value)}
                  placeholder="INV-101"
                />
                {errors.inventory_no && <p className="text-[12px] text-[#B42318] mt-1">{errors.inventory_no}</p>}
              </div>

              <div>
                <Label htmlFor="aw-cond" required>Texnik holat</Label>
                <Select
                  id="aw-cond"
                  value={form.condition}
                  onChange={(e) => updateField('condition', e.target.value)}
                >
                  {lookups?.conditions.map((c) => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                </Select>
                {errors.condition && <p className="text-[12px] text-[#B42318] mt-1">{errors.condition}</p>}
              </div>

              <div>
                <Label htmlFor="aw-img">Rasm (ixtiyoriy, PNG/JPG/WEBP)</Label>
                <Input
                  id="aw-img"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="pt-2"
                  onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="aw-pdate">Xarid sanasi</Label>
                <Input
                  id="aw-pdate"
                  type="date"
                  value={form.purchase_date}
                  onChange={(e) => updateField('purchase_date', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="aw-funding">Moliyalashtirish manbasi</Label>
                <Select
                  id="aw-funding"
                  value={form.funding}
                  onChange={(e) => updateField('funding', e.target.value)}
                >
                  <option value="">Ko‘rsatilmagan</option>
                  {lookups?.fundings.map((f) => (
                    <option key={f.code} value={f.code}>{f.label}</option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="aw-cost">Xarid qiymati (so‘m)</Label>
                <Input
                  id="aw-cost"
                  type="number"
                  min={0}
                  value={form.cost_uzs}
                  onChange={(e) => updateField('cost_uzs', e.target.value)}
                  placeholder="Noma’lum bo‘lsa bo‘sh qoldiring"
                />
                {errors.cost_uzs && <p className="text-[12px] text-[#B42318] mt-1">{errors.cost_uzs}</p>}
              </div>

              <div>
                <Label htmlFor="aw-res">Qoldiq qiymati (so‘m)</Label>
                <Input
                  id="aw-res"
                  type="number"
                  min={0}
                  value={form.residual_uzs}
                  onChange={(e) => updateField('residual_uzs', e.target.value)}
                  placeholder="Noma’lum bo‘lsa bo‘sh qoldiring"
                />
                {errors.residual_uzs && <p className="text-[12px] text-[#B42318] mt-1">{errors.residual_uzs}</p>}
              </div>

              <div>
                <Label htmlFor="aw-contract">Shartnoma raqami</Label>
                <Input
                  id="aw-contract"
                  value={form.contract_no}
                  onChange={(e) => updateField('contract_no', e.target.value)}
                  placeholder="Masalan: SH-2026-014"
                />
              </div>

              <div>
                <Label htmlFor="aw-lot">Ochiq xarid loti (shartli bog‘lanish)</Label>
                <Select
                  id="aw-lot"
                  value={form.purchase_id}
                  onChange={(e) => updateField('purchase_id', e.target.value)}
                >
                  <option value="">Bog‘lanmagan</option>
                  {lookups?.purchases.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.lot_no} — {p.subject}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="aw-useful">Foydalanish muddati (oy)</Label>
                <Input
                  id="aw-useful"
                  type="number"
                  min={0}
                  value={form.useful_months}
                  onChange={(e) => updateField('useful_months', e.target.value)}
                />
                {errors.useful_months && <p className="text-[12px] text-[#B42318] mt-1">{errors.useful_months}</p>}
              </div>

              <div>
                <Label htmlFor="aw-warranty">Kafolat muddati (oy)</Label>
                <Input
                  id="aw-warranty"
                  type="number"
                  min={0}
                  value={form.warranty_months}
                  onChange={(e) => updateField('warranty_months', e.target.value)}
                />
                {errors.warranty_months && <p className="text-[12px] text-[#B42318] mt-1">{errors.warranty_months}</p>}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label required>Tashkilot</Label>
                <Input value={lookups?.organization || 'Demo universitet'} disabled />
              </div>

              <div>
                <Label htmlFor="aw-loc" required>Bino / Bo‘lim / Xona</Label>
                <Select
                  id="aw-loc"
                  value={form.location_id}
                  onChange={(e) => updateField('location_id', e.target.value)}
                >
                  <option value="">Tanlang...</option>
                  {lookups?.locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.label}</option>
                  ))}
                </Select>
                {errors.location_id && <p className="text-[12px] text-[#B42318] mt-1">{errors.location_id}</p>}
              </div>

              {selectedLocation && (
                <div className="md:col-span-2 text-[12px] text-[#475467] bg-[#F5F7FA] px-3 py-2 rounded-[8px] border border-[#E4E7EC]">
                  Bino: <b>{selectedLocation.building}</b> · Qavat: <b>{selectedLocation.floor || '—'}</b> · Bo‘lim:{' '}
                  <b>{selectedLocation.department}</b> · Xona: <b>{selectedLocation.room}</b>
                </div>
              )}

              <div>
                <Label htmlFor="aw-resp" required>Moddiy javobgar</Label>
                <Select
                  id="aw-resp"
                  value={form.responsible_id}
                  onChange={(e) => updateField('responsible_id', e.target.value)}
                >
                  <option value="">Tanlang...</option>
                  {lookups?.employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.full_name} ({e.position})
                    </option>
                  ))}
                </Select>
                {errors.responsible_id && <p className="text-[12px] text-[#B42318] mt-1">{errors.responsible_id}</p>}
              </div>

              <div>
                <Label htmlFor="aw-user">Bevosita foydalanuvchi</Label>
                <Select
                  id="aw-user"
                  value={form.user_employee_id}
                  onChange={(e) => updateField('user_employee_id', e.target.value)}
                >
                  <option value="">Tanlanmagan</option>
                  {lookups?.employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.full_name} ({e.department})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="aw-assigned" required>Biriktirish sanasi</Label>
                <Input
                  id="aw-assigned"
                  type="date"
                  value={form.assigned_on}
                  onChange={(e) => updateField('assigned_on', e.target.value)}
                />
                {errors.assigned_on && <p className="text-[12px] text-[#B42318] mt-1">{errors.assigned_on}</p>}
              </div>

              <div className="md:col-span-2">
                <Label htmlFor="aw-note">Izoh</Label>
                <Textarea
                  id="aw-note"
                  value={form.note}
                  onChange={(e) => updateField('note', e.target.value)}
                  placeholder="Qo‘shimcha eslatma yoki hujjat haqida qayd"
                />
              </div>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-between gap-2 pt-4 border-t border-[#E4E7EC]">
            <div>
              {step > 1 && (
                <Button variant="outline" onClick={() => setStep((step - 1) as 1 | 2 | 3)}>
                  <ChevronLeft className="h-4 w-4" />
                  Orqaga
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={resetAndClose} disabled={submitting}>
                Bekor qilish
              </Button>
              {step < 3 ? (
                <Button
                  onClick={() => {
                    if (validateStep(step)) setStep((step + 1) as 1 | 2 | 3)
                  }}
                >
                  Keyingi bosqich
                  <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button onClick={handleSubmit} disabled={submitting}>
                  {submitting ? 'Saqlanmoqda...' : 'Saqlash va QR yaratish'}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </Dialog>
  )
}
