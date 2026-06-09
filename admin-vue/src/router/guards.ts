export type AdminRedirect = string | { path: string; query?: Record<string, string> } | null

export function resolveAdminRedirect(
  path: string,
  token: string,
  fullPath = path,
  loginRedirect = ''
): AdminRedirect {
  const isLogin = path === '/login'
  if (!token && !isLogin) {
    return {
      path: '/login',
      query: { redirect: fullPath || path }
    }
  }
  if (token && isLogin) return loginRedirect || '/overview'
  return null
}
