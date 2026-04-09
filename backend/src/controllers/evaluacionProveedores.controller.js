import {
  obtenerLineasCompraProveedorProducto,
  obtenerNombreProductoPorId
} from '../models/evaluacionProveedores.model.js';

/** Pesos del índice (deben sumar 1). */
const W_PRECIO = 0.45;
const W_ENTREGA = 0.3;
const W_DESCUENTO = 0.25;

function round1(x) {
  return Math.round(Number(x) * 10) / 10;
}

function round2(x) {
  return Math.round(Number(x) * 100) / 100;
}

/**
 * Construye ranking y métricas a partir de líneas de detalle de compra.
 */
function construirEvaluacion(lineas) {
  if (!lineas.length) {
    return {
      pesos: { precio: W_PRECIO, entrega: W_ENTREGA, descuento: W_DESCUENTO },
      proveedores: [],
      productos: [],
      matriz: [],
      lineas_analizadas: 0,
      mensaje: 'No hay compras registradas en el rango seleccionado.'
    };
  }

  /** id_producto -> Map(id_proveedor -> { sumQty, sumSub, sumDescWeighted }) */
  const porProdProv = new Map();
  /** id_proveedor -> meta */
  const provMeta = new Map();

  for (const row of lineas) {
    const idp = row.id_proveedor;
    const ip = row.id_producto;
    const cant = Number(row.cantidad) || 0;
    const sub = Number(row.subtotal) || 0;
    const desc = Number(row.descuento_pct) || 0;

    if (!provMeta.has(idp)) {
      provMeta.set(idp, {
        id_proveedor: idp,
        nombre_proveedor: row.nombre_proveedor || `Proveedor #${idp}`,
        tiempo_entrega_dias:
          row.tiempo_entrega_dias != null ? Number(row.tiempo_entrega_dias) : null,
        sumCant: 0,
        sumSub: 0,
        sumDescPonderado: 0,
        lineas: 0
      });
    }
    const pm = provMeta.get(idp);
    pm.sumCant += cant;
    pm.sumSub += sub;
    pm.sumDescPonderado += desc * cant;
    pm.lineas += 1;

    const key = `${ip}`;
    if (!porProdProv.has(key)) porProdProv.set(key, new Map());
    const m = porProdProv.get(key);
    if (!m.has(idp)) {
      m.set(idp, { sumQty: 0, sumSub: 0, sumDescPonderado: 0 });
    }
    const cell = m.get(idp);
    cell.sumQty += cant;
    cell.sumSub += sub;
    cell.sumDescPonderado += desc * cant;
  }

  /** Por producto: min precio unitario ponderado entre proveedores */
  const productosArr = [];
  for (const [idProdStr, provMap] of porProdProv) {
    const id_producto = Number(idProdStr);
    let nombre_producto = '';
    const precios = [];
    for (const [idProv, agg] of provMap) {
      if (agg.sumQty <= 0) continue;
      const precioProm = agg.sumSub / agg.sumQty;
      const descProm = agg.sumDescPonderado / agg.sumQty;
      precios.push({
        id_proveedor: idProv,
        nombre_proveedor: provMeta.get(idProv)?.nombre_proveedor ?? `Proveedor #${idProv}`,
        precio_promedio_unitario: round2(precioProm),
        descuento_promedio_pct: round2(descProm),
        cantidad_comprada: agg.sumQty,
        subtotal: round2(agg.sumSub)
      });
    }
    if (!precios.length) continue;
    const minP = Math.min(...precios.map((x) => x.precio_promedio_unitario));
    const maxP = Math.max(...precios.map((x) => x.precio_promedio_unitario));
    for (const p of precios) {
      p.es_mejor_precio = p.precio_promedio_unitario <= minP + 0.005;
      p.ahorro_vs_max_pct =
        maxP > 0 && precios.length > 1
          ? round1(((maxP - p.precio_promedio_unitario) / maxP) * 100)
          : 0;
    }
    const sample = lineas.find((l) => l.id_producto === id_producto);
    nombre_producto = sample?.nombre_producto || `Producto #${id_producto}`;
    productosArr.push({
      id_producto,
      nombre_producto,
      proveedores: precios.sort(
        (a, b) => a.precio_promedio_unitario - b.precio_promedio_unitario
      )
    });
  }

  productosArr.sort((a, b) => a.nombre_producto.localeCompare(b.nombre_producto, 'es'));

  /** Matriz plana para tablas */
  const matriz = [];
  for (const pr of productosArr) {
    for (const pv of pr.proveedores) {
      matriz.push({
        id_producto: pr.id_producto,
        nombre_producto: pr.nombre_producto,
        id_proveedor: pv.id_proveedor,
        nombre_proveedor: pv.nombre_proveedor ?? provMeta.get(pv.id_proveedor)?.nombre_proveedor ?? '',
        precio_promedio_unitario: pv.precio_promedio_unitario,
        descuento_promedio_pct: pv.descuento_promedio_pct,
        cantidad_comprada: pv.cantidad_comprada,
        subtotal: pv.subtotal,
        es_mejor_precio: pv.es_mejor_precio
      });
    }
  }

  /** Scores por proveedor */
  const idsProv = [...provMeta.keys()];
  const tiempos = idsProv
    .map((id) => provMeta.get(id).tiempo_entrega_dias)
    .filter((t) => t != null && Number.isFinite(t) && t >= 0);
  const minT = tiempos.length ? Math.min(...tiempos) : null;
  const maxT = tiempos.length ? Math.max(...tiempos) : null;

  const avgDescPorProv = idsProv.map((id) => {
    const m = provMeta.get(id);
    const v = m.sumCant > 0 ? m.sumDescPonderado / m.sumCant : 0;
    return { id, v: round2(v) };
  });
  const maxAvgDesc = Math.max(0, ...avgDescPorProv.map((x) => x.v));

  const proveedoresRank = [];

  for (const id of idsProv) {
    const pm = provMeta.get(id);

    /** Precio: promedio de (min_precio_producto / mi_precio) en productos donde participé */
    let sumRatio = 0;
    let nRatio = 0;
    for (const pr of productosArr) {
      const pv = pr.proveedores.find((x) => x.id_proveedor === id);
      if (!pv) continue;
      const minP = Math.min(...pr.proveedores.map((x) => x.precio_promedio_unitario));
      if (minP > 0 && pv.precio_promedio_unitario > 0) {
        sumRatio += minP / pv.precio_promedio_unitario;
        nRatio += 1;
      }
    }
    const scorePrecio =
      nRatio > 0 ? Math.min(100, round1((sumRatio / nRatio) * 100)) : 50;

    /** Entrega: menor días = mejor */
    let scoreEntrega = 50;
    if (pm.tiempo_entrega_dias != null && minT != null && maxT != null) {
      const t = Number(pm.tiempo_entrega_dias);
      if (maxT === minT) scoreEntrega = 100;
      else scoreEntrega = round1(100 * ((maxT - t) / (maxT - minT)));
    } else if (pm.tiempo_entrega_dias != null) {
      scoreEntrega = 75;
    }

    const miAvgDesc = pm.sumCant > 0 ? pm.sumDescPonderado / pm.sumCant : 0;
    const scoreDesc =
      maxAvgDesc > 0 ? round1((miAvgDesc / maxAvgDesc) * 100) : miAvgDesc > 0 ? 100 : 50;

    const indiceProveedor = round1(
      W_PRECIO * scorePrecio + W_ENTREGA * scoreEntrega + W_DESCUENTO * scoreDesc
    );

    proveedoresRank.push({
      id_proveedor: id,
      nombre_proveedor: pm.nombre_proveedor,
      tiempo_entrega_dias: pm.tiempo_entrega_dias,
      score_precio: scorePrecio,
      score_entrega: scoreEntrega,
      score_descuento: scoreDesc,
      indice_proveedor: indiceProveedor,
      promedio_descuento_pct: round2(miAvgDesc),
      total_comprado: round2(pm.sumSub),
      unidades_totales: pm.sumCant,
      lineas_detalle: pm.lineas,
      productos_distintos: productosArr.filter((pr) =>
        pr.proveedores.some((x) => x.id_proveedor === id)
      ).length
    });
  }

  proveedoresRank.sort((a, b) => b.indice_proveedor - a.indice_proveedor);

  return {
    pesos: {
      precio: W_PRECIO,
      entrega: W_ENTREGA,
      descuento: W_DESCUENTO,
      leyenda:
        `Índice = ${Math.round(W_PRECIO * 100)}% precio (vs el más barato por producto) + ` +
        `${Math.round(W_ENTREGA * 100)}% tiempo de entrega declarado + ` +
        `${Math.round(W_DESCUENTO * 100)}% descuentos promedio en líneas.`
    },
    proveedores: proveedoresRank,
    productos: productosArr,
    matriz,
    lineas_analizadas: lineas.length
  };
}

