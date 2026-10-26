// Express 4 does not catch rejected promises from async handlers; this forwards them to errorHandler.
export const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// eslint-disable-next-line no-unused-vars -- Express identifies error handlers by their 4 parameters
export function errorHandler(err, req, res, next) {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "invalid_json" });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "payload_too_large" });
  console.error(err);
  res.status(500).json({ error: "internal" });
}
