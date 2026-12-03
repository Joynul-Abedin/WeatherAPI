// Single place that turns errors into JSON responses: { message, details? }
const ApiError = require('../utils/ApiError');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Malformed JSON body from express.json()
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Malformed JSON body.' });
  }

  if (err instanceof ApiError) {
    const body = { message: err.message };
    if (err.details) body.details = err.details;
    return res.status(err.statusCode).json(body);
  }

  // Unexpected error: log it, but don't leak internals to the client
  // req.path, not originalUrl: the query string holds the person's (rounded) position and must not reach the logs
  console.error(`Unhandled error on ${req.method} ${req.path}:`, err);
  res.status(500).json({ message: 'Internal server error.' });
}

module.exports = errorHandler;
