import express, { Router } from 'express';
import type { PaymentsService } from '../payments/payments.service';

export function webhooksRoutes(service: PaymentsService) {
  const router = Router();

  router.post('/pagsmile', express.text({ type: '*/*', limit: '100kb' }), (req, res) => {
    const rawBody = typeof req.body === 'string' ? req.body : '';
    service.handleWebhook(rawBody, req.headers);
    res.status(200).type('text/plain').send('success');
  });

  return router;
}
