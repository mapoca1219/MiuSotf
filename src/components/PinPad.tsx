import { useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { COERCION_PIN, REAL_PIN } from '../data/mockScenarios';
import type { Approval } from '../types';
import { Sheet } from './ui';

const shuffled = () => {
  const a = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

interface Props {
  title: string;
  summary: string;
  onApproved: (a: Approval) => void;
  onCancel: () => void;
}

/** Firma humana: PIN de 4 dígitos con teclado aleatorio (anti-keylogger / anti shoulder-surfing). */
export function PinPad({ title, summary, onApproved, onCancel }: Props) {
  const { verifyPin, getPinLockedUntil } = useWallet();
  const [pin, setPin] = useState('');
  const [keys, setKeys] = useState<string[]>(shuffled);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [lockLeft, setLockLeft] = useState(() => Math.ceil((getPinLockedUntil() - Date.now()) / 1000));
  const [hint, setHint] = useState(false);

  useEffect(() => {
    if (lockLeft <= 0) return;
    const t = setTimeout(() => setLockLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [lockLeft]);

  const press = (d: string) => {
    if (lockLeft > 0 || pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    setKeys(shuffled()); // re-aleatoriza tras cada dígito
    setError('');
    if (next.length === 4) {
      // El PIN se borra de memoria inmediatamente después de validarlo.
      setPin('');
      const r = verifyPin(next);
      if (r.ok) {
        setTimeout(() => onApproved(r.approval), 180);
      } else {
        setShake(true);
        setTimeout(() => setShake(false), 350);
        if (r.lockedUntil > 0) {
          setLockLeft(Math.ceil((r.lockedUntil - Date.now()) / 1000));
          setError('Demasiados intentos fallidos. Teclado bloqueado.');
        } else {
          setError(`PIN incorrecto (${r.attemptsLeft} intentos restantes)`);
        }
      }
    }
  };

  const back = () => setPin((p) => p.slice(0, -1));

  return (
    <Sheet title="Firma humana requerida" onClose={onCancel}>
      <div className="flex flex-col items-center text-center">
        <div className="h-12 w-12 rounded-2xl bg-indigo-50 flex items-center justify-center mb-3">
          <Lock className="text-brand2" size={22} />
        </div>
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-slate-600 mt-1 max-w-[280px]">{summary}</p>

        <div className={`flex gap-3 my-6 ${shake ? 'animate-shake' : ''}`} aria-label="PIN ingresado">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`h-4 w-4 rounded-full border-2 transition-all ${i < pin.length ? 'bg-brand2 border-brand2 scale-110' : 'border-slate-200'}`} />
          ))}
        </div>
        <p className="h-5 text-xs text-red-700">{lockLeft > 0 ? `Bloqueado por seguridad: ${lockLeft}s` : error}</p>

        <div className="grid grid-cols-3 gap-3 w-full max-w-[280px] mt-2">
          {keys.slice(0, 9).map((k, i) => (
            <button key={`${k}-${i}`} onClick={() => press(k)} className="h-14 rounded-2xl bg-slate-100 text-xl font-semibold active:scale-90 active:bg-indigo-50 transition">
              {k}
            </button>
          ))}
          <button aria-label="Biometría simulada" onClick={() => setHint((h) => !h)} className="h-14 rounded-2xl bg-slate-100 flex items-center justify-center active:scale-90 transition text-slate-500">
            <Fingerprint size={22} />
          </button>
          <button onClick={() => press(keys[9])} className="h-14 rounded-2xl bg-slate-100 text-xl font-semibold active:scale-90 active:bg-indigo-50 transition">
            {keys[9]}
          </button>
          <button aria-label="Borrar" onClick={back} className="h-14 rounded-2xl bg-slate-100 flex items-center justify-center active:scale-90 transition">
            <Delete size={20} />
          </button>
        </div>
        <p className="text-[11px] text-slate-500 mt-4 max-w-[260px]">Teclado con orden aleatorio que cambia en cada toque. Nada se ejecuta sin tu firma.</p>
        {hint && (
          <p className="text-[11px] mt-3 px-3 py-2 rounded-xl bg-amber-50 text-amber-800">
            Pista demo · PIN real: {REAL_PIN} · PIN de coacción (billetera señuelo): {COERCION_PIN}
          </p>
        )}
      </div>
    </Sheet>
  );
}
