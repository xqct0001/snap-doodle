<template>
  <AdminLayout @refresh="load">
    <div class="catalog-page">
      <section class="catalog-metric-strip surface">
        <div v-for="item in catalogMetrics" :key="item.label" class="catalog-metric-item">
          <span>{{ item.label }}</span>
          <strong>{{ item.value }}</strong>
        </div>
        <div class="catalog-metric-item">
          <span>最近发布</span>
          <strong>{{ latestPublishedLabel }}</strong>
        </div>
      </section>

      <section class="catalog-filter-bar surface">
        <div class="catalog-filter-left">
          <el-input v-model="query" clearable placeholder="搜索 styleId / 名称 / tag" />
          <el-select v-model="categoryId" placeholder="分类">
            <el-option label="全部分类" value="__all__" />
            <el-option v-for="category in categories" :key="category.categoryId" :label="displayName(category)" :value="category.categoryId" />
          </el-select>
          <el-select v-model="styleStatusFilter" placeholder="状态">
            <el-option label="全部状态" value="all" />
            <el-option label="已上架" value="active" />
            <el-option label="草稿" value="draft" />
            <el-option label="已下架" value="archived" />
          </el-select>
          <el-select v-model="styleSort" placeholder="排序">
            <el-option label="最近更新" value="updated" />
            <el-option label="优先级" value="priority" />
            <el-option label="名称" value="name" />
          </el-select>
        </div>
        <div class="catalog-filter-actions">
          <el-button @click="seedFromCode">导入代码版</el-button>
          <el-button type="success" @click="publishCatalog">全量发布</el-button>
          <el-button type="primary" @click="newStyle">+ 新建灵感卡</el-button>
        </div>
      </section>

      <div class="catalog-layout">
        <section class="surface catalog-library">
          <div class="panel-head">
            <h2>灵感卡库</h2>
            <el-button text @click="newCategory">新增分类</el-button>
          </div>
          <div class="panel-body catalog-list">
            <article
              v-for="style in filteredStyles"
              :key="style.styleId"
              class="list-card catalog-list-card"
              :class="{ active: selectedStyleId === style.styleId }"
              @click="selectStyle(style.styleId)"
            >
              <img v-if="style.coverImageUrl" class="preview-image" :src="style.coverImageUrl" alt="" />
              <div class="catalog-list-copy">
                <strong>{{ displayName(style) }}</strong>
                <span class="catalog-category-chip">{{ categoryLabel(style.categoryId) }}</span>
              </div>
              <el-tag :type="tagType(style.status)" size="small">{{ style.status || 'active' }}</el-tag>
            </article>
            <EmptyState v-if="!filteredStyles.length" description="暂无匹配灵感卡" />
          </div>
        </section>

        <section class="surface catalog-editor">
          <div class="catalog-editor-head">
            <div class="catalog-editor-title">
              <img v-if="coverPreviewUrl" class="preview-image" :src="coverPreviewUrl" alt="" />
              <div>
                <h2>{{ editMode === 'category' ? '分类编辑' : (styleForm.nameZh || '灵感卡编辑') }}</h2>
                <p v-if="editMode === 'style'">
                  <span>{{ styleForm.styleId || 'new-style' }}</span>
                  <span>{{ styleForm.categoryId || '未选择分类' }}</span>
                  <span>优先级 {{ styleForm.priority || 0 }}</span>
                </p>
                <p v-else>维护灵感卡目录中的分类名称、排序和状态。</p>
              </div>
            </div>
            <div class="catalog-editor-actions">
              <el-button v-if="editMode === 'style'" type="primary" plain @click="saveStyle">保存</el-button>
              <el-button v-if="editMode === 'style'" type="primary" @click="publishStyle">发布</el-button>
              <el-button v-if="editMode === 'style'" type="danger" @click="archiveStyle">下架</el-button>
              <el-button v-if="editMode === 'category'" type="primary" @click="saveCategory">保存分类</el-button>
              <el-button v-if="editMode === 'category'" type="danger" @click="archiveCategory">下架分类</el-button>
            </div>
          </div>

          <div class="catalog-editor-body">
            <el-form v-if="editMode === 'category'" label-position="top" @submit.prevent>
              <div class="section-grid three-col">
                <el-form-item label="分类 ID"><el-input v-model="categoryForm.categoryId" /></el-form-item>
                <el-form-item label="中文名"><el-input v-model="categoryForm.nameZh" /></el-form-item>
                <el-form-item label="英文名"><el-input v-model="categoryForm.nameEn" /></el-form-item>
                <el-form-item label="图标"><el-input v-model="categoryForm.icon" /></el-form-item>
                <el-form-item label="排序"><el-input-number v-model="categoryForm.sortOrder" :min="0" /></el-form-item>
                <el-form-item label="状态">
                  <el-select v-model="categoryForm.status">
                    <el-option label="启用" value="active" />
                    <el-option label="下架" value="archived" />
                  </el-select>
                </el-form-item>
              </div>
            </el-form>

            <el-form v-else label-position="top" @submit.prevent>
              <el-alert
                v-if="draftAiMessage"
                class="inline-alert"
                :type="draftAiMessage.type"
                :title="draftAiMessage.title"
                show-icon
                :closable="false"
              />
              <el-tabs v-model="editorTab" class="catalog-editor-tabs">
                <el-tab-pane label="基础信息" name="base">
                  <div class="catalog-editor-main">
                    <div class="catalog-form-area">
                      <div class="section-grid three-col">
                        <el-form-item label="灵感卡 ID"><el-input v-model="styleForm.styleId" /></el-form-item>
                        <el-form-item label="所属分类">
                          <el-select v-model="styleForm.categoryId">
                            <el-option v-for="category in categories" :key="category.categoryId" :label="displayName(category)" :value="category.categoryId" />
                          </el-select>
                        </el-form-item>
                        <el-form-item label="状态">
                          <el-select v-model="styleForm.status">
                            <el-option label="已上架" value="active" />
                            <el-option label="草稿" value="draft" />
                            <el-option label="已下架" value="archived" />
                          </el-select>
                        </el-form-item>
                        <el-form-item label="中文名"><el-input v-model="styleForm.nameZh" /></el-form-item>
                        <el-form-item label="英文名"><el-input v-model="styleForm.nameEn" /></el-form-item>
                        <el-form-item label="优先级"><el-input-number v-model="styleForm.priority" /></el-form-item>
                      </div>
                      <el-form-item label="描述"><el-input v-model="styleForm.description" type="textarea" resize="none" :autosize="{ minRows: 1, maxRows: 2 }" maxlength="200" show-word-limit /></el-form-item>
                      <div class="catalog-textarea-grid">
                        <el-form-item label="标签"><el-input v-model="styleForm.tags" type="textarea" resize="none" :autosize="{ minRows: 1, maxRows: 3 }" placeholder="每行一个标签" /></el-form-item>
                        <el-form-item label="适合场景"><el-input v-model="styleForm.suitableFor" type="textarea" resize="none" :autosize="{ minRows: 4, maxRows: 5 }" placeholder="每行一个场景" /></el-form-item>
                      </div>
                    </div>
                    <aside class="catalog-preview-panel">
                      <h3>小程序灵感卡预览</h3>
                      <article class="mini-style-card active">
                        <div class="mini-style-tape">{{ miniPreviewCategoryName }}</div>
                        <img v-if="coverPreviewUrl" class="mini-style-thumb-image" :src="coverPreviewUrl" alt="" />
                        <div v-else class="mini-style-thumb-fallback" :style="miniPreviewThemeStyle">
                          <span class="mini-style-thumb-badge">{{ miniPreviewCategoryIcon }}</span>
                        </div>
                        <div class="mini-style-card-body">
                          <strong class="mini-style-name">{{ miniPreviewName }}</strong>
                          <p class="mini-style-summary">{{ miniPreviewSummary }}</p>
                          <span class="mini-style-action">查看生成方案</span>
                        </div>
                      </article>
                    </aside>
                  </div>
                </el-tab-pane>

                <el-tab-pane label="素材" name="assets">
                  <div class="section-grid two-col">
                    <section class="sub-surface">
                      <h3>素材上传</h3>
                      <div class="inline-actions">
                        <el-button @click="pickCover">上传封面</el-button>
                        <el-button @click="pickSamples">上传示例图</el-button>
                      </div>
                      <input ref="coverInput" class="hidden-input" type="file" accept="image/*" @change="onCoverChange" />
                      <input ref="sampleInput" class="hidden-input" type="file" accept="image/*" multiple @change="onSampleChange" />
                    </section>
                    <section class="sub-surface">
                      <h3>素材地址</h3>
                      <el-form-item label="封面 fileID / URL"><el-input v-model="styleForm.coverImage" /></el-form-item>
                      <el-form-item label="示例图 fileID / URL"><el-input v-model="styleForm.sampleImages" type="textarea" :rows="3" /></el-form-item>
                    </section>
                  </div>
                  <div class="asset-preview-row">
                    <img v-if="coverPreviewUrl" class="preview-image large" :src="coverPreviewUrl" alt="" />
                    <div class="sample-preview-list">
                      <span v-for="sample in samplePreviews" :key="sample.id" class="sample-thumb">
                        <img v-if="sample.url" :src="sample.url" alt="" />
                        <code v-else>{{ sample.id }}</code>
                        <el-button text type="danger" @click="removeSample(sample.id)">移除</el-button>
                      </span>
                    </div>
                  </div>
                </el-tab-pane>

                <el-tab-pane label="Prompt" name="prompt">
                  <el-form-item label="Prompt 摘要"><el-input v-model="styleForm.promptSummary" type="textarea" :rows="2" /></el-form-item>
                  <div class="section-grid four-col">
                    <el-form-item label="主题起色"><el-input v-model="styleForm.themeStart" /></el-form-item>
                    <el-form-item label="主题止色"><el-input v-model="styleForm.themeEnd" /></el-form-item>
                    <el-form-item label="强调色"><el-input v-model="styleForm.themeAccent" /></el-form-item>
                    <el-form-item label="墨色"><el-input v-model="styleForm.themeInk" /></el-form-item>
                  </div>
                  <div class="section-grid three-col">
                    <el-form-item label="推荐模型"><el-input v-model="styleForm.modelPrefer" /></el-form-item>
                    <el-form-item label="尺寸"><el-input v-model="styleForm.size" /></el-form-item>
                    <el-form-item label="质量"><el-input v-model="styleForm.quality" /></el-form-item>
                  </div>
                  <div class="section-grid three-col">
                    <el-form-item label="允许文字"><el-switch v-model="styleForm.allowText" /></el-form-item>
                    <el-form-item label="保留主体身份"><el-switch v-model="styleForm.preserveIdentity" /></el-form-item>
                    <el-form-item label="版本"><el-input v-model="styleForm.version" /></el-form-item>
                  </div>
                  <el-form-item label="System Prompt"><el-input v-model="styleForm.promptSystem" type="textarea" :rows="3" /></el-form-item>
                  <el-form-item label="User Prompt"><el-input v-model="styleForm.promptUser" type="textarea" :rows="8" /></el-form-item>
                  <el-form-item label="Negative Hints"><el-input v-model="styleForm.negativeHints" type="textarea" :rows="3" /></el-form-item>
                </el-tab-pane>

                <el-tab-pane label="AI 建卡" name="ai">
                  <section class="sub-surface">
                    <h3>AI 建卡</h3>
                    <el-form-item label="提示词">
                      <el-input v-model="draftPrompt" type="textarea" :rows="4" placeholder="上传预览图或描述这张灵感卡的风格方向" />
                    </el-form-item>
                    <div class="inline-actions">
                      <el-button @click="pickDraftImage">选择预览图</el-button>
                      <el-button type="primary" @click="generateStyleDraft">生成草稿</el-button>
                      <span class="muted">{{ draftAsset ? draftAsset.filename : '未选择图片' }}</span>
                    </div>
                    <input ref="draftImageInput" class="hidden-input" type="file" accept="image/*" @change="onDraftImageChange" />
                  </section>
                </el-tab-pane>

                <el-tab-pane label="发布检查" name="publish">
                  <div class="publish-check-grid">
                    <div><span>styleId</span><strong>{{ styleForm.styleId || '未填写' }}</strong></div>
                    <div><span>状态</span><strong>{{ styleForm.status }}</strong></div>
                    <div><span>封面</span><strong>{{ styleForm.coverImage ? '已配置' : '未配置' }}</strong></div>
                    <div><span>Prompt</span><strong>{{ styleForm.promptUser ? '已配置' : '未配置' }}</strong></div>
                  </div>
                  <div class="inline-actions catalog-publish-actions">
                    <el-button type="primary" @click="saveStyle">保存草稿</el-button>
                    <el-button type="success" @click="publishStyle">发布单卡</el-button>
                    <el-button type="warning" @click="archiveStyle">下架</el-button>
                    <el-button type="danger" @click="deleteStyle">删除</el-button>
                  </div>
                </el-tab-pane>
              </el-tabs>
            </el-form>
          </div>
        </section>
      </div>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AdminLayout from '@/components/AdminLayout.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useAdminStore } from '@/stores/adminStore'
