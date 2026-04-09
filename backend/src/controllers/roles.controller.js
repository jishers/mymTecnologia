import Rol from '../models/roles.model.js';
import Permiso from '../models/permisos.model.js';
import RolPermiso from '../models/rol_permiso.model.js';
import { normalizarModulosMenuRol } from '../utils/modulosNav.js';

// LISTAR TODOS LOS ROLES
export const listarRoles = async (req, res) => {
  try {
    const roles = await Rol.findAll({
      include: [{
        model: Permiso,
        as: 'Permisos',
        through: { attributes: [] },
        attributes: ['id_permiso', 'nombre_permiso', 'descripcion']
      }]
    });

    res.json(roles);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener roles',
      error: error.message
    });
  }
};

// OBTENER ROL POR ID
export const obtenerRol = async (req, res) => {
  try {
    const { id } = req.params;

    const rol = await Rol.findByPk(id, {
      include: [{
        model: Permiso,
        as: 'Permisos',
        through: { attributes: [] },
        attributes: ['id_permiso', 'nombre_permiso', 'descripcion']
      }]
    });

    if (!rol) {
      return res.status(404).json({
        mensaje: 'Rol no encontrado'
      });
    }

    res.json(rol);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener rol',
      error: error.message
    });
  }
};

// CREAR ROL
export const crearRol = async (req, res) => {
  try {
    const { nombre_rol, modulos_menu, copiar_permisos_desde_id_rol } = req.body;

    if (!nombre_rol || String(nombre_rol).trim() === '') {
      return res.status(400).json({
        mensaje: 'El nombre del rol es obligatorio'
      });
    }

    const nombreTrim = String(nombre_rol).trim();

    if (nombreTrim === 'Administrador') {
      const yaAdmin = await Rol.findOne({ where: { nombre_rol: 'Administrador' } });
      if (yaAdmin) {
        return res.status(409).json({
          mensaje: 'Ya existe un rol Administrador'
        });
      }
    }

    const rolExistente = await Rol.findOne({
      where: { nombre_rol: nombreTrim }
    });

    if (rolExistente) {
      return res.status(409).json({
        mensaje: 'El rol ya existe'
      });
    }

    const modulosValor = normalizarModulosMenuRol(nombreTrim, modulos_menu);

    const nuevoRol = await Rol.create({
      nombre_rol: nombreTrim,
      modulos_menu: modulosValor
    });

    if (copiar_permisos_desde_id_rol != null && copiar_permisos_desde_id_rol !== '') {
      const idOrigen = Number(copiar_permisos_desde_id_rol);
      if (!Number.isNaN(idOrigen)) {
        const origen = await Rol.findByPk(idOrigen, {
          include: [{
            model: Permiso,
            as: 'Permisos',
            through: { attributes: [] },
            attributes: ['id_permiso']
          }]
        });
        if (origen?.Permisos?.length) {
          await nuevoRol.setPermisos(origen.Permisos.map((p) => p.id_permiso));
        }
      }
    }

    const rolCompleto = await Rol.findByPk(nuevoRol.id_rol, {
      include: [{
        model: Permiso,
        as: 'Permisos',
        through: { attributes: [] },
        attributes: ['id_permiso', 'nombre_permiso', 'descripcion']
      }]
    });

    res.status(201).json({
      mensaje: 'Rol creado correctamente',
      rol: rolCompleto
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al crear rol',
      error: error.message
    });
  }
};

// ACTUALIZAR ROL
export const actualizarRol = async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre_rol, modulos_menu } = req.body;

    const rol = await Rol.findByPk(id);

    if (!rol) {
      return res.status(404).json({
        mensaje: 'Rol no encontrado'
      });
    }

    const nombreAnterior = rol.nombre_rol;
    let nombreEfectivo = nombreAnterior;

    if (nombre_rol != null && String(nombre_rol).trim() !== '') {
      const nombreTrim = String(nombre_rol).trim();
      if (nombreTrim === 'Administrador' && nombreAnterior !== 'Administrador') {
        const yaAdmin = await Rol.findOne({ where: { nombre_rol: 'Administrador' } });
        if (yaAdmin) {
          return res.status(409).json({
            mensaje: 'Ya existe un rol Administrador'
          });
        }
      }
      const rolExistente = await Rol.findOne({
        where: { nombre_rol: nombreTrim }
      });

      if (rolExistente && rolExistente.id_rol !== parseInt(id, 10)) {
        return res.status(409).json({
          mensaje: 'El nombre del rol ya está en uso'
        });
      }

      rol.nombre_rol = nombreTrim;
      nombreEfectivo = nombreTrim;
    }

    if (modulos_menu !== undefined) {
      if (nombreEfectivo === 'Administrador') {
        rol.modulos_menu = null;
      } else {
        rol.modulos_menu = normalizarModulosMenuRol(nombreEfectivo, modulos_menu);
      }
    }

    await rol.save();

    const rolActualizado = await Rol.findByPk(id, {
      include: [{
        model: Permiso,
        as: 'Permisos',
        through: { attributes: [] },
        attributes: ['id_permiso', 'nombre_permiso', 'descripcion']
      }]
    });

    res.json({
      mensaje: 'Rol actualizado correctamente',
      rol: rolActualizado
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al actualizar rol',
      error: error.message
    });
  }
};

// ELIMINAR ROL
export const eliminarRol = async (req, res) => {
  try {
    const { id } = req.params;

    const rol = await Rol.findByPk(id);

    if (!rol) {
      return res.status(404).json({
        mensaje: 'Rol no encontrado'
      });
    }

    await rol.destroy();

    res.json({
      mensaje: 'Rol eliminado correctamente'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al eliminar rol',
      error: error.message
    });
  }
};

// ASIGNAR PERMISOS A ROL
export const asignarPermisos = async (req, res) => {
  try {
    const { id } = req.params;
    const { permisos } = req.body; // Array de id_permiso

    if (!Array.isArray(permisos)) {
      return res.status(400).json({
        mensaje: 'Los permisos deben ser un array'
      });
    }

    const rol = await Rol.findByPk(id);

    if (!rol) {
      return res.status(404).json({
        mensaje: 'Rol no encontrado'
      });
    }

    // Verificar que todos los permisos existan
    const permisosExistentes = await Permiso.findAll({
      where: { id_permiso: permisos }
    });

    if (permisosExistentes.length !== permisos.length) {
      return res.status(404).json({
        mensaje: 'Uno o más permisos no existen'
      });
    }

    // Eliminar permisos actuales y asignar nuevos
    await RolPermiso.destroy({
      where: { id_rol: id }
    });

    const relaciones = permisos.map(id_permiso => ({
      id_rol: id,
      id_permiso
    }));

    await RolPermiso.bulkCreate(relaciones);

    const rolActualizado = await Rol.findByPk(id, {
      include: [{
        model: Permiso,
        as: 'Permisos',
        through: { attributes: [] },
        attributes: ['id_permiso', 'nombre_permiso', 'descripcion']
      }]
    });

    res.json({
      mensaje: 'Permisos asignados correctamente',
      rol: rolActualizado
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al asignar permisos',
      error: error.message
    });
  }
};

