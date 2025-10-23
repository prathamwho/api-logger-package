'use strict';

/**
 * LineBuffer
 * - Collects newline-delimited strings.
 * - Flushes by size threshold or time interval.
 * - Provides simple backpressure control by capping bursts.
 */
class LineBuffer {
  /**
   * @param {Object} opts
   * @param {number} [opts.bufferSize=100]       - Lines before auto-flush.
   * @param {number} [opts.flushIntervalMs=1000] - Flush interval timer.
   * @param {number} [opts.maxBurstMultiplier=5] - Max queued lines == bufferSize * multiplier before dropping oldest.
   * @param {(batch:string)=>Promise<void>|void} opts.flushFn - Async/sync flush function that receives joined string.
   * @param {(droppedCount:number)=>void} [opts.onDrop] - Called when lines are dropped due to overload.
   */
  constructor({
    bufferSize = 100,
    flushIntervalMs = 1000,
    maxBurstMultiplier = 5,
    flushFn,
    onDrop
  } = {}) {
    if (typeof flushFn !== 'function') {
      throw new Error('LineBuffer requires a flushFn(batch:string) function');
    }
    this.bufferSize = bufferSize;
    this.flushIntervalMs = flushIntervalMs;
    this.maxBurstMultiplier = Math.max(1, maxBurstMultiplier);
    this.flushFn = flushFn;
    this.onDrop = onDrop;

    this.queue = [];
    this.timer = setInterval(() => {
      void this.flush();
    }, this.flushIntervalMs).unref?.();

    this._droppedsinceStart = 0;
    this._isFlushing = false;
  }

  add(line) {
    if (line == null) return;
    const s = String(line);
    this.queue.push(s.endsWith('\n') ? s : s + '\n');

    if (this.queue.length >= this.bufferSize) {
      void this.flush();
    }

    const cap = this.bufferSize * this.maxBurstMultiplier;
    if (this.queue.length > cap) {
      const excess = this.queue.length - cap;
      // drop oldest lines
      this.queue.splice(0, excess);
      this._droppedsinceStart += excess;
      if (typeof this.onDrop === 'function') {
        try { this.onDrop(excess); } catch { /* ignore */ }
      }
    }
  }

  /**
   * Flush queued lines via flushFn.
   * @returns {Promise<boolean>} true if flushed something
   */
  async flush() {
    if (this._isFlushing) return false;
    if (this.queue.length === 0) return false;

    this._isFlushing = true;
    const batch = this.queue.join('');
    this.queue.length = 0;

    try {
      await this.flushFn(batch);
      return true;
    } catch (err) {
      // On error, requeue the batch at the front to avoid data loss.
      this.queue.unshift(batch);
      throw err;
    } finally {
      this._isFlushing = false;
    }
  }

  async stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    try {
      await this.flush();
    } catch {
      // swallow on shutdown
    }
  }

  /** for diagnostics */
  get dropped() {
    return this._droppedsinceStart;
  }
}

module.exports = { LineBuffer };