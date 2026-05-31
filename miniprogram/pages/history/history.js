const api = require('../../utils/api');
const auth = require('../../utils/auth');
const localJobs = require('../../utils/localJobs');
const localFiles = require('../../utils/localFiles');
const { initCloud } = require('../../utils/cloud');
const { STYLE_NAME_MAP } = require('../../utils/styleUtils');

const MAX_THUMB_BATCH = 50;
const PROCESSING_POLL_INTERVAL = 8000;
const MAX_POLL_JOBS = 5;
const JOB_NOT_FOUND_GRACE_MS = 90 * 1000;
const FINAL_FAILURE_MESSAGE = '生成失败，请重新尝试。';
const LOST_RESULT_MESSAGE = '当前设备没有收到结果图，已自动退回额度，请重新生成。';
const ASPECT_RATIO_LABELS = {
  auto: '智能',
  '1:1': '方图 1:1',
  '3:4': '竖图 3:4',
  '4:5': '小红书 4:5',
  '9:16': '手机竖屏 9:16',
  '16:9': '横屏 16:9',
  '4:3': '横图 4:3',
  '5:4': '宽图 5:4',
};
const IMAGE_CONTROL_LABELS = {
  balanced: '平衡改造',
  strict: '锁定原图',
  loose: '自由发挥',
};
const QUALITY_LABELS = {
  auto: '质量自动',
  high: '高清',
  medium: '标准',
  low: '轻量',
};
const IMAGE_DETAIL_LABELS = {
  auto: '细节自动',
  high: '细节高清',
  low: '细节轻量',
};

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
  if (status === 'FAILED') return { statusClass: 'fail', statusText: '未完成' };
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

function getJobAgeMs(job) {
  return getTimestampAgeMs(job && (job.submitStartedAt || job.recoverableAt || job.updatedAt || job.createdAt));
}

function getTimestampAgeMs(value) {
  const createdTime = new Date(value || 0).getTime();
  if (!createdTime || Number.isNaN(createdTime)) return Number.POSITIVE_INFINITY;
  return Date.now() - createdTime;
}

function isFreshSubmittedJob(job) {
  return getJobAgeMs(job) < JOB_NOT_FOUND_GRACE_MS;
}

function isRecoverableGraceJob(job) {
  return Boolean(job && job.recoverableTimeout)
    && getTimestampAgeMs(job.recoverableAt || job.updatedAt) < JOB_NOT_FOUND_GRACE_MS;
}

function shouldResumeSubmitPendingJob(job) {
  return Boolean(job && job.submitPending && ['UPLOADING', 'PROCESSING'].includes(job.status));
}

function inferCreateMode(job) {
  const mode = job && job.createMode;
  if (mode === 'image' || mode === 'text') return mode;
  return job && (job.originalFileId || job.localFilePath || job.originalLocalPath || job.previewPath)
    ? 'image'
    : 'text';
}

function aspectRatioLabel(value) {
  return ASPECT_RATIO_LABELS[value] || ASPECT_RATIO_LABELS.auto;
}

function imageControlLabel(value) {
  return IMAGE_CONTROL_LABELS[value] || IMAGE_CONTROL_LABELS.balanced;
}

function qualityLabel(value) {
  return QUALITY_LABELS[value] || QUALITY_LABELS.auto;
}

function imageDetailLabel(value) {
  return IMAGE_DETAIL_LABELS[value] || IMAGE_DETAIL_LABELS.high;
}

function displayStyleName(styleId, createMode) {
  if (createMode === 'text') return '自由文生图';
  return STYLE_NAME_MAP[styleId] || '未知风格';
}

