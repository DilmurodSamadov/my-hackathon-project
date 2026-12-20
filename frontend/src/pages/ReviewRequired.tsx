import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { RotateCcw, Search } from 'lucide-react'
import { api } from '@/services/api'
import type { DiscrepancyItem } from '@/types'
import { statusBadgeVariant } from '@/lib/utils'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
} from '@/components/ui/primitives'
import { AssetDrawer } from '@/components/AssetDrawer'

const colHelper = createColumnHelper<DiscrepancyItem>()

export function ReviewRequired() {
  const { data: sessionsData } = useQuery({
    queryKey: ['sessions'],
    queryFn: api.listSessions,
  })
  const { data: lookups } = useQuery({
    queryKey: ['lookups'],
    queryFn: api.getLookups,
  })

  // Reuse same session selection logic as Dashboard: active session, else latest session
  const sessions = sessionsData?.items || []
  const activeSession = sessions.find((s) => s.state !== 'CLOSED')
  const effectiveSessionId = activeSession?.id ?? sessions[0]?.id ?? null

  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [department, setDepartment] = useState('')
  const [locationId, setLocationId] = useState('')
  const [responsibleId, setResponsibleId] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 20
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null)

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      'discrepancies',
      'review-required',
      effectiveSessionId,
      statusFilter,
      department,
      locationId,
      responsibleId,
      q,
      page,
      pageSize,
    ],
    queryFn: () =>
      api.listDiscrepancies(effectiveSessionId!, {
        status: statusFilter || undefined,
        department: department || undefined,
        location_id: locationId || undefined,
        responsible_id: responsibleId || undefined,
        q: q || undefined,
        page,
        page_size: pageSize,
      }),
    enabled: Boolean(effectiveSessionId),
  })

  const clearFilters = () => {
    setQ('')
    setStatusFilter('')
    setDepartment('')
    setLocationId('')
    setResponsibleId('')
    setPage(1)
  }

  const columns = useMemo(
    () => [
      colHelper.accessor('inventory_no', {
        header: 'Inventar raqami',
        cell: (info) => (
          <span className="font-semibold text-[#102A43] whitespace-nowrap">
            {info.getValue()}
          </span>
        ),
      }),
      colHelper.accessor('name', {
        header: 'Jihoz nomi',
        cell: (info) => (
          <div className="max-w-[260px]">
            <div className="font-medium text-[#182230] truncate">{info.getValue()}</div>
            <div className="text-[12px] text-[#667085] truncate">
              {info.row.original.category_name || '—'} · {info.row.original.serial_no || 'Seriyasiz'}
            </div>
          </div>
        ),
      }),
      colHelper.accessor('expected_location_label', {
        header: 'Xona',
        cell: (info) => (
          <div className="text-[#475467]">
            <div>{info.getValue()}</div>
            {info.row.original.observed_location_label &&
              info.row.original.observed_location_id !== info.row.original.expected_location_id && (
                <div className="text-[11px] text-[#B54708]">
                  Ko‘rilgan joy: {info.row.original.observed_location_label}
                </div>
              )}
          </div>
        ),
      }),
      colHelper.accessor('responsible_name', {
        header: 'Mas’ul xodim',
        cell: (info) => (
          <div>
            <div className="text-[#182230]">{info.getValue() || '—'}</div>
            <div className="text-[11px] text-[#667085]">
              {info.row.original.responsible_position || ''}
            </div>
          </div>
        ),
      }),
      colHelper.accessor('status_label', {
        header: 'Holat',
        cell: (info) => (
          <Badge variant={statusBadgeVariant(info.row.original.status)}>
            {info.getValue()}
          </Badge>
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

  const total = data?.total ?? 0
  const totalPages = Math.max(Math.ceil(total / pageSize), 1)
  const currentSession = sessions.find((s) => s.id === effectiveSessionId)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold text-[#182230] leading-tight">
            Tekshiruv talab qiluvchi jihozlar
          </h1>
          <p className="text-[13px] text-[#475467] mt-0.5">
            {currentSession ? `Sessiya: ${currentSession.name} · ` : ''}
            Jami mos kelgan jihozlar:{' '}
            <b className="text-[#182230] tabular-nums">{total} ta</b>. Satrni bosib jihoz pasportini oching.
          </p>
        </div>
      </div>

      {/* Local search & filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-[#667085] absolute left-3 top-3 pointer-events-none" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(1)
              }}
              placeholder="Inventar, nom yoki mas’ul"
              className="pl-9"
              aria-label="Tekshiruv talab qiluvchi jihozlardan qidirish"
            />
          </div>

          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="">Barcha holatlar</option>
            <option value="UNVERIFIED">Tekshirilmagan</option>
            <option value="MISPLACED">Boshqa xonada ko‘rilgan</option>
            <option value="UNDER_REVIEW">Qo‘shimcha tekshiruvda</option>
            <option value="MISSING">Tasdiqlangan kamomad</option>
          </Select>

          <Select
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value)
              setPage(1)
            }}
          >
            <option value="">Barcha bo‘limlar</option>
            {lookups?.departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>

          <Select
            value={locationId}
            onChange={(e) => {
              setLocationId(e.target.value)
              setPage(1)
            }}
          >
            <option value="">Barcha xonalar</option>
            {lookups?.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.room} ({l.building})
              </option>
            ))}
          </Select>

          <Select
            value={responsibleId}
            onChange={(e) => {
              setResponsibleId(e.target.value)
              setPage(1)
            }}
          >
            <option value="">Barcha mas’ullar</option>
            {lookups?.employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.full_name}
              </option>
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

      {/* Table */}
      <Card className="overflow-hidden">
        {!effectiveSessionId && sessionsData ? (
          <EmptyState title="Faol yoki yakunlangan inventarizatsiya sessiyasi topilmadi" />
        ) : isLoading ? (
          <div className="p-5 space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState message={(error as Error)?.message || 'Xatolik'} onRetry={refetch} />
        ) : !data?.items.length ? (
          <EmptyState
            title="Tekshiruv talab qiluvchi jihoz topilmadi"
            description="Tanlangan filtr bo‘yicha tekshirilmagan, boshqa xonada ko‘rilgan, qo‘shimcha tekshiruvda yoki kamomad holatidagi jihoz yo‘q."
            action={
              (q || statusFilter || department || locationId || responsibleId) ? (
                <Button variant="outline" onClick={clearFilters}>
                  Filtrni tozalash
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead className="bg-[#F5F7FA] border-b border-[#E4E7EC]">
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
                      onClick={() => setSelectedAssetId(row.original.asset_id)}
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
                Sahifa <b className="text-[#182230]">{page}</b> / {totalPages} · Jami {total} ta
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
    </div>
  )
}
