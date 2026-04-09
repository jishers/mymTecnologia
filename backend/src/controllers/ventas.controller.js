import pool from '../config/database.js';
import {
  crearVenta,
  agregarDetalleVenta,
  actualizarTotalVenta,
  obtenerVentas,
  obtenerConteosVentasPorEstado,
  obtenerVentaPorId,
  actualizarEstadoVenta
} from '../models/ventas.model.js';
import { obtenerClienteActivoPorId } from '../models/clientes.model.js';
import { obtenerProductoActivoPorId } from '../models/productos.model.js';
import { registrarOperacionDatos } from '../models/operacionDatos.model.js';

function redondear2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function precioUnitarioEsperadoConDescuento(precioLista, descuentoPct) {
  const lista = Number(precioLista);
  const d = Math.min(100, Math.max(0, Number(descuentoPct) || 0));
  if (!Number.isFinite(lista) || lista <= 0) return null;
  return redondear2(lista * (1 - d / 100));
}

/* REGISTRAR VENTA COMPLETA */
export const registrarVenta = async (req, res) => {
  const { id_cliente, metodo_pago, productos } = req.body;

  if (!Array.isArray(productos) || productos.length === 0) {
    return res.status(400).json({
      mensaje: 'Debe incluir al menos un producto en la venta'
    });
  }

  try {
    if (id_cliente) {
      const cliente = await obtenerClienteActivoPorId(id_cliente);
      if (!cliente) {
        return res.status(400).json({
          mensaje: 'Cliente no existe o está inactivo'
        });
      }
    }

    for (const item of productos) {
      const { id_producto, cantidad, precio_unitario, descuento_pct, garantia_dias } =
        item;
      if (!id_producto || cantidad <= 0 || precio_unitario <= 0) {
        return res.status(400).json({
          mensaje: 'Cada producto debe tener id_producto, cantidad y precio_unitario válidos'
        });
      }
      const dRaw = descuento_pct != null ? Number(descuento_pct) : 0;
      if (!Number.isFinite(dRaw) || dRaw < 0 || dRaw > 100) {
        return res.status(400).json({
          mensaje: 'descuento_pct debe ser un número entre 0 y 100'
        });
      }
      if (garantia_dias != null && garantia_dias !== '') {
        const gd = Number(garantia_dias);
        if (!Number.isFinite(gd) || gd < 0 || gd > 3650) {
          return res.status(400).json({
            mensaje: 'garantia_dias debe ser un número entre 0 y 3650 (o omitirlo)'
          });
        }
      }
      const producto = await obtenerProductoActivoPorId(id_producto);
      if (!producto) {
        return res.status(400).json({
          mensaje: `Producto ${id_producto} no existe o está inactivo`
        });
      }
      const lista = Number(producto.precio_producto_venta);
      const esperado = precioUnitarioEsperadoConDescuento(lista, dRaw);
      const pu = redondear2(precio_unitario);
      if (
        esperado == null ||
        !Number.isFinite(pu) ||
        Math.abs(pu - esperado) > 0.02
      ) {
        return res.status(400).json({
          mensaje:
            'El precio unitario no coincide con el precio de lista y el descuento indicado'
        });
      }
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const id_vendedor = req.usuario?.id_usuario ?? null;
      const id_venta = await crearVenta(connection, {
        id_cliente,
        metodo_pago,
        id_vendedor
      });

      for (const item of productos) {
        const { id_producto, cantidad, precio_unitario, descuento_pct, garantia_dias } =
          item;
        const dRaw = descuento_pct != null ? Number(descuento_pct) : 0;
        await agregarDetalleVenta(connection, {
          id_venta,
          id_producto,
          cantidad,
          precio_unitario: redondear2(precio_unitario),
          descuento_pct: dRaw,
          garantia_dias
        });
      }

      await actualizarTotalVenta(connection, id_venta);

      await registrarOperacionDatos({
        id_usuario: req.usuario?.id_usuario ?? 1,
        tipo_operacion: 'EXPORTACION',
        tipo_archivo: 'VENTA',
        nombre_archivo: `Venta_${id_venta}`,
        ruta_archivo: '/ventas',
        tabla_afectada: 'ventas, detalle_venta_producto',
        registros_afectados: productos.length + 1,
        descripcion: `Registro de venta con ID ${id_venta}`
      }, connection);

      await connection.commit();

      res.status(201).json({
        mensaje: 'Venta registrada correctamente',
        id_venta
      });
    } catch (error) {
      await connection.rollback();

      if (error.message && error.message.includes('Stock insuficiente')) {
        return res.status(400).json({
          mensaje: 'Stock insuficiente para realizar la venta',
          detalle: error.message
        });
      }

      res.status(500).json({
        mensaje: 'Error al registrar la venta',
        error: error.message
      });
    } finally {
      connection.release();
    }
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error interno del servidor',
      error: error.message
    });
  }
};

/* LISTAR VENTAS */
export const listarVentas = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 10, 200);
    const offset = (page - 1) * limit;

    const filtros = {};
    if (req.query.estado) filtros.estado = req.query.estado;
    if (req.query.id_cliente) filtros.id_cliente = req.query.id_cliente;
    if (req.query.desde) filtros.desde = req.query.desde;
    if (req.query.hasta) filtros.hasta = req.query.hasta;
    if (req.query.metodo_pago) filtros.metodo_pago = req.query.metodo_pago;
    if (req.query.buscar) filtros.buscar = req.query.buscar;

    const { ventas, total } = await obtenerVentas(filtros, limit, offset);
    const conteos = await obtenerConteosVentasPorEstado();

    res.json({
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      data: ventas,
      conteos
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al listar ventas',
      error: error.message
    });
  }
};

/* OBTENER VENTA POR ID */
export const obtenerVenta = async (req, res) => {
  try {
    const { id } = req.params;
    const venta = await obtenerVentaPorId(id);

    if (!venta) {
      return res.status(404).json({
        mensaje: 'Venta no encontrada'
      });
    }

    res.json(venta);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener la venta',
      error: error.message
    });
  }
};

/* ACTUALIZAR ESTADO DE VENTA */
export const actualizarEstadoVentaController = async (req, res) => {
  try {
    const { id } = req.params;
    const { estado } = req.body;

    if (!estado) {
      return res.status(400).json({
        mensaje: 'El campo estado es obligatorio'
      });
    }

    const { productos_sin_stock } = await actualizarEstadoVenta(id, estado);

    res.json({
      mensaje: 'Estado de venta actualizado correctamente',
      productos_sin_stock: productos_sin_stock || []
    });
  } catch (error) {
    if (error.message === 'Estado no válido') {
      return res.status(400).json({
        mensaje: 'Estado debe ser: Pendiente, Pagado, Entregado o Cancelado'
      });
    }
    if (error.message === 'Venta no encontrada') {
      return res.status(404).json({ mensaje: error.message });
    }
    if (error.message === 'ID de venta inválido') {
      return res.status(400).json({ mensaje: error.message });
    }
    if (
      error.message &&
      error.message.includes('Stock insuficiente para confirmar')
    ) {
      return res.status(400).json({ mensaje: error.message });
    }
    res.status(500).json({
      mensaje: 'Error al actualizar el estado',
      error: error.message
    });
  }
};
