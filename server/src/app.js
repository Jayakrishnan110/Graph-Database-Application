import express from 'express';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';

import routes from './routes/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { config, isProduction } from './config/env.js';
import { ApiError } from './utils/ApiError.js';

const app = express();

app.disable('x-powered-by');
app.use(compression());
app.use(express.json({ limit: '100kb' }));
app.use(morgan(isProduction ? 'combined' : 'dev'));

/** Any localhost port, so a dev server that falls back to :3001 still works. */
const LOCALHOST = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * Only the configured frontends may call the API. Server-to-server callers and
 * tools such as curl send no Origin header at all, so those are allowed through.
 *
 * In development any localhost origin is accepted: Next.js silently moves to the
 * next free port when 3000 is taken, and a CORS rejection in the browser is
 * indistinguishable from an outage, which makes it an expensive thing to debug.
 * Production still honours CLIENT_URL exactly.
 */
app.use(
  cors({
    origin(origin, callback) {
      const normalised = origin?.replace(/\/$/, '');
      const allowed =
        !origin ||
        config.clientOrigins.includes(normalised) ||
        (!isProduction && LOCALHOST.test(normalised));

      if (allowed) return callback(null, true);
      return callback(ApiError.corsRejected(origin));
    },
    methods: ['GET'],
    maxAge: 86400
  })
);

app.get('/', (_req, res) =>
  res.json({
    success: true,
    data: {
      name: 'SupplyGraph API',
      description: 'Supply-chain risk and dependency traversals over CognoDB.',
      docs: '/api/health'
    }
  })
);

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
