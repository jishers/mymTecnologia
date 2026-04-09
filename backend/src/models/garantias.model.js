import pool from '../config/database.js';
import { aplicarDeltaStockProducto } from './productos.model.js';

export async function obtenerTrazabilidadCompraProducto(id_producto) {
  const [rows] = await pool.query(
    `SELECT c.id_compra, c.id_proveedor, c.fecha_compra, p.nombre_proveedor
     FROM compras c
     INNER JOIN detalle_compra_producto d
       ON d.id_compra = c.id_compra AND d.id_producto = ?
     INNER JOIN proveedores p ON p.id_proveedor = c.id_proveedor
     WHERE c.estado = 'registrada'
     ORDER BY c.fecha_compra DESC, c.id_compra DESC
     LIMIT 1`,
    [id_producto]
  );
  return rows[0] || null;
}

export async function sumCantidadGarantiasPorDetalle(id_detalle) {
  const [rows] = await pool.query(
    `SELECT COALESCE(SUM(cantidad), 0) AS n
     FROM garantias_casos
     WHERE id_detalle_venta_producto = ?`,
    [id_detalle]
  );
  return Number(rows[0]?.n) || 0;
}

function finDiaLocal(d) {
  const x = new Date(d);
  return new Date(x.getFullYear(), x.getMonth(), x.getDate(), 23, 59, 59, 999);
}

function inicioDiaLocal(d) {
  const x = new Date(d);
  return new Date(x.getFullYear(), x.getMonth(), x.getDate());
}

/** fecha_venta + garantia_días (calendario), fin inclusive */
export function fechaLimiteGarantiaDesdeVenta(fechaVenta, garantiaDias) {
  const dias = Number(garantiaDias);
  if (!Number.isFinite(dias) || dias <= 0) return null;
  const base = new Date(fechaVenta);
  if (Number.isNaN(base.getTime())) return null;
  const lim = inicioDiaLocal(base);
  lim.setDate(lim.getDate() + dias);
  return finDiaLocal(lim);
}

export function garantiaLineaVigente(fechaVenta, garantiaDias) {
  const lim = fechaLimiteGarantiaDesdeVenta(fechaVenta, garantiaDias);
  if (!lim) return false;
  return Date.now() <= lim.getTime();
}

export async function obtenerContextoGarantiaVenta(idVenta) {
  const idNum = parseInt(idVenta, 10);
  if (!Number.isFinite(idNum)) return null;

  const [ventaRows] = await pool.query(
    `SELECT v.*,
      c.nombre_cliente, c.apellido_cliente, c.correo AS cliente_correo,
      u.nombre_usuario AS nombre_vendedor
     FROM ventas v
     LEFT JOIN clientes c ON v.id_cliente = c.id_cliente
     LEFT JOIN usuarios u ON v.id_vendedor = u.id_usuario
     WHERE v.id_venta = ?`,
    [idNum]
  );
  const venta = ventaRows[0];
  if (!venta) return null;

  const ev = String(venta.estado || '').toLowerCase();
  const puedeGestionar = ['pagado', 'entregado'].includes(ev);

  const [detalleRows] = await pool.query(
    `SELECT d.*, p.nombre_producto
     FROM detalle_venta_producto d
     JOIN productos p ON d.id_producto = p.id_producto
     WHERE d.id_venta = ?
     ORDER BY d.id_detalle_venta_producto`,
    [idNum]
  );

  const lineas = [];
  for (const d of detalleRows) {
    const tr = await obtenerTrazabilidadCompraProducto(d.id_producto);
    const usado = await sumCantidadGarantiasPorDetalle(d.id_detalle_venta_producto);
    const vend = Number(d.cantidad) || 0;
    const gdRaw = d.garantia_dias;
    const gd =
      gdRaw != null && gdRaw !== '' ? Number(gdRaw) : null;
    const tieneCobertura = Number.isFinite(gd) && gd > 0;
    const vigente =
      puedeGestionar &&
      tieneCobertura &&
      garantiaLineaVigente(venta.fecha_venta, gd);
    const lim = fechaLimiteGarantiaDesdeVenta(venta.fecha_venta, gd);

    lineas.push({
      id_detalle_venta_producto: d.id_detalle_venta_producto,
      id_producto: d.id_producto,
      nombre_producto: d.nombre_producto,
      cantidad_vendida: vend,
      precio_unitario: Number(d.precio_unitario) || 0,
      garantia_dias: tieneCobertura ? Math.floor(gd) : null,
      garantia_vigente: vigente,
      fecha_limite_garantia: lim ? lim.toISOString().slice(0, 10) : null,
      unidades_disponibles_garantia: Math.max(0, vend - usado),
      id_proveedor: tr?.id_proveedor ?? null,
      nombre_proveedor: tr?.nombre_proveedor ?? null,
      id_compra: tr?.id_compra ?? null,
      sin_proveedor_registrado: !tr
    });
  }

  return {
    venta: {
      id_venta: venta.id_venta,
      fecha_venta: venta.fecha_venta,
      estado: venta.estado,
      id_cliente: venta.id_cliente,
      nombre_cliente: venta.nombre_cliente,
      apellido_cliente: venta.apellido_cliente,
      nombre_vendedor: venta.nombre_vendedor
    },
    puede_gestionar: puedeGestionar,
    lineas
  };
}

