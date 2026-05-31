const assert = require('assert');
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const projectConfig = JSON.parse(fs.readFileSync(path.join(repoRoot, 'project.config.json'), 'utf8'));
const privateConfig = JSON.parse(fs.readFileSync(path.join(repoRoot, 'project.private.config.json'), 'utf8'));

assert.strictEqual(privateConfig.libVersion, projectConfig.libVersion);

console.log('wechat project config test passed');
