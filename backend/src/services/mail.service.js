import nodemailer from 'nodemailer';

function crearTransportador() {
  const host = process.env.MAIL_HOST?.trim();
  const user = process.env.MAIL_USER?.trim();
  const pass = process.env.MAIL_PASS?.trim();
  if (!host || !user || !pass) {
    return null;
  }
  const port = Number(process.env.MAIL_PORT || 587);
  const secure =
    process.env.MAIL_SECURE === 'true' || String(port) === '465';
  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 20_000,
    greetingTimeout: 20_000
  });
}

export function correoTransaccionalConfigurado() {
  return crearTransportador() !== null;
}

/** Escribe en stdout de forma explícita (algunos entornos no muestran bien solo console.log). */
export function escribirCodigoVerificacionEnTerminal({
  titulo,
  correoDestino,
  codigo,
  nota
}) {
  const lineas = [
    '',
    '================================================================',
    `  MYM TECNOLOGÍA — ${titulo}`,
    `  Correo: ${correoDestino}`,
    `  CODIGO: ${codigo}`,
    nota ? `  (${nota})` : null,
    '================================================================',
    ''
  ]
    .filter(Boolean)
    .join('\n');
  try {
    process.stdout.write(lineas.endsWith('\n') ? lineas : `${lineas}\n`);
  } catch (_e) {
    // último recurso
    console.error(`[MYM] CODIGO ${titulo}:`, codigo, 'correo:', correoDestino);
  }
}

function esEntornoDesarrollo() {
  return process.env.NODE_ENV !== 'production';
}

/** Sin SMTP: el código se escribe solo con escribirCodigoVerificacionEnTerminal (stdout). */
function enviarSoloLogConsola(correoDestino, codigo, _motivo) {
  escribirCodigoVerificacionEnTerminal({
    titulo: 'Recuperación contraseña',
    correoDestino,
    codigo
  });
}

/**
 * Envía el código por correo si hay SMTP y el envío tiene éxito.
 * Si no hay SMTP o falla el envío → escribe el código en la terminal del backend y devuelve 'consola'.
 */
export async function enviarCodigoRecuperacionContrasena(
  correoDestino,
  codigo,
  nombreUsuario
) {
  const asunto =
    process.env.MAIL_ASUNTO_RECUPERACION ||
    'Código para restablecer contraseña — MYM Tecnología';
  const remitente = (
    process.env.MAIL_FROM || `"MYM Tecnología" <${process.env.MAIL_USER?.trim()}>`
  ).trim();
  const saludo = nombreUsuario ? `Hola ${nombreUsuario},` : 'Hola,';
  const texto = `${saludo}

Su código de verificación es: ${codigo}

Este código vence en 15 minutos. Si no solicitó restablecer la contraseña, ignore este mensaje.

— MYM Tecnología`;

  const transportador = crearTransportador();

  if (transportador) {
    try {
      const info = await transportador.sendMail({
        from: remitente,
        to: correoDestino,
        subject: asunto,
        text: texto
      });
      console.log(
        '[SMTP recuperación] Mensaje aceptado por el servidor de correo',
        {
          destino: correoDestino,
          messageId: info.messageId,
          host: process.env.MAIL_HOST?.trim()
        }
      );
      if (esEntornoDesarrollo() && process.env.MAIL_OCULTAR_CODIGO_TERMINAL !== '1') {
        escribirCodigoVerificacionEnTerminal({
          titulo: 'Recuperación contraseña (enviado también por correo)',
          correoDestino,
          codigo
        });
      }
      return 'smtp';
    } catch (e) {
      console.error('[SMTP recuperación] Error al enviar:', e.message);
      /* El correo no salió: el código sigue válido en BD; mostrarlo en terminal para poder recuperar la clave. */
      escribirCodigoVerificacionEnTerminal({
        titulo: 'Recuperación contraseña — no se pudo enviar el correo; use este código',
        correoDestino,
        codigo
      });
      return 'consola';
    }
  }

  /* Sin SMTP configurado: siempre imprimir en la terminal del backend (olvido de contraseña en local). */
  enviarSoloLogConsola(correoDestino, codigo);
  return 'consola';
}

function enviarSoloLogConsolaAlta(correoDestino, codigo, _motivo) {
  escribirCodigoVerificacionEnTerminal({
    titulo: 'Alta usuario · verificación',
    correoDestino,
    codigo
  });
}

/**
 * Código para confirmar el alta de usuario (panel administrador).
 * Misma lógica SMTP / consola que la recuperación de contraseña.
 */
export async function enviarCodigoVerificacionAltaUsuario(
  correoDestino,
  codigo,
  nombreUsuario
) {
  const asunto =
    process.env.MAIL_ASUNTO_ALTA_USUARIO ||
    'Código para confirmar nuevo usuario — MYM Tecnología';
  const remitente = (
    process.env.MAIL_FROM || `"MYM Tecnología" <${process.env.MAIL_USER?.trim()}>`
  ).trim();
  const saludo = nombreUsuario ? `Hola ${nombreUsuario},` : 'Hola,';
  const texto = `${saludo}

Un administrador está creando una cuenta en MYM Tecnología con este correo.

Su código de verificación es: ${codigo}

Válido 15 minutos. Si no reconoce esta solicitud, ignore el mensaje.

— MYM Tecnología`;

  const transportador = crearTransportador();

  if (transportador) {
    try {
      const info = await transportador.sendMail({
        from: remitente,
        to: correoDestino,
        subject: asunto,
        text: texto
      });
      console.log('[SMTP alta usuario] Mensaje aceptado', {
        destino: correoDestino,
        messageId: info.messageId
      });
      if (esEntornoDesarrollo() && process.env.MAIL_OCULTAR_CODIGO_TERMINAL !== '1') {
        escribirCodigoVerificacionEnTerminal({
          titulo: 'Alta usuario (enviado también por correo)',
          correoDestino,
          codigo
        });
      }
      return 'smtp';
    } catch (e) {
      console.error('[SMTP alta usuario] Error al enviar:', e.message);
      escribirCodigoVerificacionEnTerminal({
        titulo: 'Alta usuario — no se pudo enviar el correo; use este código',
        correoDestino,
        codigo
      });
      return 'consola';
    }
  }

  enviarSoloLogConsolaAlta(correoDestino, codigo);
  return 'consola';
}
