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

export function requireAuth(jwtSecret: string, userExists: (id: string) => boolean): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw unauthorized('Token de acesso ausente');

    let payload: jwt.JwtPayload;
    try {
      payload = jwt.verify(header.slice(7), jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    } catch {
      throw unauthorized('Token inválido ou expirado');
    }

    const id = String(payload.sub);
    if (!userExists(id)) throw unauthorized('Sua sessão expirou. Entre novamente.');

    req.user = { id, email: payload.email, name: payload.name };
    next();
  };
}
