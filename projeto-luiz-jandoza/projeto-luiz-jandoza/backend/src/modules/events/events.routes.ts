import { Router } from 'express';
import { z } from 'zod';
import { parse } from '../../middlewares/validate';
import { notFound } from '../../utils/errors';
import { toEventDTO, type EventsRepository } from './events.repository';

const idParam = z.object({ id: z.string().trim().min(1).max(100) });

export function eventsRoutes(repo: EventsRepository) {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ events: repo.list().map(toEventDTO) });
  });

  router.get('/:id', (req, res) => {
    const { id } = parse(idParam, req.params);
    const event = repo.findByIdOrSlug(id);
    if (!event) throw notFound('Evento não encontrado');
    res.json({ event: toEventDTO(event) });
  });

  return router;
}
