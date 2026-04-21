import pool from '../config/database.js';
import {
  crearProducto,
  actualizarProducto,
  eliminarProducto,
  productoTieneStock,
  productosConStockBajo,
  obtenerProductosPaginados,
  obtenerProductosDisponibles,
  obtenerProductoPorId,
  obtenerEstadisticasInventarioActivos,
  sincronizarEstadoProductoSegunStock,
  obtenerProductosMasVendidos,
  obtenerVentasProductoAgregadoPorRango
} from '../models/productos.model.js';
import { registrarOperacionDatosPool } from '../models/operacionDatos.model.js';
import { esNombreProductoValido } from '../utils/validacionesColombia.js';
import { parseNumeroPlanilla } from '../utils/parseNumeroPlanilla.js';

/** Precio de venta a partir de costo y margen % sobre costo (misma lógica que el front). */
function ventaDesdeMargenPct(costo, pctStr) {
  const c = Number(costo) || 0;
  const pct = parseNumeroPlanilla(pctStr ?? '');
  if (c <= 0 || !Number.isFinite(pct) || pct < 0) return null;
  return Math.round(c * (1 + pct / 100) * 100) / 100;
}

export const estadisticasInventarioActivos = async (req, res) => {
  try {
    const stats = await obtenerEstadisticasInventarioActivos();
    res.json(stats);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener estadísticas de inventario',
      error: error.message
    });
  }
};

export const obtenerProductoPorIdController = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ mensaje: 'ID de producto inválido' });
    }
    const producto = await obtenerProductoPorId(id);
    if (!producto) {
      return res.status(404).json({ mensaje: 'Producto no encontrado' });
    }
    res.json(producto);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener el producto',
      error: error.message
    });
  }
};

export const listarProductos = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    const {
      estado,
      catalogo_tienda,
      id_categoria,
      id_marca,
      buscar,
      precio_min,
      precio_max,
      excluir_inactivos_sin_stock
    } = req.query;

    const filtros = {};
    const esCatalogoTienda =
      catalogo_tienda === '1' ||
      catalogo_tienda === 'true' ||
      String(catalogo_tienda || '').toLowerCase() === 'si';
    if (esCatalogoTienda) {
      filtros.catalogo_tienda = true;
    } else if (estado) {
      filtros.estado = estado;
    }
    if (excluir_inactivos_sin_stock !== undefined) {
      filtros.excluir_inactivos_sin_stock = excluir_inactivos_sin_stock;
    }
    if (id_categoria) filtros.id_categoria = id_categoria;
    if (id_marca) filtros.id_marca = id_marca;
    if (buscar != null && String(buscar).trim() !== '') filtros.buscar = buscar;
    if (precio_min !== undefined) filtros.precio_min = precio_min;
    if (precio_max !== undefined) filtros.precio_max = precio_max;

    const { productos, total } = await obtenerProductosPaginados(
      filtros,
      limit,
      offset
    );

    res.json({
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      data: productos
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener productos',
      error: error.message
    });
  }
};

export const listarProductosPaginados = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 5,
      estado,
      catalogo_tienda,
      id_categoria,
      id_marca,
      buscar,
      precio_min,
      precio_max,
      excluir_inactivos_sin_stock
    } = req.query;

    const offset = (page - 1) * limit;

    const esCatalogoTienda =
      catalogo_tienda === '1' ||
      catalogo_tienda === 'true' ||
      String(catalogo_tienda || '').toLowerCase() === 'si';

    const filtros = {
      id_categoria,
      id_marca
    };
    if (esCatalogoTienda) {
      filtros.catalogo_tienda = true;
    } else if (estado) {
      filtros.estado = estado;
    }
    if (excluir_inactivos_sin_stock !== undefined) {
      filtros.excluir_inactivos_sin_stock = excluir_inactivos_sin_stock;
    }
    if (buscar != null && String(buscar).trim() !== '') filtros.buscar = buscar;
    if (precio_min !== undefined) filtros.precio_min = precio_min;
    if (precio_max !== undefined) filtros.precio_max = precio_max;

    const resultado = await obtenerProductosPaginados(
      filtros,
      parseInt(limit),
      parseInt(offset)
    );

    res.json({
      page: parseInt(page),
      limit: parseInt(limit),
      total: resultado.total,
      totalPages: Math.ceil(resultado.total / limit),
      productos: resultado.productos
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al listar productos paginados',
      error: error.message
    });
  }
};


