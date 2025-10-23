'use strict';


function getRouteMeta(req) {
  const path = req.originalUrl || req.url || '';
  const baseUrl = req.baseUrl || '';

  const routePath = req.route && req.route.path != null ? toRouteString(req.route.path) : null;
  const route = routePath ? `${baseUrl}${routePath}` : null;

  return { path, route, baseUrl };
}

function toRouteString(p) {
  if (typeof p === 'string') return p;
  if (Array.isArray(p)) return p.map((x) => toRouteString(x)).join('|');
  if (p instanceof RegExp) return p.toString();
  try { return String(p); } catch { return '[unknown]'; }
}

module.exports = { getRouteMeta, toRouteString };
