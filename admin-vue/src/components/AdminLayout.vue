<template>
  <div class="admin-shell">
    <aside class="admin-sidebar">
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

    <section class="admin-main">
      <header class="topbar">
        <div class="topbar-heading">
          <slot name="topbar">
            <p class="kicker">Operations Console</p>
            <h1>{{ route.meta.title || 'SnapDoodle Admin' }}</h1>
          </slot>
        </div>
        <div class="topbar-actions">
          <span class="connection-status">
            <i />
            {{ store.envId }}
          </span>
          <el-popover placement="bottom-end" width="420" trigger="click">
            <template #reference>
              <el-button :icon="Setting">连接设置</el-button>
            </template>
            <el-form label-position="top" @submit.prevent>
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
          </el-popover>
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

      <main class="page-content" v-loading="store.loading">
        <slot />
      </main>
    </section>
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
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

const settings = reactive({
  envId: store.envId,
  apiUrl: store.apiUrl,
  token: store.token
})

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
  ElMessage.success('连接配置已保存')
}

function logout() {
  store.logout()
  router.replace('/login')
}
</script>
