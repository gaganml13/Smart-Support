// Request validation per route. These check shape and type; services keep the business rules.
const { body, param, query } = require('express-validator');
const {
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  CATEGORIES,
  PRIORITIES,
  REPORT_TYPES,
  SENTIMENTS,
  SOURCES,
  TICKET_STATUSES,
} = require('../utils/constants');

const { PERMISSION_KEYS } = require('../utils/permissions');

const MAX_REPLY = 20000;
const oneOf = (name, allowed) => `${name} must be one of: ${allowed.join(', ')}`;

// ---------------------------------------------------------------- building blocks

const id = (what) => [param('id').isMongoId().withMessage(`Invalid ${what} id`)];

/** Required trimmed string. */
const text = (field, max, message) =>
  body(field).isString().withMessage(message).bail().trim().isLength({ min: 1, max }).withMessage(message);

/** Optional (absent or null) string that must not be blank when given. */
const optionalText = (field, max = MAX_REPLY) =>
  body(field)
    .optional({ values: 'null' })
    .isString()
    .withMessage(`${field} must be a non-empty string`)
    .bail()
    .trim()
    .notEmpty()
    .withMessage(`${field} must be a non-empty string`)
    .bail()
    .isLength({ max })
    .withMessage(`${field} is too long (max ${max} chars)`);

const email = (message = 'A valid email is required') =>
  body('email').isString().withMessage(message).bail().trim().isEmail().withMessage(message).bail().isLength({ max: 254 }).withMessage(message);

const bodyEnum = (field, allowed) => body(field).isString().bail().isIn(allowed).withMessage(oneOf(field, allowed));
const optionalEnum = (field, allowed) => bodyEnum(field, allowed).withMessage(oneOf(field, allowed)).optional();
const flag = (field) => body(field).optional().isBoolean({ strict: true }).withMessage(`${field} must be true or false`);

// Query strings: a repeated key arrives as an array, so require a single string
const queryString = (field) =>
  query(field).optional({ values: 'falsy' }).custom((v) => typeof v === 'string').withMessage(`${field} must be a single value`).bail();

/** "a" or "a,b", each from the list */
const queryList = (field, allowed) =>
  queryString(field)
    .custom((v) => v.split(',').map((s) => s.trim()).filter(Boolean).every((s) => allowed.includes(s)))
    .withMessage(oneOf(field, allowed));

const queryDate = (field) => queryString(field).isISO8601().withMessage(`${field} must be an ISO 8601 date`);
const queryInt = (field) => queryString(field).isInt({ min: 1 }).withMessage(`${field} must be a positive whole number`);
const paging = [queryInt('page'), queryInt('limit')];

// ---------------------------------------------------------------- routes

const PASSWORD_RULE = 'password must be 8-200 characters with at least one letter and one number';

const auth = {
  register: [
    text('name', 100, 'name is required (max 100 chars)'),
    email(),
    body('password')
      .isString()
      .withMessage(PASSWORD_RULE)
      .bail()
      .isLength({ min: 8, max: 200 })
      .withMessage(PASSWORD_RULE)
      .bail()
      .matches(/[A-Za-z]/)
      .withMessage(PASSWORD_RULE)
      .bail()
      .matches(/\d/)
      .withMessage(PASSWORD_RULE),
    body('confirmPassword')
      .custom((v, { req }) => typeof v === 'string' && v === req.body.password)
      .withMessage('passwords do not match'),
    body('inviteToken').optional().isString().bail().isLength({ max: 200 }).withMessage('inviteToken is invalid'),
  ],
  google: [body('credential').isString().withMessage('credential is required').bail().isLength({ min: 1, max: 5000 }).withMessage('credential is required')],
  login: [
    email(),
    body('password').isString().withMessage('password is required').bail().isLength({ min: 1, max: 200 }).withMessage('password is required'),
  ],
};

const invites = {
  create: [email(), body('roleId').isMongoId().withMessage('roleId must be a role id'), body('teamId').optional({ values: 'null' }).isMongoId().withMessage('teamId must be a team id')],
  byId: id('invite'),
};

const feedback = {
  submit: [
    text('name', 120, 'Name is required (max 120 chars)'),
    email(),
    text('subject', 300, 'Subject is required (max 300 chars)'),
    text('message', 5000, 'Message is required (max 5000 chars)'),
  ],
};

