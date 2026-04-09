import bcrypt from 'bcrypt';
import {
  obtenerClientes,
  obtenerClientePorId,
  crearCliente,
  actualizarCliente,
  eliminarCliente
} from '../models/clientes.model.js';

/* LISTAR CLIENTES */
export const listarClientes = async (req, res) => {
  try {
    const { estado } = req.query;
    const clientes = await obtenerClientes(estado || null);
    res.json(clientes);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener clientes',
      error: error.message
    });
  }
};

/* OBTENER CLIENTE POR ID */
export const obtenerCliente = async (req, res) => {
  try {
    const { id } = req.params;
    const cliente = await obtenerClientePorId(id);

    if (!cliente) {
      return res.status(404).json({
        mensaje: 'Cliente no encontrado'
      });
    }

    res.json(cliente);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener el cliente',
      error: error.message
    });
  }
};

/* CREAR CLIENTE */
export const registrarCliente = async (req, res) => {
  try {
    const datos = { ...req.body };

    if (!datos.contraseña || String(datos.contraseña).trim() === '') {
      datos.contraseña = `MYM_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    }

    if (datos.contraseña) {
      const salt = await bcrypt.genSalt(10);
      datos.contraseña = await bcrypt.hash(datos.contraseña, salt);
    }

    const resultado = await crearCliente(datos);

    res.status(201).json({
      mensaje: 'Cliente registrado correctamente',
      id_cliente: resultado.insertId
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        mensaje: 'Ya existe un cliente con ese documento o correo'
      });
    }
    res.status(500).json({
      mensaje: 'Error al crear el cliente',
      error: error.message
    });
  }
};

/* ACTUALIZAR CLIENTE */
export const actualizarClienteController = async (req, res) => {
  try {
    const { id } = req.params;
    const resultado = await actualizarCliente(id, req.body);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        mensaje: 'Cliente no encontrado'
      });
    }

    res.json({
      mensaje: 'Cliente actualizado correctamente'
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        mensaje: 'El documento o correo ya está en uso por otro cliente'
      });
    }
    res.status(500).json({
      mensaje: 'Error al actualizar el cliente',
      error: error.message
    });
  }
};

/* ELIMINAR CLIENTE (LÓGICO) */
export const eliminarClienteController = async (req, res) => {
  try {
    const { id } = req.params;
    const resultado = await eliminarCliente(id);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        mensaje: 'Cliente no encontrado'
      });
    }

    res.json({
      mensaje: 'Cliente desactivado correctamente'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al eliminar el cliente',
      error: error.message
    });
  }
};
