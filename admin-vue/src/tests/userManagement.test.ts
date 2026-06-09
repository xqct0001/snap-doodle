import { describe, expect, it } from 'vitest'
import {
  buildUserMetrics,
  buildUserRiskTags,
  buildUserListPayload,
  creditIntentText,
  filterUsersByQuickFilter,
  formatAdminDate,
  shortId,
  statusLabel,
  userIdentityLine
} from '../views/userManagement'

describe('user management helpers', () => {
  it('serializes user list filters for the backend contract', () => {
    expect(buildUserListPayload({
      keyword: ' user_abc ',
      status: 'frozen',
      page: 2,
      pageSize: 25,
      sortBy: 'createdAt',
      sortOrder: 'asc'
    })).toEqual({
      keyword: 'user_abc',
      status: 'frozen',
      page: 2,
      pageSize: 25,
      sortBy: 'createdAt',
      sortOrder: 'asc'
    })
  })

  it('formats account status and identity text for operators', () => {
    expect(statusLabel('active')).toBe('正常')
    expect(statusLabel('frozen')).toBe('已冻结')
    expect(userIdentityLine({
      userKey: 'u_123456789',
      openIdMasked: 'openid...7890',
      unionIdMasked: ''
    })).toContain('openid...7890')
  })

  it('describes credit adjustments before submission', () => {
    expect(creditIntentText(5)).toBe('增加 5 点额度')
    expect(creditIntentText(-2)).toBe('扣减 2 点额度')
    expect(creditIntentText(0)).toBe('不调整额度')
  })

  it('builds operator risk tags without throwing on sparse backend fields', () => {
    const recent = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const stale = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString()

    expect(buildUserRiskTags({
      userKey: 'u1',
      totalJobs: 10,
      successJobs: 4,
      creditsBalance: 3,
      unionIdMasked: '',
      status: 'frozen',
      lastLoginAt: stale,
      createdAt: recent
    })).toEqual(['高失败率', '额度不足', '无 unionId', '已冻结', '低活跃', '新用户'])

    expect(buildUserRiskTags({ userKey: 'u2' })).toEqual(['额度不足', '无 unionId'])
  })

  it('formats operator-facing dates and ids safely', () => {
    expect(formatAdminDate('2026-06-08T09:05:20.000Z')).toMatch(/2026-06-08 \d{2}:05/)
    expect(formatAdminDate('')).toBe('-')
    expect(shortId('abcdef1234567890', 6, 4)).toBe('abcdef...7890')
    expect(shortId('')).toBe('-')
  })

  it('filters users by quick risk buckets and summarizes metrics', () => {
    const users = [
      { userKey: 'a', totalJobs: 10, successJobs: 4, creditsBalance: 4, unionIdMasked: 'union', status: 'active' },
      { userKey: 'b', totalJobs: 3, successJobs: 3, creditsBalance: 20, unionIdMasked: '', status: 'active' },
      { userKey: 'c', totalJobs: 1, successJobs: 1, creditsBalance: 8, unionIdMasked: 'union', status: 'frozen' }
    ]

    expect(filterUsersByQuickFilter(users, 'highFailure').map((user) => user.userKey)).toEqual(['a'])
    expect(filterUsersByQuickFilter(users, 'lowCredits').map((user) => user.userKey)).toEqual(['a'])
    expect(filterUsersByQuickFilter(users, 'missingUnionId').map((user) => user.userKey)).toEqual(['b'])
    expect(filterUsersByQuickFilter(users, 'frozen').map((user) => user.userKey)).toEqual(['c'])
    expect(buildUserMetrics(users, 10)).toEqual({
      totalUsers: 10,
      pendingUsers: 3,
      creditRisk: 1,
      highFailure: 1,
      todayJobs: 14
    })
  })
})
