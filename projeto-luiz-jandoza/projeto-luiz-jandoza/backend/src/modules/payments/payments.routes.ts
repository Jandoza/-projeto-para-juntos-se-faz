import { Router, type RequestHandler } from 'express';
import { parse } from '../../middlewares/validate';
import { createPaymentSchema, listPaymentsQuery, paymentIdParam, simulateSchema } from './payments.schemas';
import type { PaymentsService } from './payments.service';

export function paymentsRoutes(service: PaymentsService, requireAuth: RequestHandler, createLimiter: RequestHandler) {
  const router = Router();
  router.use(requireAuth);

  router.post('/', createLimiter, async (req, res) => {
    const payment = await service.create(req.user!.id, parse(createPaymentSchema, req.body));
    res.status(201).location(`/api/payments/${payment.id}`).json({ payment });
  });

  router.get('/', (req, res) => {
    res.json(service.list(req.user!.id, parse(listPaymentsQuery, req.query)));
  });

  router.get('/:id', async (req, res) => {
    const { id } = parse(paymentIdParam, req.params);
    const sync = req.query.sync !== 'false';
    res.json(await service.get(req.user!.id, id, { sync }));
  });

  router.post('/:id/simulate', async (req, res) => {
    const { id } = parse(paymentIdParam, req.params);
    const { outcome } = parse(simulateSchema, req.body);
    res.json(await service.simulate(req.user!.id, id, outcome));
  });

  return router;
}
