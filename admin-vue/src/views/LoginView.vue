<template>
  <section class="login-screen">
    <div class="login-hero">
      <p class="kicker">SnapDoodle Operations</p>
      <h1>运营控制台</h1>
      <p>集中处理用户、额度、生成任务、灵感卡、商业化和模型配置，面向日常运营与问题排查。</p>
    </div>

    <el-card class="login-card" shadow="never">
      <template #header>
        <div>
          <p class="kicker">SnapDoodle Admin</p>
          <h2>登录管理后台</h2>
        </div>
      </template>
      <el-form class="form-stack" label-position="top" @submit.prevent="submit">
        <el-form-item label="管理令牌">
          <el-input v-model="form.token" type="password" show-password autocomplete="current-password" />
        </el-form-item>
        <el-collapse>
          <el-collapse-item title="高级连接配置" name="connection">
            <el-form-item label="CloudBase 环境">
              <el-input v-model="form.envId" />
            </el-form-item>
            <el-form-item label="后台接口">
              <el-input v-model="form.apiUrl" />
            </el-form-item>
          </el-collapse-item>
        </el-collapse>
        <el-button type="primary" size="large" :loading="store.loading" @click="submit">登录后台</el-button>
      </el-form>
    </el-card>
  </section>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAdminStore } from '@/stores/adminStore'

const router = useRouter()
const route = useRoute()
const store = useAdminStore()
const form = reactive({
  envId: store.envId,
  apiUrl: store.apiUrl,
  token: store.token
})

async function submit() {
  try {
    await store.login(form)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/overview'
    router.replace(redirect)
  } catch (err) {
    ElMessage.error(err instanceof Error ? err.message : String(err))
  }
}
</script>
