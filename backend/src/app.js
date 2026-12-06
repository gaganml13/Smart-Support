const express = require('express');
const cors = require('cors');
const { corsOrigins, trustProxy } = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

// Express 5 forwards rejected promises from async handlers to errorHandler
const app = express();

app.disable('x-powered-by');
if (trustProxy) app.set('trust proxy', trustProxy);
app.use(cors({ origin: corsOrigins, credentials: true })); // credentials: refresh cookie
app.use(express.json({ limit: '1mb' }));

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
