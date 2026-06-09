import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function source(path: string) {
  return readFileSync(join(process.cwd(), path), 'utf8')
}

const operationsPages = [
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

describe('professional admin layout contract', () => {
  it('groups navigation into product operations sections', () => {
    const layout = source('src/components/AdminLayout.vue')

    expect(layout).toContain('navSections')
    expect(layout).toContain('nav-section-title')
    expect(layout).toContain('运营')
    expect(layout).toContain('内容')
    expect(layout).toContain('商业化')
    expect(layout).toContain('系统')
    expect(layout).toContain('connection-status')
  })

  it('uses a unified operations page scaffold outside the catalog editor', () => {
    for (const page of operationsPages) {
      const text = source(page)

      expect(text, page).toContain('ops-page')
      expect(text, page).toContain('ops-page-header')
      expect(text, page).toContain('ops-filter-panel')
      expect(text, page).toContain('ops-table-panel')
    }

    for (const page of labPages) {
      const text = source(page)

      expect(text, page).toContain('ops-page')
      expect(text, page).toContain('ops-lab-page')
      expect(text, page).toContain('lab-panel')
      expect(text, page).toContain('ops-lab-topbar')
      expect(text, page).not.toContain('studio-page')
      expect(text, page).not.toContain('ops-page-header')
      expect(text, page).not.toContain('ops-filter-panel')
      expect(text, page).not.toContain('ops-table-panel')
    }
  })

  it('replaces fixed oversized main table heights with viewport-based table sizing', () => {
    for (const page of [...operationsPages, ...labPages]) {
      const text = source(page)

      expect(text, page).toMatch(/(?:ops|lab)-data-table/)
      expect(text, page).toMatch(/calc\((?:50|100)vh/)
      expect(text, page).not.toMatch(/height="(?:640|680|720)"/)
    }
  })

  it('moves operational details into drawers or inspector panels instead of inline JSON columns', () => {
    expect(source('src/views/JobsView.vue')).toContain('task-detail-drawer')
    expect(source('src/views/PaymentsView.vue')).toContain('payment-order-drawer')
    expect(source('src/views/AuditView.vue')).toContain('audit-detail-drawer')
    expect(source('src/views/UsersView.vue')).toContain('user-ops-drawer')
  })

  it('separates query actions from destructive or state-changing operations', () => {
    expect(source('src/views/UsersView.vue')).toContain('ops-danger-zone')
    expect(source('src/views/PaymentsView.vue')).toContain('lab-panel')
    expect(source('src/views/ModelsView.vue')).toContain('lab-panel')
    expect(source('src/assets/main.scss')).toContain('.ops-danger-zone')
  })
})
