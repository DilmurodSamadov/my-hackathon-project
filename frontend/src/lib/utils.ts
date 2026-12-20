import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatUzs(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'Ma’lumot yo‘q'
  }
  return `${Math.round(amount).toLocaleString('ru-RU').replace(/,/g, ' ')} so‘m`
}

export function formatShortSum(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—'
  if (amount >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(1)} mlrd`
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)} mln`
  if (amount >= 1_000) return `${Math.round(amount / 1_000)} ming`
  return `${amount}`
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const raw = iso.trim()
  if (raw.includes('T')) {
    try {
      const dt = new Date(raw)
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Tashkent',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
        .format(dt)
        .replace(/\//g, '.')
        .replace(',', '')
    } catch {
      return raw
    }
  }
  const parts = raw.split('-')
  if (parts.length === 3) {
    return `${parts[2]}.${parts[1]}.${parts[0]}`
  }
  return raw
}

export function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function todayDisplay(): string {
  return formatDate(todayIso())
}

export function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function statusBadgeVariant(
  status: string | null | undefined
): 'neutral' | 'success' | 'warning' | 'danger' | 'info' {
  switch (status) {
    case 'VERIFIED':
    case 'WORKING':
    case 'NEW':
      return 'success'
    case 'MISPLACED':
    case 'UNDER_REVIEW':
    case 'NEEDS_REPAIR':
    case 'IN_REPAIR':
    case 'REVIEW':
      return 'warning'
    case 'MISSING':
    case 'UNUSABLE':
      return 'danger'
    case 'EXTRA':
    case 'OPEN':
      return 'info'
    default:
      return 'neutral'
  }
}

export function actionLabel(action: string): string {
  const map: Record<string, string> = {
    CREATED: 'Yangi jihoz kiritildi',
    IMPORT_CREATED: 'Fayldan import qilindi',
    UPDATED: 'Karta tahrirlandi',
    REASSIGNED: 'Xona yoki mas’ul o‘zgartirildi',
    SCAN_VERIFIED: 'Joyida tasdiqlandi',
    SCAN_MISPLACED: 'Boshqa xonada ko‘rildi',
    SCAN_UNDER_REVIEW: 'Qo‘shimcha tekshiruvga o‘tkazildi',
    SCAN_EXTRA: 'Qamrovdan tashqari (EXTRA) ko‘rildi',
    REVERIFY: 'Qayta tekshirildi',
    STATUS_VERIFIED: 'Holat: Joyida tasdiqlangan',
    STATUS_MISPLACED: 'Holat: Boshqa xonada ko‘rilgan',
    STATUS_UNDER_REVIEW: 'Holat: Qo‘shimcha tekshiruvda',
    STATUS_MISSING: 'Holat: Tasdiqlangan kamomad',
  }
  return map[action] || action
}
