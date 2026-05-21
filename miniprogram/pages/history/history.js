const api = require('../../utils/api');
const auth = require('../../utils/auth');
const localJobs = require('../../utils/localJobs');
const { initCloud } = require('../../utils/cloud');
const { STYLE_NAME_MAP } = require('../../utils/styleUtils');

const MAX_THUMB_BATCH = 50;
const PROCESSING_POLL_INTERVAL = 8000;
const MAX_POLL_JOBS = 5;
const FINAL_FAILURE_MESSAGE = '生成失败，请重新尝试。';

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hour}:${minute}`;
}

function buildStatus(status) {
  if (status === 'SUCCESS') return { statusClass: 'success', statusText: '已完成' };
  if (status === 'FAILED') return { statusClass: 'fail', statusText: '失败' };
  if (status === 'DELETED' || status === 'NOT_FOUND') return { statusClass: 'fail', statusText: '已删除' };
  if (status === 'UPLOADING') return { statusClass: 'uploading', statusText: '上传中' };
  return { statusClass: 'processing', statusText: '生成中' };
}

function createServerJobId() {
  return `job_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeErrorMessage(err) {
  if (api.isRecoverableTimeoutError(err)) {
    return '生成还在后台处理中，请稍后刷新作品列表。';
  }
  const msg = api.getErrorText(err) || '生成失败';
  return msg.length > 120 ? `${msg.slice(0, 120)}...` : msg;
}

function normalizeLocalJob(item) {
  const statusInfo = buildStatus(item.status);
  const thumbSrc = item.thumbSrc || item.previewPath || item.localFilePath || '';
  return {
    localJobId: item.localJobId || '',
    jobId: item.jobId || '',
    rowKey: item.localJobId || item.jobId || `local_${item.createdAt || item.updatedAt || ''}`,
    resultFileId: item.resultFileId || '',
    originalFileId: item.originalFileId || '',
    previewPath: item.previewPath || '',
    localFilePath: item.localFilePath || '',
    styleId: item.styleId || '',
    thumbSrc,
    originalThumbSrc: thumbSrc,
    displayStyleName: STYLE_NAME_MAP[item.styleId] || '未知风格',
    displayTime: formatTime(item.updatedAt || item.createdAt),
    statusClass: statusInfo.statusClass,
    statusText: statusInfo.statusText,
    rawStatus: item.status,
    retryCount: item.retryCount || 0,
    fromServer: false,
  };
}

function normalizeServerJob(item) {
  const statusInfo = buildStatus(item.status);
  const thumbSrc = item.thumbUrl || item.originalThumbUrl || '';
  return {
    localJobId: '',
    jobId: item.jobId || '',
    rowKey: item.jobId || `server_${item.createdAt || item.updatedAt || ''}`,
    resultFileId: item.resultFileId || '',
    originalFileId: item.originalFileId || '',
    previewPath: '',
    localFilePath: '',
    styleId: item.styleId || '',
    thumbSrc,
    originalThumbSrc: item.originalThumbUrl || '',
    displayStyleName: STYLE_NAME_MAP[item.styleId] || item.styleId || '未知风格',
    displayTime: formatTime(item.updatedAt || item.createdAt),
    statusClass: statusInfo.statusClass,
    statusText: statusInfo.statusText,
    rawStatus: item.status || '',
    retryCount: 0,
    errorMessage: item.errorMessage || '',
    fromServer: true,
  };
}

function mergeJobs(localNorm, serverJobs) {
  const localJobIds = new Set(localNorm.map((j) => j.jobId).filter(Boolean));
  const uniqueServer = (serverJobs || []).filter((s) => s.jobId && !localJobIds.has(s.jobId));
  return [...localNorm, ...uniqueServer];
}

function ensureQueueState() {
  const app = getApp();
  if (!app.globalData.localQueueState) {
    app.globalData.localQueueState = { inflight: {}, draining: false };
  }
  return app.globalData.localQueueState;
}

