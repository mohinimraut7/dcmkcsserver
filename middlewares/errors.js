function notFound(_req, res) {
  res.status(404).json({ code: 'NOT_FOUND' });
}

function onError(err, _req, res, _next) {
  if (err.status && err.code) return res.status(err.status).json({ code: err.code });
  if (err.name === 'MulterError') return res.status(400).json({ code: err.code });
  if (err.name === 'CastError') return res.status(400).json({ code: 'INVALID_ID' });
  if (err.code === 11000) return res.status(409).json({ code: 'ALREADY_EXISTS' });
  console.error(err);
  return res.status(500).json({ code: 'SERVER_ERROR' });
}

module.exports = { notFound, onError };
