'use strict';

function safeStringify(obj, { maxBytes = 64 * 1024 } = {}) {
  const seen = new WeakSet();

  const json = JSON.stringify(
    obj,
    (key, value) => {
      if (typeof value === 'bigint') return String(value);
      if (value instanceof Date) return value.toISOString();
      if (Buffer.isBuffer(value)) return `[Buffer length=${value.length}]`;
      if (typeof value === 'function') return undefined;
      if (typeof value === 'symbol') return undefined;

      if (value && typeof value === 'object') {
        if (seen.has(value)) return '[Circular]';
        seen.add(value);
      }
      return value;
    }
  );

  const bytes = Buffer.byteLength(json, 'utf8');
  if (bytes <= maxBytes) {
    return { json, truncated: false, bytes };
  }

  const preview = json.slice(0, Math.max(0, maxBytes - 256)); // reserve space for wrapper fields
  const wrapper = JSON.stringify({
    __truncated: true,
    note: `payload exceeded ${maxBytes} bytes`,
    size_bytes: bytes,
    preview
  });

  return { json: wrapper, truncated: true, bytes };
}

module.exports = { safeStringify };
