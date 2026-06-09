<template>
  <AdminLayout @refresh="load">
    <div class="ops-page ops-page-analytics">
      <section class="ops-command-bar">
        <div class="ops-command-fields ops-command-fields-analysis">
          <div class="ops-field">
            <span>统计窗口</span>
            <el-input-number v-model="periodDays" :min="1" :max="180" />
          </div>
          <el-tag>{{ periodDays }} 天窗口</el-tag>
          <p>统计数据用于发现风格、模型和失败拦截变化。</p>
          <div class="ops-inline-actions">
            <el-button @click="load">刷新统计</el-button>
            <el-button :loading="analysisLoading" type="primary" @click="runAiAnalysis">生成 AI 分析报告</el-button>
          </div>
        </div>
      </section>

    <section class="ops-stat-board ops-stat-board-dense">
      <article v-for="item in metrics" :key="item.label" class="ops-stat">
        <span>{{ item.label }}</span>
        <strong>{{ item.value }}</strong>
      </article>
    </section>

    <section class="ops-grid ops-grid-2">
      <article class="ops-panel">
        <div class="ops-panel-head">
          <div>
            <span class="ops-eyebrow">Style Demand</span>
            <h2>热门风格</h2>
          </div>
        </div>
        <div class="ops-table-wrap">
          <el-table class="ops-data-table" :data="styles">
            <el-table-column prop="styleId" label="styleId" min-width="140" />
            <el-table-column prop="styleName" label="名称" min-width="140" />
            <el-table-column prop="generateCount" label="生成次数" width="110" />
            <el-table-column prop="avgDuration" label="平均耗时" width="120" />
          </el-table>
        </div>
        <EmptyState v-if="!styles.length" description="暂无风格统计" />
      </article>

      <article class="ops-panel">
        <div class="ops-panel-head">
          <div>
            <span class="ops-eyebrow">Model Usage</span>
            <h2>模型使用</h2>
          </div>
        </div>
        <div class="ops-table-wrap">
          <el-table class="ops-data-table" :data="models">
            <el-table-column prop="model" label="模型" min-width="180" />
            <el-table-column prop="generateCount" label="次数" width="110" />
          </el-table>
        </div>
        <EmptyState v-if="!models.length" description="暂无模型统计" />
      </article>
    </section>

    <section class="ops-panel ops-report-panel">
      <div class="ops-panel-head">
        <div>
          <span class="ops-eyebrow">Report Inspector</span>
          <h2>AI 分析报告</h2>
        </div>
        <el-tag>{{ latestReport.status || aiAnalysis.status || 'reserved' }}</el-tag>
      </div>
      <div class="ops-panel-body">
        <el-alert v-if="analysisResult" class="inline-alert" type="success" show-icon :closable="false" :title="analysisResultTitle" />
        <el-descriptions :column="2" border v-if="hasReport">
          <el-descriptions-item label="reportId">{{ latestReport.reportId || '-' }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{ latestReport.status || '-' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ dateText(latestReport.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="说明">{{ latestReport.message || '-' }}</el-descriptions-item>
        </el-descriptions>
        <el-descriptions :column="2" border v-else>
          <el-descriptions-item label="后台 action">{{ aiAnalysis.action || 'runStyleAiAnalysis' }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{ aiAnalysis.status || 'reserved' }}</el-descriptions-item>
        </el-descriptions>
        <h3>完整 JSON</h3>
        <pre class="json-view">{{ prettyJson(hasReport ? latestReport : aiAnalysis) }}</pre>
      </div>
    </section>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import AdminLayout from '@/components/AdminLayout.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useAdminStore } from '@/stores/adminStore'
import { asArray, asRecord, dateText, metricValue, prettyJson } from './helpers'

const store = useAdminStore()
const periodDays = ref(30)
const analytics = ref<Record<string, unknown> | null>(null)
const analysisResult = ref<Record<string, unknown> | null>(null)
const analysisLoading = ref(false)
const summary = computed(() => asRecord(analytics.value?.summary))
const styles = computed(() => asArray<Record<string, unknown>>(analytics.value?.topStyles || analytics.value?.styles))
const models = computed(() => asArray<Record<string, unknown>>(analytics.value?.models || analytics.value?.modelUsage))
const aiAnalysis = computed(() => asRecord(analytics.value?.aiAnalysis))
const latestReport = computed(() => asRecord(analysisResult.value || analytics.value?.latestReport))
const hasReport = computed(() => !!latestReport.value.reportId)
const metrics = computed(() => [
  { label: '统计窗口', value: `${analytics.value?.periodDays || periodDays.value} 天` },
  { label: '任务数', value: metricValue(summary.value, ['totalJobs', 'jobCount']) },
  { label: '成功率', value: `${summary.value.successRate || 0}%` },
  { label: '失败/拦截', value: Number(summary.value.failedJobs || 0) + Number(summary.value.blockedJobs || 0) },
  { label: '支付订单', value: metricValue(summary.value, ['paymentOrders']) },
  { label: '启用套餐', value: metricValue(summary.value, ['activePaymentPlans']) },
  { label: '成功数', value: metricValue(summary.value, ['successJobs', 'successCount']) },
  { label: '失败数', value: metricValue(summary.value, ['failedJobs', 'failedCount']) }
])
const analysisResultTitle = computed(() => {
  const result = analysisResult.value || {}
  return `报告已生成：${result.reportId || '-'} / ${result.status || 'saved'}`
})

async function load() {
  analytics.value = await store.call<Record<string, unknown>>('getStyleAnalytics', { periodDays: periodDays.value })
}

async function runAiAnalysis() {
  analysisLoading.value = true
  try {
    analysisResult.value = await store.call<Record<string, unknown>>('runStyleAiAnalysis', { periodDays: periodDays.value })
    ElMessage.success(`AI 分析报告已生成：${analysisResult.value.reportId || '-'}`)
    await load()
  } finally {
    analysisLoading.value = false
  }
}

onMounted(load)
</script>
