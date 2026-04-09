import express from 'express';
import {
  listarUsuarios,
  obtenerUsuario,
  solicitarAltaUsuarioConVerificacion,
  confirmarAltaUsuarioConVerificacion,
  actualizarUsuario,
  eliminarUsuario,
  cambiarContraseña,
  listarSolicitudesRecuperacionPendientes,
  atenderSolicitudRecuperacion,
  restablecerClaveAdmin,
  conteosEstadoUsuarios
} from '../controllers/usuarios.controller.js';
import { autenticar } from '../middlewares/auth.middleware.js';
import {
  verificarRol,
  verificarAdministradorOPermiso,
  verificarPropietarioOAdmin
} from '../middlewares/autorizacion.middleware.js';

const router = express.Router();

// Todas las rutas requieren autenticación
router.use(autenticar);

// Listar todos los usuarios (administrador o permisos ver/gestionar usuarios)
router.get('/', verificarAdministradorOPermiso('ver_usuarios', 'gestionar_usuarios'), listarUsuarios);

router.get(
  '/conteos-estado',
  verificarAdministradorOPermiso('ver_usuarios', 'gestionar_usuarios'),
  conteosEstadoUsuarios
);

router.post(
  '/solicitar-alta-verificacion',
  verificarRol('Administrador'),
  solicitarAltaUsuarioConVerificacion
);
router.post(
  '/confirmar-alta-verificacion',
  verificarRol('Administrador'),
  confirmarAltaUsuarioConVerificacion
);

router.get(
  '/solicitudes-recuperacion-pendientes',
  verificarRol('Administrador'),
  listarSolicitudesRecuperacionPendientes
);
router.post(
  '/solicitudes-recuperacion/:idSolicitud/atender',
  verificarRol('Administrador'),
  atenderSolicitudRecuperacion
);
router.post(
  '/:id/restablecer-clave-admin',
  verificarRol('Administrador'),
  restablecerClaveAdmin
);

// Obtener usuario por ID
router.get(
  '/:id',
  verificarAdministradorOPermiso('ver_usuarios', 'gestionar_usuarios'),
  obtenerUsuario
);

// Actualizar usuario (solo el propietario o administrador)
router.put('/:id', verificarPropietarioOAdmin, actualizarUsuario);

// Cambiar contraseña (solo el propietario o administrador)
router.put('/:id/cambiar-contraseña', verificarPropietarioOAdmin, cambiarContraseña);

// Eliminar usuario (solo administrador)
router.delete('/:id', verificarRol('Administrador'), eliminarUsuario);

export default router;

