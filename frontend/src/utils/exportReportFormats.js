import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { buildCsv, downloadCsvFile, escapeCsvCell } from './exportCsv.js';

export function formatReportCell(value) {
  if (value == null || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    try {
      return new Date(s).toLocaleString('es-CO', {
        dateStyle: 'short',
        timeStyle: 'short'
      });
    } catch {
      return s;
    }
  }
  return s;
}

function matrixForExport(headers, keys, rows) {
  const body = rows.map((row) =>
    keys.map((k) => {
      const v = row[k];
      if (v == null || v === '') return '';
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      return formatReportCell(v);
    })
  );
  return { headers, body };
}

function buildMetaRows(meta) {
  if (!meta) return [];
  const rows = [];
  if (meta.companyName) rows.push([`Empresa: ${meta.companyName}`]);
  if (meta.reportTitle) rows.push([`Reporte: ${meta.reportTitle}`]);
  if (meta.period) rows.push([`Período: ${meta.period}`]);
  if (meta.generatedOn) rows.push([`Generado: ${meta.generatedOn}`]);
  if (rows.length > 0) rows.push([]);
  return rows;
}

/** Descarga en respuesta a un clic explícito (evita bloqueo tras async). */
export function downloadBlobAsFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildXlsxReportBlob(headers, keys, rows, meta) {
  const { body } = matrixForExport(headers, keys, rows);
  const aoa = [...buildMetaRows(meta), headers, ...body];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Reporte');
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
}

export function downloadXlsxReport(filename, headers, keys, rows, meta) {
  const blob = buildXlsxReportBlob(headers, keys, rows, meta);
  const name = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  downloadBlobAsFile(blob, name);
}

function buildPdfDocument(title, headers, keys, rows, meta) {
  const { body } = matrixForExport(headers, keys, rows);
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });
  doc.setTextColor(15, 23, 42);

  let cursorY = 14;
  if (meta?.companyName) {
    doc.setFontSize(14);
    doc.text(String(meta.companyName), 14, cursorY);
    cursorY += 6;
  }

  doc.setFontSize(12);
  doc.text(String(meta?.reportTitle || title || 'Reporte'), 14, cursorY);
  cursorY += 6;

  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  if (meta?.period) {
    doc.text(`Período: ${meta.period}`, 14, cursorY);
    cursorY += 4;
  }
  const generatedOn = meta?.generatedOn || new Date().toLocaleString('es-CO');
  doc.text(`Generado: ${generatedOn}`, 14, cursorY);
  cursorY += 5;

  const tableBody = body.map((line) =>
    line.map((cell) => (cell === '' || cell == null ? '—' : String(cell)))
  );

  autoTable(doc, {
    startY: cursorY + 4,
    head: [headers],
    body: tableBody,
    styles: {
      fontSize: 7,
      cellPadding: 1.2,
      overflow: 'linebreak',
      cellWidth: 'wrap'
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: 255,
      fontStyle: 'bold'
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 10, right: 10 },
    horizontalPageBreak: true,
    tableWidth: 'auto'
  });

  return doc;
}

export function buildPdfReportBlob(title, headers, keys, rows, meta) {
  return buildPdfDocument(title, headers, keys, rows, meta).output('blob');
}

export function downloadPdfReport(filename, title, headers, keys, rows, meta) {
  const doc = buildPdfDocument(title, headers, keys, rows, meta);
  const name = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  doc.save(name);
}

function formatRowsForCsv(keys, rows) {
  return rows.map((row) => {
    const o = {};
    for (const k of keys) {
      const v = row[k];
      if (v == null || v === '') o[k] = '';
      else if (typeof v === 'number' && Number.isFinite(v)) o[k] = v;
      else o[k] = formatReportCell(v);
    }
    return o;
  });
}

export function downloadCsvReport(filename, headers, keys, rows, meta) {
  const formatted = formatRowsForCsv(keys, rows);
  const csv = buildCsvReportCsv(headers, keys, formatted, meta);
  const name = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  downloadCsvFile(name, csv);
}

export function buildCsvReportBlob(headers, keys, rows, meta) {
  const formatted = formatRowsForCsv(keys, rows);
  const csv = buildCsvReportCsv(headers, keys, formatted, meta);
  const bom = '\uFEFF';
  return new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
}

function buildCsvReportCsv(headers, columnKeys, rows, meta) {
  const lines = [];
  if (meta?.companyName) lines.push([`Empresa: ${meta.companyName}`]);
  if (meta?.reportTitle) lines.push([`Reporte: ${meta.reportTitle}`]);
  if (meta?.period) lines.push([`Período: ${meta.period}`]);
  if (meta?.generatedOn) lines.push([`Generado: ${meta.generatedOn}`]);
  if (lines.length > 0) lines.push([]);
  lines.push(headers);
  for (const row of rows) {
    lines.push(columnKeys.map((k) => row[k]));
  }
  return lines.map((cells) => cells.map(escapeCsvCell).join(',')).join('\r\n');
}

