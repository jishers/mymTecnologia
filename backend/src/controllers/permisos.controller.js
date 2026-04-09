import Permiso from '../models/permisos.model.js';
import Rol from '../models/roles.model.js';

// LISTAR TODOS LOS PERMISOS
export const listarPermisos = async (req, res) => {
  try {
    const permisos = await Permiso.findAll({
      include: [{
        model: Rol,
        as: 'Roles',
        through: { attributes: [] },
        attributes: ['id_rol', 'nombre_rol']
      }]
    });

    res.json(permisos);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener permisos',
      error: error.message
    });
  }
};

// OBTENER PERMISO POR ID
export const obtenerPermiso = async (req, res) => {
  try {
    const { id } = req.params;

    const permiso = await Permiso.findByPk(id, {
      include: [{
        model: Rol,
        as: 'Roles',
        through: { attributes: [] },
        attributes: ['id_rol', 'nombre_rol']
      }]
    });

    if (!permiso) {
      return res.status(404).json({
        mensaje: 'Permiso no encontrado'
      });
    }

    res.json(permiso);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener permiso',
      error: error.message
    });
  }
};

// CREAR PERMISO
export const crearPermiso = async (req, res) => {
  try {
    const { nombre_permiso, descripcion } = req.body;

    if (!nombre_permiso) {
      return res.status(400).json({
        mensaje: 'El nombre del permiso es obligatorio'
      });
    }

    // Verificar si el permiso ya existe
    const permisoExistente = await Permiso.findOne({
      where: { nombre_permiso }
    });

    if (permisoExistente) {
      return res.status(409).json({
        mensaje: 'El permiso ya existe'
      });
    }

    const nuevoPermiso = await Permiso.create({
      nombre_permiso,
      descripcion: descripcion || null
    });

    res.status(201).json({
      mensaje: 'Permiso creado correctamente',
      permiso: nuevoPermiso
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al crear permiso',
      error: error.message
    });
  }
};

// ACTUALIZAR PERMISO
export const actualizarPermiso = async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre_permiso, descripcion } = req.body;

    const permiso = await Permiso.findByPk(id);

    if (!permiso) {
      return res.status(404).json({
        mensaje: 'Permiso no encontrado'
      });
    }

    if (nombre_permiso) {
      // Verificar si el nuevo nombre ya existe
      const permisoExistente = await Permiso.findOne({
        where: { nombre_permiso }
      });

      if (permisoExistente && permisoExistente.id_permiso !== parseInt(id)) {
        return res.status(409).json({
          mensaje: 'El nombre del permiso ya está en uso'
        });
      }

      permiso.nombre_permiso = nombre_permiso;
    }

    if (descripcion !== undefined) {
      permiso.descripcion = descripcion;
    }

    await permiso.save();

    res.json({
      mensaje: 'Permiso actualizado correctamente',
      permiso
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al actualizar permiso',
      error: error.message
    });
  }
};

// ELIMINAR PERMISO
export const eliminarPermiso = async (req, res) => {
  try {
    const { id } = req.params;

    const permiso = await Permiso.findByPk(id);

    if (!permiso) {
      return res.status(404).json({
        mensaje: 'Permiso no encontrado'
      });
    }

    await permiso.destroy();

    res.json({
      mensaje: 'Permiso eliminado correctamente'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al eliminar permiso',
      error: error.message
    });
  }
};

