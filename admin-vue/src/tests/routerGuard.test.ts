import { describe, expect, it } from 'vitest'
import { resolveAdminRedirect } from '../router/guards'

describe('route guards', () => {
  it('sends anonymous users to login with the original route preserved', () => {
    expect(resolveAdminRedirect('/catalog', '', '/catalog')).toEqual({
      path: '/login',
      query: { redirect: '/catalog' }
    })
  })

  it('sends signed-in users away from login to the preserved redirect', () => {
    expect(resolveAdminRedirect('/login', 'token', '/login?redirect=/catalog', '/catalog')).toBe('/catalog')
  })

  it('sends signed-in users away from login to overview when no redirect exists', () => {
    expect(resolveAdminRedirect('/login', 'token', '/login')).toBe('/overview')
  })

  it('allows signed-in users to open protected routes', () => {
    expect(resolveAdminRedirect('/catalog', 'token', '/catalog')).toBeNull()
  })
})
