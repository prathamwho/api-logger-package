'use strict';

const crypto = require('crypto');

const { NDJSONFileWriter } = require('../core/writer');
const { LineBuffer } = require('../core/buffer');
const { registerExitHandlers } = require('../core/onExit');
const { DEFAULT_OPTIONS } = require('../constants');

const { redactDeep, defaultMaskFields } = require('../utils/redact');
const { safeStringify } = require('../utils/safeJson');
const { getRouteMeta } = require('../utils/getRouteMeta');
const { getRemoteIp } = require('../utils/ip');
const { nowIso, startTimer } = require('../utils/time');

function randomId() {
  return (crypto.randomUUID && crypto.randomUUID()) ||
         ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c =>
           (c ^ crypto.randomBytes(1)[0] & 15 >> c / 4).toString(16)
         );
}


function reqResLogger(userOpts = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...userOpts };

  const writer = new NDJSONFileWriter({
    logDir: opts.logDir,
    filePrefix: opts.filePrefix,
    rotateDaily: opts.rotateDaily,
    maxFileSizeMB: opts.maxFileSizeMB
  });

  const buffer = new LineBuffer({
    bufferSize: opts.bufferSize,
    flushIntervalMs: opts.flushIntervalMs,
    flushFn: async (batch) => writer.append(batch),
    onDrop: (n) => {
      console.warn(
        `[req-res-logger] WARNING: dropped ${n} log lines due to overload ` +
        `(consider raising bufferSize/flushInterval).`
      );
    }
  });

  registerExitHandlers({
    flush: () => buffer.flush(),
    close: () => writer.close()
  });

  return function reqResLoggerMw(req, res, next) {
    if (typeof opts.shouldLog === 'function') {
      const ok = opts.shouldLog({ method: req.method, path: req.originalUrl || req.url || '' });
      if (ok === false) return next();
    }

    const stopTimer = startTimer();
    const startTs = nowIso(); 

  
    let correlationId = null;
    for (const k of (opts.correlationHeaderKeys || [])) {
      const v = req.headers && (req.headers[k] || req.headers[k.toLowerCase()]);
      if (v) { correlationId = Array.isArray(v) ? v[0] : String(v); break; }
    }
    if (!correlationId) correlationId = randomId();

    const remoteIp = getRemoteIp(req, { trustProxy: !!opts.trustProxy });
    const ua = (req.headers && (req.headers['user-agent'] || req.headers['User-Agent'])) || null;

    const reqHeaders = opts.includeRequestHeaders ? normalizeHeaderKeys(req.headers || {}) : undefined;

    const reqBodyRaw = opts.includeRequestBody ? (req.body ?? undefined) : undefined;

    let responseBodyCaptured = undefined;
    const wantRespBody = !!opts.includeResponseBody;

    if (wantRespBody) {
      patchResponseCapture(res, (payload) => {
        responseBodyCaptured = payload;
      });
    }

    let finished = false;
    res.once('finish', async () => {
      if (finished) return;
      finished = true;

      const durationMs = stopTimer();
      const status = res.statusCode;

      const { path, route } = getRouteMeta(req);

      if (typeof opts.shouldLog === 'function') {
        const ok = opts.shouldLog({ method: req.method, path, status });
        if (ok === false) return;
      }

      const maskedReqHeaders = reqHeaders ? redact(reqHeaders, opts) : undefined;
      const safeReqBody = reqBodyRaw !== undefined ? compactPayload(reqBodyRaw, opts) : undefined;

      const resHeadersRaw = res.getHeaders ? res.getHeaders() : {};
      const resHeaders = opts.includeResponseHeaders ? normalizeHeaderKeys(resHeadersRaw) : undefined;
      const safeResBody = wantRespBody ? compactPayload(responseBodyCaptured, opts) : undefined;

      const logRecord = {
        ts: nowIso(),
        service: opts.serviceName,
        correlationId,
        method: req.method,
        path,
        route,
        status,
        duration_ms: durationMs,
        remoteIp,
        userAgent: ua || undefined,
        request: {
          headers: maskedReqHeaders,
          body: safeReqBody
        },
        response: {
          headers: resHeaders,
          body: safeResBody
        },
        error: Number(status) >= 400,
        errorInfo: null,
        meta: { env: opts.env }
      };

      if (!opts.includeRequestHeaders && logRecord.request.headers === undefined) delete logRecord.request.headers;
      if (!opts.includeRequestBody && logRecord.request.body === undefined) delete logRecord.request.body;
      if (!opts.includeResponseHeaders && logRecord.response.headers === undefined) delete logRecord.response.headers;
      if (!opts.includeResponseBody && logRecord.response.body === undefined) delete logRecord.response.body;

      const line = formatLogEntry(logRecord);

      buffer.add(line);

      try {
        await buffer.flush();
      } catch (err) {
        console.error('[req-res-logger] Manual flush failed:', err);
      }
    });

    next();
  };
}

