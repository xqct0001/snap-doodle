<template>
  <AdminLayout @refresh="load">
    <template #topbar>
      <div class="ops-lab-topbar">
        <span>Audit Trail</span>
        <em>{{ logs.length }} events</em>
      </div>
    </template>

    <div class="ops-page ops-lab-page audit-lab-page">
      <section class="lab-hero">
        <div>
          <span class="lab-kicker">Accountability Timeline</span>
          <h1>后台审计日志</h1>
          <p>按时间回看后台关键操作，点击事件查看目标、管理员和原始审计载荷。</p>
        </div>
        <el-button type="primary" @click="load">刷新日志</el-button>
      </section>

      <section class="lab-workbench audit-workbench">
        <aside class="lab-side-rail audit-side-rail">
          <span class="lab-kicker">Trace Scope</span>
          <strong>{{ logs.length }}</strong>
          <p>当前显示最近写入的后台审计事件。详情抽屉保留原始 JSON，方便追责和排障。</p>
        </aside>

        <article class="lab-panel lab-table-panel">
          <div class="lab-panel-head">
            <div>
              <span class="lab-kicker">Events</span>
              <h2>审计事件</h2>
            </div>
            <el-tag>{{ logs.length }} rows</el-tag>
          </div>
          <el-table class="lab-data-table" :data="logs" height="calc(100vh - 335px)" @row-click="openAuditDrawer">
            <el-table-column prop="action" label="操作" width="180" show-overflow-tooltip />
            <el-table-column prop="target" label="目标" min-width="180" show-overflow-tooltip />
            <el-table-column prop="adminId" label="管理员" width="130" show-overflow-tooltip />
            <el-table-column prop="createdAt" label="时间" min-width="180" show-overflow-tooltip />
            <el-table-column label="详情摘要" min-width="320" show-overflow-tooltip>
              <template #default="{ row }">{{ prettyJson(row.detail || row) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="100" fixed="right">
              <template #default="{ row }"><el-button text type="primary" @click.stop="openAuditDrawer(row)">详情</el-button></template>
            </el-table-column>
          </el-table>
          <EmptyState v-if="!logs.length" description="暂无审计日志" />
        </article>
      </section>

      <el-drawer v-model="auditDrawerVisible" class="audit-detail-drawer" size="640px" title="审计详情">
        <div v-if="selectedLog" class="ops-drawer-body">
          <div class="ops-detail-kpis">
            <div><span>操作</span><strong>{{ selectedLog.action || '-' }}</strong></div>
            <div><span>目标</span><strong>{{ selectedLog.target || '-' }}</strong></div>
            <div><span>时间</span><strong>{{ selectedLog.createdAt || '-' }}</strong></div>
          </div>
          <section class="sub-surface">
            <h3>JSON 详情</h3>
            <pre class="ops-json-view">{{ prettyJson(selectedLog.detail || selectedLog) }}</pre>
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
