import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3001);
const app = createApp();

app.listen(port, () => {
  console.log(`API Caisse Femmes Espoir disponible sur http://localhost:${port}`);
});