function normalizeLocalJob(item) {
  const statusInfo = buildStatus(item.status);
  const createMode = inferCreateMode(item);
  const hasLocalResult = !!item.resultLocalPath;
  const isExpired = !!(item.assetsExpired || item.resultExpired) && !hasLocalResult;
  const sourceThumb = createMode === 'image'
    ? (item.previewPath || item.originalLocalPath || item.localFilePath || '')
    : '';
  const thumbSrc = isExpired ? '' : (item.thumbSrc || item.resultLocalPath || sourceThumb);
  const prompt = String(item.prompt || '').trim();
  const aspectRatio = item.aspectRatio || 'auto';
  const imageControl = createMode === 'image' ? (item.imageControl || 'balanced') : '';
  const quality = item.quality || 'auto';
  const background = item.background || 'auto';
  const imageDetail = item.imageDetail || 'high';
  const sourcePath = createMode === 'image'
    ? (item.originalLocalPath || item.localFilePath || item.previewPath || '')
    : '';
  return {
    localJobId: item.localJobId || '',
    jobId: item.jobId || '',
    rowKey: item.localJobId || item.jobId || `local_${item.createdAt || item.updatedAt || ''}`,
    resultFileId: item.resultFileId || '',
    originalFileId: item.originalFileId || '',
    previewPath: createMode === 'image' ? (item.previewPath || '') : '',
    localFilePath: createMode === 'image' ? (item.localFilePath || '') : '',
    originalLocalPath: sourcePath,
    resultLocalPath: item.resultLocalPath || '',
    assetsExpireAt: item.assetsExpireAt || '',
    sourceExpireAt: item.sourceExpireAt || '',
    resultExpireAt: item.resultExpireAt || '',
    assetsExpired: isExpired,
    sourceExpired: !!item.sourceExpired,
    resultExpired: !!item.resultExpired || isExpired,
    createMode,
    styleId: item.styleId || '',
    prompt,
    modelId: item.modelId || '',
    aspectRatio,
    imageControl,
    quality,
    background,
    imageDetail,
    aspectRatioLabel: aspectRatioLabel(aspectRatio),
    imageControlLabel: imageControl ? imageControlLabel(imageControl) : '',
    qualityLabel: qualityLabel(quality),
    imageDetailLabel: imageDetailLabel(imageDetail),
    promptSummary: prompt ? (prompt.length > 42 ? `${prompt.slice(0, 42)}...` : prompt) : '',
    thumbSrc,
    originalThumbSrc: thumbSrc,
    displayStyleName: item.styleName || displayStyleName(item.styleId, createMode),
    displayTime: formatTime(item.updatedAt || item.createdAt),
    statusClass: statusInfo.statusClass,
    statusText: statusInfo.statusText,
    status: item.status,
    rawStatus: item.status,
    isFailed: item.status === 'FAILED',
    isProcessing: ['PENDING', 'UPLOADING', 'PROCESSING'].includes(item.status),
    errorMessage: item.errorMessage || '',
    retryCount: item.retryCount || 0,
    fromServer: false,
    sortTime: new Date(item.updatedAt || item.createdAt || 0).getTime() || 0,
  };
}

function normalizeServerJob(item) {
  const statusInfo = buildStatus(item.status);
  const isExpired = !!(item.assetsExpired || item.resultExpired);
  const prompt = String(item.prompt || '').trim();
  const thumbSrc = isExpired ? '' : (item.thumbUrl || item.originalThumbUrl || '');
  const createMode = item.originalFileId ? 'image' : 'text';
  const aspectRatio = item.aspectRatio || 'auto';
  const imageControl = createMode === 'image' ? (item.imageControl || 'balanced') : '';
  const quality = item.quality || 'auto';
  const background = item.background || 'auto';
  const imageDetail = item.imageDetail || 'high';
  return {
    localJobId: '',
    jobId: item.jobId || '',
    rowKey: `server_${item.jobId || item.createdAt || item.updatedAt || Math.random()}`,
    resultFileId: item.resultFileId || '',
    originalFileId: item.originalFileId || '',
    previewPath: '',
    localFilePath: '',
    originalLocalPath: '',
    resultLocalPath: '',
    assetsExpireAt: item.assetsExpireAt || '',
    sourceExpireAt: item.sourceExpireAt || '',
    resultExpireAt: item.resultExpireAt || '',
    assetsExpired: isExpired,
    sourceExpired: !!item.sourceExpired,
    resultExpired: !!item.resultExpired || isExpired,
    createMode,
    styleId: item.styleId || '',
    prompt,
    modelId: item.modelUsed || '',
    aspectRatio,
    imageControl,
    quality,
    background,
    imageDetail,
    aspectRatioLabel: aspectRatioLabel(aspectRatio),
    imageControlLabel: imageControl ? imageControlLabel(imageControl) : '',
    qualityLabel: qualityLabel(quality),
    imageDetailLabel: imageDetailLabel(imageDetail),
    promptSummary: prompt ? (prompt.length > 42 ? `${prompt.slice(0, 42)}...` : prompt) : '',
    thumbSrc,
    originalThumbSrc: item.originalThumbUrl || thumbSrc,
    displayStyleName: item.styleName || displayStyleName(item.styleId, createMode),
    displayTime: formatTime(item.updatedAt || item.createdAt),
    statusClass: isExpired && item.status === 'SUCCESS' ? 'fail' : statusInfo.statusClass,
    statusText: isExpired && item.status === 'SUCCESS' ? '已过期' : statusInfo.statusText,
    status: item.status,
    rawStatus: item.status,
    isFailed: item.status === 'FAILED',
    isProcessing: ['PENDING', 'UPLOADING', 'PROCESSING'].includes(item.status),
    errorMessage: item.errorMessage || '',
    retryCount: item.retryCount || 0,
    fromServer: true,
    sortTime: new Date(item.updatedAt || item.createdAt || 0).getTime() || 0,
  };
}

