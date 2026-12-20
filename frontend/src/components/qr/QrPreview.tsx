import { Download, FileText, Printer } from 'lucide-react'
import { api } from '@/services/api'
import { Button } from '@/components/ui/primitives'

interface QrPreviewProps {
  assetId: string
  inventoryNo: string
  name: string
  qrPayload: string
  shortId: string
}

export function QrPreview({ assetId, inventoryNo, name, qrPayload, shortId }: QrPreviewProps) {
  const pngUrl = api.assetQrUrl(assetId, 'png', true)
  const labelUrl = api.assetQrUrl(assetId, 'label', false)
  const labelDownloadUrl = api.assetQrUrl(assetId, 'label', true)
  const pdfUrl = api.assetQrUrl(assetId, 'pdf', true)

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=820,height=440')
    if (!win) return
    win.document.write(`<!doctype html>
      <html lang="uz">
        <head>
          <meta charset="utf-8" />
          <title>${inventoryNo} — QR yorliq</title>
          <style>
            body { margin: 24px; font-family: Inter, Arial, sans-serif; display: flex; justify-content: center; }
            img { max-width: 100%; height: auto; border: 1px solid #d0d5dd; }
          </style>
        </head>
        <body>
          <img src="${labelUrl}" alt="${inventoryNo} QR yorliq" onload="window.print()" />
        </body>
      </html>`)
    win.document.close()
  }

  return (
    <div className="space-y-3">
      <div className="rounded-[12px] border border-[#E4E7EC] bg-white p-3">
        <img
          src={labelUrl}
          alt={`${inventoryNo} — ${name} QR yorlig‘i`}
          className="w-full h-auto rounded-[6px] border border-[#E4E7EC]"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#475467]">
          <span className="font-mono">{qrPayload}</span>
          <span>Qisqa ID: {shortId}</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <a
          href={pngUrl}
          download={`${inventoryNo}.png`}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-[8px] border border-[#D0D5DD] bg-white px-3 text-[13px] font-medium text-[#182230] hover:bg-[#F9FAFB]"
        >
          <Download className="h-4 w-4" />
          QR PNG
        </a>
        <a
          href={labelDownloadUrl}
          download={`${inventoryNo}_label.png`}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-[8px] border border-[#D0D5DD] bg-white px-3 text-[13px] font-medium text-[#182230] hover:bg-[#F9FAFB]"
        >
          <Download className="h-4 w-4" />
          Yorliq PNG
        </a>
        <a
          href={pdfUrl}
          download={`${inventoryNo}_qr.pdf`}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-[8px] border border-[#D0D5DD] bg-white px-3 text-[13px] font-medium text-[#182230] hover:bg-[#F9FAFB]"
        >
          <FileText className="h-4 w-4" />
          PDF
        </a>
        <Button variant="outline" size="sm" onClick={handlePrint}>
          <Printer className="h-4 w-4" />
          Chop etish
        </Button>
      </div>

      <p className="text-[12px] text-[#475467] leading-relaxed">
        QR ichida ism, narx yoki xona yozilmaydi — faqat o‘zgarmas identifikator (`AG:UUID`).
        Xona yoki mas’ul almashganda ham shu yorliq ishlaydi. QR nusxalanishi mumkin; skanerning
        o‘zi mulkning haqiqiyligini kafolatlamaydi.
      </p>
    </div>
  )
}
