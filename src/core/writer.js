'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const { Rotator } = require('./rotator');

function writeStream(stream, chunk) {
  return new Promise((resolve, reject) => {
    const ok = stream.write(chunk, 'utf8');
    if (ok) return resolve();
    stream.once('drain', resolve);
    stream.once('error', reject);
  });
}

class NDJSONFileWriter {
  /**
   * @param {Object} opts
   * @param {string} [opts.logDir='./logs']
   * @param {string} [opts.filePrefix='req-res']
   * @param {boolean} [opts.rotateDaily=true]
   * @param {number|null} [opts.maxFileSizeMB=null]
   */
  constructor({
    logDir = './logs',
    filePrefix = 'req-res',
    rotateDaily = true,
    maxFileSizeMB = null
  } = {}) {
    this.rotator = new Rotator({ logDir, filePrefix, rotateDaily, maxFileSizeMB });
    this.stream = null;
    this.currentPath = null;
    this._opening = null; // gate concurrent opens
  }

  async _ensureStream() {
    if (this._opening) {
      await this._opening;
      return;
    }

    this._opening = (async () => {
      const targetPath = await this.rotator.nextWritablePath();

      if (this.stream && this.currentPath === targetPath) return;

      if (this.stream) {
        await new Promise((res) => {
          this.stream.end(() => res());
        });
        this.stream = null;
      }

      await fsp.mkdir(require('path').dirname(targetPath), { recursive: true });
      this.stream = fs.createWriteStream(targetPath, { flags: 'a', encoding: 'utf8' });
      this.currentPath = targetPath;

      this.stream.on('error', (err) => {
        // eslint-disable-next-line no-console
        console.warn('[req-res-logger] Write stream error:', err && err.message);
      });
    })();

    try {
      await this._opening;
    } finally {
      this._opening = null;
    }
  }

 
  async append(batch) {
    if (!batch || typeof batch !== 'string') return;

    await this._ensureStream();
    try {
      await writeStream(this.stream, batch);
    } catch (err) {
      console.warn('[req-res-logger] append() failed; retrying after reopen...', err && err.message);
      await this._reopen();
      await writeStream(this.stream, batch);
    }
  }

  
  async _reopen() {
    if (this.stream) {
      await new Promise((res) => this.stream.end(res));
      this.stream = null;
    }
    await this._ensureStream();
  }

 
  async flush() {
    if (this.stream) {
      await new Promise((resolve) => {
        if (this.stream.writableLength === 0) return resolve();
        this.stream.once('drain', resolve);
      });
    }
  }

  async close() {
    if (!this.stream) return;
    await new Promise((res) => this.stream.end(res));
    this.stream = null;
    this.currentPath = null;
  }
}

module.exports = { NDJSONFileWriter };