import type { AdminCatalog, CatalogCategory, CatalogStyle } from '@/types'
import { catalogCategories } from './adminData'
import { buildStylePayload, lines, linesText } from './formPayloads'
import { displayName, listStyles, tagType } from './helpers'

interface PreparedAsset {
  filename: string
  mimeType: string
  base64: string
}

interface UploadAssetResult {
  fileId?: string
  fileUrl?: string
}

interface DraftResult {
  style?: CatalogStyle
  ai?: {
    providerId?: string
    model?: string
    usedImage?: boolean
    warning?: string
  }
}

const store = useAdminStore()
const catalog = ref<AdminCatalog | null>(null)
const categoryId = ref('__all__')
const selectedStyleId = ref('')
const editMode = ref<'style' | 'category'>('style')
const query = ref('')
const styleStatusFilter = ref('all')
const styleSort = ref('updated')
const editorTab = ref('base')
const draftPrompt = ref('')
const draftAsset = ref<PreparedAsset | null>(null)
const draftAiMessage = ref<{ type: 'success' | 'warning' | 'info'; title: string } | null>(null)
const assetUrlMap = ref<Record<string, string>>({})
const coverInput = ref<HTMLInputElement | null>(null)
const sampleInput = ref<HTMLInputElement | null>(null)
const draftImageInput = ref<HTMLInputElement | null>(null)

