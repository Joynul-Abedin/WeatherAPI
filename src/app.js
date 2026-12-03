// Builds the Express app (no network or DB side effects, so it is easy to test)
const express = require('express');
const config = require('./config');
const routes = require('./routes');
const docsRoutes = require('./routes/docs.routes');
const rateLimiter = require('./middleware/rateLimiter');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

function createApp() {
  const app = express();

  app.set('trust proxy', config.trustProxy); // set TRUST_PROXY when behind a load balancer
  app.use(express.json());
  // Docs are mounted before the rate limiter: the UI loads several assets per visit
  app.use('/api/docs', docsRoutes);
  app.use('/api', rateLimiter, routes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
