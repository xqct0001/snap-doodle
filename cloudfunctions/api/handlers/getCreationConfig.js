const modelRouter = require('../modelRouter');
const generationProfileStore = require('./generationProfileStore');

const ASPECT_RATIOS = [
  { id: 'auto', label: 'Auto' },
  { id: '1:1', label: '1:1' },
  { id: '3:4', label: '3:4' },
  { id: '4:5', label: '4:5' },
  { id: '9:16', label: '9:16' },
  { id: '16:9', label: '16:9' },
  { id: '4:3', label: '4:3' },
  { id: '5:4', label: '5:4' },
];

const IMAGE_CONTROLS = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'strict', label: 'Strict' },
  { id: 'loose', label: 'Loose' },
];

const QUALITIES = [
  { id: 'auto', label: 'Auto' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
];

const IMAGE_DETAILS = [
  { id: 'high', label: 'High' },
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Low' },
];

function safeProvider(provider = {}) {
  return {
    providerId: provider.providerId || '',
    name: provider.name || provider.providerId || '',
    source: provider.source || '',
    defaultImageModel: provider.defaultImageModel || '',
  };
}

function safeProfile(profile = {}) {
  return generationProfileStore.runtimeGenerationProfilePublic(profile);
}

function buildCreationConfig(params = {}) {
  const imageModels = params.imageModels || {};
  const generationProfile = params.generationProfile || generationProfileStore.defaultGenerationProfile();
  return {
    defaultModel: imageModels.defaultModel || '',
    models: Array.isArray(imageModels.models) ? imageModels.models : [],
    source: imageModels.source || '',
    provider: safeProvider(imageModels.provider || {}),
    generationProfile: safeProfile(generationProfile),
    uiParams: {
      aspectRatios: ASPECT_RATIOS,
      imageControls: IMAGE_CONTROLS,
      qualities: QUALITIES,
      imageDetails: IMAGE_DETAILS,
      defaults: {
        aspectRatio: 'auto',
        imageControl: 'balanced',
        quality: 'auto',
        background: 'auto',
        imageDetail: 'high',
      },
    },
  };
}

async function getCreationConfig() {
  const [imageModels, generationProfile] = await Promise.all([
    modelRouter.listImageModels(),
    generationProfileStore.resolveActiveGenerationProfile(),
  ]);
  return buildCreationConfig({ imageModels, generationProfile });
}

module.exports = getCreationConfig;
module.exports.buildCreationConfig = buildCreationConfig;
