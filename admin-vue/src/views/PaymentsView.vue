<template>
  <AdminLayout @refresh="load">
    <template #topbar>
      <div class="ops-lab-topbar">
        <span>Commerce Desk</span>
        <em>{{ plans.length }} plans · {{ orders.length }} orders</em>
      </div>
    </template>

    <div class="ops-page ops-lab-page commerce-lab-page">
      <section class="lab-hero">
        <div>
          <span class="lab-kicker">Commercial Console</span>
          <h1>套餐与订单</h1>
          <p>左侧维护套餐，右侧处理订单查询和草稿创建；真实支付状态与后台草稿操作分区显示。</p>
        </div>
        <el-button type="primary" @click="load">刷新商业化数据</el-button>
      </section>

      <section class="lab-metrics">
        <article v-for="item in metrics" :key="item.label" class="lab-metric">
          <span>{{ item.label }}</span>
          <strong>{{ item.value }}</strong>
          <small>{{ item.hint }}</small>
        </article>
      </section>

      <section class="lab-grid commerce-lab-grid">
        <article class="lab-panel commerce-plan-panel">
          <div class="lab-panel-head">
            <div>
              <span class="lab-kicker">Plan Studio</span>
              <h2>套餐配置</h2>
            </div>
            <div class="inline-actions">
              <el-button @click="resetPlan">新建套餐</el-button>
              <el-button type="primary" @click="savePlan">保存套餐</el-button>
            </div>
          </div>
          <div class="lab-panel-body">
            <el-form label-position="top" @submit.prevent>
              <div class="lab-form-grid">
                <el-form-item label="planId"><el-input v-model="plan.planId" /></el-form-item>
                <el-form-item label="标题"><el-input v-model="plan.title" /></el-form-item>
                <el-form-item label="基础额度"><el-input-number v-model="plan.credits" :min="1" /></el-form-item>
                <el-form-item label="赠送额度"><el-input-number v-model="plan.bonusCredits" :min="0" /></el-form-item>
                <el-form-item label="价格（分）"><el-input-number v-model="plan.priceFen" :min="0" /></el-form-item>
                <el-form-item label="币种"><el-input v-model="plan.currency" /></el-form-item>
                <el-form-item label="排序"><el-input-number v-model="plan.sortOrder" /></el-form-item>
                <el-form-item label="状态">
                  <el-select v-model="plan.status">
                    <el-option label="启用" value="active" />
                    <el-option label="下架" value="archived" />
                  </el-select>
                </el-form-item>
              </div>
              <el-form-item label="描述"><el-input v-model="plan.description" type="textarea" :rows="2" /></el-form-item>
            </el-form>
            <el-table class="lab-data-table" :data="plans" height="260" @row-click="selectPlan">
              <el-table-column prop="planId" label="planId" min-width="130" show-overflow-tooltip />
              <el-table-column prop="title" label="标题" min-width="140" />
              <el-table-column prop="credits" label="额度" width="90" />
              <el-table-column prop="bonusCredits" label="赠送" width="90" />
              <el-table-column prop="priceFen" label="价格分" width="100" />
              <el-table-column label="状态" width="100"><template #default="{ row }"><el-tag :type="tagType(row.status)">{{ row.status || 'active' }}</el-tag></template></el-table-column>
              <el-table-column label="操作" width="100">
                <template #default="{ row }"><el-button text type="danger" @click.stop="archivePlan(row.planId)">下架</el-button></template>
              </el-table-column>
            </el-table>
            <EmptyState v-if="!plans.length" description="暂无套餐，保存套餐后会显示在这里" />
          </div>
        </article>

        <article class="lab-panel commerce-order-panel">
          <div class="lab-panel-head">
            <div>
              <span class="lab-kicker">Order Queue</span>
              <h2>订单队列</h2>
            </div>
            <el-button :disabled="!canCreateOrderDraft" :title="orderDraftTitle" @click="createOrderDraft">创建草稿订单</el-button>
          </div>
          <div class="lab-panel-body">
            <el-alert
              class="inline-alert"
              type="warning"
              :title="scaffoldMessage"
              show-icon
              :closable="false"
            />
            <div class="lab-filter-rack commerce-filter-rack">
              <el-input v-model="orderFilters.userKey" clearable placeholder="过滤 userKey" />
              <el-input v-model="orderFilters.planId" clearable placeholder="过滤 planId" />
              <el-select v-model="orderFilters.status" clearable placeholder="过滤状态">
                <el-option label="DRAFT" value="DRAFT" />
                <el-option label="PAID" value="PAID" />
                <el-option label="CLOSED" value="CLOSED" />
              </el-select>
              <el-button type="primary" @click="load">查询订单</el-button>
            </div>
            <div class="lab-filter-rack commerce-draft-rack">
              <el-input v-model="order.userKey" placeholder="草稿 userKey" />
              <el-input v-model="order.planId" placeholder="草稿 planId" />
              <el-input v-model="order.remark" placeholder="remark" />
            </div>
            <el-table class="lab-data-table" :data="orders" height="calc(100vh - 555px)" @row-click="openOrderDrawer">
              <el-table-column prop="orderId" label="orderId" min-width="180" show-overflow-tooltip />
              <el-table-column prop="userKey" label="userKey" min-width="160" show-overflow-tooltip />
              <el-table-column prop="planId" label="planId" width="130" />
              <el-table-column prop="status" label="状态" width="100" />
              <el-table-column prop="priceFen" label="价格分" width="100" />
              <el-table-column prop="credits" label="额度" width="90" />
              <el-table-column prop="createdAt" label="时间" min-width="180" show-overflow-tooltip />
            </el-table>
            <EmptyState v-if="!orders.length" description="暂无支付订单" />
          </div>
        </article>
      </section>

      <el-drawer v-model="orderDrawerVisible" class="payment-order-drawer" size="620px" title="订单详情">
        <div class="ops-drawer-body">
          <div v-if="selectedOrder" class="ops-detail-kpis">
            <div><span>订单</span><strong>{{ selectedOrder.orderId || '-' }}</strong></div>
            <div><span>状态</span><strong>{{ selectedOrder.status || '-' }}</strong></div>
            <div><span>额度</span><strong>{{ selectedOrder.credits || '-' }}</strong></div>
          </div>
          <pre class="ops-json-view">{{ prettyJson(selectedOrder) }}</pre>
        </div>
      </el-drawer>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AdminLayout from '@/components/AdminLayout.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useAdminStore } from '@/stores/adminStore'
