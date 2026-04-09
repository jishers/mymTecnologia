import jwt from 'jsonwebtoken';
import Usuario from '../models/usuarios.model.js';
import Rol from '../models/roles.model.js';
import Permiso from '../models/permisos.model.js';

// Middleware de autenticación (verificar token JWT)
export const autenticar = async (req, res, next) => {
  try {
    // Obtener token del header
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        mensaje: 'No se proporcionó token de autenticación'
      });
    }

    // Verificar formato "Bearer token"
    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return res.status(401).json({
        mensaje: 'Formato de token inválido. Use: Bearer <token>'
      });
    }

    const token = parts[1];

    // Verificar y decodificar token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'tu_secreto_jwt_aqui');

    // Buscar usuario y verificar que existe
    const usuario = await Usuario.findByPk(decoded.id_usuario, {
      include: [{
        model: Rol,
        as: 'rol',
        attributes: ['id_rol', 'nombre_rol', 'modulos_menu'],
        include: [{
          model: Permiso,
          as: 'Permisos',
          through: { attributes: [] },
          attributes: ['id_permiso', 'nombre_permiso']
        }]
      }]
    });

    if (!usuario) {
      return res.status(401).json({
        mensaje: 'Usuario no encontrado'
      });
    }

    if (String(usuario.estado || 'activo').toLowerCase() !== 'activo') {
      return res.status(403).json({
        mensaje: 'Su cuenta fue inhabilitada. Cierre sesión y contacte al administrador.'
      });
    }

    // Agregar información del usuario al request
    req.usuario = {
      id_usuario: usuario.id_usuario,
      correo_usuario: usuario.correo_usuario,
      nombre_usuario: usuario.nombre_usuario,
      id_rol: usuario.id_rol,
      rol: usuario.rol
    };

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        mensaje: 'Token inválido'
      });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        mensaje: 'Token expirado'
      });
    }
    console.error('[autenticar]', error.message);
    const hint =
      /modulos_permitidos|modulos_menu|Unknown column/i.test(String(error.message))
        ? ' Reinicie el backend para aplicar el esquema (columnas modulos_permitidos / modulos_menu).'
        : '';
    return res.status(500).json({
      mensaje: `Error en la autenticación.${hint}`,
      error: error.message
    });
  }
};

