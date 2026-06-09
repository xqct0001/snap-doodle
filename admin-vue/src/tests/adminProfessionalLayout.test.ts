import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function source(path: string) {
  return readFileSync(join(process.cwd(), path), 'utf8')
}

const redesignedPages = [
  'src/views/OverviewView.vue',
  'src/views/CreditsView.vue',
  'src/views/JobsView.vue',
  'src/views/AnalyticsView.vue',
  'src/views/PaymentsView.vue',
  'src/views/ModelsView.vue',
  'src/views/AuditView.vue'
]

describe('professional admin layout contract', () => {
  it('keeps the left navigation tabs while replacing the workspace shell', () => {
    const layout = source('src/components/AdminLayout.vue')

    expect(layout).toContain('navSections')
    expect(layout).toContain('control-admin-shell')
    expect(layout).toContain('control-sidebar')
    expect(layout).toContain('control-topbar')
    expect(layout).toContain('control-titlebar')
    expect(layout).toContain('pageTitleConfig')
    expect(layout).toContain('control-stage')
    expect(layout).not.toContain('后台管理控制台')
    expect(layout).toContain('control-env-chip')
    expect(layout).toContain('连接设置')
    expect(layout).toContain('运营总览')
    expect(layout).toContain('用户运营')
    expect(layout).toContain('额度账本')
    expect(layout).toContain('生成任务')
    expect(layout).toContain('AI 运营分析')
    expect(layout).toContain('灵感卡')
    expect(layout).toContain('套餐订单')
    expect(layout).toContain('模型配置')
    expect(layout).toContain('审计日志')
    expect(layout).toContain("'/overview'")
    expect(layout).toContain("'/users'")
    expect(layout).toContain("'/credits'")
    expect(layout).toContain("'/jobs'")
    expect(layout).toContain("'/analytics'")
    expect(layout).toContain("'/catalog'")
    expect(layout).toContain("'/payments'")
    expect(layout).toContain("'/models'")
    expect(layout).toContain("'/audit'")
  })

  it('moves the seven requested admin pages onto the desktop control-plane scaffold without local page titles', () => {
    for (const pagePath of redesignedPages) {
      const page = source(pagePath)

      expect(page, pagePath).toContain('ops-page')
      expect(page, pagePath).not.toContain('ops-page-head')
      expect(page, pagePath).toContain('ops-panel')
      expect(page, pagePath).toContain('ops-data-table')
      expect(page, pagePath).not.toContain('enterprise-page')
      expect(page, pagePath).not.toContain('template-card')
      expect(page, pagePath).not.toContain('template-data-table')
      expect(page, pagePath).not.toContain('ops-lab-page')
      expect(page, pagePath).not.toContain('lab-panel')
      expect(page, pagePath).not.toContain('ops-filter-panel')
      expect(page, pagePath).not.toContain('ops-table-panel')
    }
  })

  it('keeps all page-specific actions out of the global titlebar', () => {
    const layout = source('src/components/AdminLayout.vue')

    expect(layout).toContain('control-topbar-actions')
    expect(layout).toContain('currentPageHeader')
    expect(layout).not.toContain('runAiAnalysis')
    expect(layout).not.toContain('savePaymentPlan')
    expect(layout).not.toContain('saveModelProvider')
    expect(layout).not.toContain('createPaymentOrderDraft')
    expect(source('src/views/UsersView.vue')).not.toContain('#topbar')
    expect(source('src/views/UsersView.vue')).not.toContain('ops-page-header')
    expect(source('src/views/CatalogView.vue')).not.toContain('ops-page-header')
  })

  it('uses drawers or inspector panels for operational detail payloads', () => {
    expect(source('src/views/JobsView.vue')).toContain('task-detail-drawer')
    expect(source('src/views/PaymentsView.vue')).toContain('payment-order-drawer')
    expect(source('src/views/AuditView.vue')).toContain('audit-detail-drawer')
    expect(source('src/views/AnalyticsView.vue')).toContain('ops-report-panel')
    expect(source('src/views/ModelsView.vue')).toContain('model-inspector')
  })

  it('keeps destructive and state-changing actions visually separated from query controls', () => {
    expect(source('src/views/PaymentsView.vue')).toContain('ops-danger-bar')
    expect(source('src/views/ModelsView.vue')).toContain('ops-danger-bar')
    expect(source('src/assets/main.scss')).toContain('.ops-danger-bar')
    expect(source('src/assets/main.scss')).toContain('.ops-command-bar')
  })
})
