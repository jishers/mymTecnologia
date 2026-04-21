import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { ventaDesdeMargenPct } from './precioVentaMargen.js';
import { parseNumeroPlanilla } from './parseNumeroPlanilla.js';

/** Encabezados alineados con el alta de producto: datos, precio/costo/margen, inventario, clasificación. */
export const ENCABEZADOS_PLANTILLA = [
  'nombre_producto',
  'descripcion',
  'nombre_categoria',
  'nombre_marca',
  'costo',
  'precio_venta',
  'margen_pct',
  'stock',
  'stock_minimo',
  'imagen'
];

function normalizeKey(h) {
  return String(h || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
}

function alias(k) {
  const m = {
    producto: 'nombre_producto',
    nombre: 'nombre_producto',
    precio: 'precio_venta',
    precio_producto_venta: 'precio_venta',
    stock_actual: 'stock',
    categoria: 'nombre_categoria',
    marca: 'nombre_marca',
    margen: 'margen_pct',
    porcentaje_margen: 'margen_pct',
    ganancia_pct: 'margen_pct',
    pct_margen: 'margen_pct',
    imagen: 'nombre_imagen',
    archivo_imagen: 'nombre_imagen',
    archivo_foto: 'nombre_imagen',
    foto: 'nombre_imagen'
  };
  return m[k] || k;
}

function parseDelimitedLine(line, delim) {
  const cells = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      inQ = !inQ;
      continue;
    }
    if (c === delim && !inQ) {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += c;
  }
  cells.push(cur.trim());
  return cells;
}

function detectarDelimitador(firstLine) {
  const semi = (firstLine.match(/;/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  if (semi > commas) return ';';
  if (commas > semi) return ',';
  if (firstLine.includes(';')) return ';';
  return ',';
}

export function parseMatrixPlantillaProductos(matrix) {
  if (!matrix || matrix.length < 2) {
    throw new Error('El archivo debe incluir la fila de títulos y al menos una fila de datos.');
  }

  const headerCells = matrix[0].map((c) => normalizeKey(String(c ?? '')));
  const headers = headerCells.map(alias);
  const idx = (name) => headers.indexOf(name);

  if (idx('nombre_producto') < 0) {
    throw new Error('Falta la columna nombre_producto en el encabezado (primera fila).');
  }
  /* precio/margen/categoría son opcionales en encabezado: celdas vacías se completan al editar. */

  const precioCol =
    idx('precio_venta') >= 0
      ? idx('precio_venta')
      : idx('precio_producto_venta') >= 0
        ? idx('precio_producto_venta')
        : -1;
  const maxCol = Math.max(
    headers.length - 1,
    ...matrix.slice(1).map((row) => (Array.isArray(row) ? row.length - 1 : 0))
  );

  const filas = [];
  for (let r = 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;
    const cells = [];
    for (let c = 0; c <= maxCol; c++) {
      const v = row[c];
      cells.push(v == null || v === '' ? '' : String(v).trim());
    }

    const get = (col) => {
      const i = typeof col === 'number' ? col : idx(col);
      if (i < 0) return '';
      return cells[i] != null ? String(cells[i]).trim() : '';
    };

    let precioStr = precioCol >= 0 ? get(precioCol) : '';
    const costoNum = parseNumeroPlanilla(get('costo') || '0');
    const margenStr = get('margen_pct');

    const precioParsed = precioStr ? parseNumeroPlanilla(precioStr) : NaN;
    if (Number.isFinite(precioParsed) && precioParsed > 0) {
      precioStr = String(precioParsed);
    }

    if (
      (!precioStr || String(precioStr).trim() === '') &&
      Number.isFinite(costoNum) &&
      costoNum > 0 &&
      margenStr !== ''
    ) {
      const v = ventaDesdeMargenPct(costoNum, margenStr);
      if (v != null) precioStr = String(v);
    }

    const costoOut = get('costo');
    const costoNorm = parseNumeroPlanilla(costoOut || '0');
    const costoFinal =
      Number.isFinite(costoNorm) && costoNorm >= 0 ? String(costoNorm) : get('costo') || '0';

    const obj = {
      nombre_producto: get('nombre_producto'),
      descripcion: get('descripcion'),
      precio_venta: precioStr,
      costo: costoFinal,
      margen_pct: margenStr,
      stock: get('stock') || '0',
      stock_minimo: get('stock_minimo') || '0',
      nombre_categoria: get('nombre_categoria'),
      nombre_marca: get('nombre_marca'),
      id_categoria: get('id_categoria'),
      id_marca: get('id_marca'),
      nombre_imagen: get('nombre_imagen')
    };

    const nombreTrim = String(obj.nombre_producto || '').trim();
    if (!nombreTrim) {
      continue;
    }
    obj.nombre_producto = nombreTrim;
    filas.push(obj);
  }

  if (!filas.length) {
    throw new Error('No hay filas de datos válidas después del encabezado.');
  }
  return filas;
}

export function parsePlantillaProductosCsv(text) {
  const raw = String(text || '').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new Error('El archivo debe incluir la fila de títulos y al menos una fila de datos.');
  }

  const delim = detectarDelimitador(lines[0]);
  const matrix = lines.map((line) => parseDelimitedLine(line, delim));
  return parseMatrixPlantillaProductos(matrix);
}

/** Matriz cruda (fila 0 = encabezados) para emparejar imágenes incrustadas en el .xlsx */
export function readPlantillaXlsxMatrix(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('El libro Excel no tiene hojas.');
  }
  const sheet = wb.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: '',
    raw: false
  });
}

