/**
 * Integración con MySQL + usuario real.
 * Ejecutar: RUN_INTEGRATION_TESTS=1 TEST_ADMIN_EMAIL=... TEST_ADMIN_PASSWORD=... npm run test:integration
 * En PowerShell: $env:RUN_INTEGRATION_TESTS='1'; $env:TEST_ADMIN_EMAIL='...'; $env:TEST_ADMIN_PASSWORD='...'; npm run test:integration
 */
import assert from 'node:assert/strict';
import { describe, it, before } from 'node:test';
import request from 'supertest';
import app from '../src/app.js';

const run = process.env.RUN_INTEGRATION_TESTS === '1';
const email = process.env.TEST_ADMIN_EMAIL || '';
const password = process.env.TEST_ADMIN_PASSWORD || '';

const describeInt = run ? describe : describe.skip;

describeInt('API integración — login, historial, importar producto y limpieza', () => {
  /** @type {string} */
  let token = '';
  /** @type {string} */
  let nombreCategoria = '';
  /** @type {number | null} */
  let idProductoCreado = null;

  before(async () => {
    if (!email || !password) {
      throw new Error(
        'Defina TEST_ADMIN_EMAIL y TEST_ADMIN_PASSWORD (usuario administrador existente en la BD).'
      );
    }
  });

  it('POST /api/auth/login obtiene token', async () => {
    const res = await request(app).post('/api/auth/login').send({
      correo_usuario: email,
      contraseña: password
    });
    assert.equal(res.status, 200, res.body?.mensaje || JSON.stringify(res.body));
    assert.ok(res.body.token, 'debe devolver token');
    token = res.body.token;
  });

  it('GET /api/categorías activas para usar en importación', async () => {
    const res = await request(app).get('/api/categorias');
    assert.equal(res.status, 200);
    const list = Array.isArray(res.body) ? res.body : [];
    const activa = list.find((c) => c.estado === 'activo') || list[0];
    assert.ok(activa?.nombre_categoria, 'debe existir al menos una categoría en la BD');
    nombreCategoria = activa.nombre_categoria;
  });

  it('GET /api/operaciones-datos con token responde 200', async () => {
    const res = await request(app)
      .get('/api/operaciones-datos?page=1&limit=5')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    assert.ok(Array.isArray(res.body.data));
    assert.ok(typeof res.body.total === 'number');
  });

  it('POST /api/productos/importar-plantilla inserta una fila de prueba', async () => {
    const nombre = `Producto test import ${Date.now()}`;
    const res = await request(app)
      .post('/api/productos/importar-plantilla')
      .set('Authorization', `Bearer ${token}`)
      .send({
        nombre_archivo: 'test_integracion.csv',
        filas: [
          {
            nombre_producto: nombre,
            precio_venta: 19999,
            costo: 10000,
            stock: 1,
            stock_minimo: 0,
            nombre_categoria: nombreCategoria,
            nombre_marca: ''
          }
        ]
      });
    assert.ok(
      res.status === 201 || res.status === 200,
      `esperado 200/201, obtuvo ${res.status}: ${JSON.stringify(res.body)}`
    );
    assert.ok((res.body.insertados ?? 0) >= 1, JSON.stringify(res.body));
    const id = res.body.detalle_creados?.[0]?.id_producto;
    assert.ok(id, 'debe devolver id_producto');
    idProductoCreado = id;
  });

  it('DELETE /api/productos/:id elimina el producto de prueba', async () => {
    assert.ok(idProductoCreado);
    const res = await request(app).delete(`/api/productos/${idProductoCreado}`);
    assert.ok(res.status === 200 || res.status === 204, JSON.stringify(res.body));
  });
});
