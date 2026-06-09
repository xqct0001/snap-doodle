import { defineStore } from 'pinia'
import { callAdmin, DEFAULT_API_URL, DEFAULT_ENV_ID, normalizeApiUrl } from '@/api/adminApi'
import { clearAdminToken, loadAdminSession, saveAdminSession } from './adminSession'

export const useAdminStore = defineStore('admin', {
  state: () => {
    const session = loadAdminSession()
    return {
      envId: session.envId || DEFAULT_ENV_ID,
      apiUrl: session.apiUrl || DEFAULT_API_URL,
      token: session.token,
      overview: null as Record<string, unknown> | null,
      loading: false,
      lastError: ''
    }
  },
  getters: {
    isAuthenticated: (state) => !!state.token
  },
  actions: {
    saveSession(next?: Partial<{ envId: string; apiUrl: string; token: string }>) {
      if (next) {
        this.envId = next.envId ?? this.envId
        this.apiUrl = normalizeApiUrl(next.apiUrl ?? this.apiUrl)
        this.token = next.token ?? this.token
      }
      saveAdminSession({
        envId: this.envId,
        apiUrl: this.apiUrl,
        token: this.token
      })
    },
    logout() {
      this.token = ''
      this.overview = null
      clearAdminToken()
    },
    async call<T = unknown>(adminAction: string, payload?: Record<string, unknown>): Promise<T> {
      this.loading = true
      this.lastError = ''
      try {
        return await callAdmin<T>({
          apiUrl: this.apiUrl,
          token: this.token,
          adminAction,
          payload
        })
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : String(err)
        throw err
      } finally {
        this.loading = false
      }
    },
    async login(next: { envId: string; apiUrl: string; token: string }) {
      this.saveSession(next)
      this.overview = await this.call<Record<string, unknown>>('getOverview')
    }
  }
})
