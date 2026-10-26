// Express 4 does not catch rejected promises from async handlers; this forwards them to errorHandler.
export const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// eslint-disable-next-line no-unused-vars -- Express identifies error handlers by their 4 parameters
export function errorHandler(err, req, res, next) {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "invalid_json" });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "payload_too_large" });
  console.error(err);
  res.status(500).json({ error: "internal" });
}

// shortcut: counters live in memory, so they reset on restart and are per instance; use a shared store if the API ever runs on several instances.
const hits = new Map();
export const resetRateLimits = () => hits.clear();

// Per-user limit, applied after requireUser. Answers 429 once `max` requests fall inside `windowMs`.
export const rateLimit = (name, max, windowMs) => (req, res, next) => {
  const key = `${name}:${req.user.id}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    res.set("Retry-After", String(Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000))));
    return res.status(429).json({ error: "rate_limited" });
  }
  recent.push(now);
  hits.set(key, recent);
  next();
};
