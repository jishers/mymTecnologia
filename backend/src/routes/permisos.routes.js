import express from 'express';
import {
  listarPermisos,
  obtenerPermiso,
  crearPermiso,
  actualizarPermiso,
  eliminarPermiso
} from '../controllers/permisos.controller.js';
import { autenticar } from '../middlewares/auth.middleware.js';
import { verificarRol, verificarPermiso } from '../middlewares/autorizacion.middleware.js';

const router = express.Router();

// Todas las rutas requieren autenticación
router.use(autenticar);

// Listar todos los permisos
router.get('/', verificarPermiso('ver_permisos', 'gestionar_permisos'), listarPermisos);

// Obtener permiso por ID
router.get('/:id', verificarPermiso('ver_permisos', 'gestionar_permisos'), obtenerPermiso);

// Crear permiso (solo administrador o con permiso específico)
router.post('/', verificarPermiso('gestionar_permisos'), crearPermiso);

// Actualizar permiso (solo administrador o con permiso específico)
router.put('/:id', verificarPermiso('gestionar_permisos'), actualizarPermiso);

// Eliminar permiso (solo administrador)
router.delete('/:id', verificarRol('Administrador'), eliminarPermiso);

export default router;

