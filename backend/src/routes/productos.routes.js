import { Router } from 'express';
import {
  listarProductos,
  listarProductosPaginados,
  registrarProducto,
  actualizarProductoController,
  eliminarProductoController,
  listarProductosStockBajo,
  listarProductosMasVendidos,
  kpisVentasProductosDashboard,
  listarProductosDisponibles,
  obtenerProductoPorIdController,
  estadisticasInventarioActivos,
  importarProductosPlantilla
} from '../controllers/productos.controller.js';
import { autenticar } from '../middlewares/auth.middleware.js';

import { validarProducto } from '../middlewares/validarProductos.middleware.js';
import { validarCategoriaExistente } from '../middlewares/validarCategoriaExistente.middleware.js';
import { validarMarcaExistente } from '../middlewares/validarMarcaExistente.middleware.js';
import {
  uploadImagenProducto,
  uploadImagenesImportProductos
} from '../middlewares/uploadImagenProducto.middleware.js';

const router = Router();

/* GET */
router.get('/productos', listarProductos);
router.get('/productos/paginados', listarProductosPaginados);
router.get('/productos/stats-inventario', estadisticasInventarioActivos);
router.get('/productos/stock-bajo', listarProductosStockBajo);
router.get('/productos/mas-vendidos', listarProductosMasVendidos);
router.get('/productos/kpis-ventas', kpisVentasProductosDashboard);
router.get('/productos/disponibles', listarProductosDisponibles);
router.post(
  '/productos/importar-plantilla',
  autenticar,
  (req, res, next) => {
    const ct = String(req.headers['content-type'] || '');
    if (ct.includes('multipart/form-data')) {
      return uploadImagenesImportProductos(req, res, next);
    }
    return next();
  },
  importarProductosPlantilla
);
router.get('/productos/:id', obtenerProductoPorIdController); /* después de rutas fijas */

/* POST */
router.post(
  '/productos',
  uploadImagenProducto.single('imagen'),
  validarProducto,
  validarCategoriaExistente,
  validarMarcaExistente,
  registrarProducto
);

/* PUT */
router.put(
  '/productos/:id',
  uploadImagenProducto.single('imagen'),
  validarProducto,
  validarCategoriaExistente,
  validarMarcaExistente,
  actualizarProductoController
);

/* DELETE */
router.delete('/productos/:id', eliminarProductoController);

export default router;
