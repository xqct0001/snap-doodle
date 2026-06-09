const localJobs = require('../../../../utils/localJobs');
const localFiles = require('../../../../utils/localFiles');
const { STYLE_NAME_MAP } = require('../../../../utils/styleUtils');
const api = require('../../../../utils/api');
const auth = require('../../../../utils/auth');
const {
  safeDecode,
  resolveImageSource,
  saveImageToAlbum,
} = require('../../utils/imageSource');

const DETAIL_POLL_INTERVAL = 8000;
const JOB_NOT_FOUND_GRACE_MS = 90 * 1000;
const FINAL_FAILURE_MESSAGE = '生成失败，请重新尝试。';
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
  auto: '自动',
  high: '高清',
  medium: '标准',
  low: '轻量',
};
const IMAGE_DETAIL_LABELS = {
  auto: '自动',
  high: '高清',
  low: '轻量',
};

function normalizeErrorMessage(err) {
  if (api.isRecoverableTimeoutError(err)) {
    return '生成还在后台处理中，请稍后返回作品列表刷新。';
  }
  const msg = api.getErrorText(err) || '生成失败';
  return msg.length > 120 ? `${msg.slice(0, 120)}...` : msg;
}

function buildStatusState(status) {
  if (status === 'SUCCESS') {
    return {
      statusClass: 'success',
      statusText: '已完成',
      isSuccess: true,
      isFailed: false,
      isDeleted: false,
      isProcessing: false,
    };
  }
  if (status === 'FAILED') {
    return {
      statusClass: 'fail',
      statusText: '失败',
      isSuccess: false,
      isFailed: true,
      isDeleted: false,
      isProcessing: false,
    };
  }
  if (status === 'DELETED' || status === 'NOT_FOUND') {
    return {
      statusClass: 'deleted',
      statusText: '已删除',
      isSuccess: false,
      isFailed: false,
      isDeleted: true,
      isProcessing: false,
    };
  }
  return {
    statusClass: 'processing',
    statusText: status === 'UPLOADING' ? '上传中' : '生成中',
    isSuccess: false,
    isFailed: false,
    isDeleted: false,
    isProcessing: true,
  };
}

function isFreshLocalJob(job) {
  return getTimestampAgeMs(job && (job.recoverableAt || job.updatedAt || job.createdAt)) < JOB_NOT_FOUND_GRACE_MS;
}

function getTimestampAgeMs(value) {
  const createdTime = new Date(value || 0).getTime();
  if (!createdTime || Number.isNaN(createdTime)) return Number.POSITIVE_INFINITY;
  return Date.now() - createdTime;
}

function isRecoverableGraceJob(job) {
  return Boolean(job && job.recoverableTimeout)
    && getTimestampAgeMs(job.recoverableAt || job.updatedAt) < JOB_NOT_FOUND_GRACE_MS;
}

