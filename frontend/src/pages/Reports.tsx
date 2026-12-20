import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react'
import { api } from '@/services/api'
import { formatUzs } from '@/lib/utils'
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
  Label,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives'

export function Reports() {
  const { data: sessionsData } = useQuery({
    queryKey: ['sessions'],
    queryFn: api.listSessions,
  })
  const { data: reportTypesData } = useQuery({
    queryKey: ['report-types'],
    queryFn: api.getReportTypes,
  })
  const { data: lookups } = useQuery({
    queryKey: ['lookups'],
    queryFn: api.getLookups,
  })

  const sessions = sessionsData?.items || []
  const activeSession = sessions.find((s) => s.state !== 'CLOSED')
  const [sessionId, setSessionId] = useState<number | null>(null)
  const effectiveSessionId = sessionId ?? activeSession?.id ?? sessions[0]?.id ?? null

  const [reportType, setReportType] = useState('unverified')
  const [department, setDepartment] = useState('')
  const [responsibleId, setResponsibleId] = useState('')
  const [noteText, setNoteText] = useState('')

  const params = {
    session_id: effectiveSessionId,
    type: reportType,
    department: department || undefined,
    responsible_id: responsibleId || undefined,
  }

  const { data: report, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['report', effectiveSessionId, reportType, department, responsibleId],
    queryFn: () => api.getReportPreview(params),
    enabled: Boolean(effectiveSessionId),
  })

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold text-[#182230] leading-tight">Hisobotlar</h1>
          <p className="text-[13px] text-[#475467] mt-0.5">
            Filtrlangan natija bilan eksport qilingan fayl satrlari aynan mos keladi.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={api.reportDownloadUrl('xlsx', params)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[8px] bg-[#175CD3] px-4 text-[14px] font-medium text-white hover:bg-[#1550B8]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            XLSX yuklash
          </a>
          <a
            href={api.reportDownloadUrl('pdf', params)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[8px] border border-[#D0D5DD] bg-white px-4 text-[14px] font-medium text-[#182230] hover:bg-[#F9FAFB]"
          >
            <FileText className="h-4 w-4" />
            PDF
          </a>
          <a
            href={api.reportDownloadUrl('csv', params)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[8px] border border-[#D0D5DD] bg-white px-4 text-[14px] font-medium text-[#182230] hover:bg-[#F9FAFB]"
          >
            <Download className="h-4 w-4" />
            CSV
          </a>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Chop etish
          </Button>
        </div>
      </div>

      {/* Controls */}
      <Card className="no-print p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <Label htmlFor="rep-sess">Sessiya</Label>
            <Select
              id="rep-sess"
              value={effectiveSessionId ? String(effectiveSessionId) : ''}
              onChange={(e) => setSessionId(Number(e.target.value))}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.state_label})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="rep-type">Hisobot turi</Label>
            <Select
              id="rep-type"
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
            >
              {reportTypesData?.items.map((t) => (
                <option key={t.code} value={t.code}>{t.label}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="rep-dept">Bo‘lim filtri</Label>
            <Select
              id="rep-dept"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            >
              <option value="">Barcha bo‘limlar</option>
              {lookups?.departments.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="rep-resp">Mas’ul filtri</Label>
            <Select
              id="rep-resp"
              value={responsibleId}
              onChange={(e) => setResponsibleId(e.target.value)}
            >
              <option value="">Barcha mas’ullar</option>
              {lookups?.employees.map((e) => (
                <option key={e.id} value={e.id}>{e.full_name}</option>
              ))}
            </Select>
          </div>
        </div>
        <div className="mt-3">
          <Label htmlFor="rep-note">Izoh (oldindan ko‘rish va chop etish uchun)</Label>
          <Textarea
            id="rep-note"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Masalan: Ushbu hisobot vakolatli xodim tomonidan tekshiriladi..."
            className="min-h-[60px]"
          />
        </div>
      </Card>

      {/* Preview sheet */}
      <Card>
        {isLoading ? (
          <div className="p-6 space-y-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-44 w-full" />
          </div>
        ) : isError || !report ? (
          <ErrorState message={(error as Error)?.message || 'Hisobot yuklanmadi'} onRetry={refetch} />
        ) : (
          <>
            <CardHeader className="flex-wrap border-b border-[#E4E7EC]">
              <div>
                <CardTitle className="text-[18px]">
                  {report.organization} — {report.title}
                </CardTitle>
                <p className="text-[12px] text-[#475467] mt-1">
                  Sessiya: <b>{report.session_name}</b> · Sana: {report.generated_at} · Filtrlar: {report.filters}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {report.is_preliminary && <Badge variant="warning">Dastlabki natija</Badge>}
                <Badge variant="neutral">Satrlar: {report.row_count}</Badge>
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {noteText.trim() && (
                <Alert variant="info" title="Izoh">
                  {noteText.trim()}
                </Alert>
              )}

              {report.rows.length === 0 ? (
                <EmptyState title="Bu hisobot va filtr bo‘yicha ma’lumot topilmadi" />
              ) : (
                <div className="overflow-x-auto border border-[#E4E7EC] rounded-[8px]">
                  <table className="w-full text-[13px]">
                    <thead className="bg-[#102A43] text-white">
                      <tr>
                        {report.headers.map((h) => (
                          <th
                            key={h}
                            className={`px-3 py-2.5 font-semibold whitespace-nowrap ${
                              h.toLowerCase().includes('so‘m') ? 'text-right' : 'text-left'
                            }`}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E7EC]">
                      {report.rows.map((row, ri) => (
                        <tr key={ri} className={ri % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                          {row.map((val, ci) => {
                            const isMoney = report.headers[ci]?.toLowerCase().includes('so‘m')
                            return (
                              <td
                                key={ci}
                                className={`px-3 py-2 align-top ${
                                  isMoney ? 'text-right tabular-nums whitespace-nowrap' : 'text-left'
                                }`}
                              >
                                {isMoney && typeof val === 'number'
                                  ? formatUzs(val)
                                  : val !== null && val !== undefined
                                    ? String(val)
                                    : '—'}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] pt-2 border-t border-[#E4E7EC]">
                <span className="text-[#475467]">
                  Jami satrlar: <b className="text-[#182230]">{report.row_count} ta</b>
                  {report.unknown_residual_count > 0 && (
                    <> · Qiymati noma’lum: <b>{report.unknown_residual_count} ta</b></>
                  )}
                </span>
                <span className="font-semibold text-[#182230] tabular-nums">
                  Jami qoldiq qiymati: {formatUzs(report.total_residual_uzs)}
                </span>
              </div>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  )
}
