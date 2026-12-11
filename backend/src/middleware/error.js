/**
 * Errors the user can read. Real detail goes to the log, not the response.
 *
 * The classification below matters more than it looks. Before this file handled
 * Mongoose errors, a bad id in a URL and a missing required field both fell
 * through to 500. That is wrong twice over: the caller is told the server broke
 * when the caller sent bad input, and a real server fault is buried among them.
 * The wiring tests never caught it because they only ever reached the 401.
 */
function notFound(req, res) {
  res.status(404).json({ error: { code: 'not_found', message: 'That endpoint does not exist.' } });
}

function errorHandler(err, req, res, _next) {
  /* Zod: our own request validation. */
  if (err.name === 'ZodError') {
    return res.status(400).json({
      error: { code: 'validation', message: 'Some fields are not valid.',
               fields: (err.errors || []).map(e => ({ path: e.path.join('.'), message: e.message })) }
    });
  }

  /* Mongoose cast failure: almost always a malformed id in the path. */
  if (err.name === 'CastError') {
    return res.status(400).json({
      error: { code: 'bad_id',
               message: `That ${err.path === '_id' ? 'record id' : err.path} is not in a valid format.` }
    });
  }

  /* Mongoose schema validation: the caller left something out. */
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      error: { code: 'validation', message: 'Some fields are not valid.',
               fields: Object.values(err.errors || {}).map(e => ({ path: e.path, message: e.message })) }
    });
  }

  /* Unique index. */
  if (err.code === 11000) {
    return res.status(409).json({
      error: { code: 'duplicate', message: 'That already exists.', keys: Object.keys(err.keyPattern || {}) }
    });
  }

  /* Body parser: malformed JSON. */
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'bad_json', message: 'The request body is not valid JSON.' } });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'too_large', message: 'That request is too large.' } });
  }

  const status = err.status || 500;
  if (status >= 500) console.error('[error]', err);
  res.status(status).json({
    error: { code: err.code || 'server_error',
             message: status >= 500 ? 'Something went wrong at our end. Try again.' : err.message }
  });
}

module.exports = { notFound, errorHandler };
