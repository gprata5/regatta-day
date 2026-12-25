/* Stamps sw.js with a fingerprint of the files it stores, so phones pick up the new game. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.join(__dirname, '..'), sw = path.join(root, 'sw.js');
const files = () => [...fs.readFileSync(sw, 'utf8').match(/const FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const fingerprint = () => { const h = crypto.createHash('sha256'); for (const f of files()) h.update(f).update(fs.readFileSync(path.join(root, f))); return h.digest('hex').slice(0, 10); };
const current = () => fs.readFileSync(sw, 'utf8').match(/const VERSION = '([^']*)'/)[1];
if (require.main === module) {
  fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace(/const VERSION = '[^']*'/, `const VERSION = '${fingerprint()}'`));
  console.log('sw.js is now version ' + current());
}
module.exports = { files, fingerprint, current };
