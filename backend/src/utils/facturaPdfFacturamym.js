const UNIDADES = [
  '',
  'uno',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'siete',
  'ocho',
  'nueve'
];
const DECENAS = [
  '',
  '',
  'veinte',
  'treinta',
  'cuarenta',
  'cincuenta',
  'sesenta',
  'setenta',
  'ochenta',
  'noventa'
];
const CENTENAS = [
  '',
  'ciento',
  'doscientos',
  'trescientos',
  'cuatrocientos',
  'quinientos',
  'seiscientos',
  'setecientos',
  'ochocientos',
  'novecientos'
];

function de0a99(n) {
  if (n < 10) return UNIDADES[n];
  if (n === 10) return 'diez';
  if (n === 11) return 'once';
  if (n === 12) return 'doce';
  if (n === 13) return 'trece';
  if (n === 14) return 'catorce';
  if (n === 15) return 'quince';
  if (n < 20) return `dieci${UNIDADES[n - 10]}`;
  if (n === 20) return 'veinte';
  if (n < 30) return `veinti${UNIDADES[n - 20]}`;
  const d = Math.floor(n / 10);
  const u = n % 10;
  return u ? `${DECENAS[d]} y ${UNIDADES[u]}` : DECENAS[d];
}

function de0a999(n) {
  if (n === 0) return '';
  if (n === 100) return 'cien';
  if (n < 100) return de0a99(n);
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const pref = CENTENAS[c];
  return resto ? `${pref} ${de0a99(resto)}`.trim() : pref;
}

function milesMillones(n) {
  if (n === 0) return '';
  if (n === 1) return 'mil';
  return `${de0a999(n)} mil`.trim();
}

export function numeroAPalabrasPesos(valor) {
  const entero = Math.round(Number(valor));
  if (!Number.isFinite(entero) || entero < 0) return '';
  if (entero === 0) return 'Cero pesos M/Cte.';

  let resto = entero;
  const millones = Math.floor(resto / 1_000_000);
  resto %= 1_000_000;
  const miles = Math.floor(resto / 1000);
  const unidades = resto % 1000;

  const partes = [];
  if (millones === 1) partes.push('un millón');
  else if (millones > 1) partes.push(`${de0a999(millones)} millones`);

  if (miles > 0) partes.push(milesMillones(miles));
  if (unidades > 0) partes.push(de0a999(unidades));

  const texto = partes.join(' ').replace(/\s+/g, ' ').trim();
  const cap = texto.charAt(0).toUpperCase() + texto.slice(1);
  return `${cap} pesos M/Cte.`;
}

export function obtenerEmisorFactura() {
  return {
    razon_social:
      process.env.FACTURA_EMISOR_RAZON_SOCIAL || 'MYM TECHNOLOGY S.A.S.',
    nit: process.env.FACTURA_EMISOR_NIT || '900.000.000-1',
    direccion:
      process.env.FACTURA_EMISOR_DIRECCION || 'Bogotá D.C., Colombia',
    telefono: process.env.FACTURA_EMISOR_TELEFONO || '',
    email: process.env.FACTURA_EMISOR_EMAIL || '',
    regimen_texto:
      process.env.FACTURA_EMISOR_REGIMEN ||
      'Responsable de IVA — No somos autorretenedores — Régimen general.',
    prefijo: process.env.FACTURA_PREFIJO || 'FEV',
    resolucion_numero: process.env.FACTURA_RESOLUCION_NUMERO || '',
    resolucion_rango: process.env.FACTURA_RESOLUCION_RANGO || '',
    resolucion_vigencia: process.env.FACTURA_RESOLUCION_VIGENCIA || '',
    vendedor_nombre: process.env.FACTURA_VENDEDOR || '',
    centro_costo: process.env.FACTURA_CENTRO_COSTO || '1',
    software_proveedor:
      process.env.FACTURA_SOFTWARE_PROVEEDOR || 'MYM',
    software_nit: process.env.FACTURA_SOFTWARE_NIT || ''
  };
}