const ticketFilters = [
  queryList('status', TICKET_STATUSES),
  queryList('category', CATEGORIES),
  queryList('priority', PRIORITIES),
  queryList('source', SOURCES),
  queryString('team').isMongoId().withMessage('team must be a team id'),
  queryDate('from'),
  queryDate('to'),
  queryString('search'),
  queryString('assigned').isIn(['me', 'none']).withMessage('assigned must be "me" or "none"'),
];

const tickets = {
  list: [...ticketFilters, ...paging, queryString('sort').isIn(['priority', 'sla', 'newest', 'oldest']).withMessage(oneOf('sort', ['priority', 'sla', 'newest', 'oldest']))],
  queueCounts: ticketFilters,
  byId: id('ticket'),
  update: [
    ...id('ticket'),
    body().custom((v) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0).withMessage('No fields to update'),
    optionalEnum('status', TICKET_STATUSES),
    optionalEnum('priority', PRIORITIES),
    optionalEnum('category', CATEGORIES),
    optionalEnum('sentiment', SENTIMENTS),
    body('language').optional().isString().bail().isLength({ max: 20 }).withMessage('language must be a short string'),
    body(['replyDraft', 'replySent']).optional().isString().bail().isLength({ max: MAX_REPLY }).withMessage(`reply text must be a string of at most ${MAX_REPLY} chars`),
    body('assignedTo').optional({ values: 'null' }).isString().bail().isMongoId().withMessage('assignedTo must be a user id or null'),
    body('keywordsHighlighted').optional().isArray({ max: 50 }).withMessage('keywordsHighlighted must be a list of at most 50 strings'),
    body('keywordsHighlighted.*').isString().bail().isLength({ max: 100 }).withMessage('keywords must be strings of at most 100 chars'),
  ],
  correctCategory: [...id('ticket'), bodyEnum('category', CATEGORIES).withMessage(oneOf('category', CATEGORIES))],
  approve: [...id('ticket'), optionalText('body')],
  escalate: [...id('ticket'), optionalText('reason')],
  reply: [...id('ticket'), text('body', MAX_REPLY, `body is required (max ${MAX_REPLY} chars)`), flag('resolve')],
};

const alerts = {
  list: [queryList('status', ALERT_STATUSES), queryString('severity').isIn(ALERT_SEVERITIES).withMessage(oneOf('severity', ALERT_SEVERITIES)), ...paging],
  byId: id('alert'),
  timeline: [...id('alert'), queryInt('hours')],
  update: [...id('alert'), bodyEnum('status', ALERT_STATUSES).withMessage(oneOf('status', ALERT_STATUSES))],
  bulkReply: [...id('alert'), text('body', MAX_REPLY, `body is required (max ${MAX_REPLY} chars)`), flag('resolve')],
};

const analytics = {
  get: [queryDate('from'), queryDate('to'), queryString('tz')],
};

const reports = {
  list: [queryString('type').isIn(REPORT_TYPES).withMessage(oneOf('type', REPORT_TYPES)), ...paging],
  byId: id('report'),
  generate: [optionalEnum('type', REPORT_TYPES), flag('email')],
};

// ---------------------------------------------------------------- settings area

const mongoIdList = (field, label) => [
  body(field).optional().isArray({ max: 200 }).withMessage(`${field} must be a list of ${label} ids`),
  body(`${field}.*`).isMongoId().withMessage(`${field} must be a list of ${label} ids`),
];
const optionalName = (max) => body('name').optional().isString().bail().trim().isLength({ min: 1, max }).withMessage(`name must be 1-${max} characters`);
const optionalDescription = (max) => body('description').optional({ values: 'null' }).isString().bail().trim().isLength({ max }).withMessage(`description must be at most ${max} characters`);
const permissionList = body('permissions').isArray({ max: PERMISSION_KEYS.length }).withMessage('permissions must be a list').bail();
const permissionItems = body('permissions.*').isIn(PERMISSION_KEYS).withMessage(`permissions must be from: ${PERMISSION_KEYS.join(', ')}`);

