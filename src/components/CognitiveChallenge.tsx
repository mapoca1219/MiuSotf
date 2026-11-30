import { useEffect, useState } from 'react';
import { Brain, Timer } from 'lucide-react';
import { Card } from './ui';

const OPTIONS = [
  { id: 'a', text: 'Si es urgente y dicen ser de Belo, transfiero para validar mi cuenta.', ok: false },
  { id: 'b', text: 'Belo nunca me pide enviar dinero ni códigos para "validar" mi cuenta. Es una estafa.', ok: true },
  { id: 'c', text: 'Si me prometen devolverlo automáticamente, es seguro.', ok: false },
];

/** Bloqueo preventivo temporal + reto cognitivo para operaciones de alto riesgo. */
export function CognitiveChallenge({ seconds = 10, onPassed }: { seconds?: number; onPassed: () => void }) {
  const [left, setLeft] = useState(seconds);
  const [picked, setPicked] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  useEffect(() => {
    if (solved && left <= 0) onPassed();
  }, [solved, left, onPassed]);

  return (
    <Card className="border-red-200 mt-3">
      <div className="flex items-center gap-2 text-red-700 font-semibold text-sm">
        <Brain size={16} /> Reto de frenar un segundo
      </div>
      <p className="text-xs text-slate-600 mt-1">¿Cuál de estas afirmaciones es verdadera?</p>
      <div className="space-y-2 mt-3">
        {OPTIONS.map((o) => {
          const chosen = picked === o.id;
          return (
            <button
              key={o.id}
              disabled={solved}
              onClick={() => { setPicked(o.id); if (o.ok) setSolved(true); }}
              className={`w-full text-left text-xs rounded-xl p-3 border transition active:scale-[0.98] ${chosen ? (o.ok ? 'border-ok bg-emerald-50' : 'border-danger bg-red-50') : 'border-slate-200 bg-slate-100'}`}
            >
              {o.text}
            </button>
          );
        })}
      </div>
      <p className="text-xs mt-3 flex items-center gap-1 text-slate-500">
        <Timer size={12} /> {left > 0 ? `Enfriamiento: ${left}s` : solved ? 'Reto superado' : 'Enfriamiento completo · falta resolver el reto'}
      </p>
      {picked && !solved && <p className="text-xs text-red-700 mt-1">Respuesta incorrecta: justo esa es la trampa de los estafadores. Intentá de nuevo.</p>}
    </Card>
  );
}