function buildDetailUrl(params) {
  const base = '/subpackages/result/pages/detail/detail?';
  return base + Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v || '')}`)
    .join('&');
}

Page({
  data: {
    jobs: [],
    loading: false,
    serverLoading: false,
    serverHasMore: true,
    authReady: false,
  },

  async onLoad() {
    this._serverJobs = [];
    this._serverCursor = null;
    this._thumbCache = {};
    this._processingPollTimer = null;
    this._pollingProcessing = false;
    const ready = await this.ensureAuthReady();
    if (!ready) return;
    this.updateDisplay();
    this.drainPendingJobs();
    this.loadServerHistory(true);
    this.startProcessingPoll();
  },

  async onShow() {
    const ready = await this.ensureAuthReady();
    if (!ready) return;
    const app = getApp();
    if (app.globalData.historyNeedsRefresh) {
      app.globalData.historyNeedsRefresh = false;
      this._serverJobs = [];
      this._serverCursor = null;
      this.updateDisplay();
      this.loadServerHistory(true);
    }
    this.updateDisplay();
    this.drainPendingJobs();
    this.pollProcessingJobs();
    this.startProcessingPoll();
  },

  onHide() {
    this.stopProcessingPoll();
  },

  onUnload() {
    this.stopProcessingPoll();
  },

  onReachBottom() {
    if (!this.data.serverLoading && this.data.serverHasMore) {
      this.loadServerHistory(false);
    }
  },

  async ensureAuthReady() {
    if (this._ensuringAuth) return this._ensuringAuth;
    this._ensuringAuth = auth.ensureLogin()
      .then(() => {
        this.setData({ authReady: true });
        return true;
      })
      .catch((err) => {
        console.warn('[history] auth failed', err);
        this.setData({
          authReady: false,
          jobs: [],
          loading: false,
          serverLoading: false,
        });
        wx.navigateTo({ url: '/pages/login/login' });
        return false;
      })
      .finally(() => {
        this._ensuringAuth = null;
      });
    return this._ensuringAuth;
  },

  updateDisplay() {
    const localRaw = localJobs.listJobs();
    const localNorm = localRaw.map(normalizeLocalJob);
    const merged = mergeJobs(localNorm, this._serverJobs || []);
    this.setData({ jobs: merged, loading: false });
    this.resolveThumbs();
  },

  async resolveThumbs() {
    const needResolve = this.data.jobs.filter((j) => {
      const fileId = j.resultFileId || j.originalFileId;
      if (!fileId || j.thumbSrc) return false;
      if (this._thumbCache[fileId]) return false;
      return ['SUCCESS', 'PROCESSING', 'UPLOADING', 'PENDING', 'FAILED'].includes(j.rawStatus);
    });

    const applyCache = (jobs) => jobs.map((j) => {
      const fileId = j.resultFileId || j.originalFileId;
      if (fileId && this._thumbCache[fileId]) {
        return { ...j, thumbSrc: this._thumbCache[fileId] };
      }
      return j;
    });

    if (!needResolve.length) {
      const updated = applyCache(this.data.jobs);
      const changed = updated.some((j, i) => j.thumbSrc !== this.data.jobs[i].thumbSrc);
      if (changed) this.setData({ jobs: updated });
      return;
    }

    const fileIds = [...new Set(needResolve.map((j) => j.resultFileId || j.originalFileId).filter(Boolean))]
      .slice(0, MAX_THUMB_BATCH);
    try {
      if (!initCloud()) return;
      const res = await wx.cloud.getTempFileURL({ fileList: fileIds });
      (res.fileList || []).forEach((f) => {
        if (f.fileID && f.tempFileURL && (!f.status || f.status === 0)) {
          this._thumbCache[f.fileID] = f.tempFileURL;
        }
      });
    } catch (_) {}

    this.setData({ jobs: applyCache(this.data.jobs) });
  },

  startProcessingPoll() {
    if (this._processingPollTimer) return;
    this._processingPollTimer = setInterval(() => {
      this.pollProcessingJobs();
    }, PROCESSING_POLL_INTERVAL);
  },

  stopProcessingPoll() {
    if (!this._processingPollTimer) return;
    clearInterval(this._processingPollTimer);
    this._processingPollTimer = null;
  },

  syncLocalJobsFromServer(serverJobs) {
    const localRaw = localJobs.listJobs();
    let changed = false;

    localRaw.forEach((localJob) => {
      if (!localJob.jobId) return;

      const match = (serverJobs || []).find((serverJob) => {
        return serverJob.jobId === localJob.jobId;
      });

      if (!match || !match.jobId) return;
      if (match.rawStatus === localJob.status && match.jobId === localJob.jobId) return;

      localJobs.updateJob(localJob.localJobId, {
        jobId: match.jobId,
        status: match.rawStatus || localJob.status,
        resultFileId: match.resultFileId || localJob.resultFileId || '',
        originalFileId: match.originalFileId || localJob.originalFileId || '',
        recoverableTimeout: false,
        recoverableAt: '',
        errorMessage: match.rawStatus === 'FAILED'
          ? FINAL_FAILURE_MESSAGE
          : '',
      });
      changed = true;
    });

    return changed;
  },

  async pollProcessingJobs() {
    if (!this.data.authReady) return;
    if (this._pollingProcessing) return;
    const jobs = localJobs.listJobs()
      .filter((job) => job.jobId && ['PROCESSING', 'UPLOADING'].includes(job.status))
      .slice(0, MAX_POLL_JOBS);
    if (!jobs.length) return;

    this._pollingProcessing = true;
    let changed = false;
    try {
      for (const job of jobs) {
        try {
          const res = await api.getJob(job.jobId);
          const status = res && res.status;
          if (!status || status === 'UNKNOWN' || status === 'PROCESSING') continue;

          if (status === 'DELETED' || status === 'NOT_FOUND') {
            localJobs.deleteJob(job.localJobId);
            changed = true;
          } else if (status === 'SUCCESS') {
            localJobs.updateJob(job.localJobId, {
              status: 'SUCCESS',
              jobId: res.jobId || job.jobId,
              resultFileId: res.resultFileId || '',
              originalFileId: res.originalFileId || job.originalFileId || '',
              recoverableTimeout: false,
              recoverableAt: '',
              errorMessage: '',
            });
            changed = true;
          } else if (status === 'FAILED') {
            localJobs.updateJob(job.localJobId, {
              status: 'FAILED',
              jobId: res.jobId || job.jobId,
              originalFileId: res.originalFileId || job.originalFileId || '',
              recoverableTimeout: false,
              recoverableAt: '',
              errorMessage: FINAL_FAILURE_MESSAGE,
            });
            changed = true;
          }
        } catch (err) {
          console.warn('[pollProcessingJobs] getJob failed', job.jobId, err);
        }
      }
    } finally {
      this._pollingProcessing = false;
      if (changed) {
        this.loadServerHistory(true);
      } else {
        this.updateDisplay();
      }
    }
  },

  async loadServerHistory(reset) {
    if (!this.data.authReady) return;
    if (this.data.serverLoading) return;
    if (!reset && !this.data.serverHasMore) return;

    this.setData({ serverLoading: true });
    if (reset) {
      this._serverJobs = [];
      this._serverCursor = null;
    }

    try {
      const res = await api.getHistory(20, this._serverCursor || null);
      const newItems = (res.items || []).map(normalizeServerJob);
      this._serverJobs = reset ? newItems : [...(this._serverJobs || []), ...newItems];
      this._serverCursor = res.nextCursor || null;
      this.syncLocalJobsFromServer(this._serverJobs);
      this.setData({ serverLoading: false, serverHasMore: !!res.hasMore });
      this.updateDisplay();
    } catch (_) {
      this.setData({ serverLoading: false });
    }
  },

  async drainPendingJobs() {
    if (!this.data.authReady) return;
    const queueState = ensureQueueState();
    if (queueState.draining) return;

    queueState.draining = true;
    try {
      while (true) {
        const nextJob = localJobs.listJobs().find(
          (job) => job.status === 'PENDING' && !queueState.inflight[job.localJobId]
        );
        if (!nextJob) break;

        const serverJobId = nextJob.jobId || createServerJobId();
        let originalFileId = nextJob.originalFileId || '';
        let generateCalled = false;

        queueState.inflight[nextJob.localJobId] = true;
        localJobs.updateJob(nextJob.localJobId, {
          jobId: serverJobId,
          status: nextJob.originalFileId ? 'PROCESSING' : 'UPLOADING',
          recoverableTimeout: false,
          recoverableAt: '',
          errorMessage: '',
        });
        this.updateDisplay();

        try {
          if (!originalFileId) {
            if (!initCloud()) throw new Error('云环境不可用');
            const uploadPlan = await api.prepareUpload(serverJobId, '.jpg');
            const cloudPath = uploadPlan.cloudPath;
            const uploadRes = await wx.cloud.uploadFile({
              cloudPath,
              filePath: nextJob.localFilePath,
            });
            originalFileId = uploadRes.fileID || '';
            localJobs.updateJob(nextJob.localJobId, {
              originalFileId,
              uploadTicket: uploadPlan.uploadTicket || '',
              status: 'PROCESSING',
              recoverableTimeout: false,
              recoverableAt: '',
              errorMessage: '',
            });
            this.updateDisplay();
          }

          generateCalled = true;
          const currentJob = localJobs.getJob(nextJob.localJobId) || nextJob;
          const result = await api.generate(
            nextJob.styleId,
            originalFileId,
            serverJobId,
            currentJob.uploadTicket || ''
          );
          if (result.status === 'SUCCESS') {
            localJobs.updateJob(nextJob.localJobId, {
              status: 'SUCCESS',
              jobId: result.jobId || serverJobId,
              resultFileId: result.resultFileId || '',
              originalFileId: result.originalFileId || originalFileId,
              recoverableTimeout: false,
              recoverableAt: '',
              errorMessage: '',
            });
          } else if (result.status === 'PROCESSING') {
            localJobs.updateJob(nextJob.localJobId, {
              status: 'PROCESSING',
              jobId: result.jobId || serverJobId,
              originalFileId: result.originalFileId || originalFileId,
              errorMessage: '',
            });
            this.pollProcessingJobs();
          } else {
            localJobs.updateJob(nextJob.localJobId, {
              status: 'FAILED',
              jobId: result.jobId || serverJobId,
              originalFileId: result.originalFileId || originalFileId,
              recoverableTimeout: false,
              recoverableAt: '',
              errorMessage: FINAL_FAILURE_MESSAGE,
            });
          }
        } catch (err) {
          const msg = normalizeErrorMessage(err);
          console.error('[drainPendingJobs] job failed', nextJob.localJobId, msg, err);
          if (generateCalled && api.isRecoverableTimeoutError(err)) {
            localJobs.markRecoverableTimeout(nextJob.localJobId, {
              jobId: serverJobId,
              originalFileId,
            });
            this.pollProcessingJobs();
          } else {
            localJobs.updateJob(nextJob.localJobId, {
              jobId: serverJobId,
              originalFileId,
              status: 'FAILED',
              recoverableTimeout: false,
              recoverableAt: '',
              errorMessage: msg,
            });
          }
        } finally {
          delete queueState.inflight[nextJob.localJobId];
          this.updateDisplay();
        }
      }
    } finally {
      queueState.draining = false;
    }
  },

  async onPullDownRefresh() {
    this._serverJobs = [];
    this._serverCursor = null;
    this._thumbCache = {};
    this.updateDisplay();
    await Promise.all([
      this.loadServerHistory(true),
      this.drainPendingJobs(),
      this.pollProcessingJobs(),
    ]);
    wx.stopPullDownRefresh();
  },

  onTapJob(e) {
    const { localjobid: localJobId = '', jobid: jobId = '' } = e.currentTarget.dataset;

    if (localJobId) {
      const localJob = localJobs.getJob(localJobId);
      if (!localJob) return;

      wx.navigateTo({
        url: buildDetailUrl({
          localJobId: localJob.localJobId,
          jobId: localJob.jobId || '',
          status: localJob.status,
          resultFileId: localJob.resultFileId || '',
          originalFileId: localJob.originalFileId || '',
          previewPath: localJob.previewPath || '',
          styleId: localJob.styleId || '',
        }),
      });
      return;
    }

    if (jobId) {
      const job = this.data.jobs.find((j) => j.jobId === jobId && j.fromServer);
      if (!job) return;

      wx.navigateTo({
        url: buildDetailUrl({
          localJobId: '',
          jobId: job.jobId,
          status: job.rawStatus,
          resultFileId: job.resultFileId || '',
          originalFileId: job.originalFileId || '',
          previewPath: '',
          styleId: job.styleId || '',
        }),
      });
    }
  },

  onGoCreate() {
    wx.switchTab({ url: '/pages/index/index' });
  },
});
