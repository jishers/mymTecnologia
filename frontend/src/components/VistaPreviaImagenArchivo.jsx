import React, { useEffect, useState } from 'react';

export function VistaPreviaImagenArchivo({ archivo }) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    if (!archivo) {
      setUrl(null);
      return undefined;
    }
    const u = URL.createObjectURL(archivo);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [archivo]);

  if (!archivo || !url) return null;

  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-1.5">
      <div className="flex max-h-24 w-full items-center justify-center overflow-hidden rounded border border-slate-100 bg-white">
        <img
          src={url}
          alt=""
          className="max-h-24 max-w-[120px] object-contain"
        />
      </div>
    </div>
  );
}
