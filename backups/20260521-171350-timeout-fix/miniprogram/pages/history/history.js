const api = require('../../utils/api');
const localJobs = require('../../utils/localJobs');
const { initCloud } = require('../../utils/cloud');
const { STYLE_NAME_MAP } = require('../../utils/styleUtils');

const MAX_THUMB_BATCH = 50;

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
  if (status === 'UPLOADING') return { statusClass: 'uploading', statusText: '上传中' };
  return { statusClass: 'processing', statusText: '生成中' };
}

function normalizeLocalJob(item) {
  const statusInfo = buildStatus(item.status);
  return {
    localJobId: item.localJobId || '',
    jobId: item.jobId || '',
    resultFileId: item.resultFileId || '',
    originalFileId: item.originalFileId || '',
    previewPath: item.previewPath || '',
    localFilePath: item.localFilePath || '',
    styleId: item.styleId || '',
    thumbSrc: item.previewPath || '',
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
  return {
    localJobId: '',
    jobId: item.jobId || '',
    resultFileId: item.resultFileId || '',
    originalFileId: item.originalFileId || '',
    previewPath: '',
    localFilePath: '',
    styleId: item.styleId || '',
    thumbSrc: item.thumbUrl || '',
    displayStyleName: STYLE_NAME_MAP[item.styleId] || item.styleId || '未知风格',
    displayTime: formatTime(item.updatedAt || item.createdAt),
    statusClass: statusInfo.statusClass,
    statusText: statusInfo.statusText,
    rawStatus: item.status || '',
    retryCount: 0,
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
  },

  onLoad() {
    this._serverJobs = [];
    this._serverCursor = null;
    this._thumbCache = {};
    this.updateDisplay();
    this.drainPendingJobs();
    this.loadServerHistory(true);
  },

  onShow() {
    const app = getApp();
    if (app.globalData.historyNeedsRefresh) {
      app.globalData.historyNeedsRefresh = false;
      this._serverJobs = [];
      this._serverCursor = null;
      this.loadServerHistory(true);
    }
    this.updateDisplay();
    this.drainPendingJobs();
  },

  onReachBottom() {
    if (!this.data.serverLoading && this.data.serverHasMore) {
      this.loadServerHistory(false);
    }
  },

  updateDisplay() {
    const localRaw = localJobs.listJobs();
    const localNorm = localRaw.map(normalizeLocalJob);
    const merged = mergeJobs(localNorm, this._serverJobs || []);
    this.setData({ jobs: merged, loading: false });
    this.resolveLocalThumbs();
  },

  async resolveLocalThumbs() {
    const needResolve = this.data.jobs.filter((j) => {
      if (j.fromServer || j.rawStatus !== 'SUCCESS' || !j.resultFileId) return false;
      if (this._thumbCache[j.resultFileId]) return false;
      return true;
    });

    const applyCache = (jobs) => jobs.map((j) => {
      if (!j.fromServer && j.resultFileId && this._thumbCache[j.resultFileId]) {
        return { ...j, thumbSrc: this._thumbCache[j.resultFileId] };
      }
      return j;
    });

    if (!needResolve.length) {
      const updated = applyCache(this.data.jobs);
      const changed = updated.some((j, i) => j.thumbSrc !== this.data.jobs[i].thumbSrc);
      if (changed) this.setData({ jobs: updated });
      return;
    }

    const fileIds = needResolve.map((j) => j.resultFileId).slice(0, MAX_THUMB_BATCH);
    try {
      if (!initCloud()) return;
      const res = await wx.cloud.getTempFileURL({ fileList: fileIds });
      (res.fileList || []).forEach((f) => {
        if (f.tempFileURL) this._thumbCache[f.fileID] = f.tempFileURL;
      });
    } catch (_) {}

    this.setData({ jobs: applyCache(this.data.jobs) });
  },

  async loadServerHistory(reset) {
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
      this.setData({ serverLoading: false, serverHasMore: !!res.hasMore });
      this.updateDisplay();
    } catch (_) {
      this.setData({ serverLoading: false });
    }
  },

  async drainPendingJobs() {
    const queueState = ensureQueueState();
    if (queueState.draining) return;

    queueState.draining = true;
    try {
      while (true) {
        const nextJob = localJobs.listJobs().find(
          (job) => job.status === 'PENDING' && !queueState.inflight[job.localJobId]
        );
        if (!nextJob) break;

        queueState.inflight[nextJob.localJobId] = true;
        localJobs.updateJob(nextJob.localJobId, {
          status: nextJob.originalFileId ? 'PROCESSING' : 'UPLOADING',
          errorMessage: '',
        });
        this.updateDisplay();

        try {
          let originalFileId = nextJob.originalFileId;

          if (!originalFileId) {
            if (!initCloud()) throw new Error('云环境不可用');
            const cloudPath = `uploads/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
            const uploadRes = await wx.cloud.uploadFile({
              cloudPath,
              filePath: nextJob.localFilePath,
            });
            originalFileId = uploadRes.fileID || '';
            localJobs.updateJob(nextJob.localJobId, {
              originalFileId,
              status: 'PROCESSING',
              errorMessage: '',
            });
            this.updateDisplay();
          }

          const result = await api.generate(nextJob.styleId, originalFileId);
          localJobs.updateJob(nextJob.localJobId, {
            status: 'SUCCESS',
            jobId: result.jobId || '',
            resultFileId: result.resultFileId || '',
            originalFileId: result.originalFileId || originalFileId,
            errorMessage: '',
          });
        } catch (err) {
          const msg = (err && (err.message || err.errMsg)) || '生成失败';
          console.error('[drainPendingJobs] job failed', nextJob.localJobId, msg, err);
          localJobs.updateJob(nextJob.localJobId, {
            status: 'FAILED',
            errorMessage: msg,
          });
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
    ]);
    wx.stopPullDownRefresh();
  },

  onTapJob(e) {
    const { localjobid: localJobId = '', jobid: jobId = '' } = e.currentTarget.dataset;

    if (localJobId) {
      const localJob = localJobs.getJob(localJobId);
      if (!localJob) return;

      if (['PENDING', 'UPLOADING', 'PROCESSING'].includes(localJob.status)) {
        wx.showToast({ title: '还在生成中，请稍等', icon: 'none' });
        return;
      }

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

      if (!['SUCCESS', 'FAILED'].includes(job.rawStatus)) {
        wx.showToast({ title: '还在生成中，请稍等', icon: 'none' });
        return;
      }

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
