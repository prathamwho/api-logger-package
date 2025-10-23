'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

function ymd(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function ensureDir(dir) {
  await fsp.mkdir(dir, { recursive: true });
}

class Rotator {
  /**
   * @param {Object} opts
   * @param {string} [opts.logDir='./logs']
   * @param {string} [opts.filePrefix='req-res']
   * @param {boolean} [opts.rotateDaily=true]
   * @param {number|null} [opts.maxFileSizeMB=null] - Rotate when size >= this MB.
   */
  constructor({
    logDir = './logs',
    filePrefix = 'req-res',
    rotateDaily = true,
    maxFileSizeMB = null
  } = {}) {
    this.logDir = logDir;
    this.filePrefix = filePrefix;
    this.rotateDaily = rotateDaily;
    this.maxFileSizeBytes = maxFileSizeMB ? Math.max(1, maxFileSizeMB) * 1024 * 1024 : null;

    this.currentDate = ymd();
    this.index = 0; 
    this.currentPath = this._buildPath(this.currentDate, this.index);
  }

  _buildPath(dateStr, idx) {
    const base = `${this.filePrefix}-${dateStr}`;
    const suffix = idx > 0 ? `-${idx}` : '';
    return path.resolve(this.logDir, `${base}${suffix}.log`);
  }


  _dateRotated() {
    if (!this.rotateDaily) return false;
    const today = ymd();
    return today !== this.currentDate;
  }

  async _sizeExceeded(filePath) {
    if (!this.maxFileSizeBytes) return false;
    try {
      const st = await fsp.stat(filePath);
      return st.size >= this.maxFileSizeBytes;
    } catch (e) {
      // If file doesn't exist yet, size is not exceeded.
      if (e && e.code === 'ENOENT') return false;
      return false;
    }
  }


  async nextWritablePath() {
    if (this._dateRotated()) {
      this.currentDate = ymd();
      this.index = 0;
      this.currentPath = this._buildPath(this.currentDate, this.index);
    }

    while (await this._sizeExceeded(this.currentPath)) {
      this.index += 1;
      this.currentPath = this._buildPath(this.currentDate, this.index);
    }

    await ensureDir(this.logDir);
    return this.currentPath;
  }
}

module.exports = { Rotator, ensureDir, ymd };