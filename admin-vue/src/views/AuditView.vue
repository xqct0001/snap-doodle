<template>
  <AdminLayout @refresh="load">
    <div class="ops-page ops-page-audit">
      <section class="ops-summary-strip">
        <div>
          <span class="ops-eyebrow">Trace Scope</span>
          <strong>{{ logs.length }}</strong>
        </div>
        <p>当前显示最近写入的后台审计事件。详情抽屉保留原始 JSON，方便追责和排障。</p>
      </section>

      <section class="ops-panel">
        <div class="ops-panel-head">
          <div>
            <span class="ops-eyebrow">Events</span>
            <h2>审计事件</h2>
          </div>
          <el-tag>{{ logs.length }} rows</el-tag>
        </div>
        <div class="ops-table-wrap">
          <el-table class="ops-data-table" :data="logs" @row-click="openAuditDrawer">
            <el-table-column prop="action" label="操作" min-width="170" show-overflow-tooltip />
            <el-table-column prop="target" label="目标" min-width="160" show-overflow-tooltip />
            <el-table-column prop="adminId" label="管理员" width="130" show-overflow-tooltip />
            <el-table-column prop="createdAt" label="时间" min-width="170" show-overflow-tooltip />
            <el-table-column label="详情摘要" min-width="300" show-overflow-tooltip>
              <template #default="{ row }">{{ prettyJson(row.detail || row) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="90">
              <template #default="{ row }"><el-button text type="primary" @click.stop="openAuditDrawer(row)">详情</el-button></template>
            </el-table-column>
          </el-table>
        </div>
        <EmptyState v-if="!logs.length" description="暂无审计日志" />
      </section>

      <el-drawer v-model="auditDrawerVisible" class="control-drawer audit-detail-drawer" size="640px" title="审计详情">
        <div v-if="selectedLog" class="drawer-stack">
          <div class="detail-kpis">
            <div><span>操作</span><strong>{{ selectedLog.action || '-' }}</strong></div>
            <div><span>目标</span><strong>{{ selectedLog.target || '-' }}</strong></div>
            <div><span>时间</span><strong>{{ selectedLog.createdAt || '-' }}</strong></div>
          </div>
          <section class="detail-section">
            <h3>JSON 详情</h3>
            <pre class="json-view">{{ prettyJson(selectedLog.detail || selectedLog) }}</pre>
          </section>
        </div>
      </el-drawer>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AdminLayout from '@/components/AdminLayout.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useAdminStore } from '@/stores/adminStore'
import { prettyJson } from './helpers'

const store = useAdminStore()
const logs = ref<Record<string, unknown>[]>([])
const selectedLog = ref<Record<string, unknown> | null>(null)
const auditDrawerVisible = ref(false)

async function load() {
  const res = await store.call<{ logs: Record<string, unknown>[] }>('listAuditLogs', { pageSize: 50 })
  logs.value = res.logs || []
}

function openAuditDrawer(row: Record<string, unknown>) {
  selectedLog.value = row
  auditDrawerVisible.value = true
}

onMounted(load)
</script>
