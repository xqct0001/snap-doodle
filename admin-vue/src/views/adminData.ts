import type { CatalogCategory } from '@/types'

export function valueAtPath(source: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => {
    if (!current || typeof current !== 'object' || Array.isArray(current)) return undefined
    return (current as Record<string, unknown>)[key]
  }, source)
}

export function arrayAtPath<T = Record<string, unknown>>(source: unknown, path: string): T[] {
  const value = valueAtPath(source, path)
  return Array.isArray(value) ? value as T[] : []
}

export function catalogCategories(catalog: unknown): CatalogCategory[] {
  const current = arrayAtPath<CatalogCategory>(catalog, 'draftCatalog.categories')
  return current.length ? current : arrayAtPath<CatalogCategory>(catalog, 'draft.categories')
}

export function catalogPublishedCategories(catalog: unknown): CatalogCategory[] {
  const current = arrayAtPath<CatalogCategory>(catalog, 'publishedCatalog.categories')
  return current.length ? current : arrayAtPath<CatalogCategory>(catalog, 'published.categories')
}

export function overviewMetricNumber(source: unknown, paths: string[], fallback = 0): number {
  for (const path of paths) {
    const value = valueAtPath(source, path)
    if (typeof value === 'number') return value
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
  }
  return fallback
}

export function overviewTopStyles(source: unknown): Record<string, unknown>[] {
  const topStyles = arrayAtPath(source, 'topStyles')
  if (topStyles.length) return topStyles
  const styleRanking = arrayAtPath(source, 'styleRanking')
  if (styleRanking.length) return styleRanking
  return arrayAtPath(source, 'analytics.topStyles')
}
