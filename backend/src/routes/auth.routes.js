import express from 'express';
import {
  registrarUsuario,
  iniciarSesion,
  verificarToken,
  verificarContrasenaSesion,
  solicitudRecuperacionClave,
  enviarCodigoRecuperacionContrasena,
  verificarCodigoRecuperacionContrasena,
  restablecerContrasenaConCodigo
} from '../controllers/auth.controller.js';
import { autenticar } from '../middlewares/auth.middleware.js';

const router = express.Router();

// Rutas públicas
router.post('/registro', registrarUsuario);
router.post('/login', iniciarSesion);
router.post('/solicitud-recuperacion', solicitudRecuperacionClave);
router.post('/enviar-codigo-recuperacion', enviarCodigoRecuperacionContrasena);
router.post('/verificar-codigo-recuperacion', verificarCodigoRecuperacionContrasena);
router.post('/restablecer-contrasena-codigo', restablecerContrasenaConCodigo);

// Ruta protegida (requiere autenticación)
router.get('/verificar', autenticar, verificarToken);
router.post('/verificar-contrasena', autenticar, verificarContrasenaSesion);

export default router;

