import express from 'express';
import {
  listarRoles,
  obtenerRol,
  crearRol,
  actualizarRol,
  eliminarRol,
  asignarPermisos
} from '../controllers/roles.controller.js';
import { autenticar } from '../middlewares/auth.middleware.js';
import {
  verificarRol,
  verificarAdministradorOPermiso
} from '../middlewares/autorizacion.middleware.js';

const router = express.Router();

// Todas las rutas requieren autenticación
router.use(autenticar);

// Listar todos los roles
router.get('/', verificarAdministradorOPermiso('ver_roles', 'gestionar_roles'), listarRoles);

// Obtener rol por ID
router.get('/:id', verificarAdministradorOPermiso('ver_roles', 'gestionar_roles'), obtenerRol);

// Crear rol (administrador o permiso gestionar_roles)
router.post('/', verificarAdministradorOPermiso('gestionar_roles'), crearRol);

// Actualizar rol
router.put('/:id', verificarAdministradorOPermiso('gestionar_roles'), actualizarRol);

// Asignar permisos a rol
router.post('/:id/permisos', verificarAdministradorOPermiso('gestionar_roles'), asignarPermisos);

// Eliminar rol (solo administrador)
router.delete('/:id', verificarRol('Administrador'), eliminarRol);

export default router;

