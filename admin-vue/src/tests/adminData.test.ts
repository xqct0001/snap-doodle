import { describe, expect, it } from 'vitest'
import {
  catalogCategories,
  catalogPublishedCategories,
  overviewMetricNumber,
  overviewTopStyles
} from '../views/adminData'

describe('admin API data adapters', () => {
  it('reads catalog categories from the live draftCatalog response shape', () => {
    const data = {
      draftCatalog: {
        categories: [
          { categoryId: 'doodle', styles: [{ styleId: 'doodle-travel' }] }
        ]
      }
    }

    expect(catalogCategories(data)).toEqual(data.draftCatalog.categories)
  })

  it('keeps compatibility with the earlier draft wrapper shape', () => {
    const data = {
      draft: {
        categories: [{ categoryId: 'draft-wrapper', styles: [] }]
      }
    }

    expect(catalogCategories(data)).toEqual(data.draft.categories)
  })

  it('reads published categories from publishedCatalog or published', () => {
    expect(catalogPublishedCategories({ publishedCatalog: { categories: [{ categoryId: 'p' }] } })).toHaveLength(1)
    expect(catalogPublishedCategories({ published: { categories: [{ categoryId: 'published-wrapper' }] } })).toHaveLength(1)
  })

  it('reads overview metrics from the current live overview shape', () => {
    const data = { users: 9, jobs: 44, credits: 80, analytics: { summary: { successJobs: 17 } } }

    expect(overviewMetricNumber(data, ['totalUsers', 'usersTotal', 'userCount', 'users'])).toBe(9)
    expect(overviewMetricNumber(data, ['totalJobs', 'jobsTotal', 'jobCount', 'jobs'])).toBe(44)
    expect(overviewMetricNumber(data, ['successJobs', 'successJobCount', 'analytics.summary.successJobs'])).toBe(17)
  })

  it('reads overview top styles from nested analytics when needed', () => {
    const rows = [{ styleId: 'manga-panel', generateCount: 3 }]
    expect(overviewTopStyles({ analytics: { topStyles: rows } })).toEqual(rows)
    expect(overviewTopStyles({ topStyles: rows })).toEqual(rows)
  })
})
