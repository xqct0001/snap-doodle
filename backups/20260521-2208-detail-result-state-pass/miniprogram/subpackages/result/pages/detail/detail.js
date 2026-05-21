const localJobs = require('../../../../utils/localJobs');
const { initCloud } = require('../../../../utils/cloud');
const { STYLE_NAME_MAP } = require('../../../../utils/styleUtils');
const api = require('../../../../utils/api');

const DETAIL_POLL_INTERVAL = 8000;
const FINAL_FAILURE_MESSAGE = '生成失败，请重新尝试。';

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

async function resolveImageSource(fileId, localPath) {
  const normalizedFileId = normalizeImageRef(fileId);
  const normalizedLocalPath = normalizeImageRef(localPath);

  if (isRenderableImageSource(normalizedLocalPath)) {
    return normalizedLocalPath;
  }

  if (isRenderableImageSource(normalizedFileId)) {
    return normalizedFileId;
  }

  if (normalizedFileId) {
    try {
      if (!initCloud()) return '';
      const res = await wx.cloud.getTempFileURL({ fileList: [normalizedFileId] });
      const item = res.fileList && res.fileList[0];
      const url = item && item.tempFileURL;
      if (url) return url;
    } catch (_) {}
  }
  return '';
}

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
      isProcessing: false,
    };
  }
  if (status === 'FAILED') {
    return {
      statusClass: 'fail',
      statusText: '失败',
      isSuccess: false,
      isFailed: true,
      isProcessing: false,
    };
  }
  return {
    statusClass: 'processing',
    statusText: status === 'UPLOADING' ? '上传中' : '生成中',
    isSuccess: false,
    isFailed: false,
    isProcessing: true,
  };
}