const categoryForm = reactive({ categoryId: '', nameZh: '', nameEn: '', icon: '', sortOrder: 100, status: 'active' })
const styleForm = reactive({
  styleId: '',
  categoryId: '',
  nameZh: '',
  nameEn: '',
  priority: 0,
  status: 'active',
  description: '',
  promptSummary: '',
  tags: '',
  suitableFor: '',
  coverImage: '',
  sampleImages: '',
  themeStart: '',
  themeEnd: '',
  themeAccent: '',
  themeInk: '',
  allowText: false,
  preserveIdentity: true,
  promptSystem: '',
  promptUser: '',
  negativeHints: '',
  modelPrefer: 'cx/gpt-5.5-image',
  size: 'auto',
  quality: 'auto',
  version: '1.0.0'
})

const categories = computed(() => catalogCategories(catalog.value))
const styles = computed(() => listStyles(categories.value))
const selectedStyle = computed(() => styles.value.find((item) => item.styleId === selectedStyleId.value) || null)
const catalogMetrics = computed(() => [
  { label: '分类', value: categories.value.length },
  { label: '灵感卡', value: styles.value.length },
  { label: '草稿', value: styles.value.filter((item) => item.status === 'draft').length },
  { label: '已下架', value: styles.value.filter((item) => item.status === 'archived').length }
])
const latestPublishedLabel = computed(() => {
  const dates = styles.value
    .map((style) => String(style.publishedAt || style.updatedAt || ''))
    .filter(Boolean)
    .sort()
  return formatDate(dates[dates.length - 1])
})
const filteredStyles = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return styles.value
    .filter((style) => {
      if (categoryId.value !== '__all__' && style.categoryId !== categoryId.value) return false
      if (styleStatusFilter.value !== 'all' && (style.status || 'active') !== styleStatusFilter.value) return false
      if (!needle) return true
      return [
        style.styleId,
        style.categoryId,
        displayName(style),
        style.promptSummary,
        ...(style.tags || [])
      ].join(' ').toLowerCase().includes(needle)
    })
    .sort((left, right) => {
      if (styleSort.value === 'priority') return Number(right.priority || 0) - Number(left.priority || 0)
      if (styleSort.value === 'name') return displayName(left).localeCompare(displayName(right), 'zh-Hans-CN')
      return String(right.updatedAt || '').localeCompare(String(left.updatedAt || ''))
    })
})
const coverPreviewUrl = computed(() => previewUrl(styleForm.coverImage))
const samplePreviews = computed(() => lines(styleForm.sampleImages).map((id) => ({ id, url: previewUrl(id) })))
const selectedCategory = computed(() => categories.value.find((item) => item.categoryId === styleForm.categoryId) || null)
const miniPreviewCategoryName = computed(() => selectedCategory.value ? displayName(selectedCategory.value) : (styleForm.categoryId || '风格'))
const miniPreviewCategoryIcon = computed(() => selectedCategory.value?.icon || styleForm.categoryId || 'SD')
const miniPreviewName = computed(() => styleForm.nameZh || styleForm.nameEn || styleForm.styleId || '未命名灵感卡')
const miniPreviewSummary = computed(() => {
  return styleForm.promptSummary || styleForm.description || `${miniPreviewName.value} 适合做 ${miniPreviewCategoryName.value} 方向的生成。`
})
const miniPreviewThemeStyle = computed(() => {
  const start = styleForm.themeStart || '#FFE0EC'
  const end = styleForm.themeEnd || '#FFF6FA'
  const accent = styleForm.themeAccent || '#FF6B9D'
  return `background: linear-gradient(135deg, ${start}, ${end}); border-color: ${accent};`
})

