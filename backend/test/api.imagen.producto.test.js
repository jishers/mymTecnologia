/**
 * Pruebas funcionales, integración y rendimiento: carga de imagen de producto,
 * persistencia en disco + ruta en BD, y medición de tiempos (ms).
 *
 * Requiere MySQL accesible con el mismo .env que el servidor y datos mínimos
 * (al menos una categoría activa y una marca activa).
 *
 * PowerShell:
 *   $env:RUN_INTEGRATION_TESTS='1'; npm run test:imagen
 *
 * Bash:
 *   RUN_INTEGRATION_TESTS=1 npm run test:imagen
 */
import assert from 'node:assert/strict';
import { describe, it, before } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import request from 'supertest';
import app from '../src/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.join(__dirname, '..');

/** PNG 1×1 válido (mínimo) */
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

const run = process.env.RUN_INTEGRATION_TESTS === '1';
const describeInt = run ? describe : describe.skip;

function rutaArchivoDesdeUrlImagen(url) {
  if (!url || typeof url !== 'string') return null;
  const rel = url.replace(/^\//, '');
  return path.join(backendRoot, rel);
}

describeInt('Integración — imagen de producto (funcional + persistencia)', () => {
  let idCategoria = '';
  let idMarca = '';
  /** @type {number | null} */
  let idProducto = null;
  /** @type {string | null} */
  let urlImagen = null;

  before(async () => {
    const [catRes, marRes] = await Promise.all([
      request(app).get('/api/categorias'),
      request(app).get('/api/marcas')
    ]);
    assert.equal(catRes.status, 200, 'GET /api/categorias');
    assert.equal(marRes.status, 200, 'GET /api/marcas');
    const cats = Array.isArray(catRes.body) ? catRes.body : [];
    const mars = Array.isArray(marRes.body) ? marRes.body : [];
    const cat = cats.find((c) => c.estado === 'activo') || cats[0];
    const mar = mars.find((m) => m.estado === 'activo') || mars[0];
    assert.ok(cat?.id_categoria, 'Se necesita al menos una categoría en la BD');
    assert.ok(mar?.id_marca, 'Se necesita al menos una marca en la BD');
    idCategoria = String(cat.id_categoria);
    idMarca = String(mar.id_marca);
  });

  it('POST /api/productos con imagen PNG: 201, archivo en disco y campo imagen en GET', async () => {
    const nombre = `Test img ${Date.now()}`;
    const t0 = performance.now();
    const res = await request(app)
      .post('/api/productos')
      .field('nombre_producto', nombre)
      .field('id_categoria', idCategoria)
      .field('id_marca', idMarca)
      .field('precio_producto_venta', '15000')
      .field('stock_actual', '2')
      .field('stock_minimo', '0')
      .field('descripcion', 'Prueba automatizada')
      .attach('imagen', PNG_1X1, 'prueba-producto.png');
    const ms = Math.round(performance.now() - t0);
    // eslint-disable-next-line no-console
    console.log(`[rendimiento] POST producto + imagen (PNG 1×1): ${ms} ms`);

    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.ok(res.body.id_producto, 'id_producto');
    idProducto = Number(res.body.id_producto);

    const getRes = await request(app).get(`/api/productos/${idProducto}`);
    assert.equal(getRes.status, 200);
    const img = getRes.body.imagen;
    assert.ok(
      typeof img === 'string' && img.includes('/uploads/productos/'),
      `imagen en BD: ${img}`
    );
    urlImagen = img;

    const diskPath = rutaArchivoDesdeUrlImagen(img);
    assert.ok(diskPath && fs.existsSync(diskPath), `Archivo no encontrado: ${diskPath}`);
    const stat = fs.statSync(diskPath);
    assert.ok(stat.size > 0, 'Archivo vacío');
  });

  it('limpieza: DELETE producto y borrar archivo huérfano si sigue en disco', async () => {
    assert.ok(idProducto);
    const diskPath = urlImagen ? rutaArchivoDesdeUrlImagen(urlImagen) : null;
    const delRes = await request(app).delete(`/api/productos/${idProducto}`);
    assert.ok(delRes.status === 200 || delRes.status === 204, JSON.stringify(delRes.body));
    if (diskPath && fs.existsSync(diskPath)) {
      fs.unlinkSync(diskPath);
    }
  });
});

describeInt('Rendimiento — carga de payload tipo imagen (varios tamaños)', () => {
  let idCategoria = '';
  let idMarca = '';

  before(async () => {
    const [catRes, marRes] = await Promise.all([
      request(app).get('/api/categorias'),
      request(app).get('/api/marcas')
    ]);
    const cats = Array.isArray(catRes.body) ? catRes.body : [];
    const mars = Array.isArray(marRes.body) ? marRes.body : [];
    const cat = cats.find((c) => c.estado === 'activo') || cats[0];
    const mar = mars.find((m) => m.estado === 'activo') || mars[0];
    idCategoria = String(cat.id_categoria);
    idMarca = String(mar.id_marca);
  });

  async function medirPostImagen(label, buffer, filename) {
    const nombre = `Bench ${label} ${Date.now()}`;
    const t0 = performance.now();
    const res = await request(app)
      .post('/api/productos')
      .field('nombre_producto', nombre)
      .field('id_categoria', idCategoria)
      .field('id_marca', idMarca)
      .field('precio_producto_venta', '10000')
      .field('stock_actual', '1')
      .field('stock_minimo', '0')
      .attach('imagen', buffer, filename);
    const ms = Math.round(performance.now() - t0);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const id = res.body.id_producto;
    const getRes = await request(app).get(`/api/productos/${id}`);
    const img = getRes.body.imagen;
    const diskPath = rutaArchivoDesdeUrlImagen(img);
    assert.ok(diskPath && fs.existsSync(diskPath));
    await request(app).delete(`/api/productos/${id}`);
    if (diskPath && fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
    // eslint-disable-next-line no-console
    console.log(
      `[rendimiento] ${label} (${buffer.length} bytes) → POST+verificación+DELETE: ${ms} ms`
    );
    return ms;
  }

  it('PNG pequeño (~70 B)', async () => {
    await medirPostImagen('png_pequeño', PNG_1X1, 'small.png');
  });

  it('Payload ~300 KB (multipart image/png; mide escritura en disco + BD)', async () => {
    const buf = Buffer.alloc(300 * 1024, 0);
    await medirPostImagen('payload_300kb', buf, 'carga.png');
  });

  it('Payload ~1 MB (límite multer 5 MB; verifica que acepta carga grande)', async () => {
    const buf = Buffer.alloc(1024 * 1024, 1);
    await medirPostImagen('payload_1mb', buf, 'grande.png');
  });
});

describe('Funcional — multer rechaza no-imagen (sin BD estricta)', () => {
  it('POST /api/productos con adjunto text/plain falla antes de crear registro útil', async () => {
    const res = await request(app)
      .post('/api/productos')
      .field('nombre_producto', 'No debe crearse')
      .field('id_marca', '1')
      .field('precio_producto_venta', '1000')
      .field('stock_actual', '1')
      .field('stock_minimo', '0')
      .attach('imagen', Buffer.from('no soy imagen'), {
        filename: 'x.txt',
        contentType: 'text/plain'
      });
    assert.ok(
      res.status >= 400,
      `Se esperaba error 4xx por tipo de archivo, status=${res.status}`
    );
  });
});
