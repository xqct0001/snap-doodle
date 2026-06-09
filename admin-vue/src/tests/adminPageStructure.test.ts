import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function source(path: string) {
  return readFileSync(join(process.cwd(), path), 'utf8')
}

describe('admin page structure regressions', () => {
  it('keeps each redesigned page wired to its existing CloudBase admin actions', () => {
    expect(source('src/views/OverviewView.vue')).toContain("'getOverview'")

    expect(source('src/views/CreditsView.vue')).toContain("'listCreditLogs'")
    expect(source('src/views/CreditsView.vue')).toContain('INIT')
    expect(source('src/views/CreditsView.vue')).toContain('REFUND')

    expect(source('src/views/JobsView.vue')).toContain("'listJobs'")
    expect(source('src/views/JobsView.vue')).toContain('PROCESSING')
    expect(source('src/views/JobsView.vue')).toContain('BLOCKED')

    const analytics = source('src/views/AnalyticsView.vue')
    expect(analytics).toContain("'getStyleAnalytics'")
    expect(analytics).toContain("'runStyleAiAnalysis'")
    expect(analytics).toContain('periodDays')

    const payments = source('src/views/PaymentsView.vue')
    expect(payments).toContain("'listPaymentPlans'")
    expect(payments).toContain("'savePaymentPlan'")
    expect(payments).toContain("'archivePaymentPlan'")
    expect(payments).toContain("'listPaymentOrders'")
    expect(payments).toContain("'createPaymentOrderDraft'")

    const models = source('src/views/ModelsView.vue')
    expect(models).toContain("'listModelProviders'")
    expect(models).toContain("'saveModelProvider'")
    expect(models).toContain("'discoverModelProviderModels'")
    expect(models).toContain("'testModelProvider'")
    expect(models).toContain("'activateModelProvider'")
    expect(models).toContain("'archiveModelProvider'")
    expect(models).toContain("'listGenerationProfiles'")
    expect(models).toContain("'saveGenerationProfile'")
    expect(models).toContain("'activateGenerationProfile'")
    expect(models).toContain("'archiveGenerationProfile'")

    expect(source('src/views/AuditView.vue')).toContain("'listAuditLogs'")
  })

  it('keeps payment draft order validation visible in the new commerce workspace', () => {
    const page = source('src/views/PaymentsView.vue')

    expect(page).toContain('canCreateOrderDraft')
    expect(page).toContain('请先填写 userKey 和 planId')
    expect(page).toContain('payment-order-drawer')
    expect(page).toContain('创建草稿订单')
  })

  it('keeps AI report state visible after generating or loading analysis', () => {
    const page = source('src/views/AnalyticsView.vue')

    expect(page).toContain('AI 分析报告')
    expect(page).toContain('latestReport')
    expect(page).toContain('reportId')
    expect(page).toContain('analysisLoading')
  })

  it('preserves catalog preview behavior outside the seven-page rewrite', () => {
    const page = source('src/views/CatalogView.vue')
    const css = source('src/assets/main.scss')

    expect(page).toContain('mini-style-card')
    expect(page).toContain('mini-style-tape')
    expect(page).toContain('mini-style-card-body')
    expect(css).toContain('.mini-style-card')
  })
})
