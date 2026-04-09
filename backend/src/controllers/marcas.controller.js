import {
  obtenerMarcas,
  crearMarca,
  actualizarMarca,
  eliminarMarcaLogico
} from '../models/marcas.model.js';

export const listarMarcas = async (req, res) => {
  try {
    const { estado, buscar } = req.query;
    const marcas = await obtenerMarcas(estado || null, {
      buscar: buscar != null ? String(buscar) : ''
    });
    res.json(marcas);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener marcas',
      error: error.message
    });
  }
};

export const registrarMarca = async (req, res) => {
  try {
    const { nombre_marca, estado = 'activo' } = req.body;
    const resultado = await crearMarca({ nombre_marca, estado });

    res.status(201).json({
      mensaje: 'Marca creada correctamente',
      id_marca: resultado.insertId
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        mensaje: 'Ya existe una marca con ese nombre'
      });
    }
    res.status(500).json({
      mensaje: 'Error al crear la marca',
      error: error.message
    });
  }
};

export const actualizarMarcaController = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ mensaje: 'ID de marca inválido' });
    }

    const resultado = await actualizarMarca(id, req.body);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ mensaje: 'Marca no encontrada' });
    }

    res.json({ mensaje: 'Marca actualizada correctamente' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        mensaje: 'Ya existe una marca con ese nombre'
      });
    }
    res.status(500).json({
      mensaje: 'Error al actualizar la marca',
      error: error.message
    });
  }
};

export const eliminarMarcaController = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ mensaje: 'ID de marca inválido' });
    }

    const resultado = await eliminarMarcaLogico(id);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ mensaje: 'Marca no encontrada' });
    }

    res.json({ mensaje: 'Marca desactivada correctamente' });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al desactivar la marca',
      error: error.message
    });
  }
};
