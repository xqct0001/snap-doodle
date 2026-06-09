import { beforeEach, describe, expect, it } from 'vitest'
import { loadAdminSession, saveAdminSession, clearAdminToken } from '../stores/adminSession'

describe('adminSession storage', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('stores env and API settings in localStorage but token only in sessionStorage', () => {
    saveAdminSession({
      envId: 'env-1',
      apiUrl: 'https://api.example/admin',
      token: 'secret-token'
    })

    expect(JSON.parse(localStorage.getItem('snapdoodle-admin-settings-v4') || '{}')).toEqual({
      envId: 'env-1',
      apiUrl: 'https://api.example/admin'
    })
    expect(localStorage.getItem('snapdoodle-admin-token')).toBeNull()
    expect(sessionStorage.getItem('snapdoodle-admin-token')).toBe('secret-token')
  })

  it('loads token from sessionStorage and ignores localStorage token values', () => {
    localStorage.setItem('snapdoodle-admin-settings-v4', JSON.stringify({
      envId: 'env-2',
      apiUrl: 'https://api.example/two',
      token: 'old-local-token'
    }))
    sessionStorage.setItem('snapdoodle-admin-token', 'session-token')

    expect(loadAdminSession()).toEqual({
      envId: 'env-2',
      apiUrl: 'https://api.example/two',
      token: 'session-token'
    })
  })

  it('clears only the token on logout', () => {
    saveAdminSession({
      envId: 'env-1',
      apiUrl: 'https://api.example/admin',
      token: 'secret-token'
    })

    clearAdminToken()

    expect(sessionStorage.getItem('snapdoodle-admin-token')).toBeNull()
    expect(JSON.parse(localStorage.getItem('snapdoodle-admin-settings-v4') || '{}').apiUrl).toBe('https://api.example/admin')
  })
})
