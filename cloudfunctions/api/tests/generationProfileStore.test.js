const assert = require('assert');

const profileStore = require('../handlers/generationProfileStore');

function testDefaultProfileShape() {
  const profile = profileStore.defaultGenerationProfile();
  assert.strictEqual(profile.profileId, 'openai-images-json');
  assert.strictEqual(profile.name, 'OpenAI / 9Router 图片接口');
  assert.strictEqual(profile.protocol, 'openai-images-json');
  assert.strictEqual(profile.endpointPath, '/images/generations');
  assert.strictEqual(profile.imageInputMode, 'dataUrlField');
  assert.strictEqual(profile.imageField, 'image');
  assert.strictEqual(profile.responseParser, 'autoImage');
  assert.strictEqual(profile.defaultParams.responseFormat, 'b64_json');
  assert.strictEqual(profile.supportedModes.image, true);
  assert.strictEqual(profile.supportedModes.text, true);
}

function testProtocolTemplateMetadata() {
  const profile = profileStore.normalizeGenerationProfileInput({
    profileId: 'dashscope-wanx',
    name: '通义万相',
    protocol: 'dashscope-wanx-image',
    status: 'archived',
  });
  const publicProfile = profileStore.publicGenerationProfile(profile);

  assert.strictEqual(profile.protocol, 'dashscope-wanx-image');
  assert.strictEqual(profile.endpointPath, '/api/v1/services/aigc/image-generation/generation');
  assert.strictEqual(publicProfile.protocolLabel, '通义万相图片接口');
  assert.strictEqual(publicProfile.adapterStatus, 'planned');
}

function testNormalizeProfileInput() {
  const profile = profileStore.normalizeGenerationProfileInput({
    profileId: '  Custom Images  ',
    name: 'Custom Images',
    protocol: 'openai-images-json',
    endpointPath: 'images/generations',
    imageInputMode: 'dataUrlField',
    imageField: 'source_image',
    responseParser: 'dataB64Json',
    defaultParams: {
      size: '1024x1024',
      quality: 'high',
      background: 'auto',
      imageDetail: 'low',
      outputFormat: 'webp',
      responseFormat: 'b64_json',
    },
    supportedModes: { image: true, text: false },
    sortOrder: '12',
    status: 'active',
    notes: 'Operator note',
  });

  assert.strictEqual(profile.profileId, 'custom-images');
  assert.strictEqual(profile.endpointPath, '/images/generations');
  assert.strictEqual(profile.imageField, 'source_image');
  assert.strictEqual(profile.responseParser, 'dataB64Json');
  assert.deepStrictEqual(profile.defaultParams, {
    size: '1024x1024',
    quality: 'high',
    background: 'auto',
    imageDetail: 'low',
    outputFormat: 'webp',
    responseFormat: 'b64_json',
  });
  assert.deepStrictEqual(profile.supportedModes, { image: true, text: false });
  assert.strictEqual(profile.sortOrder, 12);
}

function testPublicAndRuntimeShapes() {
  const profile = profileStore.normalizeGenerationProfileInput({
    profileId: 'openai-images-json',
    name: 'OpenAI Images',
    notes: 'Internal note',
  });
  const publicProfile = profileStore.publicGenerationProfile(profile);
  const runtimeProfile = profileStore.runtimeGenerationProfilePublic(profile);

  assert.strictEqual(publicProfile.profileId, 'openai-images-json');
  assert.strictEqual(publicProfile.notes, 'Internal note');
  assert.strictEqual(runtimeProfile.profileId, 'openai-images-json');
  assert.strictEqual(runtimeProfile.name, 'OpenAI Images');
  assert.strictEqual(Object.prototype.hasOwnProperty.call(runtimeProfile, 'defaultParams'), false);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(runtimeProfile, 'notes'), false);
}

function run() {
  testDefaultProfileShape();
  testProtocolTemplateMetadata();
  testNormalizeProfileInput();
  testPublicAndRuntimeShapes();
  console.log('generationProfileStore tests passed');
}

run();
