import pool from '../config/database.js';
import { aplicarDeltaStockProducto } from './productos.model.js';

/* CREAR VENTA */
export const crearVenta = async (connection, datos) => {
  const { id_cliente, metodo_pago, id_vendedor } = datos;

  const [result] = await connection.query(
    `INSERT INTO ventas (id_cliente, id_vendedor, metodo_pago) VALUES (?, ?, ?)`,
    [
      id_cliente || null,
      id_vendedor != null && Number.isFinite(Number(id_vendedor))
        ? Number(id_vendedor)
        : null,
      metodo_pago || null
    ]
  );
  return result.insertId;
};

/* AGREGAR DETALLE VENTA */
export const agregarDetalleVenta = async (connection, detalle) => {
  const {
    id_venta,
    id_producto,
    cantidad,
    precio_unitario,
    descuento_pct,
    garantia_dias
  } = detalle;
  const d = descuento_pct != null ? Number(descuento_pct) : 0;
  const gRaw = garantia_dias != null ? Number(garantia_dias) : null;
  const g =
    gRaw != null && Number.isFinite(gRaw) && gRaw > 0
      ? Math.min(3650, Math.floor(gRaw))
      : null;

  await connection.query(
    `INSERT INTO detalle_venta_producto
     (id_venta, id_producto, cantidad, precio_unitario, descuento_pct, garantia_dias)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id_venta, id_producto, cantidad, precio_unitario, d, g]
  );
};

/* ACTUALIZAR TOTAL VENTA */
export const actualizarTotalVenta = async (connection, id_venta) => {
  await connection.query(
    `UPDATE ventas v
     SET total = (
       SELECT SUM(subtotal)
       FROM detalle_venta_producto
       WHERE id_venta = v.id_venta
     )
     WHERE v.id_venta = ?`,
    [id_venta]
  );
};

/* LISTAR VENTAS (con filtros) */
export const obtenerVentas = async (filtros = {}, limit = 50, offset = 0) => {
  let where = 'WHERE 1=1';
  const params = [];

  if (filtros.estado) {
    where += ' AND v.estado = ?';
    params.push(filtros.estado);
  }
  if (filtros.id_cliente) {
    where += ' AND v.id_cliente = ?';
    params.push(filtros.id_cliente);
  }
  if (filtros.desde) {
    where += ' AND DATE(v.fecha_venta) >= ?';
    params.push(filtros.desde);
  }
  if (filtros.hasta) {
    where += ' AND DATE(v.fecha_venta) <= ?';
    params.push(filtros.hasta);
  }
  if (filtros.metodo_pago) {
    where += ' AND v.metodo_pago = ?';
    params.push(filtros.metodo_pago);
  }
  if (filtros.buscar != null && String(filtros.buscar).trim() !== '') {
    const raw = String(filtros.buscar).trim();
    const like = `%${raw.toLowerCase()}%`;
    where += ` AND (
      CAST(v.id_venta AS CHAR) LIKE ?
      OR LOWER(CONCAT(COALESCE(c.nombre_cliente,''), ' ', COALESCE(c.apellido_cliente,''))) LIKE ?
      OR LOWER(COALESCE(c.correo,'')) LIKE ?
    )`;
    const likeId = `%${raw}%`;
    params.push(likeId, like, like);
  }

  /* Mismo JOIN que el SELECT: el filtro `buscar` usa alias `c` (clientes). */
  const fromJoin = `
    FROM ventas v
    LEFT JOIN clientes c ON v.id_cliente = c.id_cliente
    LEFT JOIN usuarios u ON v.id_vendedor = u.id_usuario
  `;

  const [totalRows] = await pool.query(
    `SELECT COUNT(*) AS total ${fromJoin} ${where}`,
    params
  );
  const total = totalRows[0].total;

  const [rows] = await pool.query(
    `SELECT v.*,
      c.nombre_cliente,
      c.apellido_cliente,
      c.correo AS cliente_correo,
      u.nombre_usuario AS nombre_vendedor
     ${fromJoin}
     ${where}
     ORDER BY v.fecha_venta DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return { ventas: rows, total };
};

export const obtenerConteosVentasPorEstado = async () => {
  const [rows] = await pool.query(
    'SELECT estado, COUNT(*) AS n FROM ventas GROUP BY estado'
  );
  const c = {
    pendiente: 0,
    pagado: 0,
    cancelado: 0,
    entregado: 0,
    todos: 0
  };
  for (const r of rows) {
    const n = Number(r.n);
    c.todos += n;
    const k = String(r.estado || '').toLowerCase();
    if (k === 'pendiente') c.pendiente = n;
    else if (k === 'pagado') c.pagado = n;
    else if (k === 'cancelado') c.cancelado = n;
    else if (k === 'entregado') c.entregado = n;
  }
  return c;
};

/* OBTENER VENTA POR ID CON DETALLE */
export const obtenerVentaPorId = async (id) => {
  const [ventaRows] = await pool.query(
    `SELECT v.*,
      c.nombre_cliente,
      c.apellido_cliente,
      c.correo AS cliente_correo,
      c.telefono AS cliente_telefono,
      u.nombre_usuario AS nombre_vendedor
     FROM ventas v
     LEFT JOIN clientes c ON v.id_cliente = c.id_cliente
     LEFT JOIN usuarios u ON v.id_vendedor = u.id_usuario
     WHERE v.id_venta = ?`,
    [id]
  );

  const venta = ventaRows[0];
  if (!venta) return null;

  const [detalleRows] = await pool.query(
    `SELECT d.*, p.nombre_producto, p.precio_producto_venta AS precio_catalogo_actual
     FROM detalle_venta_producto d
     JOIN productos p ON d.id_producto = p.id_producto
     WHERE d.id_venta = ?
     ORDER BY d.id_detalle_venta_producto`,
    [id]
  );

  venta.detalle = detalleRows;
  return venta;
};

/* ACTUALIZAR ESTADO VENTA
 * El inventario NO se mueve al crear el detalle de la venta.
 * Se descuenta al pasar a Pagado o Entregado; se repone al volver a Pendiente o Cancelado desde esos estados. */
export const actualizarEstadoVenta = async (id, estado) => {
  const permitidos = ['Pendiente', 'Pagado', 'Entregado', 'Cancelado'];
  if (!permitidos.includes(estado)) {
    throw new Error('Estado no válido');
  }

  const idVenta = Number(id);
  if (!Number.isFinite(idVenta)) {
    throw new Error('ID de venta inválido');
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [ventas] = await connection.query(
      'SELECT estado FROM ventas WHERE id_venta = ? FOR UPDATE',
      [idVenta]
    );
    if (!ventas.length) {
      await connection.rollback();
      throw new Error('Venta no encontrada');
    }

    const anterior = ventas[0].estado;
    if (anterior === estado) {
      await connection.commit();
      return { result: { affectedRows: 1 }, productos_sin_stock: [] };
    }

    const [detalle] = await connection.query(
      'SELECT id_producto, cantidad FROM detalle_venta_producto WHERE id_venta = ?',
      [idVenta]
    );

    const eraContable = ['Pagado', 'Entregado'].includes(anterior);
    const seraContable = ['Pagado', 'Entregado'].includes(estado);

    const productos_sin_stock = [];

    if (seraContable && !eraContable) {
      for (const row of detalle) {
        const cant = Number(row.cantidad);
        const [pr] = await connection.query(
          'SELECT stock_actual FROM productos WHERE id_producto = ? FOR UPDATE',
          [row.id_producto]
        );
        if (!pr.length) {
          await connection.rollback();
          throw new Error(`Producto ${row.id_producto} no encontrado`);
        }
        const stock = Number(pr[0].stock_actual);
        if (stock < cant) {
          await connection.rollback();
          throw new Error(
            'Stock insuficiente para confirmar la venta como pagada'
          );
        }
        const inv = await aplicarDeltaStockProducto(
          connection,
          row.id_producto,
          -cant
        );
        if (inv.pasoASinStock) {
          productos_sin_stock.push({
            id_producto: inv.id_producto,
            nombre_producto: inv.nombre_producto
          });
        }
      }
    } else if (!seraContable && eraContable) {
      for (const row of detalle) {
        const cant = Number(row.cantidad);
        await aplicarDeltaStockProducto(connection, row.id_producto, cant);
      }
    }

    const [result] = await connection.query(
      'UPDATE ventas SET estado = ? WHERE id_venta = ?',
      [estado, idVenta]
    );

    await connection.commit();
    return { result, productos_sin_stock };
  } catch (err) {
    try {
      await connection.rollback();
    } catch {
      /* ignore */
    }
    throw err;
  } finally {
    connection.release();
  }
};
