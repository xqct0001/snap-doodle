const assert = require('assert');

const adapters = require('../generationAdapters');

const style = {
  styleId: 'demo-style',
  promptSummary: 'demo style summary',
  allowText: false,
  preserveIdentity: true,
  params: { size: 'auto', quality: 'auto' },
  promptTemplate: {
    system: 'You are an image generation director.',
    user: 'Create a polished demo image.',
    negativeHints: ['watermark'],
  },
};

const provider = {
  providerId: 'test-provider',
  baseUrl: 'https://provider.example/v1',
  apiKey: 'secret-key',
};

const profile = {
  profileId: 'openai-images-json',
  protocol: 'openai-images-json',
  endpointPath: '/images/generations',
  imageInputMode: 'dataUrlField',
  imageField: 'image',
  responseParser: 'autoImage',
  defaultParams: {
    size: 'auto',
    quality: 'auto',
    background: 'auto',
    imageDetail: 'high',
    outputFormat: 'png',
    responseFormat: 'b64_json',
  },
  supportedModes: { image: true, text: true },
};

async function testRequestPayloadWithInputImage() {
  const calls = [];
  await adapters.generateImage({
    style,
    provider,
    profile,
    inputImage: {
      buffer: Buffer.from('source-image'),
      filename: 'source.jpg',
      mimeType: 'image/jpeg',
    },
    options: {
      modelId: 'cx/gpt-5.5-image',
      prompt: 'make it cinematic',
      aspectRatio: '1:1',
      quality: 'high',
      imageDetail: 'low',
    },
    sendRequest: async (url, requestOptions, body) => {
      calls.push({ url, requestOptions, body: JSON.parse(body.toString('utf8')) });
      return {
        statusCode: 200,
        body: Buffer.from(JSON.stringify({ data: [{ b64_json: Buffer.from('result').toString('base64') }] })),
      };
    },
  });

  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].url, 'https://provider.example/v1/images/generations');
  assert.strictEqual(calls[0].body.model, 'cx/gpt-5.5-image');
  assert.strictEqual(calls[0].body.quality, 'high');
  assert.strictEqual(calls[0].body.image_detail, 'low');
  assert.strictEqual(calls[0].body.response_format, 'b64_json');
  assert.strictEqual(calls[0].body.output_format, 'png');
  assert.ok(calls[0].body.image.startsWith('data:image/jpeg;base64,'));
  assert.ok(calls[0].body.prompt.includes('make it cinematic'));
}

async function testParserVariants() {
  const fromB64 = await adapters.parseImageResponse(
    { data: [{ b64_json: Buffer.from('b64-result').toString('base64') }] },
    {}
  );
  assert.strictEqual(fromB64.toString('utf8'), 'b64-result');

  const fromUrl = await adapters.parseImageResponse(
    { data: [{ url: 'https://cdn.example/result.png' }] },
    { downloadBuffer: async (url) => Buffer.from(`downloaded:${url}`) }
  );
  assert.strictEqual(fromUrl.toString('utf8'), 'downloaded:https://cdn.example/result.png');

  const fromResponses = await adapters.parseImageResponse(
    { output: [{ type: 'image_generation_call', result: Buffer.from('responses-result').toString('base64') }] },
    {}
  );
  assert.strictEqual(fromResponses.toString('utf8'), 'responses-result');
}

function testNormalizeBaseUrlRejectsInsecureByDefault() {
  const previous = process.env.SNAPDOODLE_ALLOW_INSECURE_MODEL_UPSTREAM;
  delete process.env.SNAPDOODLE_ALLOW_INSECURE_MODEL_UPSTREAM;
  try {
    assert.strictEqual(adapters.normalizeBaseUrl('https://provider.example'), 'https://provider.example/v1');
    assert.strictEqual(adapters.normalizeBaseUrl('https://provider.example/v1/'), 'https://provider.example/v1');
    assert.strictEqual(adapters.normalizeBaseUrl('http://provider.example'), '');
    assert.strictEqual(adapters.normalizeBaseUrl('https://user:pass@provider.example'), '');
  } finally {
    if (previous === undefined) delete process.env.SNAPDOODLE_ALLOW_INSECURE_MODEL_UPSTREAM;
    else process.env.SNAPDOODLE_ALLOW_INSECURE_MODEL_UPSTREAM = previous;
  }
}

function testNormalizeBaseUrlAllowsExplicitInsecureOptIn() {
  const previous = process.env.SNAPDOODLE_ALLOW_INSECURE_MODEL_UPSTREAM;
  process.env.SNAPDOODLE_ALLOW_INSECURE_MODEL_UPSTREAM = 'true';
  try {
    assert.strictEqual(adapters.normalizeBaseUrl('http://provider.example'), 'http://provider.example/v1');
  } finally {
    if (previous === undefined) delete process.env.SNAPDOODLE_ALLOW_INSECURE_MODEL_UPSTREAM;
    else process.env.SNAPDOODLE_ALLOW_INSECURE_MODEL_UPSTREAM = previous;
  }
}

async function run() {
  testNormalizeBaseUrlRejectsInsecureByDefault();
  testNormalizeBaseUrlAllowsExplicitInsecureOptIn();
  await testRequestPayloadWithInputImage();
  await testParserVariants();
  console.log('generationAdapters tests passed');
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
