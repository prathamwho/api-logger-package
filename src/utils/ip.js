'use strict';

function getRemoteIp(req, { trustProxy = false } = {}) {
  if (trustProxy) {
    const xff = req.headers && (req.headers['x-forwarded-for'] || req.headers['X-Forwarded-For']);
    if (xff && typeof xff === 'string') {
      const first = xff.split(',')[0].trim();
      if (first) return first;
    }
  }

  if (req.ip) return req.ip;

  // Node core fallbacks
  const sock = req.socket || req.connection || {};
  return sock.remoteAddress || null;
}

module.exports = { getRemoteIp };
