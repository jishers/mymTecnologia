import { Router } from 'express';
import { autenticar } from '../middlewares/auth.middleware.js';
import { listarOperaciones } from '../controllers/operacionDatos.controller.js';

const router = Router();

/* autenticar solo en esta ruta: si usamos router.use(autenticar), TODA petición /api/* que pase
   por este router (p. ej. /api/auth/login) exigiría token y el login devolvía 401. */
router.get('/operaciones-datos', autenticar, listarOperaciones);

export default router;
