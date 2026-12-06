const { validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');

/**
 * Runs express-validator chains and turns failures into the standard 400:
 * details = { field: message }. With one bad field, its message is the error message.
 * Usage: router.post('/', validate(chains), handler)
 */
const validate = (chains) => [
  ...chains,
  (req, _res, next) => {
    const result = validationResult(req);
    if (result.isEmpty()) return next();
    const details = {};
    for (const e of result.array({ onlyFirstError: true })) details[e.path || 'body'] ??= e.msg;
    const messages = Object.values(details);
    next(ApiError.badRequest(messages.length === 1 ? messages[0] : 'Validation failed', details));
  },
];

module.exports = validate;
