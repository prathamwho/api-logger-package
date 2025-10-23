'use strict';


function nowIso() {
  return new Date().toISOString();
}

function hrNow() {
  return typeof process.hrtime === 'function' && process.hrtime.bigint
    ? process.hrtime.bigint()
    : BigInt(Date.now()) * 1_000_000n; // fallback ms → ns
}

function hrDiffMs(startNs, endNs) {
  const diff = (endNs - startNs);
  // ns → ms with 3 decimals
  const ms = Number(diff) / 1e6;
  return ms < 0 ? 0 : Math.round(ms * 1000) / 1000;
}


function startTimer() {
  const start = hrNow();
  return function stop() {
    return hrDiffMs(start, hrNow());
  };
}

module.exports = { nowIso, hrNow, hrDiffMs, startTimer };
