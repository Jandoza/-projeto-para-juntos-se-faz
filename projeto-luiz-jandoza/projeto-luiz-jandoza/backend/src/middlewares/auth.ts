import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { unauthorized } from '../utils/errors';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

export function requireAuth(jwtSecret: string): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw unauthorized('Token de acesso ausente');

    try {
      const payload = jwt.verify(header.slice(7), jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
      req.user = { id: String(payload.sub), email: payload.email, name: payload.name };
      next();
    } catch {
      throw unauthorized('Token inválido ou expirado');
    }
  };
}
