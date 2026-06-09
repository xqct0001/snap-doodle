<template>
  <AdminLayout @refresh="load">
    <div class="ops-page ops-page-credits">
      <section class="ops-command-bar ops-command-bar-3">
        <div class="ops-command-fields">
          <el-input v-model="userKey" clearable placeholder="按 userKey 过滤" />
          <el-select v-model="logType" clearable placeholder="流水类型">
            <el-option label="INIT" value="INIT" />
            <el-option label="CONSUME" value="CONSUME" />
            <el-option label="REGEN" value="REGEN" />
            <el-option label="ADJUST" value="ADJUST" />
            <el-option label="REFUND" value="REFUND" />
          </el-select>
          <el-button type="primary" @click="load">查询流水</el-button>
        </div>
      </section>

      <section class="ops-summary-strip">
        <div>
          <span class="ops-eyebrow">Query Scope</span>
          <strong>{{ logs.length }} / {{ total }}</strong>
        </div>
        <p>余额变化的最终证据集中在这里，任务排障可跳转生成任务页查看上下文。</p>
        <div class="ops-chip-row">
          <el-tag>{{ userKey || '全部用户' }}</el-tag>
          <el-tag>{{ logType || '全部类型' }}</el-tag>
        </div>
      </section>

      <section class="ops-panel">
        <div class="ops-panel-head">
          <div>
            <span class="ops-eyebrow">Ledger Stream</span>
            <h2>余额变动流水</h2>
          </div>
          <el-tag>{{ logs.length }} rows</el-tag>
        </div>
        <div class="ops-table-wrap">
          <el-table class="ops-data-table" :data="logs">
            <el-table-column prop="createdAt" label="时间" min-width="155" show-overflow-tooltip />
            <el-table-column prop="userKey" label="userKey" min-width="150" show-overflow-tooltip />
            <el-table-column label="类型" width="118">
              <template #default="{ row }"><el-tag>{{ row.type || '-' }}</el-tag></template>
            </el-table-column>
            <el-table-column prop="amount" label="变动" width="82" />
            <el-table-column prop="balanceAfter" label="余额" width="82" />
            <el-table-column prop="reason" label="原因" min-width="230" show-overflow-tooltip />
            <el-table-column prop="jobId" label="jobId" min-width="165" show-overflow-tooltip />
          </el-table>
        </div>
        <EmptyState v-if="!logs.length" description="暂无额度流水" />
      </section>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AdminLayout from '@/components/AdminLayout.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useAdminStore } from '@/stores/adminStore'

const store = useAdminStore()
const userKey = ref('')
const logType = ref('')
const total = ref(0)
const logs = ref<Record<string, unknown>[]>([])

async function load() {
  const res = await store.call<{ logs: Record<string, unknown>[]; total?: number }>('listCreditLogs', { userKey: userKey.value, type: logType.value, pageSize: 50 })
  logs.value = res.logs || []
  total.value = res.total || logs.value.length
}

onMounted(load)
</script>
