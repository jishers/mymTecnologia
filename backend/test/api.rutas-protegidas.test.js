/**
 * Pruebas sin base de datos: rutas que exigen JWT deben rechazar peticiones sin token o con token inválido.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import app from '../src/app.js';

describe('API — rutas protegidas (operaciones-datos, importar productos)', () => {
  it('GET /api/operaciones-datos sin Authorization responde 401', async () => {
    const res = await request(app).get('/api/operaciones-datos').expect(401);
    assert.ok(res.body.mensaje);
  });

  it('GET /api/operaciones-datos con Bearer inválido responde 401', async () => {
    const res = await request(app)
      .get('/api/operaciones-datos')
      .set('Authorization', 'Bearer token-invalido-no-jwt')
      .expect(401);
    assert.ok(res.body.mensaje);
  });

  it('POST /api/productos/importar-plantilla sin token responde 401', async () => {
    const res = await request(app)
      .post('/api/productos/importar-plantilla')
      .send({ filas: [{ nombre_producto: 'x', precio_venta: 1, nombre_categoria: 'y' }] })
      .expect(401);
    assert.ok(res.body.mensaje);
  });

  it('GET /api/reportes/historial sin token responde 401', async () => {
    const res = await request(app).get('/api/reportes/historial').expect(401);
    assert.ok(res.body.mensaje);
  });

  it('POST /api/auth/verificar-contrasena sin token responde 401', async () => {
    const res = await request(app)
      .post('/api/auth/verificar-contrasena')
      .send({ contraseña: 'x' })
      .expect(401);
    assert.ok(res.body.mensaje);
  });
});
