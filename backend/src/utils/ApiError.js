// Error with an HTTP status, thrown from controllers/services
class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }

  static badRequest(msg, details) { return new ApiError(400, msg, details); }
  static unauthorized(msg = 'Authentication required') { return new ApiError(401, msg); }
  static forbidden(msg = 'Insufficient permissions') { return new ApiError(403, msg); }
  static notFound(msg = 'Not found') { return new ApiError(404, msg); }
  static conflict(msg) { return new ApiError(409, msg); }
}

// Stable machine-readable code per status, sent as error.code
ApiError.codeFor = (status) =>
  ({ 400: 'BAD_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 413: 'PAYLOAD_TOO_LARGE', 429: 'RATE_LIMITED', 502: 'UPSTREAM_ERROR', 503: 'SERVICE_UNAVAILABLE' })[status] ||
  (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');

module.exports = ApiError;
