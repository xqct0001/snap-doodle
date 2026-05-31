const cloud = require('wx-server-sdk');
const https = require('https');
const http = require('http');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

exports.main = async (event) => {
  const { imageFileId } = event;

  if (!imageFileId) {
    return { code: 1001, message: 'missing imageFileId' };
  }

  try {
    const urlRes = await cloud.getTempFileURL({ fileList: [imageFileId] });
    const imageUrl = urlRes.fileList[0] && urlRes.fileList[0].tempFileURL;

    if (!imageUrl) {
      return { code: 3001, message: 'temp url unavailable' };
    }

    const imageBuffer = await new Promise((resolve, reject) => {
      const client = imageUrl.startsWith('https') ? https : http;
      client.get(imageUrl, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`download failed: ${res.statusCode}`));
          return;
        }
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      }).on('error', reject);
    });

    const checkResult = await cloud.openapi.security.imgSecCheck({
      media: {
        contentType: 'image/jpeg',
        value: imageBuffer,
      },
    });

    return {
      code: 0,
      data: {
        passed: true,
        traceId: checkResult.traceId || '',
      },
    };
  } catch (err) {
    if (err && err.errCode === 87014) {
      return {
        code: 0,
        data: {
          passed: false,
          reason: 'content rejected by security review',
        },
      };
    }

    return {
      code: 0,
      data: {
        passed: true,
        degraded: true,
        reason: 'content review unavailable',
      },
    };
  }
};
