// JWT check: send the token in the x-auth-token header.
// Not applied to any route yet; add it to a route to protect it.
const jwt = require('jsonwebtoken');
const config = require('../config');
const ApiError = require('../utils/ApiError');

function verifyToken(req, res, next) {
  const token = req.header('x-auth-token');
  if (!token) return next(ApiError.unauthorized('Access denied. No token provided.'));
  if (!config.jwtSecret) return next(new Error('JWT_SECRET is not set'));

  try {
    req.user = jwt.verify(token, config.jwtSecret);
    next();
  } catch (err) {
    next(ApiError.unauthorized('Invalid token.'));
  }
}

module.exports = verifyToken;
