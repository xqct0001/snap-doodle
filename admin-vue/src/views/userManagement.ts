import type { AdminUser } from '@/types'

export type UserSortField = 'lastLoginAt' | 'updatedAt' | 'createdAt' | 'creditsBalance' | 'totalJobs' | 'successJobs'
export type SortOrder = 'asc' | 'desc'
export type QuickUserFilter = 'all' | 'pending' | 'highFailure' | 'lowCredits' | 'missingUnionId' | 'frozen'
export type UserRiskTag = '高失败率' | '额度不足' | '无 unionId' | '已冻结' | '低活跃' | '新用户'

export interface UserListFilters {
  keyword?: string
  status?: string
  page?: number
  pageSize?: number
  sortBy?: UserSortField
  sortOrder?: SortOrder
  quickFilter?: QuickUserFilter
}

export interface UserMetrics {
  totalUsers: number
  pendingUsers: number
  creditRisk: number
  highFailure: number
  todayJobs: number
}

export function buildUserListPayload(filters: UserListFilters): Required<Omit<UserListFilters, 'quickFilter'>> {
  const page = Math.max(1, Math.floor(Number(filters.page || 1)))
  const pageSize = Math.max(1, Math.min(100, Math.floor(Number(filters.pageSize || 30))))
  const sortBy = filters.sortBy || 'lastLoginAt'
  const sortOrder = filters.sortOrder === 'asc' ? 'asc' : 'desc'
  return {
    keyword: String(filters.keyword || '').trim(),
    status: String(filters.status || '').trim(),
    page,
    pageSize,
    sortBy,
    sortOrder
  }
}

export function statusLabel(status?: string): string {
  if (status === 'frozen' || status === 'disabled') return '已冻结'
  if (status === 'active' || !status) return '正常'
  return status
}

export function statusTagType(status?: string): 'success' | 'warning' | 'info' | 'danger' | 'primary' {
  if (status === 'frozen' || status === 'disabled') return 'danger'
  if (status === 'active' || !status) return 'success'
  return 'info'
}

export function userDisplayName(user?: AdminUser | null): string {
  return cleanText(user?.nickname || user?.nickName || user?.profile?.nickName || user?.userKey)
}

export function userIdentityLine(user?: Pick<AdminUser, 'userKey' | 'openIdMasked' | 'unionIdMasked' | 'openId' | 'unionId'> | null): string {
  if (!user) return '-'
  return [user.userKey, user.openId || user.openIdMasked, user.unionId || user.unionIdMasked].filter(Boolean).join(' / ') || '-'
}

export function creditIntentText(amount: number): string {
  const value = Math.trunc(Number(amount || 0))
  if (value > 0) return `增加 ${value} 点额度`
  if (value < 0) return `扣减 ${Math.abs(value)} 点额度`
  return '不调整额度'
}

export function userFailureRate(user?: AdminUser | null): string {
  return `${formatPercent(failureRateNumber(user))}%`
}

export function buildUserRiskTags(user?: AdminUser | null): UserRiskTag[] {
  if (!user) return []

  const tags: UserRiskTag[] = []
  const total = numberValue(user.totalJobs)
  if (total >= 5 && failureRateNumber(user) >= 50) {
    tags.push('高失败率')
  }

  if (numberValue(user.creditsBalance) <= 5) {
    tags.push('额度不足')
  }

  if (!hasText(user.unionId || user.unionIdMasked || user.profile?.unionId)) {
    tags.push('无 unionId')
  }

  if (user.status === 'frozen' || user.status === 'disabled') {
    tags.push('已冻结')
  }

  if (isOlderThanDays(user.lastLoginAt, 7)) {
    tags.push('低活跃')
  }

  if (isWithinHours(user.createdAt, 24)) {
    tags.push('新用户')
  }

  return tags
}

export function filterUsersByQuickFilter<T extends AdminUser>(users: T[], quickFilter: QuickUserFilter = 'all'): T[] {
  if (quickFilter === 'all') return users
  return users.filter((user) => {
    const tags = buildUserRiskTags(user)
    if (quickFilter === 'pending') return tags.length > 0
    if (quickFilter === 'highFailure') return tags.includes('高失败率')
    if (quickFilter === 'lowCredits') return tags.includes('额度不足')
    if (quickFilter === 'missingUnionId') return tags.includes('无 unionId')
    if (quickFilter === 'frozen') return tags.includes('已冻结')
    return true
  })
}

export function buildUserMetrics(users: AdminUser[], totalUsers = users.length): UserMetrics {
  return users.reduce<UserMetrics>((acc, user) => {
    const tags = buildUserRiskTags(user)
    acc.pendingUsers += tags.length ? 1 : 0
    acc.creditRisk += tags.includes('额度不足') ? 1 : 0
    acc.highFailure += tags.includes('高失败率') ? 1 : 0
    acc.todayJobs += numberValue(user.todayJobs ?? user.todayGenerateCount ?? user.totalJobs)
    return acc
  }, {
    totalUsers,
    pendingUsers: 0,
    creditRisk: 0,
    highFailure: 0,
    todayJobs: 0
  })
}

export function formatAdminDate(value: unknown): string {
  const date = toDate(value)
  if (!date) return '-'
  const pad = (num: number) => String(num).padStart(2, '0')
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate())
  ].join('-') + ` ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function shortId(value: unknown, head = 10, tail = 6): string {
  const text = cleanText(value)
  if (text === '-') return '-'
  if (text.length <= head + tail + 3) return text
  return `${text.slice(0, head)}...${text.slice(-tail)}`
}

export function riskTagClass(tag: UserRiskTag | string): string {
  if (tag === '高失败率' || tag === '额度不足') return 'risk-warning'
  if (tag === '已冻结') return 'risk-danger'
  if (tag === '新用户') return 'risk-info'
  if (tag === '正常') return 'risk-success'
  return 'risk-neutral'
}

export function cleanText(value: unknown, fallback = '-'): string {
  if (value === null || value === undefined) return fallback
  const text = String(value).trim()
  if (!text || text === 'undefined' || text === 'null' || text === 'NaN') return fallback
  return text
}

export function numberValue(value: unknown, fallback = 0): number {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

export function failureRateNumber(user?: AdminUser | null): number {
  const total = numberValue(user?.totalJobs)
  const fail = user?.failJobs === undefined
    ? Math.max(0, total - numberValue(user?.successJobs))
    : numberValue(user.failJobs)
  if (!total) return 0
  return Math.round((fail / total) * 1000) / 10
}

function formatPercent(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value)
}

function hasText(value: unknown): boolean {
  const text = cleanText(value)
  return text !== '-' && text !== '无 unionId'
}

function isOlderThanDays(value: unknown, days: number): boolean {
  const date = toDate(value)
  if (!date) return false
  return Date.now() - date.getTime() > days * 24 * 60 * 60 * 1000
}

function isWithinHours(value: unknown, hours: number): boolean {
  const date = toDate(value)
  if (!date) return false
  const diff = Date.now() - date.getTime()
  return diff >= 0 && diff <= hours * 60 * 60 * 1000
}

function toDate(value: unknown): Date | null {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof value.toDate === 'function') {
    const date = value.toDate() as unknown
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null
  }
  const date = new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date
}