export function formatearCOP(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return '0,00';
  return x.toLocaleString('es-CO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/** Precio de lista unitario antes del descuento (misma lógica que el detalle de venta en el panel). */
export function precioListaUnitarioLineaVenta(precioUnitCobrado, descuentoPct) {
  const pu = Number(precioUnitCobrado) || 0;
  const d = Math.min(100, Math.max(0, Number(descuentoPct) || 0));
  if (d <= 0 || d >= 100) return Math.round(pu * 100) / 100;
  return Math.round((pu / (1 - d / 100)) * 100) / 100;
}

/** Valor monetario del descuento en la línea: (lista × cant) − subtotal */
export function valorDescuentoLinea(item) {
  const cant = Number(item.cantidad) || 0;
  const sub = Number(item.subtotal) || 0;
  const listaU = precioListaUnitarioLineaVenta(item.precio_unitario, item.descuento_pct);
  const bruto = Math.round(listaU * cant * 100) / 100;
  const raw = Math.round((bruto - sub) * 100) / 100;
  return Math.max(0, raw);
}

export function calcularTotalesFactura(venta) {
  const detalle = venta.detalle || [];
  const sumaLineas = detalle.reduce(
    (s, it) => s + Number(it.subtotal || 0),
    0
  );
  const sumaRedondeada = Math.round(sumaLineas * 100) / 100;

  const ivaPct = Number(process.env.FACTURA_IVA_PORCENTAJE ?? 19);
  const incluyeIva = !['false', '0', 'no'].includes(
    String(process.env.FACTURA_PRECIOS_INCLUYEN_IVA ?? 'true').toLowerCase()
  );

  let baseGravable;
  let iva;
  let totalConIva;

  if (incluyeIva) {
    const divisor = 1 + ivaPct / 100;
    baseGravable = Math.round((sumaRedondeada / divisor) * 100) / 100;
    iva = Math.round((sumaRedondeada - baseGravable) * 100) / 100;
    totalConIva = sumaRedondeada;
  } else {
    baseGravable = sumaRedondeada;
    iva = Math.round(baseGravable * (ivaPct / 100) * 100) / 100;
    totalConIva = Math.round((baseGravable + iva) * 100) / 100;
  }

  const retePct = Number(process.env.FACTURA_RETEFUENTE_PORC ?? 0);
  const retefte =
    retePct > 0
      ? Math.round(baseGravable * (retePct / 100) * 100) / 100
      : 0;
  const totalPagar = Math.round((totalConIva - retefte) * 100) / 100;

  return {
    baseGravable,
    iva,
    ivaPct,
    retefte,
    retePct,
    totalPagar,
    totalConIva,
    preciosIncluyenIva: incluyeIva
  };
}

function dibujarCelda(doc, x, y, w, h, texto, opts = {}) {
  const {
    bold = false,
    size = 8,
    fill = null,
    align = 'left',
    valign = 'top'
  } = opts;
  doc.save();
  if (fill) {
    doc.fillColor(fill).rect(x, y, w, h).fill();
  }
  doc.strokeColor('#bfbfbf').lineWidth(0.5).rect(x, y, w, h).stroke();
  doc.fillColor('#000000');
  doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size);
  const pad = 4;
  let ty = y + pad;
  if (valign === 'middle') {
    const hText = doc.heightOfString(texto || '', { width: w - pad * 2 });
    ty = y + (h - hText) / 2;
  }
  doc.text(texto || '', x + pad, ty, {
    width: w - pad * 2,
    align,
    lineGap: 1
  });
  doc.restore();
}

export function dibujarFacturaFacturamym(doc, {
  factura,
  venta,
  cliente,
  emisor,
  qrBuffer,
  totales,
  vendedorNombre = null
}) {
  const pageW = doc.page.width;
  const pageH = doc.page.height;
  const m = 36;
  const innerW = pageW - m * 2;

  const nombreCliente = cliente
    ? `${cliente.nombre_cliente || ''} ${cliente.apellido_cliente || ''}`.trim()
    : 'Consumidor final';
  const docCliente = cliente
    ? `${cliente.tipo_documento || ''} ${cliente.numero_documento || ''}`.trim()
    : '—';
  const correoC = cliente?.correo || '';
  const telC = cliente?.telefono || '';
  const dirC = cliente?.direccion || '';
  const ciudadCliente = cliente?.ciudad != null ? String(cliente.ciudad).trim() : '';
  const ciudadDefecto = (process.env.FACTURA_CLIENTE_CIUDAD_DEFECTO || '').trim();
  const ciudadC =
    ciudadCliente ||
    ciudadDefecto ||
    '—';
  const vendedorMostrar =
    (vendedorNombre != null && String(vendedorNombre).trim()) ||
    (emisor.vendedor_nombre != null && String(emisor.vendedor_nombre).trim()) ||
    '—';

  const numFacturaDisplay = `${emisor.prefijo} ${factura.numero_factura}`;
  const fechaGen = factura.fecha_emision
    ? new Date(factura.fecha_emision)
    : new Date();
  const strGen = fechaGen.toLocaleString('es-CO', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const strVenc = fechaGen.toLocaleDateString('es-CO');

  const metodo = String(venta.metodo_pago || '').toLowerCase();
  const formaPago =
    metodo === 'efectivo' ? 'Contado (Efectivo)' : 'Contado (Otros medios)';
  const medioPago =
    venta.metodo_pago ||
    (metodo === 'transferencia'
      ? 'Transferencia'
      : metodo === 'tarjeta'
        ? 'Tarjeta'
        : 'Efectivo');

  let y = m;

  /* ——— Cabecera: marca + emisor + QR ——— */
  doc.save();
  doc.fillColor('#1e40af').rect(m, y, 100, 52).fill();
  doc.strokeColor('#1e3a8a').rect(m, y, 100, 52).stroke();
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(14).text('MYM', m + 8, y + 10, {
    width: 84
  });
  doc.font('Helvetica').fontSize(6).text('Tecnología', m + 8, y + 30, { width: 84 });
  doc.restore();
  doc.fillColor('#111111');

  const cx = m + 110;
  const cw = innerW - 110 - 108;
  doc
    .fillColor('#111')
    .font('Helvetica-Bold')
    .fontSize(11)
    .text(emisor.razon_social, cx, y, { width: cw });
  doc.font('Helvetica').fontSize(8);
  let yEm = y + 16;
  doc.text(emisor.direccion, cx, yEm, { width: cw });
  yEm += 12;
  const contacto = [emisor.telefono, emisor.email].filter(Boolean).join(' · ');
  if (contacto) {
    doc.text(contacto, cx, yEm, { width: cw });
    yEm += 10;
  }
  doc.fontSize(7).fillColor('#333').text(emisor.regimen_texto, cx, yEm, { width: cw });

  if (qrBuffer) {
    doc.image(qrBuffer, pageW - m - 100, y, { width: 100, height: 100 });
  }

  y = m + 100 + 16;

  /* ——— Cliente (izq) + caja factura (der) ——— */
  const colW = (innerW - 8) / 2;
  const leftX = m;
  const rightX = m + colW + 8;
  const boxH = 22;

  const filasCliente = [
    ['Cliente', nombreCliente],
    ['NIT / Documento', docCliente],
    ['Correo', correoC || '—'],
    ['Dirección', dirC || '—'],
    ['Ciudad', ciudadC],
    ['Teléfono', telC || '—'],
    ['Vendedor', vendedorMostrar],
    ['Centro costo', emisor.centro_costo]
  ];

  let yGrid = y;
  for (let i = 0; i < filasCliente.length; i++) {
    const [lab, val] = filasCliente[i];
    dibujarCelda(doc, leftX, yGrid, colW * 0.36, boxH, lab, {
      bold: true,
      size: 7,
      fill: '#f3f4f6',
      valign: 'middle'
    });
    dibujarCelda(doc, leftX + colW * 0.36, yGrid, colW * 0.64, boxH, val, {
      size: 8,
      valign: 'middle'
    });
    yGrid += boxH;
  }

  /* Caja FACTURA DE VENTA */
  let yF = y;
  dibujarCelda(doc, rightX, yF, colW, 26, 'FACTURA DE VENTA', {
    bold: true,
    size: 11,
    fill: '#e5e7eb',
    align: 'center',
    valign: 'middle'
  });
  yF += 26;
  dibujarCelda(doc, rightX, yF, colW * 0.45, boxH, 'Número', {
    bold: true,
    size: 7,
    fill: '#f3f4f6',
    valign: 'middle'
  });
  dibujarCelda(doc, rightX + colW * 0.45, yF, colW * 0.55, boxH, numFacturaDisplay, {
    size: 9,
    bold: true,
    valign: 'middle'
  });
  yF += boxH;
  dibujarCelda(doc, rightX, yF, colW * 0.45, boxH, 'Generación', {
    bold: true,
    size: 7,
    fill: '#f3f4f6',
    valign: 'middle'
  });
  dibujarCelda(doc, rightX + colW * 0.45, yF, colW * 0.55, boxH, strGen, {
    size: 7,
    valign: 'middle'
  });
  yF += boxH;
  dibujarCelda(doc, rightX, yF, colW * 0.45, boxH, 'Vencimiento', {
    bold: true,
    size: 7,
    fill: '#f3f4f6',
    valign: 'middle'
  });
  dibujarCelda(doc, rightX + colW * 0.45, yF, colW * 0.55, boxH, strVenc, {
    size: 8,
    valign: 'middle'
  });
  yF += boxH;
  if (emisor.resolucion_numero) {
    dibujarCelda(doc, rightX, yF, colW, boxH, `Resolución: ${emisor.resolucion_numero}`, {
      size: 7,
      valign: 'middle'
    });
    yF += boxH;
  }
  if (emisor.resolucion_rango) {
    dibujarCelda(doc, rightX, yF, colW, boxH, `Rango: ${emisor.resolucion_rango}`, {
      size: 7,
      valign: 'middle'
    });
    yF += boxH;
  }
  if (emisor.resolucion_vigencia) {
    dibujarCelda(doc, rightX, yF, colW, boxH, `Vigencia: ${emisor.resolucion_vigencia}`, {
      size: 7,
      valign: 'middle'
    });
    yF += boxH;
  }

  y = Math.max(yGrid, yF) + 12;

  /* ——— Tabla detalle (unidad, cantidades, lista, dto, unitario cobrado, total) ——— */
  const cols = [0.09, 0.26, 0.06, 0.06, 0.11, 0.07, 0.11, 0.12, 0.12];
  const headers = [
    'Código',
    'Descripción',
    'Und.',
    'Cant.',
    'V. lista',
    '% Dto.',
    'V. unit.',
    'Dto. $',
    'Total'
  ];
  const padCelda = 4;
  const headerH = 22;

  let x0 = m;
  doc.font('Helvetica-Bold').fontSize(7);
  for (let i = 0; i < cols.length; i++) {
    const w = innerW * cols[i];
    dibujarCelda(doc, x0, y, w, headerH, headers[i], {
      bold: true,
      size: 7,
      fill: '#e5e7eb',
      align: i >= 2 ? 'right' : 'left',
      valign: 'middle'
    });
    x0 += w;
  }
  y += headerH;

  doc.font('Helvetica').fontSize(7);
  let totalDescuentosPesos = 0;

  for (const item of venta.detalle || []) {
    const codigo = String(item.id_producto || '').padStart(6, '0');
    const desc = item.nombre_producto || '—';
    const unid = item.unidad_medida || 'und';
    const cant = String(item.cantidad ?? '');
    const dtoPct = Number(item.descuento_pct) || 0;
    const listaU = precioListaUnitarioLineaVenta(item.precio_unitario, item.descuento_pct);
    const vuNum = Number(item.precio_unitario) || 0;
    const dtoPesos = valorDescuentoLinea(item);
    if (dtoPct > 0 && dtoPesos > 0) totalDescuentosPesos += dtoPesos;

    const strLista = formatearCOP(listaU);
    const strDtoPct = dtoPct > 0 ? `${dtoPct.toFixed(2).replace(/\.?0+$/, '')}%` : '—';
    const strVu = formatearCOP(vuNum);
    const strDtoPesos = dtoPct > 0 ? formatearCOP(dtoPesos) : '—';
    const strVt = formatearCOP(item.subtotal);

    const wDesc = innerW * cols[1];
    doc.font('Helvetica').fontSize(7);
    const hTextoDesc = doc.heightOfString(desc, { width: wDesc - padCelda * 2 });
    const rowH = Math.min(Math.max(20, hTextoDesc + padCelda * 2), 72);

    const celdas = [
      codigo,
      desc,
      unid,
      cant,
      strLista,
      strDtoPct,
      strVu,
      strDtoPesos,
      strVt
    ];

    x0 = m;
    for (let i = 0; i < cols.length; i++) {
      const w = innerW * cols[i];
      const texto = celdas[i];
      const align = i >= 2 ? 'right' : 'left';
      const valign = i === 1 ? 'top' : 'middle';
      const opts = { size: 7, align, valign };
      if (i === 1) {
        doc.save();
        doc.strokeColor('#bfbfbf').lineWidth(0.5).rect(x0, y, w, rowH).stroke();
        doc.fillColor('#000000');
        doc.font('Helvetica').fontSize(7);
        const ty = y + padCelda;
        doc.text(texto || '', x0 + padCelda, ty, {
          width: w - padCelda * 2,
          height: Math.max(8, rowH - padCelda * 2),
          align: 'left',
          lineGap: 1,
          ellipsis: true
        });
        doc.restore();
      } else {
        dibujarCelda(doc, x0, y, w, rowH, texto, opts);
      }
      x0 += w;
    }
    y += rowH;
  }

  y += 8;

  if (totalDescuentosPesos > 0.005) {
    doc.font('Helvetica').fontSize(8).fillColor('#333');
    doc.text(
      `Total descuentos aplicados: $ ${formatearCOP(totalDescuentosPesos)}`,
      m,
      y,
      { width: innerW }
    );
    y += 14;
  }

  /* ——— Totales derecha ——— */
  const tw = 200;
  const tx = pageW - m - tw;
  const th = 18;
  const labelSubtotal = totales.preciosIncluyenIva
    ? 'Subtotal sin IVA'
    : 'Subtotal (base gravable)';
  const tRows = [
    [labelSubtotal, formatearCOP(totales.baseGravable)],
    [`IVA (${totales.ivaPct}%)`, formatearCOP(totales.iva)],
    ['RTEFTE', formatearCOP(totales.retefte)],
    ['Total a pagar', `$ ${formatearCOP(totales.totalPagar)}`]
  ];
  for (let i = 0; i < tRows.length; i++) {
    const [lab, val] = tRows[i];
    const bold = i === tRows.length - 1;
    dibujarCelda(doc, tx, y, tw * 0.45, th, lab, {
      bold,
      size: bold ? 9 : 8,
      fill: '#f9fafb',
      valign: 'middle'
    });
    dibujarCelda(doc, tx + tw * 0.45, y, tw * 0.55, th, val, {
      bold,
      size: bold ? 10 : 8,
      align: 'right',
      valign: 'middle'
    });
    y += th;
  }

  y += 14;

  /* ——— Condición pago + letras + obs ——— */
  doc
    .fillColor('#111')
    .font('Helvetica-Bold')
    .fontSize(9)
    .text('CONDICIÓN DE PAGO', m, y);
  y += 12;
  doc.font('Helvetica').fontSize(8);
  doc.text(`${formaPago} — Medio: ${medioPago}`, m, y, { width: innerW - 80 });
  doc.text(`Total documento: $ ${formatearCOP(totales.totalPagar)}`, m, y + 12, {
    width: innerW - 80
  });
  y += 32;

  doc.font('Helvetica-Bold').fontSize(9).text('VALOR EN LETRAS', m, y);
  y += 11;
  doc.font('Helvetica').fontSize(8).text(numeroAPalabrasPesos(totales.totalPagar), m, y, {
    width: innerW - 80
  });
  y += 22;

  doc.font('Helvetica-Bold').fontSize(9).text('OBSERVACIONES', m, y);
  y += 11;
  doc.rect(m, y, innerW - 80, 40).stroke('#bfbfbf');
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#666')
    .text(
      'Comprobante interno. Sin integración DIAN/CUFE.',
      m + 6,
      y + 6,
      { width: innerW - 92 }
    );

  const pie = [emisor.software_proveedor, emisor.software_nit]
    .filter(Boolean)
    .join(' — NIT: ');
  if (pie) {
    doc.save();
    doc.translate(pageW - 14, pageH / 2 + 120);
    doc.rotate(-90);
    doc.font('Helvetica').fontSize(6).fillColor('#888').text(`por ${pie}`, 0, 0);
    doc.restore();
  }

  doc
    .font('Helvetica')
    .fontSize(7)
    .fillColor('#999')
    .text(
      `ID venta: ${venta.id_venta} · Factura #${factura.numero_factura} · Estado: ${factura.estado}`,
      m,
      pageH - m - 14,
      { align: 'center', width: innerW }
    );
}
