import { Router } from 'express';
import {
  registrarCompra,
  listarCompras,
  obtenerCompra,
  anularCompra,
  marcarCompraRecibidaController
} from '../controllers/compras.controller.js';

const router = Router();

router.get('/compras', listarCompras);
router.get('/compras/:id', obtenerCompra);
router.post('/compras', registrarCompra);
router.post('/compras/:id/anular', anularCompra);
router.post('/compras/:id/recibida', marcarCompraRecibidaController);

export default router;
