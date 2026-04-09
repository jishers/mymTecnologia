import { esNombreProductoValido } from '../utils/validacionesColombia.js';

export const validarProducto = (req, res, next) => {
  const {
    nombre_producto,
    precio_producto_venta,
    stock_actual,
    stock_minimo
  } = req.body;

  // Para actualizaciones (PUT), validar solo los campos presentes
  const isUpdate = req.method === 'PUT';

  // Nombre obligatorio (solo si se envía)
  if (nombre_producto !== undefined && (nombre_producto.trim() === '')) {
    return res.status(400).json({
      mensaje: 'El nombre del producto no puede estar vacío'
    });
  }

  if (
    nombre_producto !== undefined &&
    String(nombre_producto).trim() !== '' &&
    !esNombreProductoValido(nombre_producto)
  ) {
    return res.status(400).json({
      mensaje:
        'El nombre del producto solo puede contener letras, números, espacios y signos básicos'
    });
  }

  // Precio válido (solo si se envía)
  if (precio_producto_venta !== undefined && precio_producto_venta <= 0) {
    return res.status(400).json({
      mensaje: 'El precio de venta debe ser mayor a 0'
    });
  }

  // Stock actual válido (solo si se envía)
  if (stock_actual !== undefined && stock_actual < 0) {
    return res.status(400).json({
      mensaje: 'El stock actual no puede ser negativo'
    });
  }

  // Stock mínimo válido (solo si se envía)
  if (stock_minimo !== undefined && stock_minimo < 0) {
    return res.status(400).json({
      mensaje: 'El stock mínimo no puede ser negativo'
    });
  }

  next();
};
