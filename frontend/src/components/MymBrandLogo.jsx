import React from 'react';

/**
 * Marca M&M Tecnología: logo en /public/logo-mym-tecnologia.png (variante hero) o texto compacto.
 */
export function MymBrandLogo({ variant = 'default', className = '' }) {
  if (variant === 'hero') {
    return (
      <span
        className={`inline-flex items-center gap-2 ${className}`}
        role="img"
        aria-label="M&M Tecnología"
      >
        <img
          src="/logo-mym-tecnologia.png"
          alt=""
          width={120}
          height={40}
          className="h-10 w-auto max-w-[7.5rem] object-contain object-left rounded-xl shadow-md sm:h-11 sm:max-w-[8.5rem]"
        />
        <span className="hidden border-l border-white/25 pl-3 text-sm font-semibold tracking-wide text-white sm:inline">
          Tecnología
        </span>
      </span>
    );
  }

  const compact = variant === 'compact';
  return (
    <span
      className={`inline-flex items-center gap-1.5 ${className}`}
      role="img"
      aria-label="MYM Tecnología"
    >
      <span
        className={`rounded-lg bg-brand-yellow font-extrabold text-brand-dark shadow-sm ${
          compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm'
        }`}
      >
        MYM
      </span>
      <span
        className={`font-semibold text-slate-700 ${compact ? 'text-[10px]' : 'text-xs'}`}
      >
        Tecnología
      </span>
    </span>
  );
}

export function MymModalHeaderTitle({ title, subtitle, titleId = 'mym-modal-title', label = 'Almacén' }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <MymBrandLogo variant="compact" className="shrink-0 pt-0.5" />
      <div className="min-w-0">
        {label ? (
          <p className="text-xs uppercase tracking-[0.3em] text-slate-500 mb-1">
            {label}
          </p>
        ) : null}
        <h2 id={titleId} className="mym-dialog-title pr-2">
          {title}
        </h2>
        {subtitle ? <p className="mym-dialog-subtitle">{subtitle}</p> : null}
      </div>
    </div>
  );
}
