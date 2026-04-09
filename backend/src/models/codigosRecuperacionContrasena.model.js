import pool from '../config/database.js';

export async function invalidarCodigosActivosUsuario(id_usuario) {
  await pool.query(
    `UPDATE codigos_recuperacion_contrasena SET usado = 1
     WHERE id_usuario = ? AND usado = 0`,
    [id_usuario]
  );
}

export async function insertarCodigo(id_usuario, codigo, expira_en) {
  const [r] = await pool.query(
    `INSERT INTO codigos_recuperacion_contrasena (id_usuario, codigo, expira_en)
     VALUES (?, ?, ?)`,
    [id_usuario, codigo, expira_en]
  );
  return r.insertId;
}

export async function eliminarCodigoPorId(id_codigo) {
  await pool.query(
    `DELETE FROM codigos_recuperacion_contrasena WHERE id_codigo = ?`,
    [id_codigo]
  );
}

/**
 * Marca como usado un código válido (uno solo, el más reciente).
 * @returns {boolean}
 */
/** Comprueba si existe un código activo (no usado y no vencido). No lo marca como usado. */
export async function codigoRecuperacionValido(id_usuario, codigo) {
  const [rows] = await pool.query(
    `SELECT 1 AS ok FROM codigos_recuperacion_contrasena
     WHERE id_usuario = ? AND codigo = ? AND usado = 0 AND expira_en > NOW()
     LIMIT 1`,
    [id_usuario, codigo]
  );
  return rows.length > 0;
}

export async function consumirCodigoValido(id_usuario, codigo) {
  const [result] = await pool.query(
    `UPDATE codigos_recuperacion_contrasena c
     INNER JOIN (
       SELECT id_codigo FROM codigos_recuperacion_contrasena
       WHERE id_usuario = ? AND codigo = ? AND usado = 0 AND expira_en > NOW()
       ORDER BY id_codigo DESC
       LIMIT 1
     ) x ON c.id_codigo = x.id_codigo
     SET c.usado = 1`,
    [id_usuario, codigo]
  );
  return result.affectedRows > 0;
}
