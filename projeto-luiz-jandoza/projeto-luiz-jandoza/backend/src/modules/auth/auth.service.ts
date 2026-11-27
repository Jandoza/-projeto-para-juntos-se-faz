import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import crypto from 'node:crypto';
import type { DB } from '../../db/database';
import { conflict, unauthorized } from '../../utils/errors';
import type { LoginInput, RegisterInput } from './auth.schemas';

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

const toPublic = (u: UserRow): PublicUser => ({ id: u.id, name: u.name, email: u.email, createdAt: u.created_at });

const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

export class AuthService {
  constructor(
    private readonly db: DB,
    private readonly jwtSecret: string,
    private readonly jwtExpiresIn: string,
  ) {}

  private sign(user: UserRow): string {
    return jwt.sign({ email: user.email, name: user.name }, this.jwtSecret, {
      subject: user.id,
      algorithm: 'HS256',
      expiresIn: this.jwtExpiresIn as SignOptions['expiresIn'],
    });
  }

  async register(input: RegisterInput) {
    const exists = this.db.prepare('SELECT 1 FROM users WHERE email = ?').get(input.email);
    if (exists) throw conflict('Já existe uma conta com este e-mail');

    const user: UserRow = {
      id: crypto.randomUUID(),
      name: input.name,
      email: input.email,
      password_hash: await bcrypt.hash(input.password, 10),
      created_at: new Date().toISOString(),
    };
    this.db
      .prepare('INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(user.id, user.name, user.email, user.password_hash, user.created_at);

    return { token: this.sign(user), user: toPublic(user) };
  }

  async login(input: LoginInput) {
    const user = this.db.prepare('SELECT * FROM users WHERE email = ?').get(input.email) as UserRow | undefined;
    const valid = await bcrypt.compare(input.password, user?.password_hash ?? DUMMY_HASH);

    if (!user || !valid) throw unauthorized('E-mail ou senha incorretos');
    return { token: this.sign(user), user: toPublic(user) };
  }

  me(userId: string): PublicUser {
    const user = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
    if (!user) throw unauthorized('Usuário não encontrado');
    return toPublic(user);
  }
}
