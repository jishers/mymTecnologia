import { Router } from 'express';
import {
  listarProveedores,
  obtenerProveedor,
  registrarProveedor,
  actualizarProveedorController,
  eliminarProveedorController
} from '../controllers/proveedores.controller.js';

import { validarProveedor } from '../middlewares/validarProveedores.middleware.js';

const router = Router();

/* GET */
router.get('/proveedores', listarProveedores);
router.get('/proveedores/:id', obtenerProveedor);

/* POST */
router.post('/proveedores', validarProveedor, registrarProveedor);

/* PUT */
router.put('/proveedores/:id', validarProveedor, actualizarProveedorController);

/* DELETE */
router.delete('/proveedores/:id', eliminarProveedorController);

export default router;