function escapeLikeMysql(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

/**
 * Listado paginado con filtros opcionales: usuario, tipo, fechas, venta, proveedor, texto, reemplazo.
 */
export async function listarCasosGarantia(limit = 50, offset = 0, opts = {}) {
  const conditions = [];
  const bindWhere = [];

  const idU = opts.idUsuario != null ? Number(opts.idUsuario) : null;
  if (Number.isFinite(idU) && idU > 0) {
    conditions.push('g.id_usuario = ?');
    bindWhere.push(idU);
  }

  const tipo = opts.tipo_informe;
  if (tipo === 'fallo_producto' || tipo === 'mal_uso') {
    conditions.push('g.tipo_informe = ?');
    bindWhere.push(tipo);
  }

  const idV = opts.id_venta != null ? parseInt(opts.id_venta, 10) : NaN;
  if (Number.isFinite(idV) && idV > 0) {
    conditions.push('g.id_venta = ?');
    bindWhere.push(idV);
  }

  const idP = opts.id_proveedor != null ? parseInt(opts.id_proveedor, 10) : NaN;
  if (Number.isFinite(idP) && idP > 0) {
    conditions.push('g.id_proveedor_trazado = ?');
    bindWhere.push(idP);
  }

  const fd = opts.fecha_desde;
  if (typeof fd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fd)) {
    conditions.push('DATE(g.fecha_registro) >= ?');
    bindWhere.push(fd);
  }
  const fh = opts.fecha_hasta;
  if (typeof fh === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fh)) {
    conditions.push('DATE(g.fecha_registro) <= ?');
    bindWhere.push(fh);
  }

  const rep = opts.reemplazo;
  if (rep === 'si') {
    conditions.push('g.id_producto_reemplazo IS NOT NULL');
  } else if (rep === 'no') {
    conditions.push('g.id_producto_reemplazo IS NULL');
  }

  const bRaw = opts.buscar != null ? String(opts.buscar).trim() : '';
  if (bRaw.length > 0 && bRaw.length <= 200) {
    const like = `%${escapeLikeMysql(bRaw)}%`;
    const partes = [
      'c.nombre_cliente LIKE ?',
      'c.apellido_cliente LIKE ?',
      'p.nombre_producto LIKE ?',
      'g.observacion LIKE ?',
      'COALESCE(pr.nombre_proveedor, "") LIKE ?',
      'COALESCE(u.nombre_usuario, "") LIKE ?',
      'COALESCE(pr2.nombre_producto, "") LIKE ?'
    ];
    const bindsLike = [like, like, like, like, like, like, like];
    let grupo = `(${partes.join(' OR ')})`;
    if (/^\d+$/.test(bRaw)) {
      const n = parseInt(bRaw, 10);
      if (Number.isFinite(n) && n > 0) {
        grupo = `(${partes.join(' OR ')} OR g.id_garantia_caso = ? OR g.id_venta = ?)`;
        bindsLike.push(n, n);
      }
    }
    conditions.push(grupo);
    bindWhere.push(...bindsLike);
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const baseFrom = `
     FROM garantias_casos g
     JOIN ventas v ON v.id_venta = g.id_venta
     LEFT JOIN clientes c ON v.id_cliente = c.id_cliente
     JOIN productos p ON p.id_producto = g.id_producto
     LEFT JOIN proveedores pr ON pr.id_proveedor = g.id_proveedor_trazado
     LEFT JOIN usuarios u ON u.id_usuario = g.id_usuario
     LEFT JOIN productos pr2 ON pr2.id_producto = g.id_producto_reemplazo`;

  const [rows] = await pool.query(
    `SELECT g.*,
      v.fecha_venta, v.estado AS estado_venta,
      c.nombre_cliente, c.apellido_cliente,
      p.nombre_producto,
      pr.nombre_proveedor AS nombre_proveedor_trazado,
      u.nombre_usuario AS nombre_usuario_registro,
      pr2.nombre_producto AS nombre_producto_reemplazo
     ${baseFrom}
     ${whereSql}
     ORDER BY g.fecha_registro DESC
     LIMIT ? OFFSET ?`,
    [...bindWhere, limit, offset]
  );
  const [c] = await pool.query(`SELECT COUNT(*) AS n ${baseFrom} ${whereSql}`, bindWhere);
  const total = Number(c[0]?.n) || 0;
  return { casos: rows, total };
}