Page({
  data: {
    localJobId: '',
    jobId: '',
    status: '',
    styleId: '',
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
    isProcessing: true,
  },

  onLoad(options) {
    const localJobId = options.localJobId || '';
    const styleId = safeDecode(options.styleId || '');
    let jobId = safeDecode(options.jobId || '');
    let jobStatus = safeDecode(options.status || '');
    let resultFileId = safeDecode(options.resultFileId || '');
    let originalFileId = safeDecode(options.originalFileId || '');
    let previewPath = safeDecode(options.previewPath || '');
    let errorMessage = '';

    if (localJobId) {
      const storedJob = localJobs.getJob(localJobId);
      if (storedJob) {
        jobStatus = storedJob.status;
        jobId = storedJob.jobId || jobId;
        resultFileId = storedJob.resultFileId || '';
        originalFileId = storedJob.originalFileId || '';
        previewPath = storedJob.previewPath || '';
        errorMessage = storedJob.errorMessage || '';
      }
    }

    this.setData({
      localJobId,
      jobId,
      status: jobStatus,
      ...buildStatusState(jobStatus),
      styleId,
      displayStyleName: STYLE_NAME_MAP[styleId] || '未知风格',
      canDelete: !!(localJobId || options.jobId),
      errorMessage: jobStatus === 'FAILED' ? FINAL_FAILURE_MESSAGE : normalizeErrorMessage(errorMessage),
      resolving: true,
    });

    this._originalFileId = originalFileId;
    this._resultFileId = resultFileId;
    this._previewPath = previewPath;
    this.resolveImages();
    this.refreshServerJob();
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

    this._originalFileId = storedJob.originalFileId || this._originalFileId || '';
    this._resultFileId = storedJob.resultFileId || this._resultFileId || '';
    this._previewPath = storedJob.previewPath || this._previewPath || '';

    const nextJobId = storedJob.jobId || this.data.jobId;
    const nextStatus = storedJob.status || this.data.status;
    if (nextJobId !== this.data.jobId || nextStatus !== this.data.status) {
      this.setJobStatus(nextStatus, {
        jobId: nextJobId,
        errorMessage: nextStatus === 'FAILED'
          ? (storedJob.errorMessage || FINAL_FAILURE_MESSAGE)
          : '',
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

  async refreshServerJob() {
    const { jobId, localJobId, isProcessing } = this.data;
    if (!jobId || !isProcessing || this._refreshingJob) return;

    this._refreshingJob = true;
    try {
      const res = await api.getJob(jobId);
      const status = res && res.status;
      if (!status || status === 'UNKNOWN' || status === 'PROCESSING') return;

      if (status === 'DELETED' || status === 'NOT_FOUND') {
        if (localJobId) {
          localJobs.deleteJob(localJobId);
        }
        getApp().globalData.historyNeedsRefresh = true;
        this.stopJobPolling();
        wx.showToast({ title: '作品已删除', icon: 'none' });
        wx.navigateBack();
        return;
      }

      if (status === 'SUCCESS') {
        this._resultFileId = res.resultFileId || this._resultFileId || '';
        this._originalFileId = res.originalFileId || this._originalFileId || '';
        if (localJobId) {
          localJobs.updateJob(localJobId, {
            status: 'SUCCESS',
            jobId: res.jobId || jobId,
            resultFileId: this._resultFileId,
            originalFileId: this._originalFileId,
            recoverableTimeout: false,
            recoverableAt: '',
            errorMessage: '',
          });
        }
        this.setJobStatus('SUCCESS', {
          jobId: res.jobId || jobId,
          errorMessage: '',
          resolving: true,
        });
        this.stopJobPolling();
        await this.resolveImages();
        return;
      }

      if (status === 'FAILED') {
        const errorMessage = FINAL_FAILURE_MESSAGE;
        if (localJobId) {
          localJobs.updateJob(localJobId, {
            status: 'FAILED',
            jobId: res.jobId || jobId,
            originalFileId: res.originalFileId || this._originalFileId || '',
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
    const [originalUrl, resultUrl] = await Promise.all([
      resolveImageSource(this._originalFileId, this._previewPath),
      isSuccess ? resolveImageSource(this._resultFileId, '') : Promise.resolve(''),
    ]);
    this.setData({ originalUrl, resultUrl, resolving: false });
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
    if (this._originalFileId && this.data.styleId) items.push({ label: '重新生成', action: 'retry' });
    if (this.data.canDelete) items.push({ label: '删除作品', action: 'delete' });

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
        if (item.action === 'retry') this.onRetry();
        if (item.action === 'delete') this.onDelete();
      },
    });
  },

  onRetry() {
    if (!this._originalFileId || !this.data.styleId) {
      this.onGoCreate();
      return;
    }

    wx.navigateTo({
      url: [
        '/subpackages/result/pages/result/result?',
        `originalFileId=${encodeURIComponent(this._originalFileId)}`,
        `&previewPath=${encodeURIComponent(this._previewPath || '')}`,
        `&styleId=${encodeURIComponent(this.data.styleId)}`,
        '&autostart=1',
      ].join(''),
    });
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
    const doSave = (filePath) => {
      wx.saveImageToPhotosAlbum({
        filePath,
        success: () => wx.showToast({ title: '已保存到相册', icon: 'success' }),
        fail: (err) => {
          console.error('[detail] saveImageToPhotosAlbum fail:', err);
          wx.showToast({ title: '保存失败', icon: 'none' });
        },
      });
    };

    if (!url.startsWith('http')) {
      doSave(url);
      return;
    }

    wx.downloadFile({
      url,
      success: (res) => {
        if (res.statusCode !== 200) {
          console.error('[detail] downloadFile bad status:', res.statusCode, url);
          wx.showToast({ title: '下载失败', icon: 'none' });
          return;
        }
        doSave(res.tempFilePath);
      },
      fail: (err) => {
        console.error('[detail] downloadFile fail:', err, url);
        wx.showToast({ title: '下载失败', icon: 'none' });
      },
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
    const { localJobId, jobId } = this.data;
    this.setData({ deleting: true });

    let serverDeleted = false;
    let serverError = null;
    try {
      if (jobId) {
        await api.deleteJob(jobId);
        serverDeleted = true;
      }
    } catch (err) {
      serverError = err;
      console.warn('[detail] delete server job failed:', err);
    }

    try {
      if (localJobId) {
        localJobs.deleteJob(localJobId);
      }

      if (serverDeleted || localJobId) {
        getApp().globalData.historyNeedsRefresh = true;
        wx.showToast({ title: serverError ? '已从本机移除' : '已删除', icon: 'success' });
        wx.navigateBack();
        return;
      }

      throw serverError || new Error('Delete failed');
    } catch (_) {
      this.setData({ deleting: false });
      wx.showToast({ title: '删除失败', icon: 'none' });
    }
  },

});
