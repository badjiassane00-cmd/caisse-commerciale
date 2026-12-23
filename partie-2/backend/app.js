import cors from 'cors';
import express from 'express';
import { createStore } from './store/memoryStore.js';
import { requireUser, requireTreasurerForPost } from './middlewares/requireUser.js';
import { createApiRouter } from './routes/api.js';

export function createApp() {
  const store = createStore();
  const app = express();

  app.use(cors({ origin: 'http://localhost:5173' }));
  app.use(requireUser(store));
  app.use(requireTreasurerForPost);
  app.use(express.json());
  app.use('/api', createApiRouter(store));

  app.use((req, res) => {
    res.status(404).json({ erreur: 'Route introuvable.' });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);

    if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
      return res.status(400).json({ erreur: 'Le JSON envoyé est mal formé.' });
    }

    if (error.type === 'entity.too.large') {
      return res.status(413).json({ erreur: 'La requête est trop volumineuse.' });
    }

    return res.status(500).json({ erreur: 'Une erreur interne est survenue.' });
  });

  return app;
}
