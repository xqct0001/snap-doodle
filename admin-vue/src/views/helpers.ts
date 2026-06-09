import type { CatalogCategory, CatalogStyle } from '@/types'
export { lines, linesText } from './formPayloads'

export function text(value: unknown, fallback = '-'): string {
  if (value === null || value === undefined || value === '') return fallback
  return String(value)
}

export function dateText(value: unknown, fallback = '-'): string {
  if (!value) return fallback
  if (typeof value === 'string') return value
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof value.toDate === 'function') {
    const date = value.toDate() as unknown
    return date instanceof Date ? date.toISOString() : String(date || fallback)
  }
  return String(value)
}

export function displayName(item?: { name?: { zh?: string; en?: string } } | null): string {
  return item?.name?.zh || item?.name?.en || fallbackId(item)
}

export function fallbackId(item: unknown): string {
  if (!item || typeof item !== 'object') return '-'
  const source = item as Record<string, unknown>
  return String(source.styleId || source.categoryId || source.providerId || source.profileId || source.planId || '-')
}

export function listStyles(categories: CatalogCategory[] = []): CatalogStyle[] {
  return categories.flatMap((category) => (category.styles || []).map((style) => ({
    ...style,
    categoryId: style.categoryId || category.categoryId
  })))
}

export function tagType(status?: string): 'success' | 'warning' | 'info' | 'danger' | 'primary' {
  if (status === 'active' || status === 'SUCCESS' || status === 'synced' || status === 'DRAFT') return 'success'
  if (status === 'PROCESSING' || status === 'PENDING' || status === 'draft' || status === 'reserved') return 'warning'
  if (status === 'FAILED' || status === 'BLOCKED' || status === 'archived') return 'danger'
  return 'info'
}

export function metricValue(source: Record<string, unknown> | null | undefined, keys: string[], fallback = 0): number {
  for (const key of keys) {
    const value = source?.[key]
    if (typeof value === 'number') return value
  }
  return fallback
}

export function prettyJson(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-'
  try {
    return JSON.stringify(value, null, 2)
  } catch (_) {
    return String(value)
  }
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export function asArray<T = Record<string, unknown>>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : []
}
