import type { z } from 'zod';
import { badRequest } from '../utils/errors';

export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const fields = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw badRequest('Dados inválidos', fields);
  }
  return result.data;
}
