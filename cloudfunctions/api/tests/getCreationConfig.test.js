const assert = require('assert');

const getCreationConfig = require('../handlers/getCreationConfig');

function testSafeCreationConfigShape() {
  const config = getCreationConfig.buildCreationConfig({
    imageModels: {
      defaultModel: 'cx/gpt-5.5-image',
      models: [{ id: 'cx/gpt-5.5-image', label: 'cx/gpt-5.5-image' }],
      source: 'admin-provider',
      provider: {
        providerId: 'main',
        name: 'Main Provider',
        source: 'admin',
        defaultImageModel: 'cx/gpt-5.5-image',
        apiKey: 'must-not-leak',
        baseUrl: 'https://must-not-leak.example/v1',
      },
    },
    generationProfile: {
      profileId: 'openai-images-json',
      name: 'OpenAI-compatible Images JSON',
      protocol: 'openai-images-json',
      endpointPath: '/images/generations',
      imageInputMode: 'dataUrlField',
      responseParser: 'autoImage',
      defaultParams: { secret: 'must-not-leak' },
      notes: 'must-not-leak',
    },
  });

  assert.strictEqual(config.defaultModel, 'cx/gpt-5.5-image');
  assert.strictEqual(config.models.length, 1);
  assert.strictEqual(config.provider.providerId, 'main');
  assert.strictEqual(config.provider.name, 'Main Provider');
  assert.strictEqual(config.provider.apiKey, undefined);
  assert.strictEqual(config.provider.baseUrl, undefined);
  assert.strictEqual(config.generationProfile.profileId, 'openai-images-json');
  assert.strictEqual(config.generationProfile.defaultParams, undefined);
  assert.strictEqual(config.generationProfile.notes, undefined);
  assert.ok(config.uiParams.aspectRatios.length > 0);
  assert.ok(config.uiParams.qualities.length > 0);
  assert.strictEqual(config.uiParams.defaults.background, 'auto');
}

function run() {
  testSafeCreationConfigShape();
  console.log('getCreationConfig tests passed');
}

run();
