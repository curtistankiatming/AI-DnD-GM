'use strict';
// Loaded into the game's server by tests/autosave-order.test.js (node --require).
// It makes the disk behave badly: SLOW_DISK is a list with one entry for each time
// a save is put in place. A number waits that many milliseconds; a word such as
// EPERM refuses once with that error, as Windows does while a virus scanner reads the file.
const fs = require('node:fs').promises;
const plan = JSON.parse(process.env.SLOW_DISK || '[]'), rename = fs.rename;
fs.rename = async (from, to) => {
  const next = plan.shift();
  if (typeof next === 'number') await new Promise((r) => setTimeout(r, next));
  if (typeof next === 'string') throw Object.assign(new Error(`${next}: operation not permitted, rename`), { code: next });
  return rename.call(fs, from, to);
};
