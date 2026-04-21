import JSZip from 'jszip';
import { getImagenColumnIndexFromMatrix } from './parsePlantillaProductosCsv.js';

function xmlParseRels(xml) {
  if (!xml) return {};
  const map = {};
  try {
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    const rels = doc.getElementsByTagName('Relationship');
    for (let i = 0; i < rels.length; i++) {
      const id = rels[i].getAttribute('Id');
      const target = rels[i].getAttribute('Target');
      if (id && target) map[id] = target.replace(/^\//, '');
    }
  } catch {
    /* vacío */
  }
  return map;
}

function resolvePath(baseFile, relative) {
  const parts = baseFile.split('/').filter(Boolean);
  parts.pop();
  relative.split('/').forEach((p) => {
    if (p === '..') parts.pop();
    else if (p && p !== '.') parts.push(p);
  });
  return parts.join('/');
}

async function getFirstSheetPath(zip) {
  const wbXml = await zip.file('xl/workbook.xml')?.async('string');
  if (!wbXml) return 'xl/worksheets/sheet1.xml';
  try {
    const doc = new DOMParser().parseFromString(wbXml, 'text/xml');
    const sheets = doc.getElementsByTagName('sheet');
    const first = sheets[0];
    if (!first) return 'xl/worksheets/sheet1.xml';
    const rid = first.getAttribute('r:id');
    if (!rid) return 'xl/worksheets/sheet1.xml';
    const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
    if (!relsXml) return 'xl/worksheets/sheet1.xml';
    const map = xmlParseRels(relsXml);
    let target = map[rid];
    if (!target) return 'xl/worksheets/sheet1.xml';
    if (!target.startsWith('xl/')) target = `xl/${target}`;
    return target;
  } catch {
    return 'xl/worksheets/sheet1.xml';
  }
}

async function getDrawingPathFromSheet(zip, sheetPath) {
  const sheetXml = await zip.file(sheetPath)?.async('string');
  if (!sheetXml) return null;
  const drawingMatch = sheetXml.match(/<drawing[^>]*r:id="([^"]+)"/);
  if (!drawingMatch) return null;
  const rid = drawingMatch[1];
  const relsPath = sheetPath.replace(/\/([^/]+)\.xml$/i, '/_rels/$1.xml.rels');
  const relsXml = await zip.file(relsPath)?.async('string');
  if (!relsXml) return null;
  const map = xmlParseRels(relsXml);
  let target = map[rid];
  if (!target) return null;
  const full = resolvePath(sheetPath, target);
  return full.startsWith('xl/') ? full : `xl/${full}`;
}

function parseDrawingAnchors(drawingXml) {
  const anchors = [];
  if (!drawingXml) return anchors;
  const re = /<xdr:(twoCellAnchor|oneCellAnchor)[^>]*>([\s\S]*?)<\/xdr:\1>/g;
  let m;
  while ((m = re.exec(drawingXml)) !== null) {
    const block = m[0];
    const fromM = block.match(/<xdr:from[^>]*>([\s\S]*?)<\/xdr:from>/);
    if (!fromM) continue;
    const inner = fromM[1];
    const colM = inner.match(/<(?:xdr:)?col>(\d+)<\/(?:xdr:)?col>/);
    const rowM = inner.match(/<(?:xdr:)?row>(\d+)<\/(?:xdr:)?row>/);
    const col = colM ? parseInt(colM[1], 10) : null;
    const row = rowM ? parseInt(rowM[1], 10) : null;
    const embedM = block.match(/(?:r:embed|embed)="([^"]+)"/);
    const embedId = embedM ? embedM[1] : null;
    if (col != null && row != null && embedId) {
      anchors.push({ col, row, embedId });
    }
  }
  return anchors;
}

function mimeFromPath(p) {
  const l = p.toLowerCase();
  if (l.endsWith('.png')) return 'image/png';
  if (l.endsWith('.gif')) return 'image/gif';
  if (l.endsWith('.webp')) return 'image/webp';
  if (l.endsWith('.jpg') || l.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/jpeg';
}

/**
 * Extrae imágenes incrustadas en la columna «imagen» del primer libro.
 * Devuelve Map<índice fila en datos (0 = primera fila de producto), Blob>
 */
export async function extraerImagenesPorFilaDesdeXlsx(arrayBuffer, matrix) {
  const imagenColIdx = getImagenColumnIndexFromMatrix(matrix);
  if (imagenColIdx < 0) return new Map();

  const zip = await JSZip.loadAsync(arrayBuffer);
  const sheetPath = await getFirstSheetPath(zip);
  const drawingPath = await getDrawingPathFromSheet(zip, sheetPath);
  if (!drawingPath) return new Map();

  const drawingXml = await zip.file(drawingPath)?.async('string');
  if (!drawingXml) return new Map();

  const drawingRelsPath = drawingPath
    .replace('drawings/', 'drawings/_rels/')
    .replace(/\.xml$/, '.xml.rels');
  const drawingRelsXml = await zip.file(drawingRelsPath)?.async('string');
  const embedMap = xmlParseRels(drawingRelsXml);

  const anchors = parseDrawingAnchors(drawingXml);
  const porFila = new Map();
  const maxDataRows = Math.max(0, matrix.length - 1);

  for (const a of anchors) {
    if (a.col !== imagenColIdx) continue;
    if (a.row < 1) continue;
    const filaIdx = a.row - 1;
    if (filaIdx < 0 || filaIdx >= maxDataRows) continue;
    if (porFila.has(filaIdx)) continue;

    let relTarget = embedMap[a.embedId];
    if (!relTarget) continue;
    const mediaPath = resolvePath(drawingPath, relTarget);
    const fullMedia = mediaPath.startsWith('xl/') ? mediaPath : `xl/${mediaPath}`;
    const entry = zip.file(fullMedia);
    if (!entry) continue;
    const blob = await entry.async('blob');
    const type = blob.type && blob.type.startsWith('image/') ? blob.type : mimeFromPath(fullMedia);
    porFila.set(filaIdx, new Blob([await blob.arrayBuffer()], { type }));
  }

  return porFila;
}
