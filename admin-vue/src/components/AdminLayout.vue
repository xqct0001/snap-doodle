<template>
  <div class="control-admin-shell">
    <aside class="control-sidebar">
      <div class="brand">
        <span class="brand-mark">SD</span>
        <div>
          <strong>SnapDoodle</strong>
          <em>Operations</em>
        </div>
      </div>

      <el-menu class="side-menu" :default-active="route.path" router>
        <div v-for="section in navSections" :key="section.label" class="nav-section">
          <p class="nav-section-title">{{ section.label }}</p>
          <el-menu-item v-for="item in section.items" :key="item.path" :index="item.path">
            <el-icon><component :is="item.icon" /></el-icon>
            <span>{{ item.label }}</span>
          </el-menu-item>
        </div>
      </el-menu>
    </aside>

    <section class="control-workbench">
      <header class="control-topbar">
        <div class="control-titlebar">
          <span class="ops-eyebrow">{{ currentPageHeader.kicker }}</span>
          <h1>{{ currentPageHeader.title }}</h1>
          <p>{{ currentPageHeader.description }}</p>
        </div>
        <div class="control-topbar-actions">
          <span class="control-env-chip" :title="store.envId">
            <i />
            {{ store.envId }}
          </span>
          <el-button :icon="Setting" @click="settingsDrawerVisible = true">连接设置</el-button>
          <el-button :icon="Refresh" @click="$emit('refresh')">刷新</el-button>
          <el-button :icon="SwitchButton" @click="logout">退出</el-button>
        </div>
      </header>

      <el-alert
        v-if="store.lastError"
        class="page-alert"
        type="error"
        :title="store.lastError"
        show-icon
        :closable="false"
      />

      <main class="control-stage" v-loading="store.loading">
        <slot />
      </main>
    </section>

    <el-drawer v-model="settingsDrawerVisible" class="connection-drawer control-drawer" size="420px" title="连接设置">
      <el-form class="drawer-form" label-position="top" @submit.prevent>
        <el-form-item label="CloudBase 环境">
          <el-input v-model="settings.envId" />
        </el-form-item>
        <el-form-item label="后台接口">
          <el-input v-model="settings.apiUrl" />
        </el-form-item>
        <el-form-item label="管理令牌">
          <el-input v-model="settings.token" type="password" show-password />
        </el-form-item>
        <el-button type="primary" @click="saveSettings">保存连接</el-button>
      </el-form>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Collection,
  CreditCard,
  DataAnalysis,
  Files,
  Grid,
  List,
  Money,
  Refresh,
  Setting,
  SwitchButton,
  Tickets,
  User
} from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useAdminStore } from '@/stores/adminStore'

defineEmits<{ refresh: [] }>()

const route = useRoute()
const router = useRouter()
const store = useAdminStore()
const settingsDrawerVisible = ref(false)

const settings = reactive({
  envId: store.envId,
  apiUrl: store.apiUrl,
  token: store.token
})

const pageTitleConfig: Record<string, { kicker: string; title: string; description: string }> = {
  '/overview': {
    kicker: 'Operations Control',
    title: '运营总览',
    description: '把用户、生成、额度、商业化和模型运行状态收敛到一个干净的运营面板。'
  },
  '/users': {
    kicker: 'User Operations',
    title: '用户运营',
    description: '快速发现异常用户、判断风险与价值，并完成冻结、备注和额度调整。'
  },
  '/credits': {
    kicker: 'Credit Ledger',
    title: '额度账本',
    description: '按用户和流水类型定位扣费、退款、恢复和人工调整记录。'
  },
  '/jobs': {
    kicker: 'Generation Queue',
    title: '生成任务',
    description: '按用户、风格和状态定位任务，Prompt、错误和原始 JSON 统一放进详情抽屉。'
  },
  '/analytics': {
    kicker: 'AI Operations',
    title: 'AI 运营分析',
    description: '用统一的分析面板观察风格热度、模型使用、成功率和 AI 报告状态。'
  },
  '/catalog': {
    kicker: 'Content Studio',
    title: '灵感卡运营台',
    description: '维护灵感卡目录、分类、封面、示例图和发布状态。'
  },
  '/payments': {
    kicker: 'Commerce Desk',
    title: '套餐与订单',
    description: '套餐维护、订单查询和草稿创建分成稳定的商业化操作台。'
  },
  '/models': {
    kicker: 'Model Runtime',
    title: '模型配置中心',
    description: '供应商、接口模板、连接测试和运行切换分区管理，避免配置项堆叠和误操作。'
  },
  '/audit': {
    kicker: 'Audit Trail',
    title: '后台审计日志',
    description: '按时间回看后台关键操作，点击事件查看目标、管理员和原始审计载荷。'
  }
}

const currentPageHeader = computed(() => pageTitleConfig[route.path] || pageTitleConfig['/overview'])

const navSections = [
  {
    label: '运营',
    items: [
      { path: '/overview', label: '运营总览', icon: Grid },
      { path: '/users', label: '用户运营', icon: User },
      { path: '/credits', label: '额度账本', icon: Tickets },
      { path: '/jobs', label: '生成任务', icon: List },
      { path: '/analytics', label: 'AI 运营分析', icon: DataAnalysis }
    ]
  },
  {
    label: '内容',
    items: [
      { path: '/catalog', label: '灵感卡', icon: Collection }
    ]
  },
  {
    label: '商业化',
    items: [
      { path: '/payments', label: '套餐订单', icon: Money }
    ]
  },
  {
    label: '系统',
    items: [
      { path: '/models', label: '模型配置', icon: Files },
      { path: '/audit', label: '审计日志', icon: CreditCard }
    ]
  }
]

function saveSettings() {
  store.saveSession(settings)
  settingsDrawerVisible.value = false
  ElMessage.success('连接配置已保存')
}

function logout() {
  store.logout()
  router.replace('/login')
}
</script>
