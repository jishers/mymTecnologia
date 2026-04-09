import { Router } from 'express';
import {
  crearFacturaParaVenta,
  listarFacturasController,
  obtenerFacturaController,
  descargarFacturaPDF
} from '../controllers/facturas.controller.js';

const router = Router();

router.post('/facturas', crearFacturaParaVenta);
router.get('/facturas', listarFacturasController);
router.get('/facturas/:id', obtenerFacturaController);
router.get('/facturas/:id/pdf', descargarFacturaPDF);

export default router;