export const registrarProducto = async (req, res) => {
  try {
    const imagen =
      req.file && req.file.filename
        ? `/uploads/productos/${req.file.filename}`
        : req.body.imagen || null;

    const payload = {
      ...req.body,
      imagen
    };

    const precioVenta = Number(
      String(payload.precio_producto_venta ?? '').replace(',', '.')
    );
    const costoCarga = Number(
      String(payload.costo ?? '').replace(',', '.')
    );
    if (
      Number.isFinite(precioVenta) &&
      Number.isFinite(costoCarga) &&
      costoCarga > 0 &&
      precioVenta + 1e-9 < costoCarga
    ) {
      return res.status(400).json({
        mensaje: `El precio de venta al público no puede ser menor al costo unitario indicado (${costoCarga.toFixed(2)}). Use un valor igual o mayor.`
      });
    }

    const resultado = await crearProducto(payload);
    if (resultado.insertId) {
      await sincronizarEstadoProductoSegunStock(resultado.insertId);
    }

    res.status(201).json({
      mensaje: 'Producto creado correctamente',
      id_producto: resultado.insertId
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al crear el producto',
      error: error.message
    });
  }
};

export const actualizarProductoController = async (req, res) => {
  try {
    const { id } = req.params;
    const idNum = parseInt(id, 10);
    if (!Number.isFinite(idNum)) {
      return res.status(400).json({ mensaje: 'ID de producto inválido' });
    }

    const imagen =
      req.file && req.file.filename
        ? `/uploads/productos/${req.file.filename}`
        : req.body.imagen;

    const payload = {
      ...req.body,
      imagen
    };

    /* El costo lo actualiza la última compra (trigger); no desde el formulario de producto. */
    delete payload.costo;

    if (payload.precio_producto_venta !== undefined) {
      const existente = await obtenerProductoPorId(idNum);
      if (!existente) {
        return res.status(404).json({ mensaje: 'Producto no encontrado' });
      }
      const precioVenta = Number(
        String(payload.precio_producto_venta).replace(',', '.')
      );
      const costoDb = Number(existente.costo) || 0;
      if (
        costoDb > 0 &&
        Number.isFinite(precioVenta) &&
        precioVenta + 1e-9 < costoDb
      ) {
        return res.status(400).json({
          mensaje: `El precio de venta al público no puede ser menor al costo unitario de la última compra (${costoDb.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}). Indique un precio igual o mayor.`
        });
      }
    }

    const resultado = await actualizarProducto(id, payload);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        mensaje: 'Producto no encontrado'
      });
    }

    res.json({
      mensaje: 'Producto actualizado correctamente'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al actualizar producto',
      error: error.message
    });
  }
};

export const eliminarProductoController = async (req, res) => {
  try {
    const { id } = req.params;

    const resultado = await eliminarProducto(id);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        mensaje: 'Producto no encontrado'
      });
    }

    res.json({
      mensaje: 'Producto eliminado correctamente (lógico)'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al eliminar producto',
      error: error.message
    });
  }
};

export const listarProductosStockBajo = async (req, res) => {
  try {
    const productos = await productosConStockBajo();
    res.json(productos);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener productos con stock bajo',
      error: error.message
    });
  }
};

export const listarProductosMasVendidos = async (req, res) => {
  try {
    const productos = await obtenerProductosMasVendidos();

    res.status(200).json(productos);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener productos más vendidos',
      error: error.message
    });
  }
};

