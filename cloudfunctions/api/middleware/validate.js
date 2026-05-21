const RULES = {
  login: {
    optional: ['profile'],
  },
  getStyles: {},
  prepareUpload: {
    required: ['jobId'],
  },
  generate: {
    required: ['styleId', 'imageFileId'],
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
  return errors;
}

module.exports = { check };
