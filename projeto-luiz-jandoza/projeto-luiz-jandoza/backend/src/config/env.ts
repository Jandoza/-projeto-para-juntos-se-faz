import 'dotenv/config';
import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(3333),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

    DATABASE_PATH: z.string().min(1).default('./data/projeto.db'),

    JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter pelo menos 32 caracteres'),
    JWT_EXPIRES_IN: z.string().default('8h'),

    CORS_ORIGIN: z.string().default('http://localhost:5173'),

    PUBLIC_API_URL: z.string().url().default('http://localhost:3333'),

    STATIC_DIR: z.string().optional(),

    DEMO_ACCOUNT: z.enum(['true', 'false']).default('true'),

    PAYMENT_GATEWAY: z.enum(['pagsmile', 'mock']).default('mock'),

    PAGSMILE_BASE_URL: z.string().url().default('https://gateway-test.pagsmile.com'),
    PAGSMILE_APP_ID: z.string().optional(),
    PAGSMILE_SECURITY_KEY: z.string().optional(),
    PAGSMILE_WEBHOOK_SECRET: z.string().optional(),
    PAGSMILE_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  })
  .superRefine((env, ctx) => {
    if (env.PAYMENT_GATEWAY === 'pagsmile') {
      for (const key of ['PAGSMILE_APP_ID', 'PAGSMILE_SECURITY_KEY'] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: `${key} é obrigatório quando PAYMENT_GATEWAY=pagsmile`,
          });
        }
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const renderUrl = process.env.RENDER_EXTERNAL_URL;
  const parsed = envSchema.safeParse({
    ...process.env,
    PUBLIC_API_URL: process.env.PUBLIC_API_URL || renderUrl,
    CORS_ORIGIN: process.env.CORS_ORIGIN || renderUrl,
  });
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    console.error(`Variáveis de ambiente inválidas:\n${issues}`);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
