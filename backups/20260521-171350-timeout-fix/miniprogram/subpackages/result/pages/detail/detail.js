const localJobs = require('../../../../utils/localJobs');
const { initCloud } = require('../../../../utils/cloud');
const { STYLE_NAME_MAP } = require('../../../../utils/styleUtils');
const api = require('../../../../utils/api');

async function resolveImageSource(fileId, localPath) {
  if (fileId) {
    try {
      if (!initCloud()) return fileId || localPath || '';
      const res = await wx.cloud.getTempFileURL({ fileList: [fileId] });
      const item = res.fileList && res.fileList[0];
      const url = item && item.tempFileURL;
      if (url) return url;
    } catch (_) {}
  }
  return fileId || localPath || '';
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
  },

  onLoad(options) {
    const localJobId = options.localJobId || '';
    const styleId = options.styleId || '';
    let jobStatus = options.status || '';
    let resultFileId = options.resultFileId || '';
    let originalFileId = options.originalFileId || '';
    let previewPath = options.previewPath ? decodeURIComponent(options.previewPath) : '';
    let errorMessage = '';

    if (localJobId) {
      const storedJob = localJobs.getJob(localJobId);
      if (storedJob) {
        jobStatus = storedJob.status;
        resultFileId = storedJob.resultFileId || '';
        originalFileId = storedJob.originalFileId || '';
        previewPath = storedJob.previewPath || '';
        errorMessage = storedJob.errorMessage || '';
      }
    }

    this.setData({
      localJobId,
      jobId: options.jobId || '',
      status: jobStatus,
      styleId,
      displayStyleName: STYLE_NAME_MAP[styleId] || '未知风格',
      canDelete: !!(localJobId || options.jobId),
      errorMessage,
      resolving: true,
    });

    this._originalFileId = originalFileId;
    this._resultFileId = resultFileId;
    this._previewPath = previewPath;
    this.resolveImages();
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
    try {
      if (jobId) {
        await api.deleteJob(jobId);
        serverDeleted = true;
      }
      if (localJobId) {
        localJobs.deleteJob(localJobId);
      }
      if (serverDeleted) {
        getApp().globalData.historyNeedsRefresh = true;
      }
      wx.showToast({ title: '已删除', icon: 'success' });
      wx.navigateBack();
    } catch (err) {
      this.setData({ deleting: false });
      wx.showToast({ title: '删除失败', icon: 'none' });
    }
  },

  onBack() {
    wx.navigateBack();
  },
});