/**
 * Registra un caso de garantía y aplica inventario si corresponde (fallo + cambio).
 */
export async function registrarCasoGarantiaEnTransaccion(
  connection,
  {
    id_venta,
    id_detalle_venta_producto,
    cantidad,
    tipo_informe,
    observacion,
    id_producto_reemplazo,
    cantidad_reemplazo,
    id_usuario
  }
) {
  const motivo = String(observacion || '').trim();
  if (motivo.length < 5) {
    throw new Error('La observación debe tener al menos 5 caracteres');
  }

  const cant = Math.floor(Number(cantidad));
  if (!Number.isFinite(cant) || cant < 1) {
    throw new Error('Cantidad inválida');
  }

  if (!['fallo_producto', 'mal_uso'].includes(tipo_informe)) {
    throw new Error('tipo_informe debe ser fallo_producto o mal_uso');
  }

  const [ventas] = await connection.query(
    `SELECT id_venta, estado, fecha_venta FROM ventas WHERE id_venta = ? FOR UPDATE`,
    [id_venta]
  );
  if (!ventas.length) throw new Error('Venta no encontrada');
  const venta = ventas[0];
  const ev = String(venta.estado || '').toLowerCase();
  if (!['pagado', 'entregado'].includes(ev)) {
    throw new Error(
      'Solo se gestionan garantías de ventas en estado Pagado o Entregado'
    );
  }

  const [dets] = await connection.query(
    `SELECT d.*, p.nombre_producto
     FROM detalle_venta_producto d
     JOIN productos p ON p.id_producto = d.id_producto
     WHERE d.id_detalle_venta_producto = ? AND d.id_venta = ?
     FOR UPDATE`,
    [id_detalle_venta_producto, id_venta]
  );
  if (!dets.length) {
    throw new Error('Línea de venta no encontrada o no pertenece a esta venta');
  }
  const det = dets[0];

  const gdRaw = det.garantia_dias;
  const gd = gdRaw != null && gdRaw !== '' ? Number(gdRaw) : null;
  if (!Number.isFinite(gd) || gd <= 0) {
    throw new Error('Esta línea no tiene días de garantía registrados');
  }
  if (!garantiaLineaVigente(venta.fecha_venta, gd)) {
    throw new Error('La garantía de esta línea ya venció');
  }

  const [sumRows] = await connection.query(
    `SELECT COALESCE(SUM(cantidad), 0) AS n FROM garantias_casos
     WHERE id_detalle_venta_producto = ?`,
    [id_detalle_venta_producto]
  );
  const ya = Number(sumRows[0]?.n) || 0;
  const vend = Number(det.cantidad) || 0;
  if (ya + cant > vend) {
    throw new Error(
      `No hay unidades suficientes en la línea para este reclamo (vendidas ${vend}, ya en garantía ${ya})`
    );
  }

  const tr = await obtenerTrazabilidadCompraProducto(det.id_producto);

  if (tipo_informe === 'mal_uso') {
    const [insMal] = await connection.query(
      `INSERT INTO garantias_casos
       (id_venta, id_detalle_venta_producto, id_producto, cantidad,
        id_proveedor_trazado, id_compra_trazada, tipo_informe, observacion,
        id_producto_reemplazo, cantidad_reemplazo, id_usuario)
       VALUES (?, ?, ?, ?, ?, ?, 'mal_uso', ?, NULL, NULL, ?)`,
      [
        id_venta,
        id_detalle_venta_producto,
        det.id_producto,
        cant,
        tr?.id_proveedor ?? null,
        tr?.id_compra ?? null,
        motivo,
        id_usuario ?? null
      ]
    );
    return { id_garantia_caso: insMal.insertId, tipo: 'mal_uso' };
  }

  /* fallo_producto */
  const idRepl = parseInt(id_producto_reemplazo, 10);
  if (!Number.isFinite(idRepl)) {
    throw new Error(
      'Indique el producto de reemplazo (mismo tipo o de valor igual o mayor)'
    );
  }
  let qtyRepl = Math.floor(Number(cantidad_reemplazo));
  if (!Number.isFinite(qtyRepl) || qtyRepl < 1) {
    qtyRepl = cant;
  }

  const [prows] = await connection.query(
    `SELECT id_producto, nombre_producto, precio_producto_venta, stock_actual, estado
     FROM productos WHERE id_producto = ? FOR UPDATE`,
    [idRepl]
  );
  if (!prows.length) throw new Error('Producto de reemplazo no encontrado');
  const prodRepl = prows[0];
  if (String(prodRepl.estado || '') !== 'activo') {
    throw new Error('El producto de reemplazo debe estar activo');
  }
  const stockRepl = Number(prodRepl.stock_actual) || 0;
  if (stockRepl < qtyRepl) {
    throw new Error(
      `Stock insuficiente del producto de reemplazo (${stockRepl} disponibles)`
    );
  }

  const puOriginal = Number(det.precio_unitario) || 0;
  const puRepl = Number(prodRepl.precio_producto_venta) || 0;
  if (puRepl + 0.01 < puOriginal) {
    throw new Error(
      'El precio de lista del reemplazo debe ser igual o mayor al precio unitario cobrado en la venta'
    );
  }

  const [insFallo] = await connection.query(
    `INSERT INTO garantias_casos
     (id_venta, id_detalle_venta_producto, id_producto, cantidad,
      id_proveedor_trazado, id_compra_trazada, tipo_informe, observacion,
      id_producto_reemplazo, cantidad_reemplazo, id_usuario)
     VALUES (?, ?, ?, ?, ?, ?, 'fallo_producto', ?, ?, ?, ?)`,
    [
      id_venta,
      id_detalle_venta_producto,
      det.id_producto,
      cant,
      tr?.id_proveedor ?? null,
      tr?.id_compra ?? null,
      motivo,
      idRepl,
      qtyRepl,
      id_usuario ?? null
    ]
  );

  /* Ingreso unidad(es) a inventario y salida del reemplazo entregado al cliente */
  await aplicarDeltaStockProducto(connection, det.id_producto, cant);
  await aplicarDeltaStockProducto(connection, idRepl, -qtyRepl);

  return {
    id_garantia_caso: insFallo.insertId,
    tipo: 'fallo_producto',
    id_producto_reemplazo: idRepl,
    cantidad_reemplazo: qtyRepl
  };
}
