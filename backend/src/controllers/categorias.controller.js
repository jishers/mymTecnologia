import {
  obtenerCategorias,
  crearCategoria,
  actualizarCategoria,
  eliminarCategoria,
  contarProductosActivosPorCategoria
} from '../models/categorias.model.js';

/* LISTAR */
export const listarCategorias = async (req, res) => {
  try {
    const { estado, buscar } = req.query;
    const categorias = await obtenerCategorias(estado, { buscar });
    res.json(categorias);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener categorías',
      error: error.message
    });
  }
};

/* CREAR */
export const registrarCategoria = async (req, res) => {
  try {
    const resultado = await crearCategoria(req.body);

    res.status(201).json({
      mensaje: 'Categoría creada correctamente',
      id_categoria: resultado.insertId
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al crear la categoría',
      error: error.message
    });
  }
};

/* ACTUALIZAR */
export const actualizarCategoriaController = async (req, res) => {
  try {
    const { id } = req.params;

    const resultado = await actualizarCategoria(id, req.body);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        mensaje: 'Categoría no encontrada'
      });
    }

    res.json({
      mensaje: 'Categoría actualizada correctamente'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al actualizar la categoría',
      error: error.message
    });
  }
};

/* ELIMINAR (LÓGICO) 
export const eliminarCategoriaController = async (req, res) => {
  try {
    const { id } = req.params;

    const resultado = await eliminarCategoria(id);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        mensaje: 'Categoría no encontrada'
      });
    }

    res.json({
      mensaje: 'Categoría eliminada correctamente (lógico)'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al eliminar la categoría',
      error: error.message
    });
  }
};*/

/* ELIMINAR (LÓGICO CON VALIDACIÓN) */
export const eliminarCategoriaController = async (req, res) => {
  try {
    const { id } = req.params;

    const productosActivos = await contarProductosActivosPorCategoria(id);

    if (productosActivos > 0) {
      return res.status(409).json({
        mensaje: `Imposible eliminar: ${productosActivos} producto(s) activo(s) siguen usando esta categoría (reasígnelos en Productos).`,
        productos_activos: productosActivos
      });
    }

    // Eliminar lógicamente
    const resultado = await eliminarCategoria(id);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        mensaje: 'Categoría no encontrada'
      });
    }

    res.json({
      mensaje: 'Categoría eliminada correctamente'
    });

  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al eliminar la categoría',
      error: error.message
    });
  }
};