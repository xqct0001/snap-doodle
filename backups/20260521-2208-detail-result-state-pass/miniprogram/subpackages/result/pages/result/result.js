const api = require('../../../../utils/api');
const styleCatalog = require('../../../../utils/styleCatalog');
const { initCloud } = require('../../../../utils/cloud');
const { flattenStyles } = require('../../../../utils/styleUtils');
const { resolveStylePreviewImages } = require('../../../../utils/stylePreviewCache');

const PREVIEW_BATCH_LIMIT = 20;
const JOB_POLL_INTERVAL = 8000;
const FINAL_FAILURE_MESSAGE = '生成失败，请重新尝试。';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function isRenderableImageSource(value) {
  const normalized = normalizeImageRef(value).toLowerCase();
  return typeof value === 'string'
    && value
    && !normalized.startsWith('cloud://')
    && !normalized.startsWith('cloud%3a%2f%2f');
}

function getRenderableImageSource(value) {
  const normalized = normalizeImageRef(value);
  return isRenderableImageSource(normalized) ? normalized : '';
}

async function resolveImageUrl(fileId, fallbackUrl) {
  const normalizedFileId = normalizeImageRef(fileId);
  const normalizedFallbackUrl = normalizeImageRef(fallbackUrl);

  if (isRenderableImageSource(normalizedFallbackUrl)) return normalizedFallbackUrl;
  if (isRenderableImageSource(normalizedFileId)) return normalizedFileId;
  if (!normalizedFileId) return '';

  for (let i = 0; i < 3; i += 1) {
    try {
      if (!initCloud()) return '';
      const res = await wx.cloud.getTempFileURL({ fileList: [normalizedFileId] });
      const item = res.fileList && res.fileList[0] ? res.fileList[0] : null;
      const url = item && item.tempFileURL ? item.tempFileURL : '';
      if (url) return url;
    } catch (_) {}
    if (i < 2) await sleep(800);
  }

  return '';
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
    styleId: '',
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
    const previewPath = safeDecode(options.previewPath || '');

    this.setData({
      jobId: safeDecode(options.jobId || ''),
      originalFileId: safeDecode(options.originalFileId || ''),
      previewPath,
      originalPreviewUrl: getRenderableImageSource(previewPath),
      resultFileId,
      styleId: safeDecode(options.styleId || ''),
      status: resultFileId ? 'success' : 'processing',
    });

    this.loadOriginalPreview();

    if (resultFileId) {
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
    if (!this.data.jobId || this.jobPollTimer) return;
    this.jobPollTimer = setInterval(() => {
      this.pollJob();
    }, JOB_POLL_INTERVAL);
    this.pollJob();
  },

  pollJob() {
    if (!this.data.jobId || this.pollingJob) return;

    this.pollingJob = true;
    api.getJob(this.data.jobId).then((res) => {
      const status = res && res.status;
      if (!status || status === 'UNKNOWN' || status === 'PROCESSING') return;

      if (status === 'DELETED' || status === 'NOT_FOUND') {
        this.clearElapsedTimer();
        this.clearJobPollTimer();
        this.setData({
          generating: false,
          status: 'failed',
          errorMessage: '作品已删除。',
          recoverableTimeout: false,
          recoverableAt: '',
        });
        return;
      }

      if (status === 'SUCCESS') {
        this.clearElapsedTimer();
        this.clearJobPollTimer();
        this.setData({
          generating: false,
          status: 'success',
          jobId: res.jobId || this.data.jobId,
          resultFileId: res.resultFileId || '',
          originalFileId: res.originalFileId || this.data.originalFileId,
          errorMessage: '',
          recoverableTimeout: false,
          recoverableAt: '',
        });
        this.loadImages();
        this.loadRecommends();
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
      console.warn('[result] pollJob failed:', err);
    }).finally(() => {
      this.pollingJob = false;
    });
  },

  loadOriginalPreview() {
    if (!this.data.originalFileId) return;
    const fallback = getRenderableImageSource(this.data.previewPath);

    resolveImageUrl(this.data.originalFileId, this.data.previewPath).then((url) => {
      this.setData({ originalPreviewUrl: url || fallback });
    }).catch(() => {
      this.setData({ originalPreviewUrl: fallback });
    });
  },

  loadImages() {
    const slots = [null, null];
    const tasks = [];

    if (this.data.resultFileId) {
      tasks.push(
        resolveImageUrl(this.data.resultFileId).then((url) => {
          if (url) slots[0] = { url, label: '结果图', key: 'result' };
        })
      );
    }
    if (this.data.originalFileId) {
      tasks.push(
        resolveImageUrl(this.data.originalFileId, this.data.previewPath).then((url) => {
          if (url) slots[1] = { url, label: '原图对比', key: 'original' };
        })
      );
    }

    Promise.all(tasks).then(() => {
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

  startGenerate(styleId) {
    if (!styleId || !this.data.originalFileId || this.data.generating) return;

    const jobId = createServerJobId();
    this.clearJobPollTimer();
    this.setData({
      generating: true,
      status: 'processing',
      jobId,
      errorMessage: '',
      images: [],
      recommends: [],
      resultFileId: '',
      recoverableTimeout: false,
      recoverableAt: '',
    });
    this.startElapsedTimer();

    api.generate(styleId, this.data.originalFileId, jobId).then((result) => {
      if (result.status === 'SUCCESS') {
        this.clearElapsedTimer();
        this.setData({
          generating: false,
          status: 'success',
          jobId: result.jobId || jobId,
          resultFileId: result.resultFileId || '',
          styleId,
          recoverableTimeout: false,
          recoverableAt: '',
        });
        this.loadImages();
        this.loadRecommends();
        return;
      }

      if (result.status === 'PROCESSING') {
        this.setData({
          generating: false,
          status: 'processing',
          jobId: result.jobId || jobId,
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
    wx.downloadFile({
      url,
      success: (res) => {
        if (res.statusCode !== 200 || !res.tempFilePath) {
          wx.showToast({ title: '下载失败', icon: 'none' });
          return;
        }
        wx.saveImageToPhotosAlbum({
          filePath: res.tempFilePath,
          success: () => wx.showToast({ title: '已保存到相册', icon: 'success' }),
          fail: () => wx.showToast({ title: '保存失败', icon: 'none' }),
        });
      },
      fail: () => wx.showToast({ title: '下载失败', icon: 'none' }),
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
    if (!this.data.styleId || !this.data.originalFileId) {
      wx.showToast({ title: '缺少必要数据', icon: 'none' });
      return;
    }
    this.startGenerate(this.data.styleId);
  },

  onNewStyle() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onSelectRecommend(e) {
    const styleId = e.currentTarget.dataset.id;
    if (!styleId || !this.data.originalFileId) return;
    this.startGenerate(styleId);
  },
});
