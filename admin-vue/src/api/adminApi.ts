export const DEFAULT_ENV_ID = 'cloud1-d0ga0f2se408e0548'
export const DEFAULT_API_URL = 'https://cloud1-d0ga0f2se408e0548-1433314568.ap-shanghai.app.tcloudbase.com/snapdoodle-admin-api'
export const MAX_ADMIN_JSON_BODY_BYTES = 96 * 1024
export const ADMIN_REQUEST_TIMEOUT_MS = 15000

export type AdminPayload = Record<string, unknown>

export interface AdminCallOptions {
  apiUrl: string
  token: string
  adminAction: string
  payload?: AdminPayload
}

interface AdminSuccess<T> {
  code: 0
  data: T
}

interface AdminFailure {
  code: number
  message?: string
}

type AdminResponse<T> = AdminSuccess<T> | AdminFailure

export class AdminApiError extends Error {
  code: number

  constructor(message: string, code = 9999) {
    super(message)
    this.name = 'AdminApiError'
    this.code = code
  }
}

export function normalizeApiUrl(value: string): string {
  const next = String(value || '').trim()
  return !next || next === 'api' ? DEFAULT_API_URL : next
}

export async function callAdmin<T = unknown>(
  options: AdminCallOptions,
  fetcher: typeof fetch = fetch
): Promise<T> {
  if (!options.token) {
    throw new AdminApiError('请先填写管理令牌', 1003)
  }

  const requestBody = JSON.stringify({
    action: 'admin',
    adminAction: options.adminAction,
    token: options.token,
    ...(options.payload || {})
  })

  const bodyBytes = new TextEncoder().encode(requestBody).length
  if (bodyBytes > MAX_ADMIN_JSON_BODY_BYTES) {
    throw new AdminApiError('请求内容超过 CloudBase HTTP 云函数 100KB 限制，请压缩图片或减少内容后重试', 1001)
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timeoutId = controller
    ? window.setTimeout(() => controller.abort(), ADMIN_REQUEST_TIMEOUT_MS)
    : null

  let response: Response
  try {
    response = await fetcher(options.apiUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: requestBody,
      signal: controller ? controller.signal : undefined
    })
  } catch (err) {
    if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
      throw new AdminApiError('后台接口请求超时，请检查网络或云函数状态后重试', 408)
    }
    throw err
  } finally {
    if (timeoutId) window.clearTimeout(timeoutId)
  }

  let body: AdminResponse<T> | null = null
  try {
    body = await response.json()
  } catch (_) {
    body = null
  }

  if (!response.ok) {
    throw new AdminApiError((body && 'message' in body && body.message) || `接口请求失败：HTTP ${response.status}`, response.status)
  }

  if (!body || body.code !== 0) {
    throw new AdminApiError((body && 'message' in body && body.message) || '后台接口调用失败', body ? body.code : 9999)
  }

  return (body as AdminSuccess<T>).data
}