function fillCategoryForm(category?: CatalogCategory | null) {
  categoryForm.categoryId = category?.categoryId || ''
  categoryForm.nameZh = category?.name?.zh || ''
  categoryForm.nameEn = category?.name?.en || ''
  categoryForm.icon = category?.icon || ''
  categoryForm.sortOrder = Number(category?.sortOrder || 100)
  categoryForm.status = category?.status || 'active'
}

function fillStyleForm(style?: CatalogStyle | null) {
  styleForm.styleId = style?.styleId || ''
  styleForm.categoryId = style?.categoryId || categories.value[0]?.categoryId || ''
  styleForm.nameZh = style?.name?.zh || ''
  styleForm.nameEn = style?.name?.en || ''
  styleForm.priority = Number(style?.priority || 0)
  styleForm.status = style?.status || 'active'
  styleForm.description = style?.description || ''
  styleForm.promptSummary = style?.promptSummary || ''
  styleForm.tags = linesText(style?.tags)
  styleForm.suitableFor = linesText(style?.suitableFor)
  styleForm.coverImage = style?.coverImage || ''
  styleForm.sampleImages = linesText(style?.sampleImages)
  styleForm.themeStart = style?.previewTheme?.start || ''
  styleForm.themeEnd = style?.previewTheme?.end || ''
  styleForm.themeAccent = style?.previewTheme?.accent || ''
  styleForm.themeInk = style?.previewTheme?.ink || ''
  styleForm.allowText = style?.allowText === true
  styleForm.preserveIdentity = style?.preserveIdentity !== false
  styleForm.promptSystem = style?.promptTemplate?.system || ''
  styleForm.promptUser = style?.promptTemplate?.user || ''
  styleForm.negativeHints = linesText(style?.promptTemplate?.negativeHints)
  styleForm.modelPrefer = style?.modelPrefer || 'cx/gpt-5.5-image'
  styleForm.size = style?.params?.size || 'auto'
  styleForm.quality = style?.params?.quality || 'auto'
  styleForm.version = style?.version || '1.0.0'
  if (style?.coverImage && style.coverImageUrl) assetUrlMap.value[style.coverImage] = style.coverImageUrl
  ;(style?.sampleImages || []).forEach((fileId, index) => {
    const url = style?.sampleImageUrls?.[index]
    if (url) assetUrlMap.value[fileId] = url
  })
}

