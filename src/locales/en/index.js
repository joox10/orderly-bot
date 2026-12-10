// Merges every sibling file (core.js, rooms.js, warnings.js, ...) into one flat key -> string map.
const fs = require('fs');
const path = require('path');

const out = {};
for (const f of fs.readdirSync(__dirname).sort()) {
  if (f === 'index.js' || !f.endsWith('.js')) continue;
  Object.assign(out, require(path.join(__dirname, f)));
}
module.exports = out;
