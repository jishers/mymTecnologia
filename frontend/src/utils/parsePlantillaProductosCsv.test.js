import { describe, it, expect } from 'vitest';
import {
  parsePlantillaProductosCsv,
  plantillaProductosCsvContenido,
  plantillaProductosCsvContenidoPuntoYComa,
  parseMatrixPlantillaProductos
} from './parsePlantillaProductosCsv.js';

describe('parsePlantillaProductosCsv', () => {
  it('parsea plantilla con coma y devuelve filas', () => {
    const csv =
      'nombre_producto,precio_venta,costo,stock,stock_minimo,nombre_categoria,nombre_marca\n' +
      'Item A,1000,500,2,1,Cat demo,Marca X\n';
    const filas = parsePlantillaProductosCsv(csv);
    expect(filas).toHaveLength(1);
    expect(filas[0].nombre_producto).toBe('Item A');
    expect(filas[0].precio_venta).toBe('1000');
    expect(filas[0].nombre_categoria).toBe('Cat demo');
  });

  it('plantillaProductosCsvContenido incluye BOM y encabezado', () => {
    const s = plantillaProductosCsvContenido();
    expect(s.startsWith('\uFEFF')).toBe(true);
    expect(s).toContain('nombre_producto');
  });

  it('rechaza archivo sin datos', () => {
    expect(() => parsePlantillaProductosCsv('solo_encabezado')).toThrow();
  });

  it('parsea CSV con punto y coma (columnas tipo Excel español)', () => {
    const csv = plantillaProductosCsvContenidoPuntoYComa().replace(/^\uFEFF/, '');
    const filas = parsePlantillaProductosCsv(csv);
    expect(filas.length).toBeGreaterThanOrEqual(1);
    expect(filas[0].nombre_producto).toContain('Cable USB');
  });

  it('parseMatrixPlantillaProductos respeta una columna por campo', () => {
    const matrix = [
      [
        'nombre_producto',
        'precio_venta',
        'costo',
        'stock',
        'stock_minimo',
        'nombre_categoria',
        'nombre_marca'
      ],
      ['Z', '10', '5', '1', '0', 'Cat', '']
    ];
    const filas = parseMatrixPlantillaProductos(matrix);
    expect(filas).toHaveLength(1);
    expect(filas[0].nombre_producto).toBe('Z');
    expect(filas[0].precio_venta).toBe('10');
    expect(filas[0].nombre_categoria).toBe('Cat');
  });
});