async function load() {
  catalog.value = await store.call<AdminCatalog>('listCatalog')
  if (selectedStyleId.value && !styles.value.some((style) => style.styleId === selectedStyleId.value)) {
    selectedStyleId.value = ''
  }
  if (!selectedStyleId.value && styles.value[0]) selectStyle(styles.value[0].styleId)
  if (!categoryForm.categoryId && categories.value[0]) fillCategoryForm(categories.value[0])
}

function selectStyle(styleId: string) {
  selectedStyleId.value = styleId
  editMode.value = 'style'
  editorTab.value = 'base'
  fillStyleForm(selectedStyle.value)
  const category = categories.value.find((item) => item.categoryId === selectedStyle.value?.categoryId)
  fillCategoryForm(category || null)
}

function newStyle() {
  selectedStyleId.value = ''
  editMode.value = 'style'
  editorTab.value = 'base'
  draftAiMessage.value = null
  draftAsset.value = null
  fillStyleForm(null)
}

function newCategory() {
  editMode.value = 'category'
  editorTab.value = 'base'
  fillCategoryForm(null)
}

async function saveCategory() {
  const category = await store.call<CatalogCategory>('saveCategory', {
    category: {
      categoryId: categoryForm.categoryId,
      name: { zh: categoryForm.nameZh, en: categoryForm.nameEn },
      icon: categoryForm.icon,
      sortOrder: categoryForm.sortOrder,
      status: categoryForm.status
    }
  })
  ElMessage.success('分类已保存')
  await load()
  fillCategoryForm(category)
}

