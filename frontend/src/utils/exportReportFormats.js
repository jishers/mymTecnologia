import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { buildCsv, downloadCsvFile } from './exportCsv.js';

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

export function downloadXlsxReport(filename, headers, keys, rows) {
  const { body } = matrixForExport(headers, keys, rows);
  const aoa = [headers, ...body];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Reporte');
  const name = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(wb, name);
}

export function downloadPdfReport(filename, title, headers, keys, rows) {
  const { body } = matrixForExport(headers, keys, rows);
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(String(title || 'Reporte'), 14, 14);
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const meta = `Generado: ${new Date().toLocaleString('es-CO')}`;
  doc.text(meta, 14, 19);

  const tableBody = body.map((line) =>
    line.map((cell) => (cell === '' || cell == null ? '—' : String(cell)))
  );

  autoTable(doc, {
    startY: 23,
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

  const name = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  doc.save(name);
}

export function downloadCsvReport(filename, headers, keys, rows) {
  const formatted = rows.map((row) => {
    const o = {};
    for (const k of keys) {
      const v = row[k];
      if (v == null || v === '') o[k] = '';
      else if (typeof v === 'number' && Number.isFinite(v)) o[k] = v;
      else o[k] = formatReportCell(v);
    }
    return o;
  });
  const csv = buildCsv(headers, keys, formatted);
  const name = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  downloadCsvFile(name, csv);
}
