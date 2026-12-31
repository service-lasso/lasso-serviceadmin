export function formatTrustDate(value?: string): string {
  if (!value) return '—'
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return value
  return new Date(parsed).toISOString().slice(0, 10)
}

export function formatRemainingDays(remainingDays: number): string {
  if (remainingDays < 0) {
    return `${Math.abs(remainingDays)} days ago`
  }
  return `${remainingDays} days remaining`
}
