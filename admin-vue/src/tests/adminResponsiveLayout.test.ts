import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function source(path: string) {
  return readFileSync(join(process.cwd(), path), 'utf8')
}

describe('admin desktop layout stability', () => {
  it('keeps the replacement workspace stable on desktop and compact laptop widths', () => {
    const css = source('src/assets/main.scss')

    expect(css).toContain('@media (max-width: 1366px)')
    expect(css).toMatch(/@media \(max-width:\s*1366px\)[\s\S]*\.ops-grid-2[\s\S]*grid-template-columns:\s*1fr/)
    expect(css).toMatch(/@media \(max-width:\s*1366px\)[\s\S]*\.ops-command-fields[\s\S]*grid-template-columns:\s*1fr/)
    expect(css).toMatch(/\.control-admin-shell[\s\S]*grid-template-columns:\s*248px minmax\(0,\s*1fr\)/)
    expect(css).toMatch(/\.control-sidebar[\s\S]*position:\s*sticky/)
    expect(css).toContain('--control-header-height')
    expect(css).toMatch(/\.control-sidebar \.brand[\s\S]*height:\s*var\(--control-header-height\)/)
    expect(css).toMatch(/\.control-topbar[\s\S]*height:\s*var\(--control-header-height\)/)
    expect(css).toMatch(/\.control-topbar[\s\S]*justify-content:\s*space-between/)
    expect(css).not.toContain('@media (max-width: 960px)')
    expect(css).not.toContain('@media (max-width: 640px)')
  })

  it('uses stable table and card sizing instead of fixed oversized heights', () => {
    const css = source('src/assets/main.scss')

    expect(css).toMatch(/\.ops-data-table[\s\S]*width:\s*100%/)
    expect(css).toMatch(/\.ops-table-wrap[\s\S]*overflow:\s*hidden/)
    expect(css).toMatch(/\.ops-stat-board[\s\S]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(190px,\s*1fr\)\)/)
    expect(source('src/views/UsersView.vue')).not.toContain('calc(100vh - 360px)')
    expect(css).not.toMatch(/height="(?:640|680|720)"/)
  })

  it('keeps catalog textarea and preview safeguards that are outside this rewrite', () => {
    const page = source('src/views/CatalogView.vue')
    const css = source('src/assets/main.scss')

    expect(page).toContain('catalog-textarea-grid')
    expect(css).toMatch(/\.catalog-textarea-grid[\s\S]*grid-template-columns:\s*1fr/)
    expect(css).toMatch(/\.catalog-form-area \.el-textarea__inner[\s\S]*resize:\s*none/)
  })

  it('exposes long operational details outside table tooltips', () => {
    expect(source('src/views/JobsView.vue')).toContain('Prompt 详情')
    expect(source('src/views/AuditView.vue')).toContain('JSON 详情')
    expect(source('src/views/PaymentsView.vue')).toContain('payment-order-drawer')
    expect(source('src/views/AnalyticsView.vue')).toContain('完整 JSON')
  })
})
