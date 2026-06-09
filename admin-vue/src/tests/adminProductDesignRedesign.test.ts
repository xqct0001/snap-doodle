import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function source(path: string) {
  return readFileSync(join(process.cwd(), path), 'utf8')
}

describe('Product Design admin redesign contract', () => {
  it('defines a light enterprise admin visual language for the replacement UI', () => {
    const css = source('src/assets/main.scss')

    expect(css).toContain('--ops-canvas')
    expect(css).toContain('--ops-primary')
    expect(css).toContain('--ops-accent')
    expect(css).toContain('.control-admin-shell')
    expect(css).toContain('.control-topbar')
    expect(css).toContain('.control-titlebar')
    expect(css).toContain('--control-header-height')
    expect(css).toContain('.ops-page')
    expect(css).not.toContain('.ops-page-head')
    expect(css).toContain('.ops-stat-board')
    expect(css).toContain('.ops-command-bar')
    expect(css).toContain('.ops-panel')
    expect(css).toContain('.ops-data-table')
    expect(css).toContain('.control-drawer')
  })

  it('removes the abandoned template and experimental visual systems from the target stylesheet', () => {
    const css = source('src/assets/main.scss')

    expect(css).not.toContain('.template-admin-shell')
    expect(css).not.toContain('.template-card')
    expect(css).not.toContain('.template-data-table')
    expect(css).not.toContain('.enterprise-page')
    expect(css).not.toContain('.ops-lab-page')
    expect(css).not.toContain('.lab-panel')
    expect(css).not.toContain('.style-board-page')
  })

  it('does not import a template API contract over the existing CloudBase admin API', () => {
    expect(source('src/api/adminApi.ts')).toContain("action: 'admin'")
    expect(source('src/api/adminApi.ts')).toContain('adminAction')
    expect(source('src/stores/adminStore.ts')).toContain('saveAdminSession')
    expect(source('src/stores/adminStore.ts')).toContain('call<T = unknown>')
  })
})