async function archiveCategory() {
  if (!categoryForm.categoryId) throw new Error('请先选择分类')
  await ElMessageBox.confirm(`确定下架分类 ${categoryForm.categoryId}？`, '下架确认', { type: 'warning' })
  await store.call('archiveCategory', { categoryId: categoryForm.categoryId })
  ElMessage.success('分类已下架')
  await load()
}

async function saveStyle() {
  await uploadPendingDraftAssetIfNeeded()
  const style = await store.call<CatalogStyle>('saveStyle', { style: buildStylePayload(styleForm) })
  ElMessage.success('灵感卡已保存')
  selectedStyleId.value = style.styleId || styleForm.styleId
  await load()
}

async function publishStyle() {
  if (!styleForm.styleId) throw new Error('请先选择灵感卡')
  if (styleForm.status !== 'active') throw new Error('只有已上架状态的灵感卡可以发布到小程序')
  await uploadPendingDraftAssetIfNeeded()
  const style = await store.call<CatalogStyle>('saveStyle', { style: buildStylePayload(styleForm) })
  const result = await store.call<{ styleId?: string }>('publishStyle', { styleId: style.styleId || styleForm.styleId })
  ElMessage.success(`已发布 ${result.styleId || style.styleId || styleForm.styleId}`)
  selectedStyleId.value = result.styleId || style.styleId || styleForm.styleId
  await load()
}

async function archiveStyle() {
  if (!styleForm.styleId) throw new Error('请先选择灵感卡')
  await ElMessageBox.confirm(`确定下架灵感卡 ${styleForm.styleId}？全量发布后才会从小程序线上目录移除。`, '下架确认', { type: 'warning' })
  await store.call('archiveStyle', { styleId: styleForm.styleId })
  ElMessage.success('灵感卡已下架')
  await load()
}

async function deleteStyle() {
  if (!styleForm.styleId) throw new Error('请先选择灵感卡')
  await ElMessageBox.confirm(`确定删除灵感卡 ${styleForm.styleId}？删除后需要全量发布才会同步到小程序。`, '删除确认', { type: 'warning' })
  await store.call('deleteStyle', { styleId: styleForm.styleId })
  ElMessage.success('灵感卡已删除')
  selectedStyleId.value = ''
  await load()
}

async function seedFromCode() {
  await ElMessageBox.confirm('导入代码版会补齐当前代码目录中的分类和灵感卡，是否继续？', '导入确认', { type: 'warning' })
  const data = await store.call<{ categoryCount?: number; styleCount?: number }>('seedFromCode', { overwrite: false })
  ElMessage.success(`已导入 ${data.categoryCount || 0} 个分类 / ${data.styleCount || 0} 张灵感卡`)
  await load()
}

async function publishCatalog() {
  await ElMessageBox.confirm('全量发布会用当前所有已上架草稿重建小程序线上目录，是否继续？', '发布确认', { type: 'warning' })
  const data = await store.call<{ styleCount?: number }>('publishCatalog')
  ElMessage.success(`目录已全量发布：${data.styleCount || 0} 张灵感卡`)
  await load()
}

function pickCover() {
  coverInput.value?.click()
}

function pickSamples() {
  sampleInput.value?.click()
}

function pickDraftImage() {
  draftImageInput.value?.click()
}

async function onCoverChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const data = await uploadPreparedAsset('cover', await prepareImageForUpload(file))
  styleForm.coverImage = data.fileId || styleForm.coverImage
  if (data.fileId && data.fileUrl) assetUrlMap.value[data.fileId] = data.fileUrl
  ElMessage.success('封面已上传')
}

async function onSampleChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  if (!files.length) return
  const existing = lines(styleForm.sampleImages)
  for (const file of files.slice(0, 8)) {
    const data = await uploadPreparedAsset('sample', await prepareImageForUpload(file))
    if (data.fileId && !existing.includes(data.fileId)) existing.push(data.fileId)
    if (data.fileId && data.fileUrl) assetUrlMap.value[data.fileId] = data.fileUrl
  }
  styleForm.sampleImages = existing.join('\n')
  ElMessage.success('示例图已上传')
}

