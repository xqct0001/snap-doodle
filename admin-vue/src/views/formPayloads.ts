export interface StyleFormInput {
  styleId: string
  categoryId: string
  nameZh: string
  nameEn: string
  priority: number
  status: string
  description: string
  promptSummary: string
  tags: string
  suitableFor: string
  coverImage: string
  sampleImages: string
  themeStart: string
  themeEnd: string
  themeAccent: string
  themeInk: string
  allowText: boolean
  preserveIdentity: boolean
  modelPrefer: string
  size: string
  quality: string
  promptSystem: string
  promptUser: string
  negativeHints: string
  version: string
}

export interface ModelProviderFormInput {
  providerId: string
  name: string
  baseUrl: string
  apiKey: string
  defaultImageModel: string
  analysisModel: string
  models: string
  allModels: string
  notes: string
  sortOrder: number
  status: string
}

export interface GenerationProfileFormInput {
  profileId: string
  name: string
  protocol: string
  endpointPath: string
  imageInputMode: string
  imageField: string
  responseParser: string
  size: string
  quality: string
  background: string
  imageDetail: string
  outputFormat: string
  responseFormat: string
  supportImage: boolean
  supportText: boolean
  notes: string
  sortOrder: number
  status: string
}

export interface PaymentPlanFormInput {
  planId: string
  title: string
  description: string
  credits: number
  bonusCredits: number
  priceFen: number
  currency: string
  sortOrder: number
  status: string
}

export interface PaymentOrderDraftFormInput {
  userKey: string
  planId: string
  remark: string
}

export function lines(value: string | string[] | null | undefined): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || '').trim()).filter(Boolean)
  }
  return String(value || '')
    .split(/[\n,，、]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

export function linesText(value?: string[] | string | null): string {
  if (Array.isArray(value)) return value.join('\n')
  return String(value || '')
}

export function buildStylePayload(form: StyleFormInput) {
  return {
    styleId: form.styleId,
    categoryId: form.categoryId,
    name: { zh: form.nameZh, en: form.nameEn },
    priority: Number(form.priority || 0),
    status: form.status,
    description: form.description,
    promptSummary: form.promptSummary,
    tags: lines(form.tags),
    suitableFor: lines(form.suitableFor),
    coverImage: form.coverImage,
    sampleImages: lines(form.sampleImages),
    previewTheme: {
      start: form.themeStart,
      end: form.themeEnd,
      accent: form.themeAccent,
      ink: form.themeInk
    },
    allowText: form.allowText,
    preserveIdentity: form.preserveIdentity,
    modelPrefer: form.modelPrefer,
    params: {
      size: form.size,
      quality: form.quality
    },
    promptTemplate: {
      system: form.promptSystem,
      user: form.promptUser,
      negativeHints: lines(form.negativeHints)
    },
    version: form.version
  }
}

export function buildModelProviderPayload(form: ModelProviderFormInput) {
  return {
    providerId: form.providerId,
    name: form.name,
    baseUrl: form.baseUrl,
    apiKey: form.apiKey,
    defaultImageModel: form.defaultImageModel,
    analysisModel: form.analysisModel,
    models: lines(form.models),
    allModels: lines(form.allModels),
    notes: form.notes,
    sortOrder: Number(form.sortOrder || 100),
    status: form.status
  }
}

export function buildGenerationProfilePayload(form: GenerationProfileFormInput) {
  return {
    profileId: form.profileId,
    name: form.name,
    protocol: form.protocol,
    endpointPath: form.endpointPath,
    imageInputMode: form.imageInputMode,
    imageField: form.imageField,
    responseParser: form.responseParser,
    defaultParams: {
      size: form.size,
      quality: form.quality,
      background: form.background,
      imageDetail: form.imageDetail,
      outputFormat: form.outputFormat,
      responseFormat: form.responseFormat
    },
    supportedModes: {
      image: form.supportImage,
      text: form.supportText
    },
    notes: form.notes,
    sortOrder: Number(form.sortOrder || 100),
    status: form.status
  }
}

export function buildPaymentPlanPayload(form: PaymentPlanFormInput) {
  return {
    planId: form.planId,
    title: form.title,
    description: form.description,
    credits: Number(form.credits || 0),
    bonusCredits: Number(form.bonusCredits || 0),
    priceFen: Number(form.priceFen || 0),
    currency: form.currency || 'CNY',
    sortOrder: Number(form.sortOrder || 100),
    status: form.status
  }
}

export function buildPaymentOrderDraftPayload(form: PaymentOrderDraftFormInput) {
  return {
    userKey: form.userKey,
    planId: form.planId,
    remark: form.remark
  }
}