import { buildPaymentOrderDraftPayload, buildPaymentPlanPayload } from './formPayloads'
import { asArray, asRecord, prettyJson, tagType } from './helpers'

const store = useAdminStore()
const plans = ref<Record<string, unknown>[]>([])
const orders = ref<Record<string, unknown>[]>([])
const scaffold = ref<Record<string, unknown> | null>(null)
const selectedOrder = ref<Record<string, unknown> | null>(null)
const orderDrawerVisible = ref(false)
const plan = reactive({ planId: '', title: '', description: '', credits: 30, bonusCredits: 0, priceFen: 0, currency: 'CNY', sortOrder: 100, status: 'active' })
const order = reactive({ userKey: '', planId: '', remark: '' })
const orderFilters = reactive({ userKey: '', planId: '', status: '' })
const metrics = computed(() => [
  { label: '套餐', value: plans.value.length, hint: '可售配置' },
  { label: '订单', value: orders.value.length, hint: '当前查询' },
  { label: '支付模型', value: String(scaffold.value?.provider || 'WECHAT_PAY'), hint: '后端供应商' },
  { label: '真实支付', value: scaffold.value?.canCreateRealPayment ? 'enabled' : 'scaffold', hint: '创建能力' }
])
const canCreateOrderDraft = computed(() => !!String(order.userKey || '').trim() && !!String(order.planId || '').trim())
const orderDraftTitle = computed(() => canCreateOrderDraft.value ? '' : '请先填写 userKey 和 planId')
const scaffoldMessage = computed(() => {
  const data = scaffold.value || {}
  const required = asArray<string>(data.requiredRuntime).join(' / ')
  return `${data.provider || 'WECHAT_PAY'} / ${data.status || 'reserved'}：${data.message || '真实微信支付创建仍为预留状态'}${required ? `；需要 ${required}` : ''}`
})

async function load() {
  const [planRes, orderRes, statusRes] = await Promise.all([
    store.call<{ plans: Record<string, unknown>[] }>('listPaymentPlans'),
    store.call<{ orders: Record<string, unknown>[] }>('listPaymentOrders', { ...orderFilters, pageSize: 50 }),
    store.call<Record<string, unknown>>('getPaymentScaffoldStatus')
  ])
  plans.value = planRes.plans || []
  orders.value = orderRes.orders || []
  scaffold.value = statusRes
}

function resetPlan() {
  Object.assign(plan, { planId: '', title: '', description: '', credits: 30, bonusCredits: 0, priceFen: 0, currency: 'CNY', sortOrder: 100, status: 'active' })
}

function selectPlan(row: Record<string, unknown>) {
  Object.assign(plan, {
    ...asRecord(row),
    bonusCredits: Number(row.bonusCredits || 0),
    currency: String(row.currency || 'CNY')
  })
  if (!order.planId && row.planId) order.planId = String(row.planId)
}

async function savePlan() {
  const saved = await store.call<Record<string, unknown>>('savePaymentPlan', { plan: buildPaymentPlanPayload(plan) })
  Object.assign(plan, saved)
  ElMessage.success('套餐已保存')
  await load()
}

async function archivePlan(planId: string) {
  await ElMessageBox.confirm(`确定下架套餐 ${planId}？`, '下架确认', { type: 'warning' })
  await store.call('archivePaymentPlan', { planId })
  ElMessage.success('套餐已下架')
  await load()
}

async function createOrderDraft() {
  if (!canCreateOrderDraft.value) {
    ElMessage.warning('请先填写 userKey 和 planId')
    return
  }
  await store.call('createPaymentOrderDraft', buildPaymentOrderDraftPayload(order))
  ElMessage.success('草稿订单已创建')
  await load()
}

function openOrderDrawer(row: Record<string, unknown>) {
  selectedOrder.value = row
  orderDrawerVisible.value = true
}

onMounted(load)
</script>
