import { Router } from 'express';
import { autenticar } from '../middlewares/auth.middleware.js';
import {
  registrarReporteGenerado,
  listarHistorialReportes
} from '../controllers/reportes.controller.js';
import { getEvaluacionProveedores } from '../controllers/evaluacionProveedores.controller.js';

const router = Router();

router.use(autenticar);

router.post('/registro', registrarReporteGenerado);
router.get('/historial', listarHistorialReportes);
router.get('/evaluacion-proveedores', getEvaluacionProveedores);

export default router;
