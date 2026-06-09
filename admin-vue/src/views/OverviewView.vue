<template>
  <AdminLayout @refresh="load">
    <div class="ops-page ops-page-overview">
      <section class="ops-stat-board">
        <article v-for="item in metrics" :key="item.label" class="ops-stat">
          <span>{{ item.label }}</span>
          <strong>{{ item.value }}</strong>
          <em>{{ item.hint }}</em>
        </article>
      </section>

      <section class="ops-grid ops-grid-2">
        <article class="ops-panel ops-panel-ink">
          <div class="ops-panel-head">
            <div>
              <span class="ops-eyebrow">Live Signals</span>
              <h2>运营信号</h2>
            </div>
            <el-tag type="success">Live</el-tag>
          </div>
          <div class="ops-signal-list">
            <div v-for="item in statusRows" :key="item.label" class="ops-signal-row">
              <span>{{ item.label }}</span>
              <strong>{{ item.value }}</strong>
            </div>
          </div>
        </article>

        <article class="ops-panel">
          <div class="ops-panel-head">
            <div>
              <span class="ops-eyebrow">Style Demand</span>
              <h2>热门灵感卡</h2>
            </div>
            <el-tag>{{ topStyles.length }} styles</el-tag>
          </div>
          <div class="ops-table-wrap">
            <el-table class="ops-data-table" :data="topStyles">
              <el-table-column prop="styleId" label="styleId" min-width="150" show-overflow-tooltip />
              <el-table-column label="名称" min-width="180" show-overflow-tooltip>
                <template #default="{ row }">{{ row.styleName || row.name || '-' }}</template>
              </el-table-column>
              <el-table-column label="生成数" width="120">
                <template #default="{ row }">{{ row.generateCount ?? row.count ?? 0 }}</template>
              </el-table-column>
            </el-table>
          </div>
          <EmptyState v-if="!topStyles.length" description="暂无排行数据" />
        </article>
      </section>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AdminLayout from '@/components/AdminLayout.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useAdminStore } from '@/stores/adminStore'
import { overviewMetricNumber, overviewTopStyles } from './adminData'
import { asRecord, text } from './helpers'

const store = useAdminStore()
const overview = ref<Record<string, unknown> | null>(store.overview)

const metrics = computed(() => [
  { label: '用户总数', value: overviewMetricNumber(overview.value, ['totalUsers', 'usersTotal', 'userCount', 'users']), hint: '当前可运营用户' },
  { label: '生成任务', value: overviewMetricNumber(overview.value, ['totalJobs', 'jobsTotal', 'jobCount', 'jobs']), hint: '累计请求' },
  { label: '成功生成', value: overviewMetricNumber(overview.value, ['successJobs', 'successJobCount', 'analytics.summary.successJobs']), hint: '已完成输出' },
  { label: '额度流水', value: overviewMetricNumber(overview.value, ['creditLogsTotal', 'creditLogCount', 'credits']), hint: '账本事件' }
])

const topStyles = computed(() => overviewTopStyles(overview.value))
const paymentStatus = computed(() => asRecord(overview.value?.payment).status || '')
const statusRows = computed(() => [
  { label: '支付状态', value: text(overview.value?.paymentStatus || paymentStatus.value, '未返回') },
  { label: '模型供应商', value: text(overview.value?.activeModelProvider || overview.value?.modelProvider, '未返回') },
  { label: '支付订单', value: overviewMetricNumber(overview.value, ['orders', 'paymentOrders']) },
  { label: '套餐数量', value: overviewMetricNumber(overview.value, ['paymentPlans']) },
  { label: '最近更新', value: text(overview.value?.updatedAt || overview.value?.generatedAt, '未返回') }
])

async function load() {
  overview.value = await store.call<Record<string, unknown>>('getOverview')
  store.overview = overview.value
}

onMounted(() => {
  if (!overview.value) void load()
})
</script>
