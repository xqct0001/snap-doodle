export interface CatalogCategory {
  categoryId: string
  name?: { zh?: string; en?: string }
  icon?: string
  sortOrder?: number
  status?: string
  styles?: CatalogStyle[]
}

export interface CatalogStyle {
  styleId: string
  categoryId: string
  name?: { zh?: string; en?: string }
  priority?: number
  tags?: string[]
  suitableFor?: string[]
  description?: string
  promptSummary?: string
  coverImage?: string
  coverImageUrl?: string
  sampleImages?: string[]
  sampleImageUrls?: string[]
  previewTheme?: Record<string, string>
  allowText?: boolean
  preserveIdentity?: boolean
  modelPrefer?: string
  params?: Record<string, string>
  promptTemplate?: {
    system?: string
    user?: string
    negativeHints?: string[]
  }
  version?: string
  status?: string
  publishedAt?: string
  updatedAt?: string
}

export interface AdminCatalog {
  needsSeed?: boolean
  draftCatalog?: { categories?: CatalogCategory[] }
  publishedCatalog?: { categories?: CatalogCategory[] }
  draft?: { categories?: CatalogCategory[] }
  published?: { categories?: CatalogCategory[] }
  release?: Record<string, unknown>
}

export interface AdminUser {
  userKey: string
  nickname?: string
  nickName?: string
  avatarUrl?: string
  profile?: {
    nickName?: string
    avatarUrl?: string
    unionId?: string
  }
  openId?: string
  unionId?: string
  openIdMasked?: string
  unionIdMasked?: string
  creditsBalance?: number
  creditsMax?: number
  creditsGranted?: number
  creditsUsed?: number
  totalJobs?: number
  successJobs?: number
  failJobs?: number
  todayJobs?: number
  todayGenerateCount?: number
  lastFailureReason?: string
  lastError?: string
  status?: string
  remark?: string
  nextCreditAt?: string
  createdAt?: string
  updatedAt?: string
  lastLoginAt?: string
}

export interface AdminJob {
  jobId: string
  userKey?: string
  status?: string
  styleId?: string
  styleName?: string
  createMode?: string
  prompt?: string
  modelUsed?: string
  modelProviderId?: string
  creditCost?: number
  creditRefunded?: boolean
  createdAt?: string
  updatedAt?: string
  errorMessage?: string
}

export interface ModelProvider {
  providerId: string
  name?: string
  baseUrl?: string
  defaultImageModel?: string
  analysisModel?: string
  models?: string[]
  allModels?: string[]
  status?: string
  isActive?: boolean
  hasApiKey?: boolean
  apiKeyMasked?: string
  notes?: string
  sortOrder?: number
}

export interface GenerationProfile {
  profileId: string
  name?: string
  protocol?: string
  protocolLabel?: string
  adapterStatus?: string
  protocolDescription?: string
  endpointPath?: string
  imageInputMode?: string
  imageField?: string
  responseParser?: string
  defaultParams?: Record<string, string>
  supportedModes?: { image?: boolean; text?: boolean }
  status?: string
  isActive?: boolean
  sortOrder?: number
  notes?: string
}