export const getEvaluacionProveedores = async (req, res) => {
  try {
    const desde = String(req.query.desde || '').trim();
    const hasta = String(req.query.hasta || '').trim();
    if (!desde || !hasta) {
      return res.status(400).json({
        mensaje: 'Indique fecha desde y hasta (YYYY-MM-DD)'
      });
    }
    if (desde > hasta) {
      return res.status(400).json({
        mensaje: 'La fecha desde no puede ser posterior a hasta'
      });
    }

    let idProducto = null;
    const rawProd = req.query.id_producto;
    if (rawProd != null && String(rawProd).trim() !== '') {
      idProducto = parseInt(String(rawProd), 10);
      if (!Number.isFinite(idProducto) || idProducto < 1) {
        return res.status(400).json({
          mensaje: 'id_producto debe ser un número entero válido'
        });
      }
    }

    const lineas = await obtenerLineasCompraProveedorProducto(
      desde,
      hasta,
      idProducto
    );
    const data = construirEvaluacion(lineas);

    let nombre_producto_filtro = null;
    if (idProducto != null) {
      nombre_producto_filtro = await obtenerNombreProductoPorId(idProducto);
      if (lineas.length === 0) {
        data.mensaje = nombre_producto_filtro
          ? `No hay compras registradas de «${nombre_producto_filtro}» en el rango seleccionado.`
          : 'No hay compras de ese producto en el rango seleccionado.';
      }
    }

    res.json({
      desde,
      hasta,
      id_producto: idProducto,
      nombre_producto_filtro,
      ...data
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al evaluar proveedores',
      error: error.message
    });
  }
};
