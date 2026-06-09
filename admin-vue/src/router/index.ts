import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { useAdminStore } from '@/stores/adminStore'
import { resolveAdminRedirect } from './guards'

export const adminRoutes: RouteRecordRaw[] = [
  { path: '/', redirect: '/overview' },
  { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { public: true, title: '登录' } },
  { path: '/overview', name: 'overview', component: () => import('@/views/OverviewView.vue'), meta: { title: '运营总览' } },
  { path: '/catalog', name: 'catalog', component: () => import('@/views/CatalogView.vue'), meta: { title: '灵感卡运营台' } },
  { path: '/users', name: 'users', component: () => import('@/views/UsersView.vue'), meta: { title: '用户管理' } },
  { path: '/credits', name: 'credits', component: () => import('@/views/CreditsView.vue'), meta: { title: '额度账本' } },
  { path: '/jobs', name: 'jobs', component: () => import('@/views/JobsView.vue'), meta: { title: '生成任务' } },
  { path: '/payments', name: 'payments', component: () => import('@/views/PaymentsView.vue'), meta: { title: '套餐订单' } },
  { path: '/models', name: 'models', component: () => import('@/views/ModelsView.vue'), meta: { title: '模型配置' } },
  { path: '/analytics', name: 'analytics', component: () => import('@/views/AnalyticsView.vue'), meta: { title: 'AI 运营分析' } },
  { path: '/audit', name: 'audit', component: () => import('@/views/AuditView.vue'), meta: { title: '审计日志' } },
  { path: '/:pathMatch(.*)*', redirect: '/overview' }
]

export const router = createRouter({
  history: createWebHashHistory(),
  routes: adminRoutes
})

router.beforeEach((to) => {
  const store = useAdminStore()
  const redirectValue = typeof to.query.redirect === 'string' ? to.query.redirect : ''
  const redirect = resolveAdminRedirect(to.path, store.token, to.fullPath, redirectValue)
  if (redirect && redirect !== to.path) return redirect
  return true
})