function inferCreateMode(job) {
  const mode = job && job.createMode;
  if (mode === 'image' || mode === 'text') return mode;
  return job && (job.originalFileId || job.originalLocalPath || job.localFilePath || job.previewPath)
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

async function resolveLocalThenCloud(localRef, cloudRef, cloudExpired) {
  const localUrl = localRef ? await resolveImageSource(localRef, '') : '';
  if (localUrl) return localUrl;
  if (cloudExpired) return '';
  return resolveImageSource(cloudRef, '');
}

Page({
  data: {
    localJobId: '',
    jobId: '',
    status: '',
    createMode: '',
    styleId: '',
    prompt: '',
    modelId: '',
    aspectRatio: 'auto',
    imageControl: '',
    quality: 'auto',
    background: 'auto',
    imageDetail: 'high',
    aspectRatioLabel: ASPECT_RATIO_LABELS.auto,
    imageControlLabel: '',
    qualityLabel: QUALITY_LABELS.auto,
    imageDetailLabel: IMAGE_DETAIL_LABELS.high,
    displayStyleName: '',
    originalUrl: '',
    resultUrl: '',
    resolving: true,
    canDelete: false,
    deleting: false,
    errorMessage: '',
    statusClass: 'processing',
    statusText: '生成中',
    isSuccess: false,
    isFailed: false,
    isDeleted: false,
    isProcessing: true,
    assetsExpired: false,
    sourceExpired: false,
    resultExpired: false,
    assetsExpireAt: '',
  },

  async onLoad(options) {
    try {
      await auth.ensureLogin();
    } catch (err) {
      console.warn('[detail] login failed:', err);
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }

    const localJobId = options.localJobId || '';
    const styleId = safeDecode(options.styleId || '');
    let jobId = safeDecode(options.jobId || '');
    let jobStatus = safeDecode(options.status || '');
    let resultFileId = safeDecode(options.resultFileId || '');
    let originalFileId = safeDecode(options.originalFileId || '');
    let previewPath = safeDecode(options.previewPath || '');
    let originalLocalPath = safeDecode(options.originalLocalPath || '');
    let resultLocalPath = safeDecode(options.resultLocalPath || '');
    let createMode = safeDecode(options.createMode || '');
    let styleName = safeDecode(options.styleName || '');
    let prompt = safeDecode(options.prompt || '');
    let modelId = safeDecode(options.modelId || '');
    let aspectRatio = safeDecode(options.aspectRatio || '') || 'auto';
    let imageControl = safeDecode(options.imageControl || '');
    let quality = safeDecode(options.quality || '') || 'auto';
    let background = safeDecode(options.background || '') || 'auto';
    let imageDetail = safeDecode(options.imageDetail || '') || 'high';
    let assetsExpired = options.assetsExpired === '1';
    let sourceExpired = options.sourceExpired === '1';
    let resultExpired = options.resultExpired === '1';
    let assetsExpireAt = safeDecode(options.assetsExpireAt || '');
    let errorMessage = '';

    if (localJobId) {
      const storedJob = localJobs.getJob(localJobId);
      if (storedJob) {
        this._storedJob = storedJob;
        jobStatus = storedJob.status;
        jobId = storedJob.jobId || jobId;
        resultFileId = storedJob.resultFileId || '';
        originalFileId = storedJob.originalFileId || '';
        previewPath = storedJob.previewPath || storedJob.originalLocalPath || '';
        originalLocalPath = storedJob.originalLocalPath || storedJob.localFilePath || previewPath;
        resultLocalPath = storedJob.resultLocalPath || '';
        createMode = storedJob.createMode || createMode;
        prompt = storedJob.prompt || prompt;
        modelId = storedJob.modelId || modelId;
        aspectRatio = storedJob.aspectRatio || aspectRatio;
        imageControl = storedJob.imageControl || imageControl;
        quality = storedJob.quality || quality;
        background = storedJob.background || background;
        imageDetail = storedJob.imageDetail || imageDetail;
        assetsExpired = !!storedJob.assetsExpired;
        sourceExpired = !!storedJob.sourceExpired;
        resultExpired = !!storedJob.resultExpired;
        assetsExpireAt = storedJob.assetsExpireAt || assetsExpireAt;
        errorMessage = storedJob.errorMessage || '';
        styleName = storedJob.styleName || '';
      }
    }

    this.setData({
      localJobId,
      jobId,
      status: jobStatus,
      ...buildStatusState(jobStatus),
      createMode,
      styleId,
      prompt,
      modelId,
      aspectRatio,
      imageControl,
      quality,
      background,
      imageDetail,
      aspectRatioLabel: aspectRatioLabel(aspectRatio),
      imageControlLabel: imageControl ? imageControlLabel(imageControl) : '',
      qualityLabel: qualityLabel(quality),
      imageDetailLabel: imageDetailLabel(imageDetail),
      displayStyleName: styleName || displayStyleName(styleId, createMode),
      canDelete: !!(localJobId || options.jobId),
      errorMessage: jobStatus === 'FAILED' ? FINAL_FAILURE_MESSAGE : normalizeErrorMessage(errorMessage),
      assetsExpired,
      sourceExpired,
      resultExpired,
      assetsExpireAt,
      resolving: true,
    });

    this._originalFileId = originalFileId;
    this._resultFileId = resultFileId;
    this._previewPath = previewPath;
    this._originalLocalPath = originalLocalPath || previewPath;
    this._resultLocalPath = resultLocalPath;
    this._createMode = createMode;
    this._prompt = prompt;
    this._modelId = modelId;
    this._aspectRatio = aspectRatio;
    this._imageControl = imageControl;
    this._quality = quality;
    this._background = background;
    this._imageDetail = imageDetail;
    this._assetsExpired = assetsExpired;
    this._sourceExpired = sourceExpired;
    this._resultExpired = resultExpired;
    this._assetsExpireAt = assetsExpireAt;
    this.resolveImages();
    this.refreshServerJob({ force: true });
    this.startJobPolling();
  },

  onShow() {
    this.syncLocalJob();
    this.startJobPolling();
  },

  onHide() {
    this.stopJobPolling();
  },

  onUnload() {
    this.stopJobPolling();
  },

  setJobStatus(status, extra = {}) {
    this.setData({
      status,
      ...buildStatusState(status),
      ...extra,
    });
  },

  syncLocalJob() {
    if (!this.data.localJobId) return;
    const storedJob = localJobs.getJob(this.data.localJobId);
    if (!storedJob) return;
    this._storedJob = storedJob;

    this._originalFileId = storedJob.originalFileId || this._originalFileId || '';
    this._resultFileId = storedJob.resultFileId || this._resultFileId || '';
    this._previewPath = storedJob.previewPath || this._previewPath || '';
    this._originalLocalPath = storedJob.originalLocalPath || storedJob.localFilePath || this._originalLocalPath || this._previewPath || '';
    this._resultLocalPath = storedJob.resultLocalPath || this._resultLocalPath || '';
    this._createMode = storedJob.createMode || this._createMode || '';
    this._prompt = storedJob.prompt || this._prompt || '';
    this._modelId = storedJob.modelId || this._modelId || '';
    this._aspectRatio = storedJob.aspectRatio || this._aspectRatio || 'auto';
    this._imageControl = storedJob.imageControl || this._imageControl || '';
    this._quality = storedJob.quality || this._quality || 'auto';
    this._background = storedJob.background || this._background || 'auto';
    this._imageDetail = storedJob.imageDetail || this._imageDetail || 'high';
    this._assetsExpired = !!storedJob.assetsExpired;
    this._sourceExpired = !!storedJob.sourceExpired;
    this._resultExpired = !!storedJob.resultExpired;
    this._assetsExpireAt = storedJob.assetsExpireAt || this._assetsExpireAt || '';

    const nextJobId = storedJob.jobId || this.data.jobId;
    const nextStatus = storedJob.status || this.data.status;
    if (nextJobId !== this.data.jobId || nextStatus !== this.data.status) {
      this.setJobStatus(nextStatus, {
        jobId: nextJobId,
        createMode: this._createMode,
        aspectRatio: this._aspectRatio,
        imageControl: this._imageControl,
        quality: this._quality,
        background: this._background,
        imageDetail: this._imageDetail,
        aspectRatioLabel: aspectRatioLabel(this._aspectRatio),
        imageControlLabel: this._imageControl ? imageControlLabel(this._imageControl) : '',
        qualityLabel: qualityLabel(this._quality),
        imageDetailLabel: imageDetailLabel(this._imageDetail),
        errorMessage: nextStatus === 'FAILED'
          ? (storedJob.errorMessage || FINAL_FAILURE_MESSAGE)
          : '',
        assetsExpired: this._assetsExpired,
        sourceExpired: this._sourceExpired,
        resultExpired: this._resultExpired,
        assetsExpireAt: this._assetsExpireAt,
      });
      this.resolveImages();
    }
  },

  startJobPolling() {
    if (!this.data.jobId || !this.data.isProcessing || this._jobPollTimer) return;
    this._jobPollTimer = setInterval(() => {
      this.refreshServerJob();
    }, DETAIL_POLL_INTERVAL);
  },

  stopJobPolling() {
    if (!this._jobPollTimer) return;
    clearInterval(this._jobPollTimer);
    this._jobPollTimer = null;
  },

  async refreshServerJob(options = {}) {
    const force = !!options.force;
    const { jobId, localJobId, isProcessing } = this.data;
    if (!jobId || (!isProcessing && !force) || this._refreshingJob) return;

    this._refreshingJob = true;
    try {
      const res = await api.getJob(jobId);
      const status = res && res.status;
      if (!status || status === 'UNKNOWN') return;
      this._aspectRatio = res.aspectRatio || this._aspectRatio || 'auto';
      this._imageControl = res.imageControl || this._imageControl || '';
      this._quality = res.quality || this._quality || 'auto';
      this._background = res.background || this._background || 'auto';
      this._imageDetail = res.imageDetail || this._imageDetail || 'high';
      this.setData({
        aspectRatio: this._aspectRatio,
        imageControl: this._imageControl,
        quality: this._quality,
        background: this._background,
        imageDetail: this._imageDetail,
        aspectRatioLabel: aspectRatioLabel(this._aspectRatio),
        imageControlLabel: this._imageControl ? imageControlLabel(this._imageControl) : '',
        qualityLabel: qualityLabel(this._quality),
        imageDetailLabel: imageDetailLabel(this._imageDetail),
      });

      if (status === 'PROCESSING') {
        const createMode = this._createMode || this.data.createMode;
        if (localJobId) {
          localJobs.updateJob(localJobId, {
            status: 'PROCESSING',
            jobId: res.jobId || jobId,
            originalFileId: createMode === 'image' ? (res.originalFileId || this._originalFileId || '') : '',
            styleName: res.styleName || this.data.displayStyleName || '',
            submitPending: false,
            recoverableTimeout: true,
            recoverableAt: new Date().toISOString(),
            errorMessage: '',
          });
        }
        this.setJobStatus('PROCESSING', {
          jobId: res.jobId || jobId,
          errorMessage: '',
          displayStyleName: res.styleName || this.data.displayStyleName,
          resolving: false,
        });
        this.startJobPolling();
        getApp().globalData.historyNeedsRefresh = true;
        return;
      }

      if (status === 'DELETED' || status === 'NOT_FOUND') {
        const storedJob = localJobId ? localJobs.getJob(localJobId) : this._storedJob;
        if (storedJob && (isFreshLocalJob(storedJob) || isRecoverableGraceJob(storedJob) || storedJob.submitPending)) {
          if (localJobId) {
            localJobs.updateJob(localJobId, {
              status: 'PROCESSING',
              jobId: res.jobId || jobId,
              recoverableTimeout: true,
              recoverableAt: storedJob.recoverableAt || new Date().toISOString(),
              submitPending: false,
              errorMessage: '',
            });
          }
          this.setJobStatus('PROCESSING', {
            jobId: res.jobId || jobId,
            errorMessage: '',
            resolving: false,
          });
          this.startJobPolling();
          getApp().globalData.historyNeedsRefresh = true;
          return;
        }
        if (localJobId) {
          localJobs.deleteJob(localJobId);
        }
        getApp().globalData.historyNeedsRefresh = true;
        this.stopJobPolling();
        this.setJobStatus('DELETED', {
          canDelete: false,
          resolving: false,
          errorMessage: '',
        });
        return;
      }

      if (status === 'SUCCESS') {
        this._assetsExpired = !!res.assetsExpired;
        this._sourceExpired = !!res.sourceExpired;
        this._resultExpired = !!res.resultExpired || !!res.assetsExpired;
        this._assetsExpireAt = res.assetsExpireAt || this._assetsExpireAt || '';
        if (!this._assetsExpired && !this._resultLocalPath && !res.resultFileId) {
          let nextMessage = '当前设备没有收到结果图，已自动退回额度，请重新生成。';
          try {
            const lost = await api.markLocalResultLost(jobId);
            nextMessage = (lost && lost.errorMessage) || nextMessage;
            auth.refreshMe().catch(() => {});
          } catch (err) {
            console.warn('[detail] markLocalResultLost failed:', err);
          }
          if (localJobId) {
            localJobs.updateJob(localJobId, {
              status: 'FAILED',
              jobId: res.jobId || jobId,
              resultFileId: '',
              originalFileId: '',
              submitPending: false,
              recoverableTimeout: false,
              recoverableAt: '',
              errorMessage: nextMessage,
            });
          }
          this.setJobStatus('FAILED', {
            errorMessage: nextMessage,
            resolving: false,
          });
          this.stopJobPolling();
          return;
        }
        const createMode = this._createMode || this.data.createMode;
        const previousResultRef = this._resultLocalPath || this._resultFileId || '';
        this._resultFileId = res.resultFileId || this._resultFileId || '';
        this._originalFileId = createMode === 'image' ? (res.originalFileId || this._originalFileId || '') : '';
        const nextResultRef = this._resultLocalPath || this._resultFileId || '';
        const canKeepResolvedResult = !!this.data.resultUrl
          && !!previousResultRef
          && previousResultRef === nextResultRef
          && !this._assetsExpired
          && !this._resultExpired;
        if (localJobId) {
          localJobs.updateJob(localJobId, {
            status: 'SUCCESS',
            jobId: res.jobId || jobId,
            resultFileId: this._resultFileId,
            originalFileId: this._originalFileId,
            styleName: res.styleName || this.data.displayStyleName || '',
            aspectRatio: this._aspectRatio,
            imageControl: this._imageControl,
            quality: this._quality,
            background: this._background,
            imageDetail: this._imageDetail,
            assetsExpireAt: this._assetsExpireAt,
            assetsExpired: this._assetsExpired,
            sourceExpired: this._sourceExpired,
            resultExpired: this._resultExpired,
            submitPending: false,
            recoverableTimeout: false,
            recoverableAt: '',
            errorMessage: '',
          });
        }
        this.setJobStatus('SUCCESS', {
          jobId: res.jobId || jobId,
          errorMessage: '',
          displayStyleName: res.styleName || this.data.displayStyleName,
          assetsExpired: this._assetsExpired,
          sourceExpired: this._sourceExpired,
          resultExpired: this._resultExpired,
          assetsExpireAt: this._assetsExpireAt,
          resolving: !canKeepResolvedResult,
        });
        this.stopJobPolling();
        if (!canKeepResolvedResult) {
          await this.resolveImages();
        }
        return;
      }

      if (status === 'FAILED') {
        const errorMessage = FINAL_FAILURE_MESSAGE;
        const createMode = this._createMode || this.data.createMode;
        if (localJobId) {
          localJobs.updateJob(localJobId, {
            status: 'FAILED',
            jobId: res.jobId || jobId,
            originalFileId: createMode === 'image' ? (res.originalFileId || this._originalFileId || '') : '',
            submitPending: false,
            recoverableTimeout: false,
            recoverableAt: '',
            errorMessage,
          });
        }
        this.setJobStatus('FAILED', { errorMessage });
        this.stopJobPolling();
      }
    } catch (err) {
      console.warn('[detail] refreshServerJob failed:', err);
    } finally {
      this._refreshingJob = false;
    }
  },

  async resolveImages() {
    const isSuccess = this.data.status === 'SUCCESS';
    const resultCloudExpired = !!(this._assetsExpired || this._resultExpired);
    const shouldResolveOriginal = (this._createMode || this.data.createMode) === 'image';
    const [originalUrl, resultUrl] = await Promise.all([
      shouldResolveOriginal
        ? resolveLocalThenCloud(this._originalLocalPath || this._previewPath, this._originalFileId, this._sourceExpired)
        : Promise.resolve(''),
      isSuccess ? resolveLocalThenCloud(this._resultLocalPath, this._resultFileId, resultCloudExpired) : Promise.resolve(''),
    ]);
    const displayResultExpired = isSuccess && !resultUrl && resultCloudExpired;
    this.setData({
      originalUrl,
      resultUrl,
      resolving: false,
      assetsExpired: displayResultExpired,
      resultExpired: displayResultExpired,
      sourceExpired: !originalUrl && !!this._sourceExpired,
    });
  },

  onPreviewOriginal() {
    const { originalUrl, resultUrl, status } = this.data;
    if (!originalUrl) {
      wx.showToast({ title: '图片还在加载中', icon: 'none' });
      return;
    }
    const urls = status === 'SUCCESS' && resultUrl ? [originalUrl, resultUrl] : [originalUrl];
    wx.previewImage({ urls, current: originalUrl });
  },

  onPreviewResult() {
    const { resultUrl, originalUrl } = this.data;
    if (!resultUrl) {
      wx.showToast({ title: '图片还在加载中', icon: 'none' });
      return;
    }
    const urls = originalUrl ? [originalUrl, resultUrl] : [resultUrl];
    wx.previewImage({ urls, current: resultUrl });
  },

  onDownloadOriginal() {
    this.doDownload(this.data.originalUrl);
  },

  onDownloadResult() {
    this.doDownload(this.data.resultUrl);
  },

  onMoreAction() {
    const items = [];
    if (this.data.originalUrl) items.push({ label: '保存原图', action: 'saveOriginal' });
    if (this.data.canDelete && !this.data.isDeleted) items.push({ label: '删除作品', action: 'delete' });

    if (!items.length) {
      wx.showToast({ title: '暂无更多操作', icon: 'none' });
      return;
    }

    wx.showActionSheet({
      itemList: items.map((item) => item.label),
      success: (res) => {
        const item = items[res.tapIndex];
        if (!item) return;
        if (item.action === 'saveOriginal') this.onDownloadOriginal();
        if (item.action === 'delete') this.onDelete();
      },
    });
  },

  async onRetry() {
    try {
      await auth.ensureLogin();
    } catch (_) {
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }
    const createMode = inferCreateMode({
      createMode: this._createMode || this.data.createMode,
      originalFileId: this._originalFileId,
      originalLocalPath: this._originalLocalPath,
      previewPath: this._previewPath,
    });
    const prompt = String(this._prompt || this.data.prompt || '').trim();
    const sourcePath = createMode === 'image' ? (this._originalLocalPath || this._previewPath || '') : '';
    if ((createMode === 'image' && !this.data.styleId) || (createMode === 'text' && !prompt)) {
      this.onGoCreate();
      return;
    }
    if (createMode === 'image' && !sourcePath) {
      wx.showToast({ title: '参考图不可用，请重新上传照片', icon: 'none' });
      this.onGoCreate();
      return;
    }

    localJobs.createJob({
      createMode,
      styleId: createMode === 'image' ? this.data.styleId : '',
      styleName: createMode === 'image' ? this.data.displayStyleName : '',
      prompt,
      modelId: this._modelId || this.data.modelId || '',
      aspectRatio: this._aspectRatio || this.data.aspectRatio || 'auto',
      imageControl: createMode === 'image' ? (this._imageControl || this.data.imageControl || 'balanced') : '',
      quality: this._quality || this.data.quality || 'auto',
      background: 'auto',
      imageDetail: this._imageDetail || this.data.imageDetail || 'high',
      originalFileId: '',
      previewPath: sourcePath,
      localFilePath: sourcePath,
      originalLocalPath: sourcePath,
      resultFileId: '',
      resultLocalPath: '',
      jobId: '',
      uploadTicket: '',
      status: 'PENDING',
      retryCount: 0,
      errorMessage: '',
    });
    getApp().globalData.historyNeedsRefresh = true;
    wx.switchTab({ url: '/pages/history/history' });
  },

  onGoCreate() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onShareAppMessage() {
    return {
      title: this.data.isSuccess ? 'SnapDoodle 生成结果' : 'SnapDoodle 创作记录',
      imageUrl: this.data.resultUrl || this.data.originalUrl || '',
      path: '/pages/index/index',
    };
  },

  doDownload(url) {
    if (!url) {
      wx.showToast({ title: '图片还在加载中', icon: 'none' });
      return;
    }
    wx.getSetting({
      success: (res) => {
        const granted = res.authSetting['scope.writePhotosAlbum'];
        if (granted) {
          this.saveToAlbum(url);
          return;
        }
        if (granted === false) {
          wx.showModal({
            title: '需要相册权限',
            content: '请在设置中开启保存到相册权限后再试。',
            confirmText: '去设置',
            success: (modal) => {
              if (modal.confirm) wx.openSetting();
            },
          });
          return;
        }
        wx.authorize({
          scope: 'scope.writePhotosAlbum',
          success: () => this.saveToAlbum(url),
          fail: () => wx.showToast({ title: '需要相册权限', icon: 'none' }),
        });
      },
    });
  },

  saveToAlbum(url) {
    saveImageToAlbum(url)
      .then(() => wx.showToast({ title: '已保存到相册', icon: 'success' }))
      .catch((err) => {
        console.warn('[detail] saveImageToAlbum fail:', err);
        wx.showToast({ title: '保存失败', icon: 'none' });
      });
  },

  onDelete() {
    if (this.data.deleting) return;
    wx.showModal({
      title: '删除作品',
      content: '确认从历史记录中删除这条作品吗？删除后无法恢复。',
      confirmText: '删除',
      confirmColor: '#FF4D4F',
      cancelText: '取消',
      success: (res) => {
        if (res.confirm) this.doDelete();
      },
    });
  },

  async doDelete() {
    try {
      await auth.ensureLogin();
    } catch (err) {
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }

    const { localJobId, jobId } = this.data;
    this.setData({ deleting: true });

    try {
      if (jobId) {
        await api.deleteJob(jobId);
      }
      if (localJobId) {
        localJobs.deleteJob(localJobId);
        await Promise.all([
          localFiles.deleteLocalFile(this._originalLocalPath),
          localFiles.deleteLocalFile(this._resultLocalPath),
        ]);
      }

      getApp().globalData.historyNeedsRefresh = true;
      wx.showToast({ title: '已删除', icon: 'success' });
      wx.navigateBack();
    } catch (err) {
      console.warn('[detail] delete failed:', err);
      this.setData({ deleting: false });
      wx.showToast({ title: '删除失败', icon: 'none' });
    }
  },

});
