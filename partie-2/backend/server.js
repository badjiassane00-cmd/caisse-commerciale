import { createApp } from './app.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET doit être défini dans .env avec au moins 32 caractères.');
}

const port = Number(process.env.PORT ?? 3001);
const app = createApp();

app.listen(port, () => {
  console.log(`API Caisse Femmes Espoir disponible sur http://localhost:${port}`);
});
