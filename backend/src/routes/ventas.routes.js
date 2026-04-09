import { Router } from 'express';
import {
  registrarVenta,
  listarVentas,
  obtenerVenta,
  actualizarEstadoVentaController
} from '../controllers/ventas.controller.js';
import { autenticar } from '../middlewares/auth.middleware.js';

const router = Router();

router.post('/ventas', autenticar, registrarVenta);
router.get('/ventas', listarVentas);
router.get('/ventas/:id', obtenerVenta);
router.patch('/ventas/:id/estado', actualizarEstadoVentaController);

export default router;