export const kpisVentasProductosDashboard = async (req, res) => {
  try {
    const { desde, hasta } = req.query;
    if (!desde || !hasta) {
      return res.status(400).json({
        mensaje: 'Indica desde y hasta en formato YYYY-MM-DD'
      });
    }

    const rows = await obtenerVentasProductoAgregadoPorRango(desde, hasta);
    const conVentas = rows
      .map((r) => {
        const u = Number(r.unidades_vendidas) || 0;
        const ing = Number(r.ingreso_ventas) || 0;
        const costo = Number(r.costo_total_estimado) || 0;
        const stock = Number(r.stock_actual) || 0;
        const margenCop = Math.round((ing - costo) * 100) / 100;
        const margenPct = ing > 0 ? Math.round((margenCop / ing) * 10000) / 100 : 0;
        const indiceRotacion = u / Math.max(1, stock);
        return {
          id_producto: r.id_producto,
          nombre_producto: r.nombre_producto,
          unidades_vendidas: u,
          stock_actual: stock,
          ingreso_ventas: Math.round(ing * 100) / 100,
          costo_total_estimado: Math.round(costo * 100) / 100,
          margen_cop: margenCop,
          margen_pct: margenPct,
          indice_rotacion: Math.round(indiceRotacion * 100) / 100
        };
      })
      .filter((r) => r.unidades_vendidas > 0);

    const totalesPeriodoVacios = {
      ingreso_ventas: 0,
      costo_ventas_estimado: 0,
      margen_bruto: 0,
      margen_bruto_sobre_ingreso_pct: 0,
      unidades_vendidas: 0,
      referencias_con_venta: 0
    };

    if (conVentas.length === 0) {
      return res.json({
        desde,
        hasta,
        sin_datos: true,
        totales_periodo: totalesPeriodoVacios,
        mas_vendido: null,
        top_vendidos: [],
        mejor_rotacion: [],
        menor_rotacion: [],
        mayor_rentabilidad: [],
        menor_rentabilidad: [],
        notas: {
          rotacion: 'Unidades vendidas ÷ max(stock, 1).',
          rentabilidad: 'Ingreso − (unidades × costo actual).',
          totales:
            'Suma de líneas de venta en estado Pagado o Entregado. Costo = cantidad × costo actual del producto.'
        }
      });
    }

    let ingresoTot = 0;
    let costoTot = 0;
    let udsTot = 0;
    for (const r of conVentas) {
      ingresoTot += r.ingreso_ventas;
      costoTot += r.costo_total_estimado;
      udsTot += r.unidades_vendidas;
    }
    const margenBruto = Math.round((ingresoTot - costoTot) * 100) / 100;
    const margenPct =
      ingresoTot > 0
        ? Math.round((margenBruto / ingresoTot) * 10000) / 100
        : 0;
    const totales_periodo = {
      ingreso_ventas: Math.round(ingresoTot * 100) / 100,
      costo_ventas_estimado: Math.round(costoTot * 100) / 100,
      margen_bruto: margenBruto,
      margen_bruto_sobre_ingreso_pct: margenPct,
      unidades_vendidas: udsTot,
      referencias_con_venta: conVentas.length
    };

    const byUv = [...conVentas].sort(
      (a, b) => b.unidades_vendidas - a.unidades_vendidas
    );
    const byRotDesc = [...conVentas].sort(
      (a, b) => b.indice_rotacion - a.indice_rotacion
    );
    const byRotAsc = [...conVentas].sort(
      (a, b) => a.indice_rotacion - b.indice_rotacion
    );
    const byMargenDesc = [...conVentas].sort((a, b) => b.margen_cop - a.margen_cop);
    const byMargenAsc = [...conVentas].sort((a, b) => a.margen_cop - b.margen_cop);

    res.json({
      desde,
      hasta,
      sin_datos: false,
      totales_periodo,
      mas_vendido: byUv[0],
      top_vendidos: byUv.slice(0, 10),
      mejor_rotacion: byRotDesc.slice(0, 5),
      menor_rotacion: byRotAsc.slice(0, 5),
      mayor_rentabilidad: byMargenDesc.slice(0, 5),
      menor_rentabilidad: byMargenAsc.slice(0, 5),
      graficos_completos: {
        por_unidades: byUv,
        por_rotacion_desc: byRotDesc,
        por_rotacion_asc: byRotAsc,
        por_margen_desc: byMargenDesc,
        por_margen_asc: byMargenAsc
      },
      notas: {
        rotacion: 'Unidades vendidas ÷ max(stock, 1).',
        rentabilidad: 'Ingreso − (unidades × costo actual).',
        totales:
          'Suma de líneas de venta en estado Pagado o Entregado. Costo = cantidad × costo actual del producto.'
      }
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al calcular KPIs de productos',
      error: error.message
    });
  }
};