export function parsePlantillaProductosXlsx(arrayBuffer) {
  const matrix = readPlantillaXlsxMatrix(arrayBuffer);
  return parseMatrixPlantillaProductos(matrix);
}

/** Índice 0-based de la columna imagen (nombre_imagen / imagen), o -1. */
export function getImagenColumnIndexFromMatrix(matrix) {
  if (!matrix?.length) return -1;
  const headerCells = matrix[0].map((c) => normalizeKey(String(c ?? '')));
  const headers = headerCells.map(alias);
  return headers.indexOf('nombre_imagen');
}

export function plantillaProductosCsvContenido() {
  const header =
    'nombre_producto,descripcion,nombre_categoria,nombre_marca,costo,precio_venta,margen_pct,stock,stock_minimo,imagen\n';
  const ejemplo =
    'Cable USB-C 1m,USB 3.2 gen1 carga rápida,Electrónica,Marca X,8000,15000,87.5,50,10,\n';
  return '\uFEFF' + header + ejemplo;
}

export function plantillaProductosCsvContenidoPuntoYComa() {
  const header =
    'nombre_producto;descripcion;nombre_categoria;nombre_marca;costo;precio_venta;margen_pct;stock;stock_minimo;imagen\n';
  const ejemplo =
    'Cable USB-C 1m;USB 3.2 gen1 carga rápida;Electrónica;Marca X;8000;15000;87.5;50;10;\n';
  return '\uFEFF' + header + ejemplo;
}

export function descargarPlantillaProductosXlsx() {
  const wb = XLSX.utils.book_new();
  const aoa = [
    [
      'nombre_producto',
      'descripcion',
      'nombre_categoria',
      'nombre_marca',
      'costo',
      'precio_venta',
      'margen_pct',
      'stock',
      'stock_minimo',
      'imagen'
    ],
    [
      'Cable USB-C 1m',
      'USB 3.2 gen1, carga rápida',
      'Electrónica',
      'Marca X',
      8000,
      15000,
      87.5,
      50,
      10,
      ''
    ]
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 28 },
    { wch: 36 },
    { wch: 18 },
    { wch: 14 },
    { wch: 10 },
    { wch: 12 },
    { wch: 11 },
    { wch: 8 },
    { wch: 12 },
    { wch: 22 }
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Productos');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'plantilla_productos.xlsx';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const FILA_EJEMPLO_PLANTILLA = [
  'Cable USB-C 1m',
  'USB 3.2 gen1, carga rápida',
  'Electrónica',
  'Marca X',
  '8000',
  '15000',
  '87.5',
  '50',
  '10',
  'inserte imagen en celda o nombre.jpg + ZIP'
];

export function descargarPlantillaProductosPdf() {
  const headers = [...ENCABEZADOS_PLANTILLA];
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Plantilla de productos', 14, 12);
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Columnas como en el formulario de producto: descripción, categoría, marca, costo, precio de venta, margen % sobre costo (opcional si ya indica precio), stock. Importe .xlsx o .csv con esta primera fila de títulos.',
    14,
    16,
    { maxWidth: 270 }
  );

  autoTable(doc, {
    startY: 22,
    head: [headers],
    body: [FILA_EJEMPLO_PLANTILLA],
    styles: { fontSize: 6.5, cellPadding: 1, overflow: 'linebreak', cellWidth: 'wrap' },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
    bodyStyles: { fillColor: [255, 255, 255] },
    margin: { left: 10, right: 10 },
    tableWidth: 'auto'
  });

  doc.save('plantilla_productos.pdf');
}
