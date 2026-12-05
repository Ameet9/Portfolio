import { useEffect } from 'react';
import { X } from 'lucide-react';
import { CopyButton, IconButton } from './ui';

export function HtmlModal({ title, html, onClose }: { title: string; html: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <h3 className="truncate text-sm font-semibold text-slate-900">{title}</h3>
          <div className="flex items-center gap-1">
            <CopyButton text={html} label="Copy HTML" withText />
            <IconButton label="Close" onClick={onClose}>
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        </div>
        {/* Rendered as text, never injected as HTML. */}
        <pre className="overflow-auto bg-slate-950 p-5 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap break-all text-slate-100">{html}</pre>
      </div>
    </div>
  );
}
