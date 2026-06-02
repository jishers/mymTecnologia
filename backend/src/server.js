import './config/env.js';
import app from './app.js';
import { ensureDatabaseSchema } from './db/ensureSchema.js';

const PORT = process.env.PORT || 3000;

async function start() {
  await ensureDatabaseSchema();
  app.listen(PORT, () => {
    console.log(`Servidor activo en http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('No se pudo iniciar el servidor:', err.message);
  process.exit(1);
});