const me = {
  update: [
    body().custom((v) => v && typeof v === 'object' && ('name' in v || 'avatarUrl' in v)).withMessage('Nothing to update'),
    optionalName(100),
    body('avatarUrl')
      .optional({ values: 'null' })
      .isString()
      .bail()
      .custom((v) => v === '' || /^https:\/\/\S+$/.test(v) || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v))
      .withMessage('avatarUrl must be an https link or a small PNG/JPEG/WebP image')
      .bail()
      .isLength({ max: 60000 })
      .withMessage('That picture is too large'),
  ],
  password: [
    body('currentPassword').optional().isString().withMessage('currentPassword must be text'),
    body('newPassword')
      .isString()
      .withMessage(PASSWORD_RULE)
      .bail()
      .isLength({ min: 8, max: 200 })
      .withMessage(PASSWORD_RULE)
      .bail()
      .matches(/[A-Za-z]/)
      .withMessage(PASSWORD_RULE)
      .bail()
      .matches(/\d/)
      .withMessage(PASSWORD_RULE),
    body('confirmPassword').custom((v, { req }) => v === req.body.newPassword).withMessage('passwords do not match'),
  ],
};

const users = {
  update: [
    ...id('user'),
    body().custom((v) => v && typeof v === 'object' && Object.keys(v).length > 0).withMessage('Nothing to update'),
    optionalName(100),
    body('roleId').optional().isMongoId().withMessage('roleId must be a role id'),
    body('isActive').optional().isBoolean({ strict: true }).withMessage('isActive must be true or false'),
    ...mongoIdList('teamIds', 'team'),
  ],
};

const teamFields = (required) => [
  required ? text('name', 60, 'name is required (max 60 chars)') : optionalName(60),
  optionalDescription(300),
  body('categories').optional().isArray({ max: CATEGORIES.length }).withMessage('categories must be a list'),
  body('categories.*').isIn(CATEGORIES).withMessage(oneOf('categories', CATEGORIES)),
  ...mongoIdList('leadIds', 'user'),
  ...mongoIdList('memberIds', 'user'),
  body('notifyEmail').optional({ values: 'falsy' }).isString().bail().trim().isEmail().withMessage('notifyEmail must be an email address'),
  flag('isActive'),
];
const teams = {
  create: teamFields(true),
  update: [...id('team'), body().custom((v) => v && typeof v === 'object' && Object.keys(v).length > 0).withMessage('Nothing to update'), ...teamFields(false)],
};

const roles = {
  create: [text('name', 60, 'name is required (max 60 chars)'), optionalDescription(200), permissionList, permissionItems],
  update: [...id('role'), optionalName(60), optionalDescription(200), body('permissions').optional().isArray({ max: PERMISSION_KEYS.length }).withMessage('permissions must be a list'), permissionItems],
  byId: id('role'),
};

const settings = {
  update: [
    body().custom((v) => v && typeof v === 'object' && !Array.isArray(v)).withMessage('Nothing to update'),
    ...['autoThreshold', 'reviewThreshold'].map((f) => body(f).optional().isFloat({ min: 0, max: 1 }).withMessage(`${f} must be between 0 and 1`).toFloat()),
    body('spikeThreshold').optional().isInt({ min: 2, max: 1000 }).withMessage('spikeThreshold must be a whole number from 2 to 1000').toInt(),
    body('autoReply').optional().isObject().withMessage('autoReply must map categories to true or false'),
    body('slaHours').optional().isObject().withMessage('slaHours must map priorities to hours'),
  ],
};

const kb = {
  list: [queryString('category').isIn(CATEGORIES).withMessage(oneOf('category', CATEGORIES))],
  create: [
    bodyEnum('category', CATEGORIES).withMessage(oneOf('category', CATEGORIES)),
    text('question', 300, 'question is required (max 300 chars)'),
    text('answer', 5000, 'answer is required (max 5000 chars)'),
    body('keywords').optional().isArray({ max: 30 }).withMessage('keywords must be a list of at most 30 phrases'),
    body('keywords.*').isString().bail().trim().isLength({ min: 1, max: 60 }).withMessage('keywords must be 1-60 characters'),
    flag('isActive'),
  ],
  update: [
    ...id('entry'),
    body('category').optional().isIn(CATEGORIES).withMessage(oneOf('category', CATEGORIES)),
    body('question').optional().isString().bail().trim().isLength({ min: 1, max: 300 }).withMessage('question must be 1-300 characters'),
    body('answer').optional().isString().bail().trim().isLength({ min: 1, max: 5000 }).withMessage('answer must be 1-5000 characters'),
    body('keywords').optional().isArray({ max: 30 }).withMessage('keywords must be a list of at most 30 phrases'),
    body('keywords.*').isString().bail().trim().isLength({ min: 1, max: 60 }).withMessage('keywords must be 1-60 characters'),
    flag('isActive'),
  ],
  byId: id('entry'),
};

module.exports = { auth, invites, me, users, teams, roles, settings, kb, feedback, tickets, alerts, analytics, reports };
