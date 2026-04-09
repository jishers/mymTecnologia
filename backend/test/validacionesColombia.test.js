/**
 * Reglas de negocio reutilizadas en importación y formularios (objetivo: pruebas funcionales).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  esCorreoConDominioValido,
  esNombreProductoValido,
  esDocumentoPorTipo
} from '../src/utils/validacionesColombia.js';

describe('validacionesColombia — producto y correo', () => {
  it('acepta nombres de producto con letras, números y signos habituales', () => {
    assert.equal(esNombreProductoValido('Monitor 24 pulgadas LED'), true);
    assert.equal(esNombreProductoValido('Cable USB-C 2m'), true);
  });

  it('rechaza nombre vacío o solo espacios', () => {
    assert.equal(esNombreProductoValido(''), false);
    assert.equal(esNombreProductoValido('   '), false);
    assert.equal(esNombreProductoValido(null), false);
  });

  it('valida correo con dominio', () => {
    assert.equal(esCorreoConDominioValido('admin@empresa.com.co'), true);
    assert.equal(esCorreoConDominioValido('sin-arroba'), false);
  });
});

describe('validacionesColombia — documentos', () => {
  it('NIT de 10 dígitos', () => {
    assert.equal(esDocumentoPorTipo('NIT', '9001234567'), true);
    assert.equal(esDocumentoPorTipo('NIT', '123'), false);
  });

  it('CC numérica', () => {
    assert.equal(esDocumentoPorTipo('CC', '12345678'), true);
    assert.equal(esDocumentoPorTipo('CC', 'abc'), false);
  });
});
