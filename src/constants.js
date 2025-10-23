'use strict';

const { defaultMaskFields } = require('./utils/redact');

const DEFAULTS = {
  LOG_DIR: './logs',
  FILE_PREFIX: 'req-res',
  ROTATE_DAILY: true,
  MAX_FILE_SIZE_MB: null,

  // Buffering / perf
  BUFFER_SIZE: 100,
  FLUSH_INTERVAL_MS: 1000,

  // Networking
  TRUST_PROXY: false,

  // Payload limits
  MAX_BODY_BYTES: 64 * 1024, // 64 KB

  // Identity / meta
  SERVICE_NAME: 'Microservice',
  CORRELATION_HEADER_KEYS: ['x-correlation-id', 'x-request-id'],
  ENV: process.env.NODE_ENV || 'development',

  // What to include
  INCLUDE_REQUEST_HEADERS: false,
  INCLUDE_RESPONSE_HEADERS: false,
  INCLUDE_REQUEST_BODY: true,
  INCLUDE_RESPONSE_BODY: false
};

const DEFAULT_OPTIONS = {
  logDir: DEFAULTS.LOG_DIR,
  filePrefix: DEFAULTS.FILE_PREFIX,
  rotateDaily: DEFAULTS.ROTATE_DAILY,
  maxFileSizeMB: DEFAULTS.MAX_FILE_SIZE_MB,

  bufferSize: DEFAULTS.BUFFER_SIZE,
  flushIntervalMs: DEFAULTS.FLUSH_INTERVAL_MS,

  trustProxy: DEFAULTS.TRUST_PROXY,
  maxBodyBytes: DEFAULTS.MAX_BODY_BYTES,

  serviceName: DEFAULTS.SERVICE_NAME,
  correlationHeaderKeys: DEFAULTS.CORRELATION_HEADER_KEYS,
  env: DEFAULTS.ENV,

  includeRequestHeaders: DEFAULTS.INCLUDE_REQUEST_HEADERS,
  includeResponseHeaders: DEFAULTS.INCLUDE_RESPONSE_HEADERS,
  includeRequestBody: DEFAULTS.INCLUDE_REQUEST_BODY,
  includeResponseBody: DEFAULTS.INCLUDE_RESPONSE_BODY,

  maskFields: defaultMaskFields()
};

module.exports = {
  DEFAULTS,
  DEFAULT_OPTIONS
};
