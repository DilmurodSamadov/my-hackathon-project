import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { Download, RotateCcw, Search, Upload } from 'lucide-react'
import { api, ApiError } from '@/services/api'
import { useInvalidateAllData } from '@/hooks/useAppQueries'
import type { AssetItem, ImportResult } from '@/types'
import { formatUzs, statusBadgeVariant } from '@/lib/utils'
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Label,
  Select,
  Skeleton,
} from '@/components/ui/primitives'
import { AssetDrawer } from '@/components/AssetDrawer'

const colHelper = createColumnHelper<AssetItem>()

export function Assets() {
  const [searchParams, setSearchParams] = useSearchParams()
  const invalidateAll = useInvalidateAllData()

  const [q, setQ] = useState(searchParams.get('q') || '')
  const [category, setCategory] = useState(searchParams.get('category') || '')
  const [building, setBuilding] = useState(searchParams.get('building') || '')
  const [department, setDepartment] = useState(searchParams.get('department') || '')
  const [locationId, setLocationId] = useState(searchParams.get('location_id') || '')
  const [responsibleId, setResponsibleId] = useState(searchParams.get('responsible_id') || '')
  const [condition, setCondition] = useState(searchParams.get('condition') || '')
  const [funding, setFunding] = useState(searchParams.get('funding') || '')
  const [purchaseYear, setPurchaseYear] = useState(searchParams.get('purchase_year') || '')
  const [minValue, setMinValue] = useState(searchParams.get('min_value') || '')
  const [maxValue, setMaxValue] = useState(searchParams.get('max_value') || '')
  const [purchaseLot, setPurchaseLot] = useState(searchParams.get('purchase_lot') || '')
  const [sessionStatus, setSessionStatus] = useState(searchParams.get('session_status') || '')
  const [sortBy, setSortBy] = useState('inventory_no')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const pageSize = 20

  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [importBusy, setImportBusy] = useState(false)

  // Sync URL query params into state when navigating from dashboard/analytics
  useEffect(() => {
    setQ(searchParams.get('q') || '')
    setCategory(searchParams.get('category') || '')
    setBuilding(searchParams.get('building') || '')
    setDepartment(searchParams.get('department') || '')
    setLocationId(searchParams.get('location_id') || '')
    setResponsibleId(searchParams.get('responsible_id') || '')
    setCondition(searchParams.get('condition') || '')
    setFunding(searchParams.get('funding') || '')
    setPurchaseYear(searchParams.get('purchase_year') || '')
    setPurchaseLot(searchParams.get('purchase_lot') || '')
    setSessionStatus(searchParams.get('session_status') || '')
    setPage(1)
  }, [searchParams])

  const { data: lookups } = useQuery({
    queryKey: ['lookups'],
    queryFn: api.getLookups,
  })

  const queryParams = useMemo(
    () => ({
      q,
      category,
      building,
      department,
      location_id: locationId,
      responsible_id: responsibleId,
      condition,
      funding,
      purchase_year: purchaseYear,
      min_value: minValue,
      max_value: maxValue,
      purchase_lot: purchaseLot,
      session_status: sessionStatus,
      sort_by: sortBy,
      sort_dir: sortDir,
      page,
      page_size: pageSize,
    }),
    [
      q,
      category,
      building,
      department,
      locationId,
      responsibleId,
      condition,
      funding,
      purchaseYear,
      minValue,
      maxValue,
      purchaseLot,
      sessionStatus,
      sortBy,
      sortDir,
      page,
    ]
  )

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['assets', queryParams],
    queryFn: () => api.listAssets(queryParams),
  })

  const clearFilters = () => {
    setQ('')
    setCategory('')
    setBuilding('')
    setDepartment('')
    setLocationId('')
    setResponsibleId('')
    setCondition('')
    setFunding('')
    setPurchaseYear('')
    setMinValue('')
    setMaxValue('')
    setPurchaseLot('')
    setSessionStatus('')
    setPage(1)
    setSearchParams({})
  }

  const columns = useMemo(
    () => [
      colHelper.accessor('inventory_no', {
        header: 'Inventar raqami',
        cell: (info) => (
          <span className="font-semibold text-[#102A43] whitespace-nowrap">{info.getValue()}</span>
        ),
      }),
      colHelper.accessor('name', {
        header: 'Jihoz nomi',
        cell: (info) => (
          <div className="max-w-[230px]">
            <div className="font-medium text-[#182230] truncate">{info.getValue()}</div>
            <div className="text-[12px] text-[#667085] truncate">
              {info.row.original.category_name} · {info.row.original.serial_no || 'Seriyasiz'}
            </div>
          </div>
        ),
      }),
      colHelper.accessor('department', {
        header: 'Bo‘lim',
        cell: (info) => <span className="text-[#475467]">{info.getValue() || '—'}</span>,
      }),
      colHelper.accessor('room', {
        header: 'Xona',
        cell: (info) => (
          <div className="text-[#475467]">
            <div>{info.getValue() || '—'}</div>
            <div className="text-[11px] text-[#667085]">{info.row.original.building}</div>
          </div>
        ),
      }),
      colHelper.accessor('responsible_name', {
        header: 'Mas’ul',
        cell: (info) => <span className="text-[#182230]">{info.getValue() || '—'}</span>,
      }),
      colHelper.accessor('condition_label', {
        header: 'Holat',
        cell: (info) => (
          <div className="flex flex-col gap-1 items-start">
            <Badge variant={statusBadgeVariant(info.row.original.condition)}>
              {info.getValue()}
            </Badge>
            {info.row.original.session_status && (
              <span className="text-[11px] text-[#475467]">
                Sessiya: {info.row.original.session_status_label}
              </span>
            )}
          </div>
        ),
      }),
      colHelper.accessor('residual_uzs', {
        header: () => <span className="block text-right">Qoldiq qiymati</span>,
        cell: (info) => (
          <span className="block text-right font-medium tabular-nums text-[#182230] whitespace-nowrap">
            {formatUzs(info.getValue())}
          </span>
        ),
      }),
    ],
    []
  )

  const table = useReactTable({
    data: data?.items || [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const totalPages = Math.max(Math.ceil((data?.total || 0) / pageSize), 1)

  const handlePreviewImport = async () => {
    if (!importFile || importBusy) return
    setImportBusy(true)
    setImportError(null)
    try {
      const res = await api.importAssets(importFile, true)
      setImportResult(res)
    } catch (err) {
      setImportError(err instanceof ApiError ? err.message : 'Faylni tekshirib bo‘lmadi')
    } finally {
      setImportBusy(false)
    }
  }

  const handleConfirmImport = async () => {
    if (!importFile || importBusy) return
    setImportBusy(true)
    setImportError(null)
    try {
      const res = await api.importAssets(importFile, false)
      setImportResult(res)
      invalidateAll()
    } catch (err) {
      setImportError(err instanceof ApiError ? err.message : 'Import xatoligi')
    } finally {
      setImportBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold text-[#182230] leading-tight">Jihozlar</h1>
          <p className="text-[13px] text-[#475467] mt-0.5">
            Jami topildi: <b className="text-[#182230] tabular-nums">{data?.total ?? 0} ta</b>. Satrni bosib pasport va QR yorlig‘ini oching.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setImportOpen(true)
              setImportFile(null)
              setImportResult(null)
              setImportError(null)
            }}
          >
            <Upload className="h-4 w-4" />
            Excel / CSV import
          </Button>
          <a
            href={api.assetsExportUrl(queryParams)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[8px] border border-[#D0D5DD] bg-white px-4 text-[14px] font-medium text-[#182230] hover:bg-[#F9FAFB]"
          >
            <Download className="h-4 w-4" />
            Excel eksport
          </a>
        </div>
      </div>

      {/* Filters panel */}
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-[#667085] absolute left-3 top-3 pointer-events-none" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(1)
              }}
              placeholder="Nom, seriya yoki inventar raqami"
              className="pl-9"
              aria-label="Jihoz qidirish"
            />
          </div>

          <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }}>
            <option value="">Barcha kategoriyalar</option>
            {lookups?.categories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </Select>

          <Select value={building} onChange={(e) => { setBuilding(e.target.value); setPage(1) }}>
            <option value="">Barcha binolar</option>
            {lookups?.buildings.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </Select>

          <Select value={department} onChange={(e) => { setDepartment(e.target.value); setPage(1) }}>
            <option value="">Barcha bo‘limlar</option>
            {lookups?.departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </Select>

          <Select value={locationId} onChange={(e) => { setLocationId(e.target.value); setPage(1) }}>
            <option value="">Barcha xonalar</option>
            {lookups?.locations.map((l) => (
              <option key={l.id} value={l.id}>{l.room} ({l.building})</option>
            ))}
          </Select>

          <Select value={responsibleId} onChange={(e) => { setResponsibleId(e.target.value); setPage(1) }}>
            <option value="">Barcha mas’ullar</option>
            {lookups?.employees.map((e) => (
              <option key={e.id} value={e.id}>{e.full_name}</option>
            ))}
          </Select>

          <Select value={condition} onChange={(e) => { setCondition(e.target.value); setPage(1) }}>
            <option value="">Barcha texnik holatlar</option>
            {lookups?.conditions.map((c) => (
              <option key={c.code} value={c.code}>{c.label}</option>
            ))}
          </Select>

          <Select value={sessionStatus} onChange={(e) => { setSessionStatus(e.target.value); setPage(1) }}>
            <option value="">Sessiya natijasi (barchasi)</option>
            <option value="VERIFIED">Joyida tasdiqlangan</option>
            <option value="UNVERIFIED">Tekshirilmagan</option>
            <option value="MISPLACED">Boshqa xonada ko‘rilgan</option>
            <option value="UNDER_REVIEW">Qo‘shimcha tekshiruvda</option>
            <option value="MISSING">Tasdiqlangan kamomad</option>
          </Select>

          <Select value={funding} onChange={(e) => { setFunding(e.target.value); setPage(1) }}>
            <option value="">Barcha manbalar</option>
            {lookups?.fundings.map((f) => (
              <option key={f.code} value={f.code}>{f.label}</option>
            ))}
          </Select>

          <Select value={purchaseYear} onChange={(e) => { setPurchaseYear(e.target.value); setPage(1) }}>
            <option value="">Barcha xarid yillari</option>
            {lookups?.years.map((y) => (
              <option key={y} value={y}>{y}-yil</option>
            ))}
          </Select>

          <Input
            type="number"
            min={0}
            value={minValue}
            onChange={(e) => { setMinValue(e.target.value); setPage(1) }}
            placeholder="Min qoldiq (so‘m)"
          />

          <Input
            type="number"
            min={0}
            value={maxValue}
            onChange={(e) => { setMaxValue(e.target.value); setPage(1) }}
            placeholder="Max qoldiq (so‘m)"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            {purchaseLot && (
              <Badge variant="info">Lot filtri: {purchaseLot}</Badge>
            )}
            <Select
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [sb, sd] = e.target.value.split(':')
                setSortBy(sb)
                setSortDir(sd as 'asc' | 'desc')
              }}
              className="w-auto min-w-[200px]"
            >
              <option value="inventory_no:asc">Saralash: Inventar (A–Z)</option>
              <option value="inventory_no:desc">Saralash: Inventar (Z–A)</option>
              <option value="residual_uzs:desc">Qiymat: Katta → Kichik</option>
              <option value="residual_uzs:asc">Qiymat: Kichik → Katta</option>
              <option value="created_at:desc">Eng yangi qo‘shilganlar</option>
            </Select>
          </div>
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <RotateCcw className="h-4 w-4" />
            Filtrni tozalash
          </Button>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-5 space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState message={(error as Error)?.message || 'Xatolik'} onRetry={refetch} />
        ) : !data?.items.length ? (
          <EmptyState
            title="Filtr bo‘yicha jihoz topilmadi"
            description="Qidiruv so‘zini yoki filtrlarni o‘zgartirib ko‘ring."
            action={
              <Button variant="outline" onClick={clearFilters}>
                Filtrni tozalash
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead className="bg-[#F5F7FA] border-b border-[#E4E7EC] sticky top-0 z-10">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((header) => (
                        <th
                          key={header.id}
                          className="text-left px-4 py-3 text-[12px] font-semibold text-[#475467] whitespace-nowrap"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedAssetId(row.original.id)}
                      className="hover:bg-[#EFF6FF]/60 cursor-pointer transition-colors"
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-4 py-3 align-middle">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#475467]">
              <span>
                Sahifa <b className="text-[#182230]">{page}</b> / {totalPages} · Jami {data.total} ta
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                >
                  Oldingi
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                >
                  Keyingi
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <AssetDrawer assetId={selectedAssetId} onClose={() => setSelectedAssetId(null)} />

      {/* Excel / CSV Import Dialog */}
      <Dialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Excel / CSV dan jihoz import qilish"
        description="Avval fayl tekshiriladi va muammoli satrlar raqami bilan ko‘rsatiladi. Tasdiqsiz bazaga yozilmaydi."
        size="lg"
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="imp-file">Fayl (.xlsx yoki .csv)</Label>
            <Input
              id="imp-file"
              type="file"
              accept=".xlsx,.csv"
              className="pt-2"
              onChange={(e) => {
                setImportFile(e.target.files?.[0] || null)
                setImportResult(null)
                setImportError(null)
              }}
            />
            <p className="text-[12px] text-[#475467] mt-1">
              Kutiladigan ustunlar: <code>inventory_no, name, category, room, responsible, condition, cost_uzs</code>
            </p>
          </div>

          {importError && <Alert variant="danger">{importError}</Alert>}

          <div className="flex gap-2">
            <Button onClick={handlePreviewImport} disabled={!importFile || importBusy}>
              {importBusy ? 'Tekshirilmoqda...' : 'Avval tekshirish (preview)'}
            </Button>
            {importResult &&
              importResult.preview &&
              importResult.valid_count > 0 &&
              importResult.error_count === 0 && (
                <Button variant="secondary" onClick={handleConfirmImport} disabled={importBusy}>
                  Tasdiqlab import qilish ({importResult.valid_count} ta)
                </Button>
              )}
          </div>

          {importResult && (
            <div className="space-y-3 pt-2 border-t border-[#E4E7EC]">
              <div className="flex flex-wrap gap-2">
                <Badge variant="neutral">Jami satr: {importResult.total_rows}</Badge>
                <Badge variant="success">To‘g‘ri: {importResult.valid_count}</Badge>
                <Badge variant={importResult.error_count > 0 ? 'danger' : 'success'}>
                  Xatolar: {importResult.error_count}
                </Badge>
                {importResult.imported_count > 0 && (
                  <Badge variant="info">Import qilindi: {importResult.imported_count}</Badge>
                )}
              </div>

              {importResult.imported_count > 0 && (
                <Alert variant="success">
                  {importResult.imported_count} ta jihoz muvaffaqiyatli bazaga qo‘shildi.
                </Alert>
              )}

              {importResult.errors.length > 0 && (
                <div className="max-h-56 overflow-y-auto border border-[#FECDCA] rounded-[8px]">
                  <table className="w-full text-[12px]">
                    <thead className="bg-[#FEF3F2]">
                      <tr>
                        <th className="text-left px-3 py-2 text-[#B42318]">Satr</th>
                        <th className="text-left px-3 py-2 text-[#B42318]">Maydon</th>
                        <th className="text-left px-3 py-2 text-[#B42318]">Xatolik</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#FECDCA]">
                      {importResult.errors.map((err, i) => (
                        <tr key={i}>
                          <td className="px-3 py-1.5 font-semibold">{err.row}</td>
                          <td className="px-3 py-1.5">{err.field}</td>
                          <td className="px-3 py-1.5">{err.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </Dialog>
    </div>
  )
}
