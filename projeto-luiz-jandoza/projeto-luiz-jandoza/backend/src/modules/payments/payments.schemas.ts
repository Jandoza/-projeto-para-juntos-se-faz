import { z } from 'zod';
import { isValidCpf, onlyDigits } from '../../utils/cpf';

export const createPaymentSchema = z.object({
  eventId: z.string().trim().min(1, 'Informe o evento').max(100),
  quantity: z.coerce
    .number({ error: 'Quantidade inválida' })
    .int('Quantidade deve ser um número inteiro')
    .min(1, 'Compre ao menos 1 ingresso')
    .max(10, 'Máximo de 10 ingressos por pedido'),
  customer: z.object({
    name: z
      .string()
      .trim()
      .min(3, 'Nome deve ter ao menos 3 caracteres')
      .max(100)
      .regex(/^[\p{L}\s'.-]+$/u, 'Nome contém caracteres inválidos'),
    email: z.string().trim().toLowerCase().email('E-mail inválido').max(150),
    cpf: z.string().trim().refine(isValidCpf, 'CPF inválido').transform(onlyDigits),
  }),
});

export const paymentIdParam = z.object({ id: z.string().uuid('ID de pagamento inválido') });

export const listPaymentsQuery = z.object({
  status: z.enum(['PENDING', 'PAID', 'FAILED', 'EXPIRED', 'CANCELED', 'REFUNDED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

export const simulateSchema = z.object({
  outcome: z.enum(['PAID', 'FAILED', 'EXPIRED']),
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuery>;
