import {
  obtenerProveedores,
  obtenerProveedorPorId,
  crearProveedor,
  actualizarProveedor,
  eliminarProveedor
} from '../models/proveedores.model.js';

/* LISTAR PROVEEDORES */
export const listarProveedores = async (req, res) => {
  try {
    const todos =
      req.query.todos === '1' ||
      req.query.todos === 'true' ||
      req.query.incluir_inactivos === '1';
    const estadoParam = String(req.query.estado || '')
      .trim()
      .toLowerCase();

    let filtro = 'activo';
    if (todos) {
      filtro = 'todos';
    } else if (estadoParam === 'inactivo') {
      filtro = 'inactivo';
    } else if (estadoParam === 'activo') {
      filtro = 'activo';
    }

    const buscar = req.query.buscar;
    const tipo_documento = req.query.tipo_documento;

    const proveedores = await obtenerProveedores(filtro, {
      buscar,
      tipo_documento
    });
    res.json(proveedores);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener proveedores',
      error: error.message
    });
  }
};

/* OBTENER PROVEEDOR POR ID */
export const obtenerProveedor = async (req, res) => {
  try {
    const { id } = req.params;
    const proveedor = await obtenerProveedorPorId(id);

    if (!proveedor) {
      return res.status(404).json({
        mensaje: 'Proveedor no encontrado'
      });
    }

    res.json(proveedor);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener proveedor',
      error: error.message
    });
  }
};

/* CREAR PROVEEDOR */
export const registrarProveedor = async (req, res) => {
  try {
    const resultado = await crearProveedor(req.body);

    res.status(201).json({
      mensaje: 'Proveedor creado correctamente',
      id_proveedor: resultado.insertId
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al crear proveedor',
      error: error.message
    });
  }
};

/* ACTUALIZAR PROVEEDOR */
export const actualizarProveedorController = async (req, res) => {
  try {
    const { id } = req.params;
    const resultado = await actualizarProveedor(id, req.body);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        mensaje: 'Proveedor no encontrado'
      });
    }

    res.json({
      mensaje: 'Proveedor actualizado correctamente'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al actualizar proveedor',
      error: error.message
    });
  }
};

/* ELIMINAR PROVEEDOR (LÓGICO) */
export const eliminarProveedorController = async (req, res) => {
  try {
    const { id } = req.params;
    const resultado = await eliminarProveedor(id);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        mensaje: 'Proveedor no encontrado'
      });
    }

    res.json({
      mensaje: 'Proveedor eliminado correctamente (lógico)'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al eliminar proveedor',
      error: error.message
    });
  }
};
