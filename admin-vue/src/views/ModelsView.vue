<template>
  <AdminLayout @refresh="load">
    <div class="ops-page ops-page-models">
      <section class="ops-summary-strip model-inspector">
        <div>
          <span class="ops-eyebrow">Runtime Inventory</span>
          <strong>{{ providers.length }} providers · {{ profiles.length }} profiles</strong>
        </div>
        <el-tag type="success">active runtime</el-tag>
      </section>

      <section class="ops-panel">
        <div class="ops-panel-head">
          <div>
            <span class="ops-eyebrow">Provider Fleet</span>
            <h2>供应商清单</h2>
          </div>
          <el-button type="primary" @click="resetProvider">新增供应商</el-button>
        </div>
        <div class="ops-table-wrap">
          <el-table class="ops-data-table" :data="providers" @row-click="selectProvider">
            <el-table-column prop="providerId" label="providerId" min-width="150" show-overflow-tooltip />
            <el-table-column prop="name" label="名称" min-width="130" show-overflow-tooltip />
            <el-table-column label="状态" width="100">
              <template #default="{ row }"><el-tag :type="tagType(row.status)">{{ row.status || 'active' }}</el-tag></template>
            </el-table-column>
            <el-table-column label="当前" width="82">
              <template #default="{ row }"><el-tag v-if="row.isActive" type="success">当前</el-tag></template>
            </el-table-column>
            <el-table-column prop="defaultImageModel" label="默认模型" min-width="160" show-overflow-tooltip />
            <el-table-column label="Key" width="110">
              <template #default="{ row }">{{ row.hasApiKey ? row.apiKeyMasked || '已保存' : '未保存' }}</template>
            </el-table-column>
            <el-table-column label="操作" width="160">
              <template #default="{ row }">
                <el-button text @click.stop="testProvider(row.providerId)">测试</el-button>
                <el-button text type="danger" @click.stop="archiveProvider(row.providerId)">归档</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </section>

      <section class="ops-panel">
        <div class="ops-panel-head">
          <div>
            <span class="ops-eyebrow">Protocol Templates</span>
            <h2>接口模板</h2>
          </div>
          <el-button type="primary" @click="resetProfile">新建模板</el-button>
        </div>
        <div class="ops-table-wrap">
          <el-table class="ops-data-table" :data="profiles" @row-click="selectProfile">
            <el-table-column prop="profileId" label="profileId" min-width="150" show-overflow-tooltip />
            <el-table-column prop="protocolLabel" label="协议" min-width="200" show-overflow-tooltip />
            <el-table-column label="适配" width="110">
              <template #default="{ row }">
                <el-tag :type="row.adapterStatus === 'supported' ? 'success' : 'warning'">{{ row.adapterStatus }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="当前" width="82">
              <template #default="{ row }"><el-tag v-if="row.isActive" type="success">当前</el-tag></template>
            </el-table-column>
            <el-table-column label="操作" width="150">
              <template #default="{ row }">
                <el-button text @click.stop="activateProfile(row.profileId)">启用</el-button>
                <el-button text type="danger" @click.stop="archiveProfile(row.profileId)">归档</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </section>

      <section class="ops-panel">
        <div class="ops-panel-head">
          <div>
            <span class="ops-eyebrow">Provider Editor</span>
            <h2>供应商编辑</h2>
          </div>
          <div class="ops-inline-actions">
            <el-button type="primary" @click="saveProvider">保存供应商</el-button>
            <el-button type="success" @click="activateProvider">设为当前</el-button>
          </div>
        </div>
        <div class="ops-panel-body">
          <el-form label-position="top" @submit.prevent>
            <div class="ops-form-grid">
              <el-form-item label="providerId"><el-input v-model="provider.providerId" /></el-form-item>
              <el-form-item label="名称"><el-input v-model="provider.name" /></el-form-item>
              <el-form-item label="Base URL"><el-input v-model="provider.baseUrl" /></el-form-item>
              <el-form-item label="API Key">
                <el-input v-model="provider.apiKey" type="password" show-password :placeholder="apiKeyPlaceholder" />
              </el-form-item>
              <el-form-item label="默认图片模型"><el-input v-model="provider.defaultImageModel" /></el-form-item>
              <el-form-item label="AI 建卡模型"><el-input v-model="provider.analysisModel" /></el-form-item>
              <el-form-item label="排序"><el-input-number v-model="provider.sortOrder" /></el-form-item>
              <el-form-item label="状态">
                <el-select v-model="provider.status">
                  <el-option label="启用" value="active" />
                  <el-option label="归档" value="archived" />
                </el-select>
              </el-form-item>
            </div>
            <el-form-item label="可选图片模型"><el-input v-model="provider.models" type="textarea" :rows="3" /></el-form-item>
            <el-form-item label="全部模型缓存"><el-input v-model="provider.allModels" type="textarea" :rows="3" /></el-form-item>
            <el-form-item label="备注"><el-input v-model="provider.notes" type="textarea" :rows="2" /></el-form-item>
            <div class="ops-inline-actions">
              <el-button @click="discoverModels()">拉取并保存模型</el-button>
              <el-button @click="testProvider()">测试连接</el-button>
            </div>
          </el-form>
          <el-alert v-if="providerResult" class="inline-alert" type="info" :closable="false" show-icon :title="providerResultTitle" />
          <pre v-if="providerResult" class="json-view">{{ prettyJson(providerResult) }}</pre>
        </div>
      </section>

      <section class="ops-panel">
        <div class="ops-panel-head">
          <div>
            <span class="ops-eyebrow">Generation Protocol</span>
            <h2>接口模板编辑</h2>
          </div>
          <div class="ops-inline-actions">
            <el-button type="primary" @click="saveProfile">保存模板</el-button>
            <el-button type="success" @click="activateProfile()">设为当前</el-button>
          </div>
        </div>
        <div class="ops-panel-body">
          <el-alert class="inline-alert" type="info" :closable="false" show-icon :title="profileHint" />
          <el-form label-position="top" @submit.prevent>
            <div class="ops-form-grid">
              <el-form-item label="profileId"><el-input v-model="profile.profileId" /></el-form-item>
              <el-form-item label="名称"><el-input v-model="profile.name" /></el-form-item>
              <el-form-item label="协议">
                <el-select v-model="profile.protocol" @change="syncProtocolDefaults">
                  <el-option label="OpenAI / 9Router 图片 JSON" value="openai-images-json" />
                  <el-option label="通义万相图片接口" value="dashscope-wanx-image" />
                  <el-option label="自定义 HTTP JSON" value="custom-http-json" />
                </el-select>
              </el-form-item>
              <el-form-item label="接口路径"><el-input v-model="profile.endpointPath" /></el-form-item>
              <el-form-item label="传图方式">
                <el-select v-model="profile.imageInputMode">
                  <el-option label="Data URL 字段" value="dataUrlField" />
                  <el-option label="不传图片字段" value="none" />
                  <el-option label="仅文字生图" value="unsupported" />
                </el-select>
              </el-form-item>
              <el-form-item label="图片字段"><el-input v-model="profile.imageField" /></el-form-item>
              <el-form-item label="结果解析">
                <el-select v-model="profile.responseParser">
                  <el-option label="自动识别图片" value="autoImage" />
                  <el-option label="data[0].b64_json" value="dataB64Json" />
                  <el-option label="data[0].url" value="dataUrl" />
                  <el-option label="Responses 图片结果" value="responsesImageCall" />
                </el-select>
              </el-form-item>
              <el-form-item label="状态">
                <el-select v-model="profile.status">
                  <el-option label="启用" value="active" />
                  <el-option label="归档" value="archived" />
                </el-select>
              </el-form-item>
              <el-form-item label="size"><el-input v-model="profile.size" /></el-form-item>
              <el-form-item label="quality"><el-input v-model="profile.quality" /></el-form-item>
              <el-form-item label="background"><el-input v-model="profile.background" /></el-form-item>
              <el-form-item label="imageDetail"><el-input v-model="profile.imageDetail" /></el-form-item>
              <el-form-item label="outputFormat"><el-input v-model="profile.outputFormat" /></el-form-item>
              <el-form-item label="responseFormat"><el-input v-model="profile.responseFormat" /></el-form-item>
              <el-form-item label="支持图片"><el-switch v-model="profile.supportImage" /></el-form-item>
              <el-form-item label="支持文字"><el-switch v-model="profile.supportText" /></el-form-item>
              <el-form-item label="排序"><el-input-number v-model="profile.sortOrder" /></el-form-item>
            </div>
            <el-form-item label="备注"><el-input v-model="profile.notes" type="textarea" :rows="2" /></el-form-item>
          </el-form>
          <div class="ops-danger-bar">
            <strong>归档动作</strong>
            <span>供应商和接口模板归档会保留历史配置，当前运行项需先切换后再归档。</span>
          </div>
        </div>
      </section>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AdminLayout from '@/components/AdminLayout.vue'
import { useAdminStore } from '@/stores/adminStore'
import type { GenerationProfile, ModelProvider } from '@/types'
import { buildGenerationProfilePayload, buildModelProviderPayload, linesText } from './formPayloads'
import { prettyJson, tagType } from './helpers'

const protocolDefaults: Record<string, { endpointPath: string; description: string }> = {
  'openai-images-json': {
    endpointPath: '/images/generations',
    description: '已接入：OpenAI / 9Router 兼容图片 JSON，支持 data[0].b64_json / data[0].url 自动解析。'
  },
  'dashscope-wanx-image': {
    endpointPath: '/api/v1/services/aigc/image-generation/generation',
    description: '预留：通义万相需要独立请求模板和结果轮询，当前不建议设为运行模板。'
  },
  'custom-http-json': {
    endpointPath: '/images/generations',
    description: '预留：自定义 HTTP JSON 需要后续实现请求映射和响应解析。'
  }
}

const store = useAdminStore()
const providers = ref<ModelProvider[]>([])
const profiles = ref<GenerationProfile[]>([])
const providerResult = ref<Record<string, unknown> | null>(null)
const provider = reactive({ providerId: '', name: '', baseUrl: '', apiKey: '', defaultImageModel: '', analysisModel: '', models: '', allModels: '', notes: '', sortOrder: 100, status: 'active', hasApiKey: false, apiKeyMasked: '' })
const profile = reactive({ profileId: '', name: '', protocol: 'openai-images-json', endpointPath: '/images/generations', imageInputMode: 'dataUrlField', imageField: 'image', responseParser: 'autoImage', size: 'auto', quality: 'auto', background: 'auto', imageDetail: 'high', outputFormat: 'png', responseFormat: 'b64_json', supportImage: true, supportText: true, notes: '', sortOrder: 100, status: 'active', protocolDescription: '' })
const apiKeyPlaceholder = computed(() => provider.hasApiKey ? `留空保留 ${provider.apiKeyMasked || '已保存 Key'}` : '请输入 API Key')
const profileHint = computed(() => profile.protocolDescription || protocolDefaults[profile.protocol]?.description || '选择协议后会显示适配状态。')
const providerResultTitle = computed(() => {
  const result = providerResult.value || {}
  return `${result.endpoint || result.imageEndpoint || '-'} / models ${result.modelCount || (Array.isArray(result.imageModels) ? result.imageModels.length : 0)}`
})

async function load() {
  const [providerRes, profileRes] = await Promise.all([
    store.call<{ providers: ModelProvider[] }>('listModelProviders'),
    store.call<{ profiles: GenerationProfile[] }>('listGenerationProfiles')
  ])
  providers.value = providerRes.providers || []
  profiles.value = profileRes.profiles || []
  if (!provider.providerId && providers.value.length) {
    selectProvider(providers.value.find((item) => item.isActive) || providers.value[0])
  }
  if (!profiles.value.some((item) => item.profileId === profile.profileId) && profiles.value.length) {
    selectProfile(profiles.value.find((item) => item.isActive) || profiles.value[0])
  }
}

function resetProvider() {
  Object.assign(provider, { providerId: '', name: '', baseUrl: '', apiKey: '', defaultImageModel: '', analysisModel: '', models: '', allModels: '', notes: '', sortOrder: 100, status: 'active', hasApiKey: false, apiKeyMasked: '' })
  providerResult.value = null
}

function selectProvider(row: ModelProvider) {
  Object.assign(provider, row, {
    apiKey: '',
    models: linesText(row.models),
    allModels: linesText(row.allModels),
    hasApiKey: !!row.hasApiKey,
    apiKeyMasked: row.apiKeyMasked || ''
  })
}

async function saveProvider() {
  const saved = await store.call<ModelProvider>('saveModelProvider', { provider: buildModelProviderPayload(provider) })
  selectProvider(saved)
  ElMessage.success('供应商已保存')
  await load()
}

async function discoverModels(providerId = '') {
  const payload = providerId ? { providerId } : { provider: buildModelProviderPayload(provider) }
  const res = await store.call<Record<string, unknown>>('discoverModelProviderModels', payload)
  provider.models = linesText(res.imageModels as string[] || res.models as string[])
  provider.allModels = linesText(res.allModels as string[])
  provider.defaultImageModel = String(res.defaultImageModel || provider.defaultImageModel)
  provider.analysisModel = String(res.analysisModel || provider.analysisModel)
  providerResult.value = res
  await saveProvider()
  ElMessage.success('模型列表已拉取并保存')
}

async function testProvider(providerId = '') {
  const payload = providerId ? { providerId } : { provider: buildModelProviderPayload(provider) }
  providerResult.value = await store.call<Record<string, unknown>>('testModelProvider', payload)
  ElMessage.success('连接测试通过')
}

async function activateProvider() {
  if (!provider.providerId) throw new Error('请先选择供应商')
  const saved = await store.call<ModelProvider>('activateModelProvider', { providerId: provider.providerId })
  selectProvider(saved)
  ElMessage.success('当前供应商已切换')
  await load()
}

async function archiveProvider(providerId: string) {
  await ElMessageBox.confirm(`确定归档供应商 ${providerId}？`, '归档确认', { type: 'warning' })
  await store.call('archiveModelProvider', { providerId })
  ElMessage.success('供应商已归档')
  await load()
}

function resetProfile() {
  Object.assign(profile, { profileId: 'openai-images-json', name: 'OpenAI / 9Router 图片接口', protocol: 'openai-images-json', endpointPath: '/images/generations', imageInputMode: 'dataUrlField', imageField: 'image', responseParser: 'autoImage', size: 'auto', quality: 'auto', background: 'auto', imageDetail: 'high', outputFormat: 'png', responseFormat: 'b64_json', supportImage: true, supportText: true, notes: '', sortOrder: 100, status: 'active', protocolDescription: protocolDefaults['openai-images-json'].description })
}

function selectProfile(row: GenerationProfile) {
  const params = row.defaultParams || {}
  const modes = row.supportedModes || {}
  Object.assign(profile, {
    profileId: row.profileId,
    name: row.name || '',
    protocol: row.protocol || 'openai-images-json',
    endpointPath: row.endpointPath || protocolDefaults[row.protocol || 'openai-images-json']?.endpointPath || '/images/generations',
    imageInputMode: row.imageInputMode || 'dataUrlField',
    imageField: row.imageField || 'image',
    responseParser: row.responseParser || 'autoImage',
    size: params.size || 'auto',
    quality: params.quality || 'auto',
    background: params.background || 'auto',
    imageDetail: params.imageDetail || 'high',
    outputFormat: params.outputFormat || 'png',
    responseFormat: params.responseFormat || 'b64_json',
    supportImage: modes.image !== false,
    supportText: modes.text !== false,
    notes: row.notes || '',
    sortOrder: Number(row.sortOrder || 100),
    status: row.status || 'active',
    protocolDescription: row.protocolDescription || protocolDefaults[row.protocol || 'openai-images-json']?.description || ''
  })
}

function syncProtocolDefaults() {
  const meta = protocolDefaults[profile.protocol]
  if (!meta) return
  profile.endpointPath = meta.endpointPath
  profile.protocolDescription = meta.description
}

async function saveProfile() {
  const saved = await store.call<GenerationProfile>('saveGenerationProfile', { profile: buildGenerationProfilePayload(profile) })
  selectProfile(saved)
  ElMessage.success('接口模板已保存')
  await load()
}

async function activateProfile(profileId = '') {
  const id = profileId || profile.profileId
  if (!id) throw new Error('请先选择接口模板')
  const saved = await store.call<GenerationProfile>('activateGenerationProfile', { profileId: id })
  selectProfile(saved)
  ElMessage.success('当前模板已切换')
  await load()
}

async function archiveProfile(profileId: string) {
  await ElMessageBox.confirm(`确定归档接口模板 ${profileId}？`, '归档确认', { type: 'warning' })
  await store.call('archiveGenerationProfile', { profileId })
  ElMessage.success('接口模板已归档')
  await load()
}

onMounted(load)
</script>
