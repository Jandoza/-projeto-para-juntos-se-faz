import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import helmet from 'helmet';
import pino from 'pino';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import type { Env } from './config/env';
import { createDatabase, type DB } from './db/database';
import { seedDemoUser } from './db/demo-user';
import { createGateway } from './gateways';
import type { PaymentGateway } from './gateways/types';
import { requireAuth } from './middlewares/auth';
import { errorHandler, notFoundHandler } from './middlewares/error-handler';
import { authRoutes } from './modules/auth/auth.routes';
import { AuthService } from './modules/auth/auth.service';
import { EventsRepository } from './modules/events/events.repository';
import { eventsRoutes } from './modules/events/events.routes';
import { PaymentsRepository } from './modules/payments/payments.repository';
import { paymentsRoutes } from './modules/payments/payments.routes';
import { PaymentsService } from './modules/payments/payments.service';
import { webhooksRoutes } from './modules/webhooks/webhooks.routes';

interface AppDeps {
  env: Env;
  db?: DB;
  gateway?: PaymentGateway;
}

function loadOpenApi() {
  const candidates = [
    path.join(__dirname, 'docs', 'openapi.yaml'),
    path.join(__dirname, '..', 'src', 'docs', 'openapi.yaml'),
  ];
  const file = candidates.find((p) => fs.existsSync(p));
  return file ? YAML.parse(fs.readFileSync(file, 'utf8')) : null;
}

export function createApp({ env, db = createDatabase(env.DATABASE_PATH), gateway = createGateway(env) }: AppDeps) {
  const logger = pino({ level: env.LOG_LEVEL, redact: ['req.headers.authorization', 'req.headers.cookie'] });
  const isTest = env.NODE_ENV === 'test';

  if (env.DEMO_ACCOUNT === 'true') seedDemoUser(db);

  const eventsRepo = new EventsRepository(db);
  const paymentsRepo = new PaymentsRepository(db);
  const authService = new AuthService(db, env.JWT_SECRET, env.JWT_EXPIRES_IN);
  const paymentsService = new PaymentsService(
    paymentsRepo,
    eventsRepo,
    gateway,
    `${env.PUBLIC_API_URL.replace(/\/$/, '')}/api/webhooks/pagsmile`,
    logger,
  );

  const userExists = db.prepare('SELECT 1 FROM users WHERE id = ?');
  const auth = requireAuth(env.JWT_SECRET, (id) => userExists.get(id) !== undefined);
  const limiter = (limit: number) =>
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: isTest ? 10_000 : limit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Muitas requisições, tente novamente em instantes' } },
    });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    pinoHttp({
      logger,
      autoLogging: !isTest,
      serializers: {
        req: (req) => ({ method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:', 'https:'],
          'connect-src': ["'self'"],
        },
      },
    }),
  );
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      methods: ['GET', 'POST'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use('/api/webhooks', webhooksRoutes(paymentsService));

  app.use(express.json({ limit: '20kb' }));
  app.use('/api', limiter(300));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', gateway: gateway.name, simulated: paymentsService.isSimulated });
  });

  const openapi = loadOpenApi();
  if (openapi) {
    app.use('/api/docs', helmet({ contentSecurityPolicy: false }), swaggerUi.serve, swaggerUi.setup(openapi));
    app.get('/api/openapi.json', (_req, res) => res.json(openapi));
  }

  app.use('/api/auth', authRoutes(authService, auth, limiter(20)));
  app.use('/api/events', eventsRoutes(eventsRepo));
  app.use('/api/payments', paymentsRoutes(paymentsService, auth, limiter(30)));

  const staticDir = env.STATIC_DIR ? path.resolve(env.STATIC_DIR) : null;
  if (staticDir && fs.existsSync(path.join(staticDir, 'index.html'))) {
    app.use(express.static(staticDir, { index: false, maxAge: '1y', immutable: true }));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, db, logger };
}
