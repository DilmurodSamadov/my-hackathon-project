import React, { useEffect } from 'react'
import { AlertCircle, RefreshCw, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost'
  size?: 'default' | 'sm' | 'lg'
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'default', type = 'button', ...props }, ref) => {
    const base =
      'inline-flex items-center justify-center gap-2 rounded-[8px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap'
    const variants: Record<string, string> = {
      primary: 'bg-[#175CD3] text-white hover:bg-[#1550B8] border border-transparent',
      secondary: 'bg-[#EFF6FF] text-[#175CD3] hover:bg-[#DBEAFE] border border-[#BFDBFE]',
      outline: 'bg-white text-[#182230] hover:bg-[#F9FAFB] border border-[#D0D5DD]',
      danger: 'bg-[#B42318] text-white hover:bg-[#912018] border border-transparent',
      ghost: 'bg-transparent text-[#475467] hover:bg-[#F2F4F7] border border-transparent',
    }
    const sizes: Record<string, string> = {
      sm: 'min-h-[40px] px-3 text-[13px]',
      default: 'min-h-[40px] px-4 text-[14px]',
      lg: 'min-h-[48px] px-6 text-[15px] font-semibold',
    }
    return (
      <button
        ref={ref}
        type={type}
        className={cn(base, variants[variant], sizes[size], className)}
        {...props}
      />
    )
  }
)
Button.displayName = 'Button'

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('bg-white border border-[#E4E7EC] rounded-[12px]', className)}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5 pt-5 pb-3 flex items-center justify-between gap-3', className)} {...props} />
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('text-[15px] font-semibold text-[#182230]', className)} {...props} />
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5 pb-5', className)} {...props} />
}

export function Badge({
  children,
  variant = 'neutral',
  className,
}: {
  children: React.ReactNode
  variant?: 'neutral' | 'success' | 'warning' | 'danger' | 'info'
  className?: string
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-[#F2F4F7] text-[#344054] border-[#E4E7EC]',
    success: 'bg-[#ECFDF3] text-[#067647] border-[#ABEFC6]',
    warning: 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]',
    danger: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
    info: 'bg-[#EFF6FF] text-[#175CD3] border-[#BFDBFE]',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[12px] font-medium whitespace-nowrap',
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  )
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'min-h-[40px] w-full rounded-[8px] border border-[#D0D5DD] bg-white px-3 text-[14px] text-[#182230] placeholder:text-[#667085] disabled:bg-[#F5F7FA] disabled:text-[#667085]',
        className
      )}
      {...props}
    />
  )
)
Input.displayName = 'Input'

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'min-h-[40px] w-full rounded-[8px] border border-[#D0D5DD] bg-white px-3 text-[14px] text-[#182230] disabled:bg-[#F5F7FA]',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
)
Select.displayName = 'Select'

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'min-h-[84px] w-full rounded-[8px] border border-[#D0D5DD] bg-white px-3 py-2 text-[14px] text-[#182230] placeholder:text-[#667085] disabled:bg-[#F5F7FA]',
      className
    )}
    {...props}
  />
))
Textarea.displayName = 'Textarea'

export function Label({
  className,
  required,
  children,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }) {
  return (
    <label
      className={cn('block text-[13px] font-medium text-[#344054] mb-1.5', className)}
      {...props}
    >
      {children}
      {required && <span className="text-[#B42318] ml-0.5">*</span>}
    </label>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[8px] bg-[#E4E7EC]', className)} />
}

export function Alert({
  variant = 'info',
  title,
  children,
  className,
}: {
  variant?: 'info' | 'warning' | 'danger' | 'success'
  title?: string
  children: React.ReactNode
  className?: string
}) {
  const styles: Record<string, string> = {
    info: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#102A43]',
    warning: 'bg-[#FFFAEB] border-[#FEDF89] text-[#B54708]',
    danger: 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]',
    success: 'bg-[#ECFDF3] border-[#ABEFC6] text-[#067647]',
  }
  return (
    <div className={cn('rounded-[8px] border p-3.5 text-[13px]', styles[variant], className)}>
      {title && <div className="font-semibold mb-1">{title}</div>}
      <div>{children}</div>
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
      <div className="text-[15px] font-semibold text-[#182230]">{title}</div>
      {description && <p className="mt-1 text-[13px] text-[#475467] max-w-md">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
      <AlertCircle className="h-8 w-8 text-[#B42318] mb-2" />
      <div className="text-[15px] font-semibold text-[#182230]">Ma’lumotni yuklab bo‘lmadi</div>
      <p className="mt-1 text-[13px] text-[#475467] max-w-md">{message}</p>
      {onRetry && (
        <Button variant="outline" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          Qayta urinish
        </Button>
      )}
    </div>
  )
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  size = 'md',
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: React.ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  const sizes: Record<string, string> = {
    sm: 'max-w-md',
    md: 'max-w-2xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-[#102A43]/50" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative z-10 w-full bg-white rounded-[12px] border border-[#E4E7EC] max-h-[90vh] flex flex-col overflow-hidden',
          sizes[size]
        )}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E4E7EC] shrink-0">
          <div>
            <h2 className="text-[18px] font-semibold text-[#182230]">{title}</h2>
            {description && <p className="text-[13px] text-[#475467] mt-0.5">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[8px] text-[#475467] hover:bg-[#F2F4F7]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  )
}

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-[#102A43]/40" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-[560px] bg-white h-full border-l border-[#E4E7EC] flex flex-col"
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E4E7EC] shrink-0">
          <div className="min-w-0">
            <h2 className="text-[18px] font-semibold text-[#182230] truncate">{title}</h2>
            {subtitle && <p className="text-[13px] text-[#475467] mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Panelni yopish"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[8px] text-[#475467] hover:bg-[#F2F4F7] shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto flex-1">{children}</div>
      </aside>
    </div>
  )
}