function patchResponseCapture(res, onCapture) {
 
  const _json = res.json;
  res.json = function jsonPatched(body) {
    try { onCapture(safeToPlain(body)); } catch {}
    return _json.call(this, body);
  };

  const _send = res.send;
  res.send = function sendPatched(body) {
    try {
      const ct = tryGetContentType(this);
      if (isLikelyJson(ct, body)) {
        let parsed = body;
        if (typeof body === 'string') {
          try { parsed = JSON.parse(body); } catch { parsed = body; }
        }
        onCapture(safeToPlain(parsed));
      } else {
        onCapture(nonJsonPlaceholder(body));
      }
    } catch {}
    return _send.call(this, body);
  };
}

function tryGetContentType(res) {
  try {
    const v = res.getHeader && res.getHeader('content-type');
    return Array.isArray(v) ? v[0] : v;
  } catch { return null; }
}

function isLikelyJson(contentType, body) {
  if (contentType && /json|ld\+json/i.test(String(contentType))) return true;
  if (typeof body === 'object' && body !== null) return true;
  if (typeof body === 'string' && looksJsonString(body)) return true;
  return false;
}

function looksJsonString(s) {
  const t = String(s).trim();
  return (t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'));
}

function nonJsonPlaceholder(body) {
  if (Buffer.isBuffer(body)) return `[Buffer length=${body.length}]`;
  if (typeof body === 'string') {
    const len = Buffer.byteLength(body, 'utf8');
    return `[text/plain length=${len}]`;
  }
  if (body == null) return null;
  return `[${typeof body}]`;
}

function normalizeHeaderKeys(h) {
  const out = {};
  for (const k of Object.keys(h || {})) {
    const key = k.toLowerCase();
    const v = h[k];
    out[key] = Array.isArray(v) && v.length === 1 ? v[0] : v;
  }
  return out;
}

function redact(obj, opts) {
  try {
    if (!obj) return obj;
    const fn = typeof opts.redactFn === 'function' ? opts.redactFn : redactDeep;
    return fn(obj, opts.maskFields || defaultMaskFields());
  } catch {
    return obj;
  }
}

function compactPayload(payload, opts) {
  if (payload == null) return payload;
  
  const redacted = redact(payload, opts);
  try {
    const { json } = safeStringify(redacted, { maxBytes: opts.maxBodyBytes || 64 * 1024 });
    return JSON.parse(json);
  } catch {
    return { __unserializable: true };
  }
}

function safeToPlain(x) {
  if (x == null) return x;
  if (typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean') return x;
  if (Buffer.isBuffer(x)) return `[Buffer length=${x.length}]`;
  if (x instanceof Date) return x.toISOString();
  try {
    return JSON.parse(JSON.stringify(x));
  } catch {
    return String(x);
  }
}

function formatLogEntry(record) {
  const status = record.status;
  let statusEmoji = '➡️'; // Default for redirects etc.
  if (status >= 500) statusEmoji = '❌';
  else if (status >= 400) statusEmoji = '⚠️';
  else if (status >= 200 && status < 300) statusEmoji = '✅';

  const parts = [
    '--------------------------------------------------',
    `${statusEmoji} [${record.ts}] ${record.method} ${record.path} -> ${status} (${record.duration_ms}ms)`,
    `   Service: ${record.service} | CorrelationID: ${record.correlationId}`,
  ];

  const prettyJson = (obj) => obj ? JSON.stringify(obj, null, 2) : 'N/A';

  if (record.request.headers) {
    parts.push('   [Request Headers]:\n' + prettyJson(record.request.headers));
  }
  if (record.request.body) {
    parts.push('   [Request Body]:\n' + prettyJson(record.request.body));
  }
  if (record.response.headers) {
    parts.push('   [Response Headers]:\n' + prettyJson(record.response.headers));
  }
  if (record.response.body) {
    parts.push('   [Response Body]:\n' + prettyJson(record.response.body));
  }
  
  return parts.join('\n') + '\n'; 
}

module.exports = { reqResLogger };