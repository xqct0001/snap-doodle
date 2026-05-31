const api = require('../../../../utils/api');
const auth = require('../../../../utils/auth');
const localFiles = require('../../../../utils/localFiles');
const { initCloud } = require('../../../../utils/cloud');
const styleCatalog = require('../../../../utils/styleCatalog');
const { flattenStyles } = require('../../../../utils/styleUtils');
const { resolveStylePreviewImages } = require('../../../../utils/stylePreviewCache');
const { resolveImageSource, saveImageToAlbum } = require('../../utils/imageSource');

const PREVIEW_BATCH_LIMIT = 20;
const JOB_POLL_INTERVAL = 8000;
const JOB_NOT_FOUND_GRACE_MS = 90 * 1000;
const FINAL_FAILURE_MESSAGE = '生成失败，请重新尝试。';

function createServerJobId() {
  return `job_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeErrorMessage(err) {
  if (api.isRecoverableTimeoutError(err)) {
    return '生成还在后台处理中，请稍后刷新。';
  }
  const msg = api.getErrorText(err) || '生成失败';
  return msg.length > 120 ? `${msg.slice(0, 120)}...` : msg;
}

function safeDecode(value) {
  if (!value || typeof value !== 'string') return value || '';
  try {
    return decodeURIComponent(value);
  } catch (_) {
    return value;
  }
}

function normalizeImageRef(value) {
  return safeDecode(value || '');
}

function isDeletedJobError(err) {
  const msg = api.getErrorText(err).toLowerCase();
  return (err && err.code === 1004)
    || msg.includes('not_found')
    || msg.includes('not found');
}

function isRecentTimestamp(value) {
  const time = Number(value || 0);
  return time > 0 && Date.now() - time < JOB_NOT_FOUND_GRACE_MS;
}

function inferCreateMode(data) {
  const mode = data && data.createMode;
  if (mode === 'image' || mode === 'text') return mode;
  return data && (data.originalFileId || data.previewPath || data.originalPreviewUrl || data.uploadTicket)
    ? 'image'
    : 'text';
}

function hasImageSource(data) {
  return !!(data && (data.originalFileId || data.previewPath || data.originalPreviewUrl));
}

async function resolveImageUrl(fileId, fallbackUrl) {
  return resolveImageSource(fileId, fallbackUrl);
}

function normalizeRecommendStyles(categories, currentStyleId) {
  const styles = flattenStyles(categories);
  const current = styles.find((item) => item.styleId === currentStyleId);
  if (!current) return [];
  return styles
    .filter((item) => item.categoryId === current.categoryId && item.styleId !== currentStyleId)
    .slice(0, 5);
}

Page({
  data: {
    jobId: '',
    originalFileId: '',
    previewPath: '',
    originalPreviewUrl: '',
    resultFileId: '',
    resultLocalPath: '',
    uploadTicket: '',
    createMode: '',
    styleId: '',
    prompt: '',
    modelId: '',
    aspectRatio: 'auto',
    imageControl: '',
    quality: 'auto',
    background: 'auto',
    imageDetail: 'high',
    images: [],
    recommends: [],
    currentStyleMeta: null,
    status: 'processing',
    errorMessage: '',
    elapsedSeconds: 0,
    generating: false,
    recoverableTimeout: false,
    recoverableAt: '',
  },

  onLoad(options) {
    const resultFileId = safeDecode(options.resultFileId || '');
    const resultLocalPath = safeDecode(options.resultLocalPath || '');
    const previewPath = safeDecode(options.previewPath || '');

    this.setData({
      jobId: safeDecode(options.jobId || ''),
      originalFileId: safeDecode(options.originalFileId || ''),
      previewPath,
      originalPreviewUrl: '',
      resultFileId,
      resultLocalPath,
      uploadTicket: safeDecode(options.uploadTicket || ''),
      createMode: safeDecode(options.createMode || ''),
      styleId: safeDecode(options.styleId || ''),
      prompt: safeDecode(options.prompt || ''),
      modelId: safeDecode(options.modelId || ''),
      aspectRatio: safeDecode(options.aspectRatio || '') || 'auto',
      imageControl: safeDecode(options.imageControl || ''),
      quality: safeDecode(options.quality || '') || 'auto',
      background: safeDecode(options.background || '') || 'auto',
      imageDetail: safeDecode(options.imageDetail || '') || 'high',
      status: (resultLocalPath || resultFileId) ? 'success' : 'processing',
    });

    this.loadOriginalPreview();

    if (resultLocalPath || resultFileId) {
      this.loadImages();
      setTimeout(() => this.loadRecommends(), 0);
      return;
    }

    if (options.autostart === '1') {
      this.startGenerate(this.data.styleId);
      return;
    }

    if (this.data.jobId && this.data.status === 'processing') {
      this.startElapsedTimer();
      this.startJobPollTimer();
      return;
    }

    this.setData({ status: 'failed', errorMessage: '没有可用结果，请重新尝试。' });
  },

  onUnload() {
    this.clearElapsedTimer();
    this.clearJobPollTimer();
  },

  clearElapsedTimer() {
    if (this.elapsedTimer) {
      clearInterval(this.elapsedTimer);
      this.elapsedTimer = null;
    }
  },

  startElapsedTimer() {
    this.clearElapsedTimer();
    this.setData({ elapsedSeconds: 0 });
    this.elapsedTimer = setInterval(() => {
      this.setData({ elapsedSeconds: this.data.elapsedSeconds + 1 });
    }, 1000);
  },

  clearJobPollTimer() {
    if (this.jobPollTimer) {
      clearInterval(this.jobPollTimer);
      this.jobPollTimer = null;
    }
  },

  startJobPollTimer() {
    if (!this.data.jobId || this.data.status !== 'processing' || this.jobPollTimer) return;
    this.pollStartedAt = this.pollStartedAt || Date.now();
    this.jobPollTimer = setInterval(() => {
      this.pollJob();
    }, JOB_POLL_INTERVAL);
    this.pollJob();
  },

  pollJob() {
    const jobId = this.data.jobId;
    const generateToken = this.activeGenerateToken || 0;
    if (!jobId || this.pollingJobId === jobId) return;

    this.pollingJobId = jobId;
    api.getJob(jobId).then((res) => {
      if (this.data.jobId !== jobId || (this.activeGenerateToken || 0) !== generateToken) return;

      const status = res && res.status;
      if (!status || status === 'UNKNOWN' || status === 'PROCESSING') return;

      if (status === 'DELETED' || status === 'NOT_FOUND') {
        if (isRecentTimestamp(this.generateStartedAt || this.pollStartedAt)) {
          this.setData({
            generating: false,
            status: 'processing',
            errorMessage: '',
            recoverableTimeout: true,
            recoverableAt: this.data.recoverableAt || new Date().toISOString(),
          });
          return;
        }
        this.clearElapsedTimer();
        this.clearJobPollTimer();
        this.setData({
          generating: false,
          status: 'deleted',
          errorMessage: '作品已删除。',
          recoverableTimeout: false,
          recoverableAt: '',
        });
        return;
      }

      if (status === 'SUCCESS') {
        this.clearElapsedTimer();
        this.clearJobPollTimer();
        if (res.resultFileId) {
          const createMode = inferCreateMode(this.data);
          this.setData({
            generating: false,
            status: 'success',
            jobId: res.jobId || jobId,
            resultFileId: res.resultFileId || '',
            resultLocalPath: '',
            originalFileId: createMode === 'image' ? (res.originalFileId || this.data.originalFileId) : '',
            assetsExpireAt: res.assetsExpireAt || '',
            sourceExpireAt: res.sourceExpireAt || '',
            resultExpireAt: res.resultExpireAt || '',
            assetsExpired: !!res.assetsExpired,
            styleId: res.styleId || this.data.styleId,
            aspectRatio: res.aspectRatio || this.data.aspectRatio,
            imageControl: res.imageControl || this.data.imageControl,
            quality: res.quality || this.data.quality,
            background: 'auto',
            imageDetail: res.imageDetail || this.data.imageDetail,
            errorMessage: '',
            recoverableTimeout: false,
            recoverableAt: '',
          });
          this.loadImages(jobId, res.resultFileId || '', generateToken);
          this.loadRecommends();
          return;
        }
        api.markLocalResultLost(jobId)
          .then(() => auth.refreshMe().catch(() => {}))
          .catch((err) => console.warn('[result] markLocalResultLost failed:', err));
        this.setData({
          generating: false,
          status: 'failed',
          jobId: res.jobId || jobId,
          resultFileId: '',
          originalFileId: '',
          styleId: res.styleId || this.data.styleId,
          errorMessage: '生成已结束，但当前设备没有收到结果图，请回到作品页重新生成。',
          recoverableTimeout: false,
          recoverableAt: '',
        });
        return;
      }

      if (status === 'FAILED') {
        this.clearElapsedTimer();
        this.clearJobPollTimer();
        this.setData({
          generating: false,
          status: 'failed',
          errorMessage: FINAL_FAILURE_MESSAGE,
          recoverableTimeout: false,
          recoverableAt: '',
        });
      }
    }).catch((err) => {
      if (this.data.jobId !== jobId || (this.activeGenerateToken || 0) !== generateToken) return;
      if (isDeletedJobError(err)) {
        if (isRecentTimestamp(this.generateStartedAt || this.pollStartedAt)) {
          this.setData({
            generating: false,
            status: 'processing',
            errorMessage: '',
            recoverableTimeout: true,
            recoverableAt: this.data.recoverableAt || new Date().toISOString(),
          });
          return;
        }
        this.clearElapsedTimer();
        this.clearJobPollTimer();
        this.setData({
          generating: false,
          status: 'deleted',
          errorMessage: '作品已删除',
          recoverableTimeout: false,
          recoverableAt: '',
        });
        return;
      }
      console.warn('[result] pollJob failed:', err);
    }).finally(() => {
      if (this.pollingJobId === jobId) this.pollingJobId = '';
    });
  },

  loadOriginalPreview() {
    if (inferCreateMode(this.data) !== 'image' || !this.data.originalFileId) {
      this.setData({ originalPreviewUrl: '' });
      return;
    }

    resolveImageUrl(this.data.originalFileId, this.data.previewPath).then((url) => {
      this.setData({ originalPreviewUrl: url || '' });
    }).catch(() => {
      this.setData({ originalPreviewUrl: '' });
    });
  },

  loadImages(expectedJobId = this.data.jobId, expectedResultRef = this.data.resultLocalPath || this.data.resultFileId, expectedToken = this.activeGenerateToken || 0) {
    const slots = [null, null];
    const tasks = [];

    if (this.data.resultLocalPath || this.data.resultFileId) {
      tasks.push(
        resolveImageUrl(this.data.resultLocalPath || this.data.resultFileId).then((url) => {
          if (url) slots[0] = { url, label: '结果图', key: 'result' };
        })
      );
    }
    if (inferCreateMode(this.data) === 'image' && this.data.originalFileId) {
      tasks.push(
        resolveImageUrl(this.data.originalFileId, this.data.previewPath).then((url) => {
          if (url) slots[1] = { url, label: '原图对比', key: 'original' };
        })
      );
    }

    Promise.all(tasks).then(() => {
      if (this.data.jobId !== expectedJobId) return;
      if ((this.data.resultLocalPath || this.data.resultFileId || '') !== (expectedResultRef || '')) return;
      if ((this.activeGenerateToken || 0) !== expectedToken) return;
      this.setData({ images: slots.filter(Boolean) });
    }).catch(() => {
      wx.showToast({ title: '图片加载失败', icon: 'none' });
    });
  },

  loadRecommends() {
    if (!this.data.styleId) return;
    const currentStyleId = this.data.styleId;

    const applyRecommends = (styles, recommends) => {
      resolveStylePreviewImages(recommends, {
        batchLimit: PREVIEW_BATCH_LIMIT,
        onCached: (cached) => {
          if (this.data.styleId === currentStyleId) {
            this.setData({ recommends: cached });
          }
        },
      }).then((resolved) => {
        if (this.data.styleId !== currentStyleId) return;
        this.setData({
          recommends: resolved,
          currentStyleMeta: styles.find((item) => item.styleId === currentStyleId) || null,
        });
      });
    };

    api.getStyles().then((res) => {
      const categories = res && res.categories && res.categories.length
        ? res.categories
        : styleCatalog.categories;
      const styles = flattenStyles(categories);
      const recommends = normalizeRecommendStyles(categories, currentStyleId);
      applyRecommends(styles, recommends);
    }).catch(() => {
      const styles = flattenStyles(styleCatalog.categories);
      const recommends = normalizeRecommendStyles(styleCatalog.categories, currentStyleId);
      applyRecommends(styles, recommends);
    });
  },

  async startGenerate(styleId = this.data.styleId || '') {
    if (this.data.generating) return;
    const createMode = inferCreateMode(this.data);
    const prompt = String(this.data.prompt || '').trim();
    if (createMode === 'image' && !styleId) return;
    if (createMode === 'text' && !prompt) {
      this.setData({ status: 'failed', errorMessage: '缺少创作描述，请回到创作页重新创建。' });
      return;
    }
    if (createMode === 'image' && !hasImageSource(this.data)) {
      this.setData({ status: 'failed', errorMessage: '参考图不可用，请重新上传照片。' });
      return;
    }

    try {
      await auth.ensureLogin();
    } catch (err) {
      console.warn('[result] login before generate failed:', err);
      wx.showToast({ title: '请先登录后再生成', icon: 'none' });
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }

    const jobId = createServerJobId();
    const generateToken = (this.activeGenerateToken || 0) + 1;
    this.activeGenerateToken = generateToken;
    this.generateStartedAt = Date.now();
    this.pollStartedAt = 0;
    this.clearJobPollTimer();
    this.setData({
      generating: true,
      status: 'processing',
      jobId,
      createMode,
      styleId: createMode === 'image' ? styleId : '',
      originalFileId: createMode === 'image' ? this.data.originalFileId : '',
      previewPath: createMode === 'image' ? this.data.previewPath : '',
      originalPreviewUrl: createMode === 'image' ? this.data.originalPreviewUrl : '',
      uploadTicket: createMode === 'image' ? this.data.uploadTicket : '',
      errorMessage: '',
      images: [],
      recommends: [],
      currentStyleMeta: null,
      resultFileId: '',
      recoverableTimeout: false,
      recoverableAt: '',
    });
    this.startElapsedTimer();

    let originalFileId = createMode === 'image' ? this.data.originalFileId : '';
    let uploadTicket = createMode === 'image' ? this.data.uploadTicket : '';
    const uploadSourceIfNeeded = async () => {
      if (createMode === 'text') return;
      if (uploadTicket) return;
      const localSource = this.data.previewPath || this.data.originalPreviewUrl;
      if (!localSource) return;
      if (!initCloud()) throw new Error('云环境不可用');
      const uploadPlan = await api.prepareUpload(jobId, '.jpg');
      const uploadRes = await wx.cloud.uploadFile({
        cloudPath: uploadPlan.cloudPath,
        filePath: localSource,
      });
      originalFileId = uploadRes.fileID || '';
      uploadTicket = uploadPlan.uploadTicket || '';
      this.setData({ originalFileId, uploadTicket });
    };

    uploadSourceIfNeeded().then(() => api.generate(createMode === 'image' ? styleId : '', originalFileId, jobId, uploadTicket, {
      prompt,
      modelId: this.data.modelId || '',
      aspectRatio: this.data.aspectRatio || 'auto',
      imageControl: createMode === 'image' ? (this.data.imageControl || 'balanced') : '',
      quality: this.data.quality || 'auto',
      background: 'auto',
      imageDetail: this.data.imageDetail || 'high',
    })).then(async (result) => {
      if (this.data.jobId !== jobId || this.activeGenerateToken !== generateToken) return;

      if (result.status === 'SUCCESS') {
        if (!result.resultImageBase64 && !result.resultFileId) {
          await api.markLocalResultLost(result.jobId || jobId).catch((err) => {
            console.warn('[result] markLocalResultLost failed:', err);
          });
          auth.refreshMe().catch(() => {});
          throw new Error('当前设备没有收到结果图，已自动退回额度，请重新生成。');
        }
        const resultLocalPath = result.resultImageBase64
          ? await localFiles.writeBase64(result.resultImageBase64, result.resultExt || '.png')
          : '';
        if (this.data.jobId !== jobId || this.activeGenerateToken !== generateToken) return;
        this.clearElapsedTimer();
        this.setData({
          generating: false,
          status: 'success',
          jobId: result.jobId || jobId,
          resultFileId: result.resultFileId || '',
          resultLocalPath,
          originalFileId: createMode === 'image' ? (result.originalFileId || originalFileId || '') : '',
          assetsExpireAt: result.assetsExpireAt || '',
          sourceExpireAt: result.sourceExpireAt || '',
          resultExpireAt: result.resultExpireAt || '',
          assetsExpired: !!result.assetsExpired,
          styleId: result.styleId || (createMode === 'image' ? styleId : ''),
          aspectRatio: result.aspectRatio || this.data.aspectRatio,
          imageControl: result.imageControl || this.data.imageControl,
          quality: result.quality || this.data.quality,
          background: 'auto',
          imageDetail: result.imageDetail || this.data.imageDetail,
          recoverableTimeout: false,
          recoverableAt: '',
        });
        this.loadImages(jobId, resultLocalPath || result.resultFileId || '', generateToken);
        this.loadRecommends();
        return;
      }

      if (result.status === 'PROCESSING') {
        this.setData({
          generating: false,
          status: 'processing',
          jobId: result.jobId || jobId,
          styleId: result.styleId || (createMode === 'image' ? styleId : ''),
          errorMessage: '',
        });
        this.startJobPollTimer();
        return;
      }

      this.clearElapsedTimer();
      this.setData({
        generating: false,
        status: 'failed',
        errorMessage: FINAL_FAILURE_MESSAGE,
        recoverableTimeout: false,
        recoverableAt: '',
      });
    }).catch((err) => {
      if (this.data.jobId !== jobId || this.activeGenerateToken !== generateToken) return;

      if (api.isRecoverableTimeoutError(err)) {
        this.setData({
          generating: false,
          status: 'processing',
          errorMessage: '',
          recoverableTimeout: true,
          recoverableAt: new Date().toISOString(),
        });
        this.startJobPollTimer();
        return;
      }

      this.clearElapsedTimer();
      this.setData({
        generating: false,
        status: 'failed',
        errorMessage: normalizeErrorMessage(err),
        recoverableTimeout: false,
        recoverableAt: '',
      });
    });
  },

  onDownload() {
    const image = this.data.images.find((item) => item.key === 'result');
    if (!image) {
      wx.showToast({ title: '暂时还没有结果图', icon: 'none' });
      return;
    }

    wx.getSetting({
      success: (res) => {
        const granted = res.authSetting['scope.writePhotosAlbum'];
        if (granted) {
          this.doSave(image.url);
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
          success: () => this.doSave(image.url),
          fail: () => wx.showToast({ title: '需要相册权限', icon: 'none' }),
        });
      },
    });
  },

  doSave(url) {
    saveImageToAlbum(url)
      .then(() => wx.showToast({ title: '已保存到相册', icon: 'success' }))
      .catch((err) => {
        console.warn('[result] saveImageToAlbum fail:', err);
        wx.showToast({ title: '保存失败', icon: 'none' });
      });
  },

  onShare() {
    wx.showShareMenu({
      withShareTicket: true,
      menus: ['shareAppMessage', 'shareTimeline'],
    });
  },

  onShareAppMessage() {
    const result = this.data.images.find((item) => item.key === 'result');
    return {
      title: 'SnapDoodle 生成结果',
      imageUrl: result ? result.url : '',
      path: '/pages/index/index',
    };
  },

  onShareTimeline() {
    const result = this.data.images.find((item) => item.key === 'result');
    return {
      title: 'SnapDoodle 生成结果',
      imageUrl: result ? result.url : '',
    };
  },

  onRetry() {
    const createMode = inferCreateMode(this.data);
    const prompt = String(this.data.prompt || '').trim();
    if ((createMode === 'image' && !this.data.styleId) || (createMode === 'text' && !prompt)) {
      wx.showToast({ title: '缺少必要数据', icon: 'none' });
      return;
    }
    if (createMode === 'image' && !hasImageSource(this.data)) {
      wx.showToast({ title: '参考图不可用，请重新上传照片', icon: 'none' });
      return;
    }
    this.startGenerate(this.data.styleId);
  },

  onNewStyle() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onSelectRecommend(e) {
    const styleId = e.currentTarget.dataset.id;
    const createMode = inferCreateMode(this.data);
    if (createMode !== 'image') return;
    if (!styleId) return;
    if (createMode === 'image' && !hasImageSource(this.data)) return;
    this.startGenerate(styleId);
  },
});
