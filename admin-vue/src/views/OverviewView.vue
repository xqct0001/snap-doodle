<template>
  <AdminLayout @refresh="load">
    <template #topbar>
      <div class="ops-lab-topbar">
        <span>Operations Control</span>
        <em>实时经营状态</em>
      </div>
    </template>

    <div class="ops-page ops-lab-page overview-lab-page">
      <section class="lab-hero">
        <div>
          <span class="lab-kicker">Control Room</span>
          <h1>运营总览</h1>
          <p>把用户、生成、支付和模型健康度压缩到一个首屏，先判断哪里需要处理，再进入对应模块。</p>
        </div>
        <el-button type="primary" @click="load">刷新总览</el-button>
      </section>

      <section class="lab-metrics">
        <article v-for="item in metrics" :key="item.label" class="lab-metric">
          <span>{{ item.label }}</span>
          <strong>{{ item.value }}</strong>
          <small>{{ item.hint }}</small>
        </article>
      </section>

      <section class="lab-grid overview-lab-grid">
        <article class="lab-panel lab-panel-dark">
          <div class="lab-panel-head">
            <div>
              <span class="lab-kicker">Live Signals</span>
              <h2>运营信号</h2>
            </div>
            <el-tag type="success">Live</el-tag>
          </div>
          <div class="lab-signal-list">
            <div v-for="item in statusRows" :key="item.label" class="lab-signal-row">
              <span>{{ item.label }}</span>
              <strong>{{ item.value }}</strong>
            </div>
          </div>
        </article>

        <article class="lab-panel">
          <div class="lab-panel-head">
            <div>
              <span class="lab-kicker">Style Demand</span>
              <h2>热门灵感卡</h2>
            </div>
            <el-tag>{{ topStyles.length }} styles</el-tag>
          </div>
          <el-table class="lab-data-table" :data="topStyles" height="calc(100vh - 430px)">
            <el-table-column prop="styleId" label="styleId" min-width="150" show-overflow-tooltip />
            <el-table-column label="名称" min-width="180" show-overflow-tooltip>
              <template #default="{ row }">{{ row.styleName || row.name || '-' }}</template>
            </el-table-column>
            <el-table-column label="生成数" width="120">
              <template #default="{ row }">{{ row.generateCount ?? row.count ?? 0 }}</template>
            </el-table-column>
          </el-table>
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
