const RULES = {
  admin: {
    required: ['adminAction', 'token'],
    optional: [
      'category',
      'categoryId',
      'style',
      'styleId',
      'asset',
      'overwrite',
      'keyword',
      'userKey',
      'status',
      'pageSize',
      'plan',
      'planId',
      'amount',
      'reason',
      'requestId',
      'periodDays',
      'remark',
      'provider',
      'providerId',
      'profile',
      'profileId',
      'draft',
    ],
  },
  login: {
    optional: ['profile'],
  },
  getMe: {},
  updateProfile: {
    optional: ['profile'],
  },
  getStyles: {},
  prepareUpload: {
    required: ['jobId'],
  },
  generate: {
    optional: ['styleId', 'imageFileId', 'uploadTicket', 'prompt', 'modelId', 'aspectRatio', 'imageControl', 'quality', 'background', 'imageDetail'],
  },
  getImageModels: {
  },
  getCreationConfig: {
  },
  getJob: {
    required: ['jobId'],
  },
  getHistory: {
    optional: ['pageSize', 'cursor'],
  },
  deleteJob: {
    required: ['jobId'],
  },
  markLocalResultLost: {
    required: ['jobId'],
  },
};

function check(action, data) {
  const rule = RULES[action];
  if (!rule) return [];
  const errors = [];
  (rule.required || []).forEach((key) => {
    if (!data[key]) errors.push(`Missing parameter: ${key}`);
  });
  if (data.jobId && !/^[a-zA-Z0-9_-]{1,80}$/.test(String(data.jobId))) {
    errors.push('Invalid jobId');
  }
  if (data.clientJobId && !/^[a-zA-Z0-9_-]{1,80}$/.test(String(data.clientJobId))) {
    errors.push('Invalid clientJobId');
  }
  if (data.pageSize !== undefined) {
    const pageSize = Number(data.pageSize);
    if (!Number.isFinite(pageSize) || pageSize < 1 || pageSize > 50) {
      errors.push('Invalid pageSize');
    }
  }
  if (data.imageFileId && typeof data.imageFileId !== 'string') {
    errors.push('Invalid imageFileId');
  }
  if (action === 'generate' && data.imageFileId && !data.uploadTicket) {
    errors.push('Missing parameter: uploadTicket');
  }
  if (data.uploadTicket && !/^[a-f0-9]{40}$/i.test(String(data.uploadTicket))) {
    errors.push('Invalid uploadTicket');
  }
  if (data.modelId && !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,95}$/.test(String(data.modelId))) {
    errors.push('Invalid modelId');
  }
  if (data.prompt !== undefined) {
    const prompt = String(data.prompt || '');
    if (prompt.length > 2000) errors.push('Prompt is too long');
  }
  return errors;
}

module.exports = { check };
