import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('catalog operations layout', () => {
  it('keeps the redesigned catalog workspace structure in place', () => {
    const source = readFileSync(join(process.cwd(), 'src/views/CatalogView.vue'), 'utf8')

    expect(source).toContain('catalog-page')
    expect(source).toContain('catalog-metric-strip')
    expect(source).toContain('catalog-filter-bar')
    expect(source).toContain('catalog-editor-head')
    expect(source).toContain('catalog-preview-panel')
  })
})
