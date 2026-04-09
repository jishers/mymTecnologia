import pool from '../config/database.js';

/* LISTAR OPERACIONES DE DATOS (paginado y filtros) */
export const listarOperacionesDatos = async (filtros = {}, limit = 50, offset = 0) => {
  let where = 'WHERE 1=1';
  const params = [];

  if (filtros.tipo_operacion) {
    where += ' AND tipo_operacion = ?';
    params.push(filtros.tipo_operacion);
  }
  if (filtros.id_usuario) {
    where += ' AND id_usuario = ?';
    params.push(filtros.id_usuario);
  }
  if (filtros.tabla_afectada) {
    where += ' AND tabla_afectada LIKE ?';
    params.push(`%${filtros.tabla_afectada}%`);
  }
  if (filtros.desde) {
    where += ' AND DATE(fecha_operacion) >= ?';
    params.push(filtros.desde);
  }
  if (filtros.hasta) {
    where += ' AND DATE(fecha_operacion) <= ?';
    params.push(filtros.hasta);
  }
  if (filtros.tipo_archivo) {
    where += ' AND tipo_archivo = ?';
    params.push(filtros.tipo_archivo);
  }
  if (filtros.tipo_archivo_in && Array.isArray(filtros.tipo_archivo_in) && filtros.tipo_archivo_in.length) {
    const ph = filtros.tipo_archivo_in.map(() => '?').join(', ');
    where += ` AND tipo_archivo IN (${ph})`;
    params.push(...filtros.tipo_archivo_in);
  }

  const [totalRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM operacion_datos ${where}`,
    params
  );
  const total = totalRows[0].total;

  const [rows] = await pool.query(
    `SELECT o.*, u.nombre_usuario, u.correo_usuario
     FROM operacion_datos o
     LEFT JOIN usuarios u ON o.id_usuario = u.id_usuario
     ${where}
     ORDER BY o.fecha_operacion DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return { operaciones: rows, total };
};

export const registrarOperacionDatos = async (data, connection) => {
  const {
    id_usuario,
    tipo_operacion,
    tipo_archivo,
    nombre_archivo,
    ruta_archivo,
    tabla_afectada,
    registros_afectados,
    descripcion
  } = data;

  await connection.query(
    `INSERT INTO operacion_datos
     (id_usuario, tipo_operacion, tipo_archivo, nombre_archivo,
      ruta_archivo, tabla_afectada, registros_afectados, descripcion)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id_usuario,
      tipo_operacion,
      tipo_archivo,
      nombre_archivo,
      ruta_archivo,
      tabla_afectada,
      registros_afectados,
      descripcion
    ]
  );
};

export const registrarOperacionDatosPool = async (data) => {
  const conn = await pool.getConnection();
  try {
    await registrarOperacionDatos(data, conn);
  } finally {
    conn.release();
  }
};

const FORMATO_REPORTE = {
  csv: { tipo_archivo: 'REPORTE_CSV', ruta_archivo: 'descarga_csv_navegador' },
  xlsx: { tipo_archivo: 'REPORTE_XLSX', ruta_archivo: 'descarga_xlsx_navegador' },
  pdf: { tipo_archivo: 'REPORTE_PDF', ruta_archivo: 'descarga_pdf_navegador' }
};

export const registrarReporteCSV = async ({
  id_usuario,
  tipo_reporte,
  tipo_label,
  nombre_archivo,
  filas,
  fecha_desde,
  fecha_hasta,
  formato_exportacion = 'csv'
}) => {
  const fmt = FORMATO_REPORTE[formato_exportacion] || FORMATO_REPORTE.csv;
  const descripcion = JSON.stringify({
    tipo_reporte,
    tipo_label: tipo_label || tipo_reporte,
    formato: formato_exportacion,
    fecha_desde: fecha_desde ?? null,
    fecha_hasta: fecha_hasta ?? null,
    origen: 'reportes_mym'
  });

  const [result] = await pool.query(
    `INSERT INTO operacion_datos
     (id_usuario, tipo_operacion, tipo_archivo, nombre_archivo, ruta_archivo, tabla_afectada, registros_afectados, descripcion)
     VALUES (?, 'EXPORTACION', ?, ?, ?, ?, ?, ?)`,
    [
      id_usuario,
      fmt.tipo_archivo,
      nombre_archivo,
      fmt.ruta_archivo,
      tipo_reporte,
      filas ?? 0,
      descripcion
    ]
  );

  return result.insertId;
};

