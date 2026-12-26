// Use the source tree for discovery so deleted specs left in dist cannot run.
const { readdirSync } = require('node:fs');
const { join } = require('node:path');

const specs = readdirSync(join(__dirname, '../src'), { recursive: true })
  .filter((file) => file.endsWith('.spec.ts'))
  .sort();
if (!specs.length) throw new Error('No API specs found');
for (const file of specs) {
  require(join(__dirname, '../dist', file.replace(/\.ts$/, '.js')));
}
require('./profile.cjs');
