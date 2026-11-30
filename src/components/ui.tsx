import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { X } from 'lucide-react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white shadow-sm border border-slate-200 p-4 animate-fadeUp ${className}`}>{children}</div>;
}

type Variant = 'primary' | 'ghost' | 'danger' | 'ok';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand hover:bg-indigo-700 text-white shadow-sm',
  ghost: 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 shadow-sm',
  danger: 'bg-red-600 hover:bg-red-700 text-white',
  ok: 'bg-emerald-600 hover:bg-emerald-700 text-white font-semibold',
};

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  full?: boolean;
}
export function Button({ variant = 'primary', full, className = '', children, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={`rounded-2xl px-4 py-3 text-sm font-medium transition-all duration-150 active:scale-[0.97] active:brightness-90 disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-2 ${full ? 'w-full' : ''} ${VARIANTS[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose?: () => void; children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-slate-50/95 backdrop-blur-md animate-fadeUp">
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {onClose && (
          <button aria-label="Cerrar" onClick={onClose} className="p-2 rounded-xl bg-slate-100 active:scale-90 transition">
            <X size={18} />
          </button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-5 pb-8 no-scrollbar">{children}</div>
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-2 mt-5">{children}</h3>;
}

export function Spinner() {
  return <span className="inline-block h-4 w-4 rounded-full border-2 border-slate-200 border-t-white animate-spin" />;
}

export function SourceBadge({ source }: { source: 'gemini' | 'fallback' }) {
  return (
    <span className={`text-[10px] px-2 py-0.5 rounded-full border ${source === 'gemini' ? 'border-brand2/60 text-brand2' : 'border-slate-200 text-slate-500'}`}>
      {source === 'gemini' ? '✦ Gemini 2.5 Flash' : 'Motor local determinista'}
    </span>
  );
}
