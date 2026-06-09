<template>
  <AdminLayout @refresh="load">
    <div class="ops-page ops-page-jobs">
      <section class="ops-command-bar">
      <div class="ops-command-fields ops-command-fields-4">
        <el-input v-model="filters.userKey" clearable placeholder="userKey" />
        <el-input v-model="filters.styleId" clearable placeholder="styleId" />
        <el-select v-model="filters.status" clearable placeholder="任务状态">
          <el-option label="SUCCESS" value="SUCCESS" />
          <el-option label="FAILED" value="FAILED" />
          <el-option label="PROCESSING" value="PROCESSING" />
          <el-option label="PENDING" value="PENDING" />
          <el-option label="BLOCKED" value="BLOCKED" />
        </el-select>
        <el-button type="primary" @click="load">查询</el-button>
      </div>
    </section>

    <section class="ops-panel">
      <div class="ops-panel-head">
        <div>
          <span class="ops-eyebrow">Queue Table</span>
          <h2>任务列表</h2>
        </div>
        <el-tag>{{ jobs.length }} rows</el-tag>
      </div>
      <div class="ops-table-wrap">
        <el-table class="ops-data-table" :data="jobs" @row-click="openTaskDrawer">
          <el-table-column prop="createdAt" label="创建时间" min-width="150" show-overflow-tooltip />
          <el-table-column prop="jobId" label="jobId" min-width="170" show-overflow-tooltip />
          <el-table-column prop="userKey" label="userKey" min-width="140" show-overflow-tooltip />
          <el-table-column label="状态" width="105"><template #default="{ row }"><el-tag :type="tagType(row.status)">{{ row.status }}</el-tag></template></el-table-column>
          <el-table-column prop="createMode" label="模式" width="82" />
          <el-table-column prop="styleId" label="styleId" min-width="120" show-overflow-tooltip />
          <el-table-column label="模型/供应商" min-width="170">
            <template #default="{ row }">
              <strong class="row-title">{{ row.modelUsed || '-' }}</strong>
              <span class="row-subtext">{{ row.modelProviderId || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="额度" width="92">
            <template #default="{ row }">{{ row.creditCost || 0 }}{{ row.creditRefunded ? ' / 已退' : '' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="82">
            <template #default="{ row }"><el-button text type="primary" @click.stop="openTaskDrawer(row)">详情</el-button></template>
          </el-table-column>
        </el-table>
      </div>
      <EmptyState v-if="!jobs.length" description="暂无生成记录" />
    </section>

    <el-drawer v-model="taskDrawerVisible" class="control-drawer task-detail-drawer" size="720px" title="任务详情">
      <div v-if="selectedJob" class="drawer-stack">
        <div class="detail-kpis">
          <div><span>状态</span><strong>{{ selectedJob.status || '-' }}</strong></div>
          <div><span>模型</span><strong>{{ selectedJob.modelUsed || '-' }}</strong></div>
          <div><span>额度</span><strong>{{ selectedJob.creditCost || 0 }}</strong></div>
        </div>
        <section class="detail-section">
          <h3>Prompt 详情</h3>
          <pre class="json-view detail-text">{{ selectedJob.prompt || '-' }}</pre>
        </section>
        <section class="detail-section">
          <h3>错误详情</h3>
          <pre class="json-view detail-text">{{ selectedJob.errorMessage || '-' }}</pre>
        </section>
        <section class="detail-section">
          <h3>任务 JSON</h3>
          <pre class="json-view">{{ prettyJson(selectedJob) }}</pre>
        </section>
      </div>
    </el-drawer>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import AdminLayout from '@/components/AdminLayout.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useAdminStore } from '@/stores/adminStore'
import type { AdminJob } from '@/types'
import { prettyJson, tagType } from './helpers'

const store = useAdminStore()
const filters = reactive({ userKey: '', styleId: '', status: '' })
const total = ref(0)
const jobs = ref<AdminJob[]>([])
const selectedJob = ref<AdminJob | null>(null)
const taskDrawerVisible = ref(false)

async function load() {
  const res = await store.call<{ jobs: AdminJob[]; total?: number }>('listJobs', { ...filters, pageSize: 50 })
  jobs.value = res.jobs || []
  total.value = res.total || jobs.value.length
}

function openTaskDrawer(row: AdminJob) {
  selectedJob.value = row
  taskDrawerVisible.value = true
}

onMounted(load)
</script>
