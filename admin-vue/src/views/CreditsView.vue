<template>
  <AdminLayout @refresh="load">
    <template #topbar>
      <div class="ops-lab-topbar">
        <span>Credit Ledger</span>
        <em>{{ logs.length }} / {{ total }} rows</em>
      </div>
    </template>

    <div class="ops-page ops-lab-page ledger-lab-page">
      <section class="lab-hero lab-hero-split">
        <div>
          <span class="lab-kicker">Balance Desk</span>
          <h1>额度账本</h1>
          <p>按 userKey 和流水类型定位扣费、退款、恢复和人工调整，余额变动以流水为准。</p>
        </div>
        <div class="lab-filter-rack ledger-filter-rack">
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

      <section class="lab-workbench ledger-workbench">
        <aside class="lab-side-rail">
          <span class="lab-kicker">Query Scope</span>
          <strong>{{ logs.length }} / {{ total }}</strong>
          <p>这里保留余额变化的最终证据。任务排障请跳转生成任务页查看任务上下文。</p>
          <div class="lab-chip-stack">
            <el-tag>{{ userKey || '全部用户' }}</el-tag>
            <el-tag>{{ logType || '全部类型' }}</el-tag>
          </div>
        </aside>

        <article class="lab-panel lab-table-panel">
          <div class="lab-panel-head">
            <div>
              <span class="lab-kicker">Ledger Stream</span>
              <h2>余额变动流水</h2>
            </div>
            <el-tag>{{ logs.length }} rows</el-tag>
          </div>
          <el-table class="lab-data-table" :data="logs" height="calc(100vh - 335px)">
            <el-table-column prop="createdAt" label="时间" min-width="170" show-overflow-tooltip />
            <el-table-column prop="userKey" label="userKey" min-width="190" show-overflow-tooltip />
            <el-table-column label="类型" width="130">
              <template #default="{ row }"><el-tag>{{ row.type || '-' }}</el-tag></template>
            </el-table-column>
            <el-table-column prop="amount" label="变动" width="90" />
            <el-table-column prop="balanceAfter" label="余额" width="90" />
            <el-table-column prop="reason" label="原因" min-width="260" show-overflow-tooltip />
            <el-table-column prop="jobId" label="jobId" min-width="190" show-overflow-tooltip />
          </el-table>
          <EmptyState v-if="!logs.length" description="暂无额度流水" />
        </article>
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
