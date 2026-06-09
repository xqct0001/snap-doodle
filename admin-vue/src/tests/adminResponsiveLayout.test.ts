import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function source(path: string) {
  return readFileSync(join(process.cwd(), path), 'utf8')
}

describe('admin responsive layout regressions', () => {
  it('stacks cramped admin grids before laptop widths overflow', () => {
    const css = source('src/assets/main.scss')

    expect(css).toContain('@media (max-width: 1366px)')
    expect(css).toMatch(/@media \(max-width: 1366px\)[\s\S]*\.two-col[\s\S]*grid-template-columns:\s*1fr/)
    expect(css).toMatch(/@media \(max-width: 1366px\)[\s\S]*\.catalog-layout[\s\S]*grid-template-columns:\s*1fr/)
    expect(css).toMatch(/@media \(max-width: 1366px\)[\s\S]*\.catalog-filter-bar[\s\S]*flex-direction:\s*column/)
  })

  it('allows catalog panels to shrink without forcing page-level horizontal scroll', () => {
    const css = source('src/assets/main.scss')

    expect(css).toMatch(/\.catalog-page[\s\S]*min-width:\s*0/)
    expect(css).toMatch(/\.catalog-library,[\s\S]*\.catalog-editor[\s\S]*min-width:\s*0/)
    expect(css).toMatch(/\.catalog-editor-head[\s\S]*min-width:\s*0/)
  })

  it('keeps catalog textarea fields stacked to prevent label overlap', () => {
    const page = source('src/views/CatalogView.vue')
    const css = source('src/assets/main.scss')

    expect(page).toContain('catalog-textarea-grid')
    expect(css).toMatch(/\.catalog-textarea-grid[\s\S]*grid-template-columns:\s*1fr/)
    expect(css).toMatch(/\.catalog-textarea-grid \.el-form-item[\s\S]*margin-bottom:\s*0/)
  })

  it('removes catalog textarea resize controls and trims the left library height', () => {
    const css = source('src/assets/main.scss')

    expect(css).toMatch(/\.catalog-form-area \.el-textarea__inner[\s\S]*resize:\s*none/)
    expect(css).toMatch(/\.catalog-list[\s\S]*max-height:\s*500px/)
    expect(css).toMatch(/\.catalog-library[\s\S]*align-self:\s*stretch/)
    expect(css).toMatch(/\.catalog-preview-panel[\s\S]*align-content:\s*start/)
  })

  it('keeps the catalog editor dense and vertically aligned with the preview', () => {
    const css = source('src/assets/main.scss')

    expect(css).toMatch(/\.catalog-editor-tabs \.el-tabs__header[\s\S]*margin:\s*0 -22px 10px/)
    expect(css).toMatch(/\.catalog-form-area \.section-grid[\s\S]*gap:\s*8px 12px/)
    expect(css).toMatch(/\.catalog-form-area \.el-form-item[\s\S]*margin-bottom:\s*10px/)
    expect(css).toMatch(/\.catalog-preview-panel[\s\S]*margin-top:\s*-8px/)
  })

  it('gives the catalog editor room by narrowing the library and aligning panel bottoms', () => {
    const css = source('src/assets/main.scss')

    expect(css).toMatch(/\.catalog-layout[\s\S]*grid-template-columns:\s*minmax\(360px,\s*400px\) minmax\(0,\s*1fr\)/)
    expect(css).toMatch(/\.catalog-layout[\s\S]*align-items:\s*stretch/)
    expect(css).toMatch(/\.catalog-editor-main[\s\S]*grid-template-columns:\s*minmax\(440px,\s*1fr\) minmax\(300px,\s*340px\)/)
    expect(css).toMatch(/@media \(max-width:\s*1500px\)[\s\S]*\.catalog-layout[\s\S]*grid-template-columns:\s*minmax\(340px,\s*380px\) minmax\(0,\s*1fr\)/)
  })

  it('exposes long operational details without relying only on table tooltips', () => {
    expect(source('src/views/JobsView.vue')).toContain('Prompt 详情')
    expect(source('src/views/AuditView.vue')).toContain('JSON 详情')
    expect(source('src/views/UsersView.vue')).toContain('user-detail-tabs')
    expect(source('src/views/PaymentsView.vue')).toContain('payment-order-drawer')
  })
})