function buildMultiSheetWorkbook(sheets, meta) {
  const wb = XLSX.utils.book_new();
  const used = new Set();
  for (let i = 0; i < sheets.length; i++) {
    const s = sheets[i];
    const { body } = matrixForExport(s.headers, s.keys, s.rows);
    const aoa = [...buildMetaRows(meta), s.headers, ...body];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    let sheetName = String(s.sheetName || `Hoja${i + 1}`)
      .trim()
      .slice(0, 31)
      .replace(/[:\\/?*[\]]/g, '_');
    if (!sheetName) sheetName = `Hoja${i + 1}`;
    let unique = sheetName;
    let n = 2;
    while (used.has(unique)) {
      const suffix = `_${n}`;
      unique = `${sheetName.slice(0, 31 - suffix.length)}${suffix}`;
      n += 1;
    }
    used.add(unique);
    XLSX.utils.book_append_sheet(wb, ws, unique);
  }
  return wb;
}

export function buildXlsxMultiSheetBlob(sheets, meta) {
  const wb = buildMultiSheetWorkbook(sheets, meta);
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
}

export function downloadXlsxMultiSheetReport(filename, sheets, meta) {
  const wb = buildMultiSheetWorkbook(sheets, meta);
  const name = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(wb, name);
}

function buildPdfConsolidatedDocument(mainTitle, sections, meta) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });
  doc.setTextColor(15, 23, 42);

  let cursorY = 14;
  if (meta?.companyName) {
    doc.setFontSize(14);
    doc.text(String(meta.companyName), 14, cursorY);
    cursorY += 6;
  }

  doc.setFontSize(12);
  doc.text(String(meta?.reportTitle || mainTitle || 'Reporte'), 14, cursorY);
  cursorY += 6;

  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  if (meta?.period) {
    doc.text(`Período: ${meta.period}`, 14, cursorY);
    cursorY += 4;
  }
  const generatedOn = meta?.generatedOn || new Date().toLocaleString('es-CO');
  doc.text(`Generado: ${generatedOn}`, 14, cursorY);

  const tableOpts = {
    styles: {
      fontSize: 7,
      cellPadding: 1.2,
      overflow: 'linebreak',
      cellWidth: 'wrap'
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: 255,
      fontStyle: 'bold'
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 10, right: 10 },
    horizontalPageBreak: true,
    tableWidth: 'auto'
  };

  let startY = cursorY + 6;
  for (const sec of sections) {
    if (startY > 175) {
      doc.addPage();
      startY = 16;
    }
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    doc.text(String(sec.title), 14, startY);
    startY += 5;

    const { body } = matrixForExport(sec.headers, sec.keys, sec.rows);
    const tableBody = body.map((line) =>
      line.map((cell) => (cell === '' || cell == null ? '—' : String(cell)))
    );
    const head = [sec.headers];
    const bodyFinal =
      tableBody.length > 0 ? tableBody : [sec.headers.map(() => '—')];

    autoTable(doc, {
      ...tableOpts,
      startY,
      head,
      body: bodyFinal
    });
    startY = doc.lastAutoTable.finalY + 12;
  }

  return doc;
}

export function buildPdfConsolidatedBlob(mainTitle, sections, meta) {
  return buildPdfConsolidatedDocument(mainTitle, sections, meta).output('blob');
}

export function downloadPdfConsolidatedReport(filename, mainTitle, sections, meta) {
  const doc = buildPdfConsolidatedDocument(mainTitle, sections, meta);
  const name = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  doc.save(name);
}

export function buildCsvConsolidatedBlob(sections, meta) {
  const parts = [];
  if (meta?.companyName) parts.push(`Empresa: ${meta.companyName}`);
  if (meta?.reportTitle) parts.push(`Reporte: ${meta.reportTitle}`);
  if (meta?.period) parts.push(`Período: ${meta.period}`);
  if (meta?.generatedOn) parts.push(`Generado: ${meta.generatedOn}`);
  if (parts.length > 0) parts.push('');
  for (const sec of sections) {
    parts.push(`=== ${sec.title} ===`);
    const formatted = formatRowsForCsv(sec.keys, sec.rows);
    parts.push(buildCsv(sec.headers, sec.keys, formatted));
    parts.push('');
  }
  const csv = parts.join('\r\n');
  const bom = '\uFEFF';
  return new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
}

export function downloadCsvConsolidatedReport(filename, sections, meta) {
  const blob = buildCsvConsolidatedBlob(sections, meta);
  const name = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  downloadBlobAsFile(blob, name);
}