/* PRODUCTOS DISPONIBLES */
export const listarProductosDisponibles = async (req, res) => {
  try {
    const productos = await obtenerProductosDisponibles();

    res.json({
      total: productos.length,
      productos
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al listar productos disponibles',
      error: error.message
    });
  }
};

const MAX_FILAS_IMPORT = 500;

/** Precio simbólico si la fila no trae precio ni costo+margen; completar en edición. */
const PRECIO_PLACEHOLDER_IMPORT = 1;

function filasImportDesdeBody(req) {
  const raw = req.body?.filas;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw);
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }
  return [];
}

function imagenRutaPorIndiceImport(req, indice) {
  const files = req.files;
  if (!files || !Array.isArray(files)) return null;
  const f = files.find((x) => x.fieldname === `imagen_${indice}`);
  if (!f?.filename) return null;
  return `/uploads/productos/${f.filename}`;
}

export const importarProductosPlantilla = async (req, res) => {
  try {
    const filas = filasImportDesdeBody(req);
    const nombre_archivo =
      req.body?.nombre_archivo != null ? req.body.nombre_archivo : undefined;
    if (!Array.isArray(filas) || filas.length === 0) {
      return res.status(400).json({
        mensaje: 'Envíe un arreglo "filas" con al menos un producto'
      });
    }
    if (filas.length > MAX_FILAS_IMPORT) {
      return res.status(400).json({
        mensaje: `Máximo ${MAX_FILAS_IMPORT} filas por importación`
      });
    }

    const creados = [];
    const errores = [];

    for (let i = 0; i < filas.length; i++) {
      const row = filas[i];
      const nLinea = i + 1;
      try {
        const nombre = String(row.nombre_producto ?? '').trim();
        if (!nombre) {
          throw new Error('nombre_producto vacío');
        }
        if (!esNombreProductoValido(nombre)) {
          throw new Error('nombre con caracteres no permitidos');
        }

        let costo = parseNumeroPlanilla(row.costo ?? '0');
        if (!Number.isFinite(costo) || costo < 0) costo = 0;

        const rawPrecio = row.precio_venta ?? row.precio_producto_venta;
        let precio = parseNumeroPlanilla(rawPrecio ?? '');
        let precioUsaPlaceholder = false;
        if (!Number.isFinite(precio) || precio <= 0) {
          const m = String(row.margen_pct ?? '').trim();
          if (costo > 0 && m !== '') {
            const calc = ventaDesdeMargenPct(costo, m);
            if (calc != null && calc > 0) precio = calc;
          }
        }
        if (!Number.isFinite(precio) || precio <= 0) {
          precio = PRECIO_PLACEHOLDER_IMPORT;
          precioUsaPlaceholder = true;
        }

        let stock = parseNumeroPlanilla(row.stock ?? row.stock_actual ?? '0');
        if (!Number.isFinite(stock) || stock < 0) stock = 0;
        stock = Math.floor(stock);

        let stock_min = parseNumeroPlanilla(row.stock_minimo ?? '0');
        if (!Number.isFinite(stock_min) || stock_min < 0) stock_min = 0;
        stock_min = Math.floor(stock_min);

        let id_categoria = null;
        if (row.id_categoria != null && String(row.id_categoria).trim() !== '') {
          id_categoria = parseInt(row.id_categoria, 10);
          if (!Number.isFinite(id_categoria)) {
            throw new Error('id_categoria inválido');
          }
        }
        const advertencias = [];

        if (!id_categoria) {
          const nomCat = String(row.nombre_categoria ?? '').trim();
          if (nomCat) {
            const [catRows] = await pool.query(
              `SELECT id_categoria FROM categorias
               WHERE estado = 'activo' AND LOWER(TRIM(nombre_categoria)) = LOWER(?)
               LIMIT 1`,
              [nomCat]
            );
            if (catRows.length) {
              id_categoria = catRows[0].id_categoria;
            } else {
              advertencias.push(
                `Categoría "${nomCat}" no encontrada; quedó sin categoría (asigne al editar).`
              );
            }
          }
        } else {
          const [exCat] = await pool.query(
            `SELECT id_categoria FROM categorias WHERE id_categoria = ? AND estado = 'activo' LIMIT 1`,
            [id_categoria]
          );
          if (!exCat.length) {
            throw new Error(`id_categoria ${id_categoria} no existe o está inactiva`);
          }
        }

        let id_marca = null;
        if (row.id_marca != null && String(row.id_marca).trim() !== '') {
          id_marca = parseInt(row.id_marca, 10);
          if (!Number.isFinite(id_marca)) {
            throw new Error('id_marca inválido');
          }
          const [exM] = await pool.query(
            `SELECT id_marca FROM marcas WHERE id_marca = ? AND estado = 'activo' LIMIT 1`,
            [id_marca]
          );
          if (!exM.length) {
            throw new Error(`id_marca ${id_marca} no existe o está inactiva`);
          }
        } else {
          const nomMar = String(row.nombre_marca ?? '').trim();
          if (nomMar) {
            const [marRows] = await pool.query(
              `SELECT id_marca FROM marcas
               WHERE estado = 'activo' AND LOWER(TRIM(nombre_marca)) = LOWER(?)
               LIMIT 1`,
              [nomMar]
            );
            if (marRows.length) {
              id_marca = marRows[0].id_marca;
            } else {
              advertencias.push(
                `Marca "${nomMar}" no encontrada; quedó sin marca (asigne al editar).`
              );
            }
          }
        }

        if (
          !precioUsaPlaceholder &&
          costo > 0 &&
          precio + 1e-9 < costo
        ) {
          throw new Error('precio de venta menor que costo');
        }
        if (precioUsaPlaceholder && costo > precio) {
          costo = 0;
          advertencias.push(
            'Precio pendiente ($1); costo ajustado a 0 para poder guardar (complete precio al editar).'
          );
        }

        const descRaw = String(row.descripcion ?? '').trim();
        const descripcion = descRaw === '' ? null : descRaw;

        const imagenSubida = imagenRutaPorIndiceImport(req, i);
        if (!imagenSubida) {
          const nomImg = String(row.nombre_imagen ?? '').trim();
          if (nomImg) {
            advertencias.push(
              `Columna nombre_imagen="${nomImg}" pero no se recibió archivo (cargue el ZIP con la importación o revise el nombre del archivo).`
            );
          }
        }

        const [ins] = await pool.query(
          `INSERT INTO productos
           (id_categoria, id_marca, nombre_producto, descripcion, imagen,
            precio_producto_venta, costo, stock_actual, stock_minimo, estado)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'activo')`,
          [
            id_categoria,
            id_marca,
            nombre,
            descripcion,
            imagenSubida,
            precio,
            costo,
            stock,
            stock_min
          ]
        );
        const insertId = ins.insertId;
        await sincronizarEstadoProductoSegunStock(insertId);
        const item = { linea: nLinea, id_producto: insertId, nombre_producto: nombre };
        if (precioUsaPlaceholder) {
          item.precio_pendiente = true;
        }
        if (advertencias.length) {
          item.advertencias = advertencias;
        }
        creados.push(item);
      } catch (err) {
        errores.push({
          linea: nLinea,
          mensaje: err.message || String(err)
        });
      }
    }

    const nombreArchivo =
      String(nombre_archivo || 'importacion_productos.csv').trim().slice(0, 255) ||
      'importacion_productos.csv';

    try {
      await registrarOperacionDatosPool({
        id_usuario: req.usuario.id_usuario,
        tipo_operacion: 'IMPORTACION',
        tipo_archivo: 'PRODUCTOS_CSV',
        nombre_archivo: nombreArchivo,
        ruta_archivo: '/api/productos/importar-plantilla',
        tabla_afectada: 'productos',
        registros_afectados: creados.length,
        descripcion: JSON.stringify({
          origen: 'plantilla_productos',
          insertados: creados.length,
          fallidos: errores.length,
          muestra_errores: errores.slice(0, 20)
        })
      });
    } catch (logErr) {
      console.error('[importarProductosPlantilla] log:', logErr.message);
    }

    const statusCode =
      creados.length === filas.length ? 201 : creados.length > 0 ? 200 : 400;
    res.status(statusCode).json({
      mensaje:
        creados.length === filas.length
          ? 'Importación completada sin errores'
          : creados.length
            ? `Importación parcial: ${creados.length} creados, ${errores.length} con error`
            : 'No se importó ningún producto',
      insertados: creados.length,
      fallidos: errores.length,
      detalle_creados: creados,
      detalle_errores: errores
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al importar productos',
      error: error.message
    });
  }
};
