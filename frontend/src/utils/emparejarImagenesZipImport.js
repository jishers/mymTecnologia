import JSZip from 'jszip';

const EXT_IMG = /\.(jpe?g|png|gif|webp)$/i;

/**
 * Por cada fila con `nombre_imagen`, busca en el ZIP un archivo con el mismo nombre
 * (solo nombre de archivo, sin ruta; mayúsculas/minúsculas indistintas).
 * Devuelve un array paralelo a `filas`: File o null.
 */
export async function archivosImagenPorFilaDesdeZip(filas, zipArrayBuffer) {
  const zip = await JSZip.loadAsync(zipArrayBuffer);
  /** @type {Map<string, string>} nombre minúsculas → ruta completa en el zip */
  const porNombre = new Map();
  for (const relPath of Object.keys(zip.files)) {
    const entry = zip.files[relPath];
    if (!entry || entry.dir) continue;
    const base = relPath.split('/').pop() || relPath;
    if (!EXT_IMG.test(base)) continue;
    porNombre.set(base.toLowerCase(), relPath);
  }

  const out = [];
  for (let i = 0; i < filas.length; i++) {
    const nom = String(filas[i]?.nombre_imagen ?? '').trim();
    if (!nom) {
      out.push(null);
      continue;
    }
    const soloNombre = nom.split(/[/\\]/).pop().toLowerCase();
    const pathInZip = porNombre.get(soloNombre);
    if (!pathInZip) {
      out.push(null);
      continue;
    }
    const entry = zip.file(pathInZip);
    if (!entry) {
      out.push(null);
      continue;
    }
    const blob = await entry.async('blob');
    const nombreFinal = nom.split(/[/\\]/).pop() || `imagen_${i}.jpg`;
    const type = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
    out.push(new File([blob], nombreFinal, { type }));
  }
  return out;
}
