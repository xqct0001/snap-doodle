<template>
  <AdminLayout @refresh="loadUsers">
    <template #topbar>
      <div class="ops-page-header">
        <div>
          <h2>用户运营工作台</h2>
          <p>面向运营处理：快速发现异常用户、判断风险与价值，并完成冻结、备注、额度调整。</p>
        </div>
      </div>
    </template>

    <div class="ops-page user-ops-page">
      <MetricGrid :items="metrics" />

      <section class="surface ops-filter-panel user-filter-panel">
        <div class="user-filter-main">
          <el-input
            class="user-filter-search"
            v-model="filters.keyword"
            clearable
            placeholder="搜昵称 / userKey / openId / unionId"
            @keyup.enter="loadUsers"
          />
          <div class="quick-filter-row" aria-label="快捷筛选">
            <el-button
              v-for="item in quickFilterOptions"
              :key="item.value"
              size="small"
              :type="filters.quickFilter === item.value ? 'primary' : 'default'"
              @click="setQuickFilter(item.value)"
            >
              {{ item.label }}
            </el-button>
          </div>
          <div class="user-filter-controls">
            <el-select v-model="filters.status" clearable placeholder="用户状态">
              <el-option label="全部状态" value="" />
              <el-option label="正常" value="active" />
              <el-option label="已冻结" value="frozen" />
            </el-select>
            <el-select v-model="filters.sortBy" placeholder="最近登录排序">
              <el-option label="最近登录" value="lastLoginAt" />
              <el-option label="最近更新" value="updatedAt" />
              <el-option label="注册时间" value="createdAt" />
              <el-option label="剩余额度" value="creditsBalance" />
              <el-option label="生成请求" value="totalJobs" />
            </el-select>
            <el-segmented v-model="filters.sortOrder" :options="sortOptions" />
            <div class="ops-filter-actions">
              <el-button @click="resetFilters">重置</el-button>
              <el-button type="primary" @click="loadUsers">查询</el-button>
            </div>
          </div>
        </div>
      </section>

      <section class="surface ops-table-panel user-ops-workspace">
        <div class="panel-head user-ops-head">
          <div>
            <h2>用户列表</h2>
            <p class="muted">按风险标签和运营状态定位需要处理的用户。</p>
          </div>
          <el-tag>{{ visibleUsers.length }} / {{ total }} users</el-tag>
        </div>

        <div class="panel-body">
          <el-table
            class="ops-data-table user-ops-table"
            :data="visibleUsers"
            height="calc(100vh - 360px)"
            row-key="userKey"
            @row-click="handleRowClick"
          >
            <el-table-column label="用户" min-width="238">
              <template #default="{ row }">
                <div class="user-cell">
                  <el-avatar :size="40" :src="avatarUrl(row)">{{ userInitial(row) }}</el-avatar>
                  <div class="user-cell-main">
                    <strong class="ops-strong" :title="userDisplayName(row)">{{ userDisplayName(row) }}</strong>
                    <div class="id-line" :title="row.userKey">
                      <span>userKey {{ shortId(row.userKey, 8, 6) }}</span>
                      <el-button text size="small" @click.stop="copyText(row.userKey)">复制</el-button>
                    </div>
                    <div class="id-line" :title="openIdText(row)">
                      <span>openId {{ shortId(openIdText(row), 8, 6) }}</span>
                      <el-button text size="small" @click.stop="copyText(openIdText(row))">复制</el-button>
                    </div>
                  </div>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="状态 / 标签" min-width="190">
              <template #default="{ row }">
                <div class="tag-stack">
                  <el-tag :type="statusTagType(row.status)">{{ statusLabel(row.status) }}</el-tag>
                  <div class="user-risk-tags">
                    <span
                      v-for="tag in tagsFor(row)"
                      :key="tag"
                      class="risk-tag"
                      :class="riskTagClass(tag)"
                    >
                      {{ tag }}
                    </span>
                    <span v-if="!tagsFor(row).length" class="risk-tag risk-success">正常</span>
                  </div>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="额度" min-width="150">
              <template #default="{ row }">
                <div class="credit-stack">
                  <strong>{{ numberValue(row.creditsBalance) }}</strong>
                  <span>累计发放 {{ numberValue(row.creditsGranted) }}</span>
                  <span>累计消耗 {{ numberValue(row.creditsUsed) }}</span>
                  <el-progress :percentage="creditUsedPercent(row)" :show-text="false" :stroke-width="5" />
                </div>
              </template>
            </el-table-column>

            <el-table-column label="生成表现" min-width="140">
              <template #default="{ row }">
                <div class="generation-stack">
                  <strong>{{ numberValue(row.successJobs) }} / {{ numberValue(row.totalJobs) }}</strong>
                  <span>失败率 {{ userFailureRate(row) }}</span>
                  <span :title="failureReason(row)">最近失败 {{ shortId(failureReason(row), 10, 8) }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="最近登录" min-width="136">
              <template #default="{ row }">
                <span>{{ formatAdminDate(row.lastLoginAt || row.updatedAt || row.createdAt) }}</span>
              </template>
            </el-table-column>

            <el-table-column label="操作" width="188" fixed="right">
              <template #default="{ row }">
                <div class="row-actions">
                  <el-button text type="primary" @click.stop="openUserDrawer(row, 'overview')">详情</el-button>
                  <el-button text type="primary" @click.stop="openUserDrawer(row, 'actions')">调额</el-button>
                  <el-button text type="primary" @click.stop="openUserDrawer(row, 'actions')">备注</el-button>
                  <el-button text :type="isFrozen(row) ? 'success' : 'danger'" @click.stop="toggleFreeze(row)">
                    {{ isFrozen(row) ? '解冻' : '冻结' }}
                  </el-button>
                </div>
              </template>
            </el-table-column>
          </el-table>

          <div class="ops-table-footer user-table-footer">
            <span class="muted">第 {{ filters.page }} 页，已加载 {{ users.length }} / {{ total }} 个用户</span>
            <el-pagination
              v-model:current-page="filters.page"
              v-model:page-size="filters.pageSize"
              layout="sizes, prev, pager, next, total"
              :page-sizes="[20, 30, 50, 100]"
              :total="total"
              @current-change="loadUsers"
              @size-change="loadUsers"
            />
          </div>

          <EmptyState v-if="!visibleUsers.length" description="暂无符合筛选条件的用户" />
        </div>
      </section>

      <el-drawer
        v-model="drawerVisible"
        class="user-ops-drawer"
        size="760px"
        :title="detail.user ? userDisplayName(detail.user) : '用户详情'"
      >
        <template v-if="detail.user">
          <div class="user-drawer-summary">
            <el-avatar :size="56" :src="avatarUrl(detail.user)">{{ userInitial(detail.user) }}</el-avatar>
            <div>
              <h3>{{ userDisplayName(detail.user) }}</h3>
              <p>{{ userIdentityLine(detail.user) }}</p>
            </div>
            <el-tag :type="statusTagType(detail.user.status)">{{ statusLabel(detail.user.status) }}</el-tag>
          </div>

          <div class="drawer-action-bar">
            <el-button :type="isFrozen(detail.user) ? 'success' : 'danger'" @click="toggleFreeze(detail.user)">
              {{ isFrozen(detail.user) ? '解冻用户' : '冻结用户' }}
            </el-button>
            <el-button type="primary" @click="activeDetailTab = 'actions'">调整额度</el-button>
            <el-button @click="activeDetailTab = 'actions'">添加备注</el-button>
            <el-button @click="activeDetailTab = 'jobs'">查看任务</el-button>
            <el-button @click="activeDetailTab = 'orders'">查看订单</el-button>
          </div>

          <div class="ops-detail-kpis">
            <div><span>剩余额度</span><strong>{{ numberValue(detail.user.creditsBalance) }}</strong></div>
            <div><span>成功 / 请求</span><strong>{{ numberValue(detail.user.successJobs) }} / {{ numberValue(detail.user.totalJobs) }}</strong></div>
            <div><span>失败率</span><strong>{{ userFailureRate(detail.user) }}</strong></div>
          </div>

          <el-tabs v-model="activeDetailTab" class="user-detail-tabs">
            <el-tab-pane label="运营概览" name="overview">
              <section class="detail-section">
                <h3>基础信息</h3>
                <el-descriptions :column="1" border>
                  <el-descriptions-item label="昵称">{{ userDisplayName(detail.user) }}</el-descriptions-item>
                  <el-descriptions-item label="userKey">{{ cleanText(detail.user.userKey) }}</el-descriptions-item>
                  <el-descriptions-item label="openId">{{ openIdText(detail.user) }}</el-descriptions-item>
                  <el-descriptions-item label="unionId">{{ unionIdText(detail.user) }}</el-descriptions-item>
                  <el-descriptions-item label="注册时间">{{ formatAdminDate(detail.user.createdAt) }}</el-descriptions-item>
                  <el-descriptions-item label="最近登录">{{ formatAdminDate(detail.user.lastLoginAt || detail.user.updatedAt || detail.user.createdAt) }}</el-descriptions-item>
                </el-descriptions>
              </section>

              <section class="detail-section">
                <h3>额度信息</h3>
                <div class="detail-metric-grid">
                  <div><span>剩余额度</span><strong>{{ numberValue(detail.user.creditsBalance) }}</strong></div>
                  <div><span>累计发放</span><strong>{{ numberValue(detail.user.creditsGranted) }}</strong></div>
                  <div><span>累计消耗</span><strong>{{ numberValue(detail.user.creditsUsed) }}</strong></div>
                </div>
              </section>

              <section class="detail-section">
                <h3>生成表现</h3>
                <div class="detail-metric-grid">
                  <div><span>成功数</span><strong>{{ numberValue(detail.user.successJobs) }}</strong></div>
                  <div><span>请求数</span><strong>{{ numberValue(detail.user.totalJobs) }}</strong></div>
                  <div><span>失败率</span><strong>{{ userFailureRate(detail.user) }}</strong></div>
                </div>
                <p class="remark-box">最近失败原因：{{ failureReason(detail.user) }}</p>
              </section>

              <section class="detail-section">
                <h3>最近行为</h3>
                <div v-if="recentActivities.length" class="activity-list">
                  <div v-for="item in recentActivities" :key="item.key" class="activity-item">
                    <strong>{{ item.title }}</strong>
                    <span>{{ item.detail }}</span>
                    <em>{{ item.time }}</em>
                  </div>
                </div>
                <p v-else class="muted">-</p>
              </section>

              <section class="detail-section">
                <h3>运营备注</h3>
                <p class="remark-box">{{ cleanText(detail.user.remark) }}</p>
              </section>

              <section class="detail-section">
                <h3>审计记录</h3>
                <div v-if="detail.auditLogs.length" class="activity-list">
                  <div v-for="item in detail.auditLogs.slice(0, 5)" :key="recordText(item, ['id', 'createdAt', 'action'])" class="activity-item">
                    <strong>{{ recordText(item, ['action', 'type']) }}</strong>
                    <span>{{ recordText(item, ['remark', 'reason', 'operator']) }}</span>
                    <em>{{ formatAdminDate(recordText(item, ['createdAt', 'updatedAt'])) }}</em>
                  </div>
                </div>
                <p v-else class="muted">-</p>
              </section>
            </el-tab-pane>

            <el-tab-pane label="生成任务" name="jobs">
              <div class="toolbar compact-toolbar">
                <el-select v-model="jobStatus" clearable placeholder="任务状态">
                  <el-option label="SUCCESS" value="SUCCESS" />
                  <el-option label="FAILED" value="FAILED" />
                  <el-option label="PROCESSING" value="PROCESSING" />
                  <el-option label="PENDING" value="PENDING" />
                  <el-option label="BLOCKED" value="BLOCKED" />
                </el-select>
                <el-button @click="loadUserJobs">刷新记录</el-button>
              </div>
              <el-table :data="detail.jobs" height="260">
                <el-table-column label="jobId" min-width="180">
                  <template #default="{ row }"><span :title="row.jobId">{{ shortId(row.jobId, 12, 8) }}</span></template>
                </el-table-column>
                <el-table-column label="状态" width="110">
                  <template #default="{ row }"><el-tag :type="tagType(row.status)">{{ cleanText(row.status) }}</el-tag></template>
                </el-table-column>
                <el-table-column label="styleId" min-width="120">
                  <template #default="{ row }">{{ cleanText(row.styleId) }}</template>
                </el-table-column>
                <el-table-column label="时间" min-width="150">
                  <template #default="{ row }">{{ formatAdminDate(row.createdAt) }}</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>

            <el-tab-pane label="额度流水" name="credits">
              <el-table :data="detail.creditLogs" height="280">
                <el-table-column label="类型" width="120">
                  <template #default="{ row }">{{ recordText(row, ['type']) }}</template>
                </el-table-column>
                <el-table-column label="变动" width="90">
                  <template #default="{ row }">{{ recordText(row, ['amount']) }}</template>
                </el-table-column>
                <el-table-column label="余额" width="90">
                  <template #default="{ row }">{{ recordText(row, ['balanceAfter', 'balance']) }}</template>
                </el-table-column>
                <el-table-column label="原因" min-width="180">
                  <template #default="{ row }">{{ recordText(row, ['reason']) }}</template>
                </el-table-column>
                <el-table-column label="时间" min-width="150">
                  <template #default="{ row }">{{ formatAdminDate(recordText(row, ['createdAt', 'updatedAt'])) }}</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>

            <el-tab-pane label="支付订单" name="orders">
              <el-table :data="detail.orders" height="280">
                <el-table-column label="orderId" min-width="180">
                  <template #default="{ row }"><span :title="recordText(row, ['orderId'])">{{ shortId(recordText(row, ['orderId']), 12, 8) }}</span></template>
                </el-table-column>
                <el-table-column label="planId" width="120">
                  <template #default="{ row }">{{ recordText(row, ['planId']) }}</template>
                </el-table-column>
                <el-table-column label="状态" width="100">
                  <template #default="{ row }">{{ recordText(row, ['status']) }}</template>
                </el-table-column>
                <el-table-column label="时间" min-width="150">
                  <template #default="{ row }">{{ formatAdminDate(recordText(row, ['createdAt', 'updatedAt'])) }}</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>

            <el-tab-pane label="运营操作" name="actions">
              <div class="user-action-grid">
                <section class="sub-surface">
                  <h3>状态与备注</h3>
                  <el-form label-position="top" @submit.prevent>
                    <el-form-item label="用户状态">
                      <el-select v-model="statusForm.status">
                        <el-option label="正常" value="active" />
                        <el-option label="已冻结" value="frozen" />
                      </el-select>
                    </el-form-item>
                    <el-form-item label="运营备注">
                      <el-input v-model="statusForm.remark" type="textarea" :rows="4" maxlength="240" show-word-limit />
                    </el-form-item>
                    <div class="inline-actions">
                      <el-button type="primary" @click="updateUserStatus">保存状态</el-button>
                      <el-button @click="updateUserRemark">仅保存备注</el-button>
                    </div>
                  </el-form>
                </section>

                <section class="ops-danger-zone">
                  <h3>额度调整</h3>
                  <el-form label-position="top" @submit.prevent>
                    <el-form-item label="调整数量">
                      <el-input-number v-model="creditForm.amount" :min="-1000" :max="1000" />
                    </el-form-item>
                    <el-form-item label="调整原因">
                      <el-input v-model="creditForm.reason" maxlength="240" />
                    </el-form-item>
                    <p class="muted">{{ creditIntentText(creditForm.amount) }}</p>
                    <el-button type="primary" @click="adjustCredits">提交额度调整</el-button>
                  </el-form>
                </section>
              </div>
            </el-tab-pane>
          </el-tabs>
        </template>
        <EmptyState v-else description="选择一个用户查看详情" />
      </el-drawer>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import AdminLayout from '@/components/AdminLayout.vue'
import EmptyState from '@/components/EmptyState.vue'
import MetricGrid from '@/components/MetricGrid.vue'
import { useAdminStore } from '@/stores/adminStore'
import type { AdminJob, AdminUser } from '@/types'
import { tagType } from './helpers'
import {
  buildUserListPayload,
  buildUserMetrics,
  buildUserRiskTags,
  cleanText,
  creditIntentText,
  filterUsersByQuickFilter,
  formatAdminDate,
  numberValue,
  riskTagClass,
  shortId,
  statusLabel,
  statusTagType,
  userDisplayName,
  userFailureRate,
  userIdentityLine,
  type QuickUserFilter,
  type SortOrder,
  type UserRiskTag,
  type UserSortField
} from './userManagement'

interface UserDetail {
  user: AdminUser | null
  jobs: AdminJob[]
  creditLogs: Record<string, unknown>[]
  orders: Record<string, unknown>[]
  auditLogs: Record<string, unknown>[]
}

interface ActivityItem {
  key: string
  title: string
  detail: string
  time: string
}

const store = useAdminStore()
const users = ref<AdminUser[]>([])
const total = ref(0)
const drawerVisible = ref(false)
const activeDetailTab = ref('overview')
const jobStatus = ref('')
const detail = reactive<UserDetail>({ user: null, jobs: [], creditLogs: [], orders: [], auditLogs: [] })
const filters = reactive({
  keyword: '',
  status: '',
  quickFilter: 'all' as QuickUserFilter,
  page: 1,
  pageSize: 30,
  sortBy: 'lastLoginAt' as UserSortField,
  sortOrder: 'desc' as SortOrder
})
const statusForm = reactive({ status: 'active', remark: '' })
const creditForm = reactive({ amount: 1, reason: 'admin adjustment' })
const sortOptions = [
  { label: '降序', value: 'desc' },
  { label: '升序', value: 'asc' }
]
const quickFilterOptions: Array<{ label: string; value: QuickUserFilter }> = [
  { label: '全部用户', value: 'all' },
  { label: '待处理', value: 'pending' },
  { label: '高失败率', value: 'highFailure' },
  { label: '额度不足', value: 'lowCredits' },
  { label: '无 unionId', value: 'missingUnionId' },
  { label: '已冻结', value: 'frozen' }
]

const visibleUsers = computed(() => filterUsersByQuickFilter(users.value, filters.quickFilter))
const metricSummary = computed(() => buildUserMetrics(users.value, total.value))
const metrics = computed(() => [
  { label: '用户总数', value: metricSummary.value.totalUsers },
  { label: '待处理用户', value: metricSummary.value.pendingUsers },
  { label: '额度风险', value: metricSummary.value.creditRisk },
  { label: '高失败率', value: metricSummary.value.highFailure },
  { label: '今日生成', value: metricSummary.value.todayJobs }
])

const recentActivities = computed<ActivityItem[]>(() => {
  const jobs = detail.jobs.slice(0, 5).map((job) => ({
    key: `job-${job.jobId || job.createdAt || Math.random()}`,
    title: `生成任务 ${cleanText(job.status)}`,
    detail: cleanText(job.styleId || job.errorMessage || job.prompt),
    time: formatAdminDate(job.createdAt || job.updatedAt)
  }))
  const credits = detail.creditLogs.slice(0, 5).map((log) => ({
    key: `credit-${recordText(log, ['id', 'createdAt', 'reason'])}`,
    title: `额度流水 ${recordText(log, ['type'])}`,
    detail: `${recordText(log, ['amount'])} / ${recordText(log, ['reason'])}`,
    time: formatAdminDate(recordText(log, ['createdAt', 'updatedAt']))
  }))
  return [...jobs, ...credits]
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
    .slice(0, 5)
})

async function loadUsers() {
  const res = await store.call<{ users: AdminUser[]; total?: number; page?: number; pageSize?: number }>('listUsers', buildUserListPayload(filters))
  users.value = res.users || []
  total.value = res.total || users.value.length
  filters.page = res.page || filters.page
  filters.pageSize = res.pageSize || filters.pageSize
}

function resetFilters() {
  Object.assign(filters, {
    keyword: '',
    status: '',
    quickFilter: 'all',
    page: 1,
    pageSize: 30,
    sortBy: 'lastLoginAt',
    sortOrder: 'desc'
  })
  void loadUsers()
}

function setQuickFilter(value: QuickUserFilter) {
  filters.quickFilter = value
}

async function openUserDrawer(row: AdminUser, tab = 'overview') {
  activeDetailTab.value = tab
  drawerVisible.value = true
  await loadUserDetail(row.userKey)
}

function handleRowClick(row: AdminUser) {
  void openUserDrawer(row)
}

async function loadUserDetail(userKey: string) {
  const res = await store.call<UserDetail>('getUserDetail', { userKey, relatedPageSize: 30 })
  Object.assign(detail, {
    user: res.user || null,
    jobs: res.jobs || [],
    creditLogs: res.creditLogs || [],
    orders: res.orders || [],
    auditLogs: res.auditLogs || []
  })
  statusForm.status = detail.user?.status || 'active'
  statusForm.remark = detail.user?.remark || ''
  creditForm.amount = 1
  creditForm.reason = 'admin adjustment'
}

async function loadUserJobs() {
  if (!detail.user) return
  const res = await store.call<{ jobs: AdminJob[] }>('listUserJobs', {
    userKey: detail.user.userKey,
    status: jobStatus.value,
    page: 1,
    pageSize: 30
  })
  detail.jobs = res.jobs || []
}

async function updateUserStatus() {
  if (!detail.user) return
  const res = await store.call<UserDetail>('updateUserStatus', {
    userKey: detail.user.userKey,
    status: statusForm.status,
    remark: statusForm.remark
  })
  Object.assign(detail, res)
  ElMessage.success('用户状态已更新')
  await loadUsers()
}

async function updateUserRemark() {
  if (!detail.user) return
  const res = await store.call<UserDetail>('updateUserRemark', {
    userKey: detail.user.userKey,
    remark: statusForm.remark
  })
  Object.assign(detail, res)
  ElMessage.success('用户备注已更新')
  await loadUsers()
}

async function adjustCredits() {
  if (!detail.user) return
  const res = await store.call<UserDetail>('adjustUserCredits', {
    userKey: detail.user.userKey,
    amount: creditForm.amount,
    reason: creditForm.reason
  })
  Object.assign(detail, res)
  creditForm.amount = 1
  creditForm.reason = 'admin adjustment'
  ElMessage.success('额度已调整并写入流水')
  await loadUsers()
}

async function toggleFreeze(user: AdminUser) {
  const nextStatus = isFrozen(user) ? 'active' : 'frozen'
  const res = await store.call<UserDetail>('updateUserStatus', {
    userKey: user.userKey,
    status: nextStatus,
    remark: user.userKey === detail.user?.userKey ? statusForm.remark : user.remark || ''
  })
  if (user.userKey === detail.user?.userKey) {
    Object.assign(detail, res)
    statusForm.status = nextStatus
  }
  ElMessage.success(nextStatus === 'frozen' ? '用户已冻结' : '用户已解冻')
  await loadUsers()
}

function tagsFor(user: AdminUser): UserRiskTag[] {
  return buildUserRiskTags(user)
}

function isFrozen(user: AdminUser): boolean {
  return user.status === 'frozen' || user.status === 'disabled'
}

function avatarUrl(user: AdminUser): string {
  return cleanText(user.avatarUrl || user.profile?.avatarUrl, '')
}

function userInitial(user: AdminUser): string {
  return userDisplayName(user).slice(0, 1).toUpperCase()
}

function openIdText(user: AdminUser): string {
  return cleanText(user.openId || user.openIdMasked)
}

function unionIdText(user: AdminUser): string {
  return cleanText(user.unionId || user.unionIdMasked)
}

function failureReason(user: AdminUser): string {
  return cleanText(user.lastFailureReason || user.lastError)
}

function creditUsedPercent(user: AdminUser): number {
  const granted = numberValue(user.creditsGranted)
  if (!granted) return 0
  return Math.max(0, Math.min(100, Math.round((numberValue(user.creditsUsed) / granted) * 100)))
}

function recordText(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = cleanText(record[key])
    if (value !== '-') return value
  }
  return '-'
}

async function copyText(value: unknown) {
  const text = cleanText(value)
  if (text === '-') return
  await navigator.clipboard?.writeText(text)
  ElMessage.success('已复制')
}

onMounted(loadUsers)
</script>
