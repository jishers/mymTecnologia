import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { obtenerVentaPorId } from '../models/ventas.model.js';
import {
  crearFactura,
  obtenerFacturaPorId,
  obtenerFacturaPorVenta,
  listarFacturas
} from '../models/facturas.model.js';
import { obtenerClientePorId } from '../models/clientes.model.js';
import {
  obtenerEmisorFactura,
  calcularTotalesFactura,
  dibujarFacturaEstiloSiigo
} from '../utils/facturaPdfSiigo.js';

/* CREAR FACTURA PARA UNA VENTA EXISTENTE */
export const crearFacturaParaVenta = async (req, res) => {
  try {
    const { id_venta } = req.body;

    if (!id_venta) {
      return res.status(400).json({
        mensaje: 'El campo id_venta es obligatorio'
      });
    }

    const venta = await obtenerVentaPorId(id_venta);
    if (!venta) {
      return res.status(404).json({
        mensaje: 'La venta especificada no existe'
      });
    }

    const estadoV = String(venta.estado || '').toLowerCase();
    if (estadoV !== 'pagado') {
      return res.status(400).json({
        mensaje:
          'Solo se puede facturar una venta en estado Pagado. Marca la venta como pagada primero.'
      });
    }

    if (!venta.id_cliente) {
      return res.status(400).json({
        mensaje: 'La venta debe tener un cliente asociado para generar la factura'
      });
    }

    if (!venta.total || Number(venta.total) <= 0) {
      return res.status(400).json({
        mensaje: 'La venta no tiene total calculado; no se puede facturar'
      });
    }

    const existente = await obtenerFacturaPorVenta(id_venta);
    if (existente) {
      return res.status(409).json({
        mensaje: 'Ya existe una factura para esta venta',
        factura: existente
      });
    }

    const factura = await crearFactura(id_venta, venta.total);

    res.status(201).json({
      mensaje: 'Factura creada correctamente',
      id_factura: factura.id_factura,
      numero_factura: factura.numero_factura
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al crear la factura',
      error: error.message
    });
  }
};

/* LISTAR FACTURAS */
export const listarFacturasController = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 10, 100);
    const offset = (page - 1) * limit;

    const filtros = {};
    if (req.query.estado) filtros.estado = req.query.estado;
    if (req.query.desde) filtros.desde = req.query.desde;
    if (req.query.hasta) filtros.hasta = req.query.hasta;
    if (req.query.id_factura != null && String(req.query.id_factura).trim() !== '') {
      filtros.id_factura = req.query.id_factura;
    }
    if (req.query.id_venta != null && String(req.query.id_venta).trim() !== '') {
      filtros.id_venta = req.query.id_venta;
    }
    if (
      req.query.numero_factura != null &&
      String(req.query.numero_factura).trim() !== ''
    ) {
      filtros.numero_factura = req.query.numero_factura;
    }
    if (req.query.buscar != null && String(req.query.buscar).trim() !== '') {
      filtros.buscar = String(req.query.buscar).trim();
    }

    const { facturas, total } = await listarFacturas(filtros, limit, offset);

    res.json({
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      data: facturas
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al listar facturas',
      error: error.message
    });
  }
};

/* OBTENER FACTURA POR ID (JSON) */
export const obtenerFacturaController = async (req, res) => {
  try {
    const { id } = req.params;
    const factura = await obtenerFacturaPorId(id);

    if (!factura) {
      return res.status(404).json({
        mensaje: 'Factura no encontrada'
      });
    }

    res.json(factura);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener la factura',
      error: error.message
    });
  }
};

/* DESCARGAR FACTURA EN PDF (diseño tipo factura formal / Siigo) */
export const descargarFacturaPDF = async (req, res) => {
  try {
    const { id } = req.params;
    const factura = await obtenerFacturaPorId(id);

    if (!factura) {
      return res.status(404).json({
        mensaje: 'Factura no encontrada'
      });
    }

    const venta = await obtenerVentaPorId(factura.id_venta);
    if (!venta) {
      return res.status(404).json({
        mensaje: 'La venta asociada a la factura no existe'
      });
    }

    let cliente = null;
    if (venta.id_cliente) {
      cliente = await obtenerClientePorId(venta.id_cliente);
    }

    const emisor = obtenerEmisorFactura();
    const totales = calcularTotalesFactura(venta);

    const qrBase =
      process.env.FACTURA_QR_BASE_URL ||
      process.env.VITE_APP_URL ||
      '';
    const qrPayload = qrBase
      ? `${String(qrBase).replace(/\/$/, '')}/factura/${factura.id_factura}`
      : `MYM|FACTURA|${factura.id_factura}|${emisor.prefijo}-${factura.numero_factura}|VENTA|${venta.id_venta}`;

    const qrBuffer = await QRCode.toBuffer(qrPayload, {
      width: 280,
      margin: 1,
      type: 'png',
      errorCorrectionLevel: 'M'
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename=factura_${emisor.prefijo}_${factura.numero_factura}.pdf`
    );

    const doc = new PDFDocument({
      size: 'A4',
      margin: 36,
      bufferPages: false
    });
    doc.pipe(res);

    dibujarFacturaEstiloSiigo(doc, {
      factura,
      venta,
      cliente,
      emisor,
      qrBuffer,
      totales,
      vendedorNombre: venta.nombre_vendedor ?? null
    });

    doc.end();
  } catch (error) {
    if (!res.headersSent) {
      res.status(500).json({
        mensaje: 'Error al generar la factura en PDF',
        error: error.message
      });
    }
  }
};
