const RULES = {
  getStyles: {},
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
    if (!data[key]) errors.push(`缺少参数: ${key}`);
  });
  return errors;
}

module.exports = { check };
