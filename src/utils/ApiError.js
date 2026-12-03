// Error with an HTTP status; the error handler turns it into a JSON response
class ApiError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }

  static badRequest(message, details) {
    return new ApiError(400, message, details);
  }

  static unauthorized(message) {
    return new ApiError(401, message);
  }

  static notFound(message) {
    return new ApiError(404, message);
  }

  static badGateway(message) {
    return new ApiError(502, message);
  }

  static serviceUnavailable(message) {
    return new ApiError(503, message);
  }
}

module.exports = ApiError;
