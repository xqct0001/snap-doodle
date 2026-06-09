const assert = require('assert');
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const styleCatalog = require(path.join(repoRoot, 'miniprogram', 'utils', 'styleCatalog'));
const { flattenStyles } = require(path.join(repoRoot, 'miniprogram', 'utils', 'styleUtils'));

const missing = [];
for (const category of styleCatalog.categories || []) {
  for (const style of category.styles || []) {
    const coverPath = path.join(repoRoot, 'miniprogram', 'assets', 'style-covers', `${style.styleId}.jpg`);
    if (!fs.existsSync(coverPath)) {
      missing.push(path.relative(path.join(repoRoot, 'miniprogram'), coverPath));
    }
  }
}

assert.deepStrictEqual(missing, []);

const nonLocalPreviews = flattenStyles(styleCatalog.categories)
  .filter((style) => !String(style.previewImage || '').startsWith('/assets/style-covers/'))
  .map((style) => `${style.styleId}: ${style.previewImage}`);

assert.deepStrictEqual(nonLocalPreviews, []);
console.log('style cover assets test passed');
