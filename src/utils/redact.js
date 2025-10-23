'use strict';

/**
 * Deeply redacts sensitive fields by key name (case-insensitive).
 * Does NOT mutate the original object; returns a redacted clone.
 *
 * @param {any} input
 * @param {string[]} [maskFields]
 * @returns {any} redactedClone
 */
function redactDeep(input, maskFields = defaultMaskFields()) {
  const keySet = new Set(maskFields.map((k) => String(k).toLowerCase()));
  const seen = new WeakSet();

  function maskValue(val, keyName) {
    // Keep Authorization scheme if present: "Bearer abc" -> "Bearer ***"
    if (typeof val === 'string' && keyName && keyName.toLowerCase() === 'authorization') {
      const parts = val.split(/\s+/, 2);
      return parts.length === 2 ? `${parts[0]} ***` : '***';
    }
    // Generic mask
    return '***';
  }

  function clone(val, parentKey) {
    if (val == null) return val;
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') return val;
    if (typeof val === 'bigint') return String(val);
    if (typeof val === 'function') return undefined; // drop functions
    if (typeof val === 'symbol') return undefined;

    if (Buffer.isBuffer(val)) return `[Buffer length=${val.length}]`;
    if (val instanceof Date) return val.toISOString();
    if (val instanceof RegExp) return val.toString();

    if (typeof val === 'object') {
      if (seen.has(val)) return '[Circular]';
      seen.add(val);

      if (Array.isArray(val)) {
        return val.map((item) => clone(item, parentKey));
      }

      const out = {};
      for (const k of Object.keys(val)) {
        const v = val[k];
        const isMaskedKey = keySet.has(k.toLowerCase());
        out[k] = isMaskedKey ? maskValue(v, k) : clone(v, k);
      }
      return out;
    }

    // Fallback
    try {
      return JSON.parse(JSON.stringify(val));
    } catch {
      return String(val);
    }
  }

  return clone(input, null);
}

function defaultMaskFields() {
  return [
    'password',
    'authorization',
    'token',
    'access_token',
    'refresh_token',
    'apiKey',
    'api_key',
    'secret',
    'set-cookie',
    'cookie',
    'x-api-key'
  ];
}

module.exports = { redactDeep, defaultMaskFields };
