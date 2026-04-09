function parseMeta(descripcion) {
  if (descripcion == null || descripcion === '') return null;
  if (typeof descripcion === 'object' && !Array.isArray(descripcion)) return descripcion;
  const s = String(descripcion).trim();
  if (!s.startsWith('{') && !s.startsWith('[')) return { _textoPlano: s };
  try {
    return JSON.parse(s);
  } catch {
    return { _textoPlano: s };
  }
}

function fmtRangoFechas(desde, hasta) {
  if (desde && hasta) return `del ${desde} al ${hasta}`;
  if (desde || hasta) return desde || hasta || '';
  return null;
}

function etiquetaFormatoArchivo(formato) {
  const f = String(formato || '').toLowerCase();
  if (f === 'xlsx') return 'Excel (.xlsx)';
  if (f === 'pdf') return 'PDF';
  if (f === 'csv') return 'CSV';
  return formato || 'archivo';
}

export function resumenLegibleOperacion(row) {
  const tipoArch = String(row.tipo_archivo || '');
  const tipoOp = String(row.tipo_operacion || '');
  const meta = parseMeta(row.descripcion);
  const nRegs = row.registros_afectados;

  if (meta?._textoPlano) {
    const t = meta._textoPlano;
    if (/Registro de venta con ID/i.test(t)) {
      const m = t.match(/ID\s+(\d+)/i);
      return {
        titulo: m ? `Venta #${m[1]}` : t
      };
    }
    if (/Registro de compra con ID/i.test(t)) {
      const m = t.match(/ID\s+(\d+)/i);
      return {
        titulo: m ? `Compra #${m[1]}` : t
      };
    }
    return { titulo: t.length > 280 ? `${t.slice(0, 280)}…` : t };
  }

  if (!meta || typeof meta !== 'object') {
    return { titulo: '—' };
  }

  if (meta.origen === 'plantilla_productos' || tipoArch === 'PRODUCTOS_CSV') {
    const ok = meta.insertados;
    const bad = meta.fallidos;
    let titulo = 'Importación de productos desde plantilla (archivo CSV o Excel).';
    if (ok != null || bad != null) {
      titulo = `Se crearon ${ok ?? 0} producto(s) en el inventario.`;
      if (bad > 0) {
        titulo += ` ${bad} fila(s) tuvieron errores y no se importaron.`;
      }
    }
    const errs = Array.isArray(meta.muestra_errores) ? meta.muestra_errores : [];
    const subtitulo =
      errs.length > 0
        ? `Ejemplos de error: ${errs
            .slice(0, 2)
            .map((e) => `fila ${e.linea}: ${e.mensaje}`)
            .join(' · ')}`
        : undefined;
    return { titulo, subtitulo };
  }

  if (
    meta.origen === 'reportes_mym' ||
    meta.tipo_reporte ||
    tipoArch.startsWith('REPORTE_')
  ) {
    const nombre = meta.tipo_label || meta.tipo_reporte || 'Datos';
    let formatoCodigo = meta.formato;
    if (!formatoCodigo && tipoArch === 'REPORTE_XLSX') formatoCodigo = 'xlsx';
    if (!formatoCodigo && tipoArch === 'REPORTE_PDF') formatoCodigo = 'pdf';
    if (!formatoCodigo && tipoArch === 'REPORTE_CSV') formatoCodigo = 'csv';
    const fmt = etiquetaFormatoArchivo(formatoCodigo);
    const rango = fmtRangoFechas(meta.fecha_desde, meta.fecha_hasta);
    let titulo = `Reporte «${nombre}» (${fmt}).`;
    if (rango) {
      titulo += ` ${rango}.`;
    } else if (meta.tipo_reporte === 'inventario' || nombre.toLowerCase().includes('inventario')) {
      titulo += ' Corte al exportar.';
    }
    if (nRegs != null && nRegs !== '') {
      titulo += ` ${nRegs} fila(s).`;
    }
    return { titulo };
  }

  if (meta.origen === 'semilla_demo') {
    return {
      titulo: `Reporte «${meta.tipo_label || meta.tipo_reporte || '—'}» (datos iniciales).`
    };
  }

  const partes = [];
  if (meta.tipo_label) partes.push(`Tipo: ${meta.tipo_label}`);
  if (meta.formato) partes.push(`Formato: ${etiquetaFormatoArchivo(meta.formato)}`);
  const r = fmtRangoFechas(meta.fecha_desde, meta.fecha_hasta);
  if (r) partes.push(`Período: ${r}`);
  if (partes.length) {
    return { titulo: partes.join('. ') + '.' };
  }

  return {
    titulo:
      tipoOp === 'IMPORTACION'
        ? 'Importación.'
        : tipoOp === 'EXPORTACION'
          ? 'Exportación.'
          : 'Registro.'
  };
}
