const localJobs = require('../../../../utils/localJobs');
const { STYLE_NAME_MAP } = require('../../../../utils/styleUtils');
const api = require('../../../../utils/api');
const auth = require('../../../../utils/auth');
const {
  safeDecode,
  resolveImageSource,
  saveImageToAlbum,
} = require('../../utils/imageSource');

const DETAIL_POLL_INTERVAL = 8000;
const FINAL_FAILURE_MESSAGE = '生成失败，请重新尝试。';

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
    isDeleted: false,
    isProcessing: true,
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

  async refreshServerJob(options = {}) {
    const force = !!options.force;
    const { jobId, localJobId, isProcessing } = this.data;
    if (!jobId || (!isProcessing && !force) || this._refreshingJob) return;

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
        this.setJobStatus('DELETED', {
          canDelete: false,
          resolving: false,
          errorMessage: '',
        });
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
    saveImageToAlbum(url)
      .then(() => wx.showToast({ title: '已保存到相册', icon: 'success' }))
      .catch((err) => {
        console.error('[detail] saveImageToAlbum fail:', err);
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
