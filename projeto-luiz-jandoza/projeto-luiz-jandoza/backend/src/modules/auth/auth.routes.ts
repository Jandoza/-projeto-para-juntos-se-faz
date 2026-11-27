import { Router, type RequestHandler } from 'express';
import { parse } from '../../middlewares/validate';
import { loginSchema, registerSchema } from './auth.schemas';
import type { AuthService } from './auth.service';

export function authRoutes(service: AuthService, requireAuth: RequestHandler, authLimiter: RequestHandler) {
  const router = Router();

  router.post('/register', authLimiter, async (req, res) => {
    const result = await service.register(parse(registerSchema, req.body));
    res.status(201).json(result);
  });

  router.post('/login', authLimiter, async (req, res) => {
    res.json(await service.login(parse(loginSchema, req.body)));
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: service.me(req.user!.id) });
  });

  return router;
}
