import { Router } from 'express';
import { autenticar } from '../middlewares/auth.middleware.js';
import {
  getContextoGarantiaVenta,
  postCasoGarantia,
  getCasosGarantia
} from '../controllers/garantias.controller.js';

const router = Router();

router.get('/garantias/casos', autenticar, getCasosGarantia);
router.get('/garantias/contexto/:id', autenticar, getContextoGarantiaVenta);
router.post('/garantias/casos', autenticar, postCasoGarantia);

export default router;
