import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function source(path: string) {
  return readFileSync(join(process.cwd(), path), 'utf8')
}

const redesignedPages = [
  ['src/views/OverviewView.vue', 'overview-lab-page'],
  ['src/views/CreditsView.vue', 'ledger-lab-page'],
  ['src/views/PaymentsView.vue', 'commerce-lab-page'],
  ['src/views/ModelsView.vue', 'model-lab-page'],
  ['src/views/AuditView.vue', 'audit-lab-page']
] as const

describe('Product Design admin redesign contract', () => {
  it('moves the requested admin pages onto a new operations lab workspace system', () => {
    for (const [path, pageClass] of redesignedPages) {
      const page = source(path)

      expect(page, path).toContain('ops-lab-page')
      expect(page, path).toContain(pageClass)
      expect(page, path).toContain('lab-hero')
      expect(page, path).toContain('lab-panel')
      expect(page, path).toContain('ops-lab-topbar')
      expect(page, path).not.toContain('studio-page')
      expect(page, path).not.toContain('studio-title-row')
      expect(page, path).not.toContain('command-hero')
      expect(page, path).not.toContain('ops-page-header')
      expect(page, path).not.toContain('ops-filter-panel')
      expect(page, path).not.toContain('ops-table-panel')
    }
  })

  it('keeps the original CloudBase actions wired while changing the UI shell', () => {
    expect(source('src/views/OverviewView.vue')).toContain("'getOverview'")
    expect(source('src/views/CreditsView.vue')).toContain("'listCreditLogs'")
    expect(source('src/views/PaymentsView.vue')).toContain("'listPaymentPlans'")
    expect(source('src/views/PaymentsView.vue')).toContain("'savePaymentPlan'")
    expect(source('src/views/PaymentsView.vue')).toContain("'createPaymentOrderDraft'")
    expect(source('src/views/ModelsView.vue')).toContain("'listModelProviders'")
    expect(source('src/views/ModelsView.vue')).toContain("'saveModelProvider'")
    expect(source('src/views/ModelsView.vue')).toContain("'activateGenerationProfile'")
    expect(source('src/views/AuditView.vue')).toContain("'listAuditLogs'")
  })

  it('defines a distinct Product Design visual language for the redesigned admin surfaces', () => {
    const css = source('src/assets/main.scss')

    expect(css).toContain('.ops-lab-page')
    expect(css).toContain('.lab-hero')
    expect(css).toContain('.lab-panel')
    expect(css).toContain('.lab-metrics')
    expect(css).toContain('.lab-filter-rack')
    expect(css).toContain('.lab-data-table')
    expect(css).toContain('.lab-side-rail')
  })
})
