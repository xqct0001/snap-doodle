import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function source(path: string) {
  return readFileSync(join(process.cwd(), path), 'utf8')
}

describe('admin page structure regressions', () => {
  it('combines page headers into the shell topbar instead of repeating them below', () => {
    const layout = source('src/components/AdminLayout.vue')
    const legacyPages = [
      'src/views/UsersView.vue',
      'src/views/JobsView.vue',
      'src/views/AnalyticsView.vue'
    ]
    const labPages = [
      'src/views/OverviewView.vue',
      'src/views/CreditsView.vue',
      'src/views/PaymentsView.vue',
      'src/views/ModelsView.vue',
      'src/views/AuditView.vue'
    ]

    expect(layout).toContain('topbar-heading')
    expect(layout).toContain('<slot name="topbar">')
    expect(layout).toContain('route.meta.title')

    for (const pagePath of legacyPages) {
      const page = source(pagePath)
      const topbarSlot = page.match(/<template #topbar>[\s\S]*?<\/template>/)?.[0] || ''
      const headerCount = page.match(/class="ops-page-header"/g)?.length || 0

      expect(page, pagePath).toContain('<template #topbar>')
      expect(topbarSlot, pagePath).toContain('class="ops-page-header"')
      expect(topbarSlot, pagePath).not.toContain('ops-page-actions')
      expect(headerCount, pagePath).toBe(1)
    }

    for (const pagePath of labPages) {
      const page = source(pagePath)
      const topbarSlot = page.match(/<template #topbar>[\s\S]*?<\/template>/)?.[0] || ''

      expect(page, pagePath).toContain('<template #topbar>')
      expect(topbarSlot, pagePath).toContain('ops-lab-topbar')
      expect(topbarSlot, pagePath).not.toContain('<h1')
      expect(topbarSlot, pagePath).not.toContain('<h2')
      expect(page, pagePath).not.toContain('ops-page-header')
    }
  })

  it('keeps payment draft order validation visible', () => {
    const page = source('src/views/PaymentsView.vue')

    expect(page).toContain('canCreateOrderDraft')
    expect(page).toContain('请先填写 userKey 和 planId')
    expect(page).toContain('payment-order-drawer')
  })

  it('redesigns non-catalog operations pages instead of keeping the old surfaces', () => {
    expect(source('src/views/OverviewView.vue')).toContain('overview-lab-page')
    expect(source('src/views/CreditsView.vue')).toContain('ledger-lab-page')
    expect(source('src/views/JobsView.vue')).toContain('jobs-ops-page')
    expect(source('src/views/PaymentsView.vue')).toContain('commerce-lab-page')
    expect(source('src/views/ModelsView.vue')).toContain('model-lab-page')
    expect(source('src/views/AnalyticsView.vue')).toContain('analytics-ops-page')
    expect(source('src/views/AuditView.vue')).toContain('audit-lab-page')
  })

  it('replaces the old user detail split view with an operations workspace', () => {
    const page = source('src/views/UsersView.vue')

    expect(page).toContain('user-ops-page')
    expect(page).toContain('openUserDrawer')
    expect(page).toContain('updateUserStatus')
    expect(page).toContain('updateUserRemark')
    expect(page).not.toContain('section-grid two-col')
    expect(page).not.toContain('detailSections')
  })

  it('shows generated or latest AI analysis reports', () => {
    const page = source('src/views/AnalyticsView.vue')

    expect(page).toContain('AI 分析报告')
    expect(page).toContain('latestReport')
    expect(page).toContain('reportId')
  })

  it('renders catalog preview with the mini program inspiration card structure', () => {
    const page = source('src/views/CatalogView.vue')
    const css = source('src/assets/main.scss')

    expect(page).toContain('mini-style-card')
    expect(page).toContain('mini-style-tape')
    expect(page).toContain('mini-style-card-body')
    expect(page).not.toContain('sample-preview-grid compact')
    expect(css).toContain('.mini-style-card')
    expect(css).toContain('.mini-style-action')
  })

  it('shows Chinese category labels in the catalog library instead of raw ids', () => {
    const page = source('src/views/CatalogView.vue')

    expect(page).toContain('categoryLabel(style.categoryId)')
    expect(page).toContain('catalog-category-chip')
    expect(page).not.toContain('{{ style.styleId }} / {{ style.categoryId }}')
  })
})
