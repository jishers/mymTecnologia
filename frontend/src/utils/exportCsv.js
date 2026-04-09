export function escapeCsvCell(value) {
  if (value == null) return '';
  const s = String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCsv(headers, columnKeys, rows) {
  const line = (cells) => cells.map(escapeCsvCell).join(',');
  const lines = [line(headers)];
  for (const row of rows) {
    lines.push(line(columnKeys.map((k) => row[k])));
  }
  return lines.join('\r\n');
}

export function downloadCsvFile(filename, csvContent) {
  const bom = '\uFEFF';
  const blob = new Blob([bom + csvContent], {
    type: 'text/csv;charset=utf-8;'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
