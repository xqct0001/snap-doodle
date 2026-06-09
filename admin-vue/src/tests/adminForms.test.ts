import { describe, expect, it } from 'vitest'
import {
  buildGenerationProfilePayload,
  buildModelProviderPayload,
  buildPaymentOrderDraftPayload,
  buildPaymentPlanPayload,
  buildStylePayload,
  lines
} from '../views/formPayloads'

describe('admin form payloads', () => {
  it('splits comma, Chinese comma, ideographic comma, and newline separated lists', () => {
    expect(lines('tag-a, tag-b，tag-c、tag-d\ntag-e')).toEqual([
      'tag-a',
      'tag-b',
      'tag-c',
      'tag-d',
      'tag-e'
    ])
  })

  it('serializes catalog styles using the saveStyle contract', () => {
    expect(buildStylePayload({
      styleId: 'ink-poster',
      categoryId: 'poster',
      nameZh: '墨色海报',
      nameEn: 'Ink Poster',
      priority: 7,
      status: 'active',
      description: '适合海报',
      promptSummary: '水墨质感',
      tags: 'ink\nposter',
      suitableFor: '头像，封面',
      coverImage: 'cloud://cover',
      sampleImages: 'cloud://sample-a\ncloud://sample-b',
      themeStart: '#ffffff',
      themeEnd: '#f8fafc',
      themeAccent: '#1677ff',
      themeInk: '#111827',
      allowText: true,
      preserveIdentity: false,
      modelPrefer: 'cx/gpt-5.5-image',
      size: 'auto',
      quality: 'high',
      promptSystem: 'system prompt',
      promptUser: 'user prompt',
      negativeHints: 'watermark, logo',
      version: '1.0.0'
    })).toEqual({
      styleId: 'ink-poster',
      categoryId: 'poster',
      name: { zh: '墨色海报', en: 'Ink Poster' },
      priority: 7,
      status: 'active',
      description: '适合海报',
      promptSummary: '水墨质感',
      tags: ['ink', 'poster'],
      suitableFor: ['头像', '封面'],
      coverImage: 'cloud://cover',
      sampleImages: ['cloud://sample-a', 'cloud://sample-b'],
      previewTheme: {
        start: '#ffffff',
        end: '#f8fafc',
        accent: '#1677ff',
        ink: '#111827'
      },
      allowText: true,
      preserveIdentity: false,
      modelPrefer: 'cx/gpt-5.5-image',
      params: { size: 'auto', quality: 'high' },
      promptTemplate: {
        system: 'system prompt',
        user: 'user prompt',
        negativeHints: ['watermark', 'logo']
      },
      version: '1.0.0'
    })
  })

  it('serializes model provider and generation profile forms', () => {
    expect(buildModelProviderPayload({
      providerId: 'nine-router',
      name: '9Router',
      baseUrl: 'https://api.example/v1',
      apiKey: '',
      defaultImageModel: 'cx/gpt-5.5-image',
      analysisModel: 'cx/gpt-5.5',
      models: 'cx/gpt-5.5-image',
      allModels: 'cx/gpt-5.5-image\ncx/gpt-5.5',
      notes: 'primary',
      sortOrder: 10,
      status: 'active'
    })).toEqual({
      providerId: 'nine-router',
      name: '9Router',
      baseUrl: 'https://api.example/v1',
      apiKey: '',
      defaultImageModel: 'cx/gpt-5.5-image',
      analysisModel: 'cx/gpt-5.5',
      models: ['cx/gpt-5.5-image'],
      allModels: ['cx/gpt-5.5-image', 'cx/gpt-5.5'],
      notes: 'primary',
      sortOrder: 10,
      status: 'active'
    })

    expect(buildGenerationProfilePayload({
      profileId: 'openai-images-json',
      name: 'OpenAI Images',
      protocol: 'openai-images-json',
      endpointPath: '/images/generations',
      imageInputMode: 'dataUrlField',
      imageField: 'image',
      responseParser: 'autoImage',
      size: 'auto',
      quality: 'auto',
      background: 'auto',
      imageDetail: 'high',
      outputFormat: 'png',
      responseFormat: 'b64_json',
      supportImage: true,
      supportText: false,
      notes: 'default',
      sortOrder: 0,
      status: 'active'
    }).supportedModes).toEqual({ image: true, text: false })
  })

  it('serializes payment plan and order forms', () => {
    expect(buildPaymentPlanPayload({
      planId: 'starter',
      title: 'Starter',
      description: 'basic pack',
      credits: 30,
      bonusCredits: 5,
      priceFen: 990,
      currency: 'CNY',
      sortOrder: 20,
      status: 'active'
    }).bonusCredits).toBe(5)

    expect(buildPaymentOrderDraftPayload({
      userKey: 'u_1',
      planId: 'starter',
      remark: 'manual test'
    })).toEqual({
      userKey: 'u_1',
      planId: 'starter',
      remark: 'manual test'
    })
  })
})