async function onDraftImageChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  draftAsset.value = await prepareImageForUpload(file)
  draftAiMessage.value = { type: 'info', title: `已选择预览图：${draftAsset.value.filename}` }
}

async function generateStyleDraft() {
  const result = await store.call<DraftResult>('generateStyleDraft', {
    draft: {
      prompt: draftPrompt.value,
      categoryId: styleForm.categoryId,
      styleId: styleForm.styleId,
      categoryOptions: categories.value.map((category) => ({
        categoryId: category.categoryId,
        name: displayName(category)
      })),
      asset: draftAsset.value
    }
  })
  if (result.style) {
    fillStyleForm(result.style)
    selectedStyleId.value = ''
  }
  const ai = result.ai || {}
  draftAiMessage.value = {
    type: ai.warning ? 'warning' : 'success',
    title: `${ai.warning || 'AI 草稿已填入表单'} / ${ai.providerId || '-'} / ${ai.model || '-'}`
  }
}

async function uploadPendingDraftAssetIfNeeded() {
  if (!draftAsset.value) return
  const existing = lines(styleForm.sampleImages)
  const hasCover = !!styleForm.coverImage.trim()
  const data = await uploadPreparedAsset('sample', draftAsset.value)
  if (data.fileId && data.fileUrl) assetUrlMap.value[data.fileId] = data.fileUrl
  if (data.fileId && !hasCover) styleForm.coverImage = data.fileId
  if (data.fileId && !existing.includes(data.fileId)) styleForm.sampleImages = [...existing, data.fileId].join('\n')
  draftAsset.value = null
}

async function uploadPreparedAsset(kind: 'cover' | 'sample', prepared: PreparedAsset) {
  return store.call<UploadAssetResult>('uploadAsset', {
    asset: {
      kind,
      styleId: styleForm.styleId || 'draft',
      filename: prepared.filename,
      mimeType: prepared.mimeType,
      base64: prepared.base64
    }
  })
}

async function prepareImageForUpload(file: File): Promise<PreparedAsset> {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件')
  const maxBytes = 70 * 1024
  if (file.size <= maxBytes && /image\/(jpeg|jpg|png|webp)/i.test(file.type)) {
    return { filename: file.name, mimeType: file.type || 'image/jpeg', base64: await fileToDataUrl(file) }
  }
  return {
    filename: `${file.name.replace(/\.[^.]+$/, '') || 'preview'}.jpg`,
    mimeType: 'image/jpeg',
    base64: await resizeImageToDataUrl(file, 900, 0.78, maxBytes)
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function resizeImageToDataUrl(file: File, maxSide: number, quality: number, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const objectUrl = URL.createObjectURL(file)
    image.onload = () => {
      let targetSide = maxSide
      let dataUrl = ''
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const scale = Math.min(1, targetSide / Math.max(image.width, image.height))
        const width = Math.max(1, Math.round(image.width * scale))
        const height = Math.max(1, Math.round(image.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')
        if (!context) break
        context.drawImage(image, 0, 0, width, height)
        dataUrl = canvas.toDataURL('image/jpeg', Math.max(0.42, quality - attempt * 0.05))
        if (dataUrl.length * 0.75 <= maxBytes) break
        targetSide = Math.max(180, Math.floor(targetSide * 0.75))
      }
      URL.revokeObjectURL(objectUrl)
      if (dataUrl.length * 0.75 > maxBytes) {
        reject(new Error('图片压缩后仍超过上传限制，请裁剪后再试'))
        return
      }
      resolve(dataUrl)
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('图片读取失败'))
    }
    image.src = objectUrl
  })
}

function previewUrl(value: string): string {
  const key = value.trim()
  if (!key) return ''
  if (/^(https?:|data:|blob:)/i.test(key)) return key
  return assetUrlMap.value[key] || ''
}

function formatDate(value?: string): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.slice(0, 10) || '-'
  return date.toISOString().slice(0, 10)
}

function categoryLabel(categoryId?: string): string {
  const category = categories.value.find((item) => item.categoryId === categoryId)
  return category ? displayName(category) : (categoryId || '未分类')
}

function removeSample(fileId: string) {
  styleForm.sampleImages = lines(styleForm.sampleImages).filter((item) => item !== fileId).join('\n')
}

onMounted(load)
</script>

