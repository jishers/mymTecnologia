import Usuario from '../models/usuarios.model.js';
import Rol from '../models/roles.model.js';
import Permiso from '../models/permisos.model.js';

// Middleware para verificar si el usuario tiene un rol específico
export const verificarRol = (...rolesPermitidos) => {
  return async (req, res, next) => {
    try {
      if (!req.usuario) {
        return res.status(401).json({
          mensaje: 'Usuario no autenticado'
        });
      }

      // Obtener el rol completo con permisos
      const usuario = await Usuario.findByPk(req.usuario.id_usuario, {
        include: [{
          model: Rol,
          as: 'rol',
          attributes: ['id_rol', 'nombre_rol']
        }]
      });

      if (!usuario || !usuario.rol) {
        return res.status(403).json({
          mensaje: 'Rol no encontrado'
        });
      }

      // Verificar si el rol del usuario está en la lista de roles permitidos
      const tieneRol = rolesPermitidos.includes(usuario.rol.nombre_rol);

      if (!tieneRol) {
        return res.status(403).json({
          mensaje: 'No tiene permisos suficientes. Roles requeridos: ' + rolesPermitidos.join(', ')
        });
      }

      next();
    } catch (error) {
      res.status(500).json({
        mensaje: 'Error en la verificación de rol',
        error: error.message
      });
    }
  };
};

// Middleware para verificar si el usuario tiene un permiso específico
export const verificarPermiso = (...permisosRequeridos) => {
  return async (req, res, next) => {
    try {
      if (!req.usuario) {
        return res.status(401).json({
          mensaje: 'Usuario no autenticado'
        });
      }

      // Obtener el usuario con su rol y permisos
      const usuario = await Usuario.findByPk(req.usuario.id_usuario, {
        include: [{
          model: Rol,
          as: 'rol',
          attributes: ['id_rol', 'nombre_rol'],
          include: [{
            model: Permiso,
            as: 'Permisos',
            through: { attributes: [] },
            attributes: ['id_permiso', 'nombre_permiso']
          }]
        }]
      });

      if (!usuario || !usuario.rol) {
        return res.status(403).json({
          mensaje: 'Rol no encontrado'
        });
      }

      // Obtener nombres de permisos del usuario
      const permisosUsuario = usuario.rol.Permisos ? usuario.rol.Permisos.map(p => p.nombre_permiso) : [];

      // Verificar si el usuario tiene al menos uno de los permisos requeridos
      const tienePermiso = permisosRequeridos.some(permiso => 
        permisosUsuario.includes(permiso)
      );

      if (!tienePermiso) {
        return res.status(403).json({
          mensaje: 'No tiene permisos suficientes. Permisos requeridos: ' + permisosRequeridos.join(', ')
        });
      }

      next();
    } catch (error) {
      res.status(500).json({
        mensaje: 'Error en la verificación de permisos',
        error: error.message
      });
    }
  };
};

export const verificarAdministradorOPermiso = (...permisosRequeridos) => {
  return async (req, res, next) => {
    try {
      if (!req.usuario) {
        return res.status(401).json({
          mensaje: 'Usuario no autenticado'
        });
      }

      const usuario = await Usuario.findByPk(req.usuario.id_usuario, {
        include: [{
          model: Rol,
          as: 'rol',
          attributes: ['id_rol', 'nombre_rol'],
          include: [{
            model: Permiso,
            as: 'Permisos',
            through: { attributes: [] },
            attributes: ['nombre_permiso']
          }]
        }]
      });

      if (!usuario?.rol) {
        return res.status(403).json({
          mensaje: 'Rol no encontrado'
        });
      }

      if (usuario.rol.nombre_rol === 'Administrador') {
        return next();
      }

      const permisosUsuario = usuario.rol.Permisos
        ? usuario.rol.Permisos.map((p) => p.nombre_permiso)
        : [];
      const tienePermiso = permisosRequeridos.some((p) => permisosUsuario.includes(p));

      if (!tienePermiso) {
        return res.status(403).json({
          mensaje:
            'No tiene permisos suficientes. Permisos requeridos: ' +
            permisosRequeridos.join(', ')
        });
      }

      next();
    } catch (error) {
      res.status(500).json({
        mensaje: 'Error en la verificación de permisos',
        error: error.message
      });
    }
  };
};

// Middleware para verificar si el usuario es el propietario del recurso o tiene permisos de administrador
export const verificarPropietarioOAdmin = async (req, res, next) => {
  try {
    if (!req.usuario) {
      return res.status(401).json({
        mensaje: 'Usuario no autenticado'
      });
    }

    const { id } = req.params;
    const idUsuario = parseInt(id);

    // Si el usuario es el propietario del recurso, permitir acceso
    if (req.usuario.id_usuario === idUsuario) {
      return next();
    }

    // Si no es el propietario, verificar si es administrador
    const usuario = await Usuario.findByPk(req.usuario.id_usuario, {
      include: [{
        model: Rol,
        as: 'rol',
        attributes: ['id_rol', 'nombre_rol']
      }]
    });

    if (usuario && usuario.rol && usuario.rol.nombre_rol === 'Administrador') {
      return next();
    }

    return res.status(403).json({
      mensaje: 'No tiene permisos para acceder a este recurso'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error en la verificación de propiedad',
      error: error.message
    });
  }
};

