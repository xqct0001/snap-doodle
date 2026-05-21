const STORAGE_KEY = 'snapdoodleLocalJobs';
const MAX_JOBS = 50;

function readJobs() {
  try {
    const value = wx.getStorageSync(STORAGE_KEY);
    return Array.isArray(value) ? value : [];
  } catch (_) {
    return [];
  }
}

function writeJobs(jobs) {
  const nextJobs = (jobs || []).slice(0, MAX_JOBS);
  try {
    wx.setStorageSync(STORAGE_KEY, nextJobs);
  } catch (_) {}
  return nextJobs;
}

function sortJobs(jobs) {
  return [...(jobs || [])].sort((a, b) => {
    const aTime = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const bTime = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return bTime - aTime;
  });
}

function listJobs() {
  return sortJobs(readJobs());
}

function createJob(job) {
  const now = new Date().toISOString();
  const jobs = readJobs();
  const nextJob = {
    localJobId: `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    status: 'PENDING',
    retryCount: 0,
    recoverableTimeout: false,
    recoverableAt: '',
    createdAt: now,
    updatedAt: now,
    ...job,
  };
  jobs.unshift(nextJob);
  writeJobs(sortJobs(jobs));
  return nextJob;
}

function updateJob(localJobId, patch) {
  const jobs = readJobs();
  const nextJobs = jobs.map((job) => {
    if (job.localJobId !== localJobId) return job;
    return { ...job, ...patch, updatedAt: new Date().toISOString() };
  });
  writeJobs(sortJobs(nextJobs));
  return nextJobs.find((job) => job.localJobId === localJobId) || null;
}

function markRecoverableTimeout(localJobId, patch = {}) {
  return updateJob(localJobId, {
    ...patch,
    status: 'PROCESSING',
    recoverableTimeout: true,
    recoverableAt: new Date().toISOString(),
    errorMessage: '',
  });
}

function getJob(localJobId) {
  return readJobs().find((job) => job.localJobId === localJobId) || null;
}

function deleteJob(localJobId) {
  const jobs = readJobs();
  writeJobs(jobs.filter((job) => job.localJobId !== localJobId));
}

module.exports = {
  STORAGE_KEY,
  listJobs,
  createJob,
  updateJob,
  markRecoverableTimeout,
  getJob,
  deleteJob,
};
