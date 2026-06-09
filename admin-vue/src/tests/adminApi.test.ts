import { describe, expect, it, vi } from 'vitest'
import { callAdmin, MAX_ADMIN_JSON_BODY_BYTES } from '../api/adminApi'

describe('adminApi', () => {
  it('sends the stable CloudBase admin payload shape', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ code: 0, data: { users: [] } })
    })) as unknown as typeof fetch

    const result = await callAdmin<{ users: unknown[] }>({
      apiUrl: 'https://api.example/admin',
      token: 'secret-token',
      adminAction: 'listUsers',
      payload: { pageSize: 20 }
    }, fetchMock)

    expect(result.users).toEqual([])
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example/admin',
      expect.objectContaining({
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'admin',
          adminAction: 'listUsers',
          token: 'secret-token',
          pageSize: 20
        })
      })
    )
  })

  it('turns non-zero API responses into errors', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ code: 1003, message: 'bad token' })
    })) as unknown as typeof fetch

    await expect(callAdmin({
      apiUrl: 'https://api.example/admin',
      token: 'bad-token',
      adminAction: 'getOverview'
    }, fetchMock)).rejects.toThrow('bad token')
  })

  it('requires a session token before calling the backend', async () => {
    const fetchMock = vi.fn() as unknown as typeof fetch

    await expect(callAdmin({
      apiUrl: 'https://api.example/admin',
      token: '',
      adminAction: 'getOverview'
    }, fetchMock)).rejects.toThrow('请先填写管理令牌')

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('turns HTTP failures into user-facing errors', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ code: 500, message: 'cloud function crashed' })
    })) as unknown as typeof fetch

    await expect(callAdmin({
      apiUrl: 'https://api.example/admin',
      token: 'secret-token',
      adminAction: 'getOverview'
    }, fetchMock)).rejects.toThrow('cloud function crashed')
  })

  it('blocks payloads that would exceed the CloudBase HTTP body limit', async () => {
    const fetchMock = vi.fn() as unknown as typeof fetch

    await expect(callAdmin({
      apiUrl: 'https://api.example/admin',
      token: 'secret-token',
      adminAction: 'uploadAsset',
      payload: { asset: { base64: 'x'.repeat(MAX_ADMIN_JSON_BODY_BYTES) } }
    }, fetchMock)).rejects.toThrow('请求内容超过 CloudBase HTTP 云函数 100KB 限制')

    expect(fetchMock).not.toHaveBeenCalled()
  })
})
