import { DEFAULT_API_URL, DEFAULT_ENV_ID, normalizeApiUrl } from '@/api/adminApi'

export const SETTINGS_KEY = 'snapdoodle-admin-settings-v4'
export const TOKEN_SESSION_KEY = 'snapdoodle-admin-token'

export interface AdminSession {
  envId: string
  apiUrl: string
  token: string
}

export function loadAdminSession(): AdminSession {
  let saved: Record<string, string> = {}
  try {
    saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')
  } catch (_) {
    saved = {}
  }

  return {
    envId: saved.envId || DEFAULT_ENV_ID,
    apiUrl: normalizeApiUrl(saved.apiUrl || saved.functionName || DEFAULT_API_URL),
    token: sessionStorage.getItem(TOKEN_SESSION_KEY) || ''
  }
}

export function saveAdminSession(session: AdminSession): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({
    envId: session.envId || DEFAULT_ENV_ID,
    apiUrl: normalizeApiUrl(session.apiUrl)
  }))
  sessionStorage.setItem(TOKEN_SESSION_KEY, session.token || '')
}

export function clearAdminToken(): void {
  sessionStorage.removeItem(TOKEN_SESSION_KEY)
}
