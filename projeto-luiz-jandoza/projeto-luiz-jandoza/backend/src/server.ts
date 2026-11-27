import { env } from './config/env';
import { createApp } from './app';

const { app, db, logger } = createApp({ env });

const server = app.listen(env.PORT, () => {
  logger.info(`API rodando em http://localhost:${env.PORT} (gateway: ${env.PAYMENT_GATEWAY})`);
});

function shutdown(signal: string) {
  logger.info(`${signal} recebido, encerrando`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