function mergeJobs(localItems, serverItems) {
  const localJobIds = new Set(localItems.map((job) => job.jobId).filter(Boolean));
  return [...localItems, ...serverItems.filter((job) => !localJobIds.has(job.jobId))]
    .sort((a, b) => (b.sortTime || 0) - (a.sortTime || 0));
}

function getThumbFileId(job) {
  if (!job || job.assetsExpired) return '';
  if (job.resultFileId && !job.resultExpired) return job.resultFileId;
  if (job.originalFileId && !job.sourceExpired) return job.originalFileId;
  return '';
}

function keepStableThumbs(jobs, previousJobs, cache) {
  const nextCache = cache || {};
  (previousJobs || []).forEach((job) => {
    const fileId = getThumbFileId(job);
    if (fileId && job.thumbSrc) nextCache[fileId] = job.thumbSrc;
  });

  return (jobs || []).map((job) => {
    const fileId = getThumbFileId(job);
    if (!fileId) return job;
    if (nextCache[fileId]) return { ...job, thumbSrc: nextCache[fileId] };
    if (job.thumbSrc) {
      nextCache[fileId] = job.thumbSrc;
      return job;
    }
    return job;
  });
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
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value || '')}`)
    .join('&');
}

Page({
  data: {
    jobs: [],
    loading: false,
    serverLoading: false,
    serverHasMore: false,
    authReady: false,
  },

  async onLoad() {
    this._thumbCache = {};
    this._serverJobs = [];
    this._serverHasMore = false;
    this._processingPollTimer = null;
    this._pollingProcessing = false;
    const ready = await this.ensureAuthReady();
    if (!ready) return;
    this.updateDisplay();
    this.loadServerHistory({ silent: true });
    this.drainPendingJobs();
    this.startProcessingPoll();
  },

  async onShow() {
    const ready = await this.ensureAuthReady();
    if (!ready) return;
    if (getApp().globalData.historyNeedsRefresh) {
      getApp().globalData.historyNeedsRefresh = false;
      this.updateDisplay();
    }
    this.updateDisplay();
    this.loadServerHistory({ silent: true });
    this.repairLostResultJobs();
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
    const localNorm = localJobs.listJobs().map(normalizeLocalJob);
    const serverNorm = (this._serverJobs || []).map(normalizeServerJob);
    this._thumbCache = this._thumbCache || {};
    const jobs = keepStableThumbs(mergeJobs(localNorm, serverNorm), this.data.jobs, this._thumbCache);
    this.setData({
      jobs,
      loading: false,
      serverHasMore: !!this._serverHasMore,
    });
    this.resolveThumbs();
  },

  async loadServerHistory(options = {}) {
    if (this._loadingServerHistory) return;
    this._loadingServerHistory = true;
    if (!options.silent) this.setData({ serverLoading: true });
    try {
      const res = await api.getHistory(50, null);
      this._serverJobs = (res && res.items) || [];
      this._serverHasMore = !!(res && res.hasMore);
      this.updateDisplay();
    } catch (err) {
      console.warn('[history] load server history failed', err);
    } finally {
      this._loadingServerHistory = false;
      this.setData({ serverLoading: false });
    }
  },

  async resolveThumbs() {
    this._thumbCache = this._thumbCache || {};
    this.data.jobs.forEach((job) => {
      const fileId = getThumbFileId(job);
      if (fileId && job.thumbSrc) this._thumbCache[fileId] = job.thumbSrc;
    });

    const needResolve = this.data.jobs.filter((job) => {
      const fileId = getThumbFileId(job);
      if (!fileId || job.thumbSrc) return false;
      if (this._thumbCache[fileId]) return false;
      return ['SUCCESS', 'PROCESSING', 'UPLOADING', 'PENDING', 'FAILED'].includes(job.rawStatus);
    });

    const applyCache = (jobs) => jobs.map((job) => {
      const fileId = getThumbFileId(job);
      if (fileId && this._thumbCache[fileId]) {
        return { ...job, thumbSrc: this._thumbCache[fileId] };
      }
      return job;
    });

    if (!needResolve.length) {
      const updated = applyCache(this.data.jobs);
      const changed = updated.some((job, index) => job.thumbSrc !== this.data.jobs[index].thumbSrc);
      if (changed) this.setData({ jobs: updated });
      return;
    }

    const fileIds = [...new Set(needResolve.map((job) => getThumbFileId(job)).filter(Boolean))]
      .slice(0, MAX_THUMB_BATCH);
    try {
      if (!initCloud()) return;
      const res = await wx.cloud.getTempFileURL({ fileList: fileIds });
      (res.fileList || []).forEach((file) => {
        if (file.fileID && file.tempFileURL && (!file.status || file.status === 0)) {
          this._thumbCache[file.fileID] = file.tempFileURL;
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

  async markLostResultAndRefund(job, serverJob = {}) {
    const jobId = (serverJob && serverJob.jobId) || job.jobId;
    if (!jobId) return null;

    let response = serverJob;
    try {
      response = await api.markLocalResultLost(jobId);
      auth.refreshMe().catch(() => {});
    } catch (err) {
      console.warn('[history] markLocalResultLost failed', jobId, err);
    }

    const message = (response && response.errorMessage) || LOST_RESULT_MESSAGE;
    localJobs.updateJob(job.localJobId, {
      status: 'FAILED',
      jobId,
      resultFileId: '',
      originalFileId: '',
      submitPending: false,
      submitStartedAt: '',
      recoverableTimeout: false,
      recoverableAt: '',
      errorMessage: message,
    });
    return response;
  },

  async repairLostResultJobs() {
    if (this._repairingLostJobs) return;
    const jobs = localJobs.listJobs()
      .filter((job) => job.jobId && job.status === 'FAILED' && String(job.errorMessage || '').includes('当前设备没有收到结果'))
      .slice(0, MAX_POLL_JOBS);
    if (!jobs.length) return;

    this._repairingLostJobs = true;
    try {
      for (const job of jobs) {
        await this.markLostResultAndRefund(job);
      }
    } finally {
      this._repairingLostJobs = false;
      this.updateDisplay();
    }
  },

  async pollProcessingJobs() {
    if (!this.data.authReady || this._pollingProcessing) return;
    const queueState = ensureQueueState();
    const jobs = localJobs.listJobs()
      .filter((job) => (
        job.jobId
        && ['PROCESSING', 'UPLOADING'].includes(job.status)
        && !job.submitPending
        && !queueState.inflight[job.localJobId]
      ))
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
            if (isFreshSubmittedJob(job) || isRecoverableGraceJob(job)) {
              const recoverableAt = isRecoverableGraceJob(job)
                ? job.recoverableAt
                : new Date().toISOString();
              localJobs.updateJob(job.localJobId, {
                status: 'PROCESSING',
                submitPending: false,
                recoverableTimeout: true,
                recoverableAt,
                errorMessage: '',
              });
              changed = true;
              continue;
            }
            localJobs.updateJob(job.localJobId, { status: 'FAILED', submitPending: false, errorMessage: '云端任务不可用。' });
            changed = true;
          } else if (status === 'SUCCESS') {
            const createMode = inferCreateMode(job);
            if (job.resultLocalPath || res.resultFileId) {
              localJobs.updateJob(job.localJobId, {
                status: 'SUCCESS',
                jobId: res.jobId || job.jobId,
                resultFileId: res.resultFileId || '',
                originalFileId: createMode === 'image' ? (res.originalFileId || job.originalFileId || '') : '',
                assetsExpireAt: res.assetsExpireAt || '',
                sourceExpireAt: res.sourceExpireAt || '',
                resultExpireAt: res.resultExpireAt || '',
                assetsExpired: !!res.assetsExpired,
                sourceExpired: !!res.sourceExpired,
                resultExpired: !!res.resultExpired,
                submitPending: false,
                submitStartedAt: '',
                recoverableTimeout: false,
                recoverableAt: '',
                errorMessage: '',
              });
            } else {
              await this.markLostResultAndRefund(job, res);
            }
            changed = true;
          } else if (status === 'FAILED') {
            const createMode = inferCreateMode(job);
            localJobs.updateJob(job.localJobId, {
              status: 'FAILED',
              jobId: res.jobId || job.jobId,
              originalFileId: createMode === 'image' ? (res.originalFileId || job.originalFileId || '') : '',
              submitPending: false,
              recoverableTimeout: false,
              recoverableAt: '',
              errorMessage: res.errorMessage || FINAL_FAILURE_MESSAGE,
            });
            changed = true;
          }
        } catch (err) {
          console.warn('[history] poll job failed', job.jobId, err);
        }
      }
    } finally {
      this._pollingProcessing = false;
      this.updateDisplay();
      if (changed) auth.refreshMe().catch(() => {});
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
          (job) => !queueState.inflight[job.localJobId]
            && (job.status === 'PENDING' || shouldResumeSubmitPendingJob(job))
        );
        if (!nextJob) break;

        const serverJobId = nextJob.jobId || createServerJobId();
        let generateCalled = false;
        const createMode = inferCreateMode(nextJob);
        let originalFileId = createMode === 'image' ? (nextJob.originalFileId || '') : '';
        const prompt = String(nextJob.prompt || '').trim();
        const aspectRatio = nextJob.aspectRatio || 'auto';
        const imageControl = createMode === 'image' ? (nextJob.imageControl || 'balanced') : '';
        const quality = nextJob.quality || 'auto';
        const background = 'auto';
        const imageDetail = nextJob.imageDetail || 'high';
        const localSourcePath = createMode === 'image'
          ? (nextJob.localFilePath || nextJob.originalLocalPath || nextJob.previewPath || '')
          : '';
        const hasLocalSource = !!localSourcePath;
        const submitStartedAt = new Date().toISOString();

        if (createMode === 'text' && !prompt) {
          localJobs.updateJob(nextJob.localJobId, {
            status: 'FAILED',
            submitPending: false,
            errorMessage: '缺少创作描述，请重新创建。',
          });
          this.updateDisplay();
          continue;
        }

        if (createMode === 'image' && !originalFileId && !hasLocalSource) {
          localJobs.updateJob(nextJob.localJobId, {
            status: 'FAILED',
            submitPending: false,
            errorMessage: '参考图不可用，请重新上传照片。',
          });
          this.updateDisplay();
          continue;
        }

        queueState.inflight[nextJob.localJobId] = true;
        localJobs.updateJob(nextJob.localJobId, {
          jobId: serverJobId,
          createMode,
          status: originalFileId || createMode === 'text' ? 'PROCESSING' : 'UPLOADING',
          submitPending: true,
          submitStartedAt,
          recoverableTimeout: false,
          recoverableAt: '',
          errorMessage: '',
        });
        this.updateDisplay();

        try {
          if (createMode === 'image' && !originalFileId && hasLocalSource) {
            if (!initCloud()) throw new Error('云环境不可用');
            const uploadPlan = await api.prepareUpload(serverJobId, '.jpg');
            const uploadRes = await wx.cloud.uploadFile({
              cloudPath: uploadPlan.cloudPath,
              filePath: localSourcePath,
            });
            originalFileId = uploadRes.fileID || '';
            localJobs.updateJob(nextJob.localJobId, {
              originalFileId,
              uploadTicket: uploadPlan.uploadTicket || '',
              status: 'PROCESSING',
              submitPending: true,
              submitStartedAt,
              recoverableTimeout: false,
              recoverableAt: '',
              errorMessage: '',
            });
            this.updateDisplay();
          }

          generateCalled = true;
          const currentJob = localJobs.getJob(nextJob.localJobId) || nextJob;
          const result = await api.generate(
            createMode === 'image' ? nextJob.styleId : '',
            originalFileId,
            serverJobId,
            currentJob.uploadTicket || '',
            {
              prompt,
              modelId: nextJob.modelId || '',
              aspectRatio,
              imageControl,
              quality,
              background,
              imageDetail,
            }
          );

          if (result.status === 'SUCCESS') {
            if (!result.resultImageBase64 && !result.resultFileId) {
              await this.markLostResultAndRefund(
                { ...nextJob, localJobId: nextJob.localJobId, jobId: result.jobId || serverJobId },
                result
              );
              continue;
            }
            const resultLocalPath = result.resultImageBase64
              ? await localFiles.writeBase64(result.resultImageBase64, result.resultExt || '.png')
              : '';
            localJobs.updateJob(nextJob.localJobId, {
              status: 'SUCCESS',
              jobId: result.jobId || serverJobId,
              resultFileId: result.resultFileId || '',
              originalFileId: createMode === 'image' ? (result.originalFileId || originalFileId || '') : '',
              styleName: result.styleName || nextJob.styleName || '',
              resultLocalPath,
              assetsExpireAt: result.assetsExpireAt || '',
              sourceExpireAt: result.sourceExpireAt || '',
              resultExpireAt: result.resultExpireAt || '',
              assetsExpired: !!result.assetsExpired,
              sourceExpired: !!result.sourceExpired,
              resultExpired: !!result.resultExpired,
              createMode,
              prompt,
              modelId: nextJob.modelId || '',
              aspectRatio,
              imageControl,
              quality,
              background,
              imageDetail,
              submitPending: false,
              submitStartedAt: '',
              recoverableTimeout: false,
              recoverableAt: '',
              errorMessage: '',
            });
            auth.refreshMe().catch(() => {});
          } else if (result.status === 'PROCESSING') {
            localJobs.updateJob(nextJob.localJobId, {
              status: 'PROCESSING',
              jobId: result.jobId || serverJobId,
              originalFileId: createMode === 'image' ? (result.originalFileId || originalFileId || '') : '',
              styleName: result.styleName || nextJob.styleName || '',
              assetsExpireAt: result.assetsExpireAt || '',
              sourceExpireAt: result.sourceExpireAt || '',
              resultExpireAt: result.resultExpireAt || '',
              aspectRatio: result.aspectRatio || aspectRatio,
              imageControl: result.imageControl || imageControl,
              quality: result.quality || quality,
              background,
              imageDetail: result.imageDetail || imageDetail,
              submitPending: false,
              submitStartedAt: '',
              errorMessage: '',
            });
            this.pollProcessingJobs();
          } else {
            localJobs.updateJob(nextJob.localJobId, {
              status: 'FAILED',
              jobId: result.jobId || serverJobId,
              originalFileId: createMode === 'image' ? (result.originalFileId || originalFileId || '') : '',
              submitPending: false,
              submitStartedAt: '',
              recoverableTimeout: false,
              recoverableAt: '',
              errorMessage: result.errorMessage || FINAL_FAILURE_MESSAGE,
            });
          }
        } catch (err) {
          const msg = normalizeErrorMessage(err);
          console.warn('[history] job failed', nextJob.localJobId, msg, err);
          if (generateCalled && api.isRecoverableTimeoutError(err)) {
            localJobs.markRecoverableTimeout(nextJob.localJobId, {
              jobId: serverJobId,
              originalFileId,
              submitPending: false,
              submitStartedAt: '',
            });
            this.pollProcessingJobs();
          } else {
            localJobs.updateJob(nextJob.localJobId, {
              jobId: serverJobId,
              originalFileId,
              status: 'FAILED',
              submitPending: false,
              submitStartedAt: '',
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
    await Promise.all([
      this.loadServerHistory({ silent: true }),
      this.repairLostResultJobs(),
      this.drainPendingJobs(),
      this.pollProcessingJobs(),
    ]);
    wx.stopPullDownRefresh();
  },

  onTapJob(e) {
    const { localjobid: localJobId = '', rowkey = '' } = e.currentTarget.dataset;
    const rowJob = this.data.jobs.find((job) => job.rowKey === rowkey) || null;
    const localJob = localJobId ? (localJobs.getJob(localJobId) || rowJob) : rowJob;
    if (!localJob) return;

    wx.navigateTo({
      url: buildDetailUrl({
        localJobId: localJob.localJobId || '',
        jobId: localJob.jobId || '',
        status: localJob.status,
        resultFileId: localJob.resultFileId || '',
        originalFileId: localJob.originalFileId || '',
        previewPath: localJob.previewPath || '',
        originalLocalPath: localJob.originalLocalPath || localJob.localFilePath || localJob.previewPath || '',
        resultLocalPath: localJob.resultLocalPath || '',
        createMode: localJob.createMode || '',
        styleId: localJob.styleId || '',
        styleName: localJob.styleName || localJob.displayStyleName || '',
        prompt: localJob.prompt || '',
        modelId: localJob.modelId || '',
        aspectRatio: localJob.aspectRatio || '',
        imageControl: localJob.imageControl || '',
        quality: localJob.quality || '',
        background: localJob.background || '',
        imageDetail: localJob.imageDetail || '',
        assetsExpired: localJob.assetsExpired ? '1' : '',
        sourceExpired: localJob.sourceExpired ? '1' : '',
        resultExpired: localJob.resultExpired ? '1' : '',
        assetsExpireAt: localJob.assetsExpireAt || '',
      }),
    });
  },

  onRetryJob(e) {
    const localJobId = e.currentTarget.dataset.localjobid || '';
    const sourceJob = localJobs.getJob(localJobId);
    if (!sourceJob) return;

    const createMode = inferCreateMode(sourceJob);
    const sourcePath = createMode === 'image'
      ? (sourceJob.originalLocalPath || sourceJob.localFilePath || sourceJob.previewPath || '')
      : '';
    const prompt = String(sourceJob.prompt || '').trim();
    if ((createMode === 'image' && !sourceJob.styleId) || (createMode === 'text' && !prompt)) {
      wx.showToast({ title: '缺少创作信息，请重新创建', icon: 'none' });
      return;
    }
    if (createMode === 'image' && !sourcePath) {
      wx.showToast({ title: '参考图不可用，请重新上传照片', icon: 'none' });
      return;
    }

    localJobs.createJob({
      createMode,
      styleId: createMode === 'image' ? sourceJob.styleId : '',
      styleName: createMode === 'image' ? (sourceJob.styleName || sourceJob.displayStyleName || '') : '',
      prompt,
      modelId: sourceJob.modelId || '',
      aspectRatio: sourceJob.aspectRatio || 'auto',
      imageControl: createMode === 'image' ? (sourceJob.imageControl || 'balanced') : '',
      quality: sourceJob.quality || 'auto',
      background: sourceJob.background || 'auto',
      imageDetail: sourceJob.imageDetail || 'high',
      originalFileId: '',
      previewPath: sourcePath,
      localFilePath: sourcePath,
      originalLocalPath: sourcePath,
      resultFileId: '',
      resultLocalPath: '',
      jobId: '',
      uploadTicket: '',
      status: 'PENDING',
      retryCount: Number(sourceJob.retryCount || 0) + 1,
      errorMessage: '',
    });
    getApp().globalData.historyNeedsRefresh = true;
    this.updateDisplay();
    this.drainPendingJobs();
  },

  onGoCreate() {
    wx.switchTab({ url: '/pages/index/index' });
  },
});
