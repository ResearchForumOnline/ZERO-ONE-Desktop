'use strict';
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const path = require('node:path');
const { fit3 } = require('./managed-local-runtime-manifest.json');

function fit3Filename(file, spec = fit3) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || /^(?:\\\\|\/\/)/.test(file)) return false;
  const name = path.basename(file);
  return name === spec.file || name === spec.file + '.recovered.gguf';
}

// This is a user-owned model, possibly shared with TalkToAi Code. Never
// download, move, rewrite, create a receipt beside, or clean up this file.
async function verifySelectedModel(file, spec, signal, progress) {
  signal.throwIfAborted();
  if (!fit3Filename(file, spec)) throw new Error('Choose the Fit 3 UD-IQ3_S GGUF or its ZChip recovered copy.');
  const before = await fs.lstat(file).catch(() => null);
  if (!before?.isFile() || before.isSymbolicLink()) throw new Error('Choose the original local Fit 3 file. Links and folders cannot be used.');
  if (before.size !== spec.bytes) throw new Error('Fit 3 size mismatch. Check the edition or let the download finish.');
  const same = other => other.isFile() && ['dev', 'ino', 'size', 'mtimeMs', 'ctimeMs'].every(k => before[k] === other[k]);
  const changed = () => new Error('Fit 3 changed during verification. Wait for the file to finish saving and try again.');
  const handle = await fs.open(file, 'r').catch(() => null);
  if (!handle) throw new Error('Could not open the selected Fit 3 model. Choose a readable local copy.');
  try {
    if (!same(await handle.stat())) throw changed();
    const hash = crypto.createHash('sha256');
    let done = 0, last = 0;
    for await (const chunk of handle.createReadStream({ autoClose: false, highWaterMark: 1024 * 1024, signal })) {
      signal.throwIfAborted();
      done += chunk.length;
      if (done > spec.bytes) throw changed();
      hash.update(chunk);
      if (Date.now() - last >= 200 || done === spec.bytes) { progress(done); last = Date.now(); }
    }
    signal.throwIfAborted();
    if (done !== spec.bytes || !same(await handle.stat()) || !same(await fs.lstat(file))) throw changed();
    if (hash.digest('hex') !== spec.sha256) {
      throw new Error('Fit 3 verification failed. Check the model with ZChip Auto or choose a verified copy. No files were changed.');
    }
  } catch (error) {
    if (error?.code || error?.path) throw new Error('Fit 3 could not be verified. Check local storage and try again.');
    throw error;
  } finally {
    await handle.close();
  }
}

module.exports = { fit3Filename, verifySelectedModel };
