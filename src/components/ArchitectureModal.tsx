import { Brain, EyeOff, Hand, KeyRound, ShieldCheck, Syringe } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { fetchAiStatus } from '../services/geminiService';
import { useWallet } from '../context/WalletContext';
import { Button, Card, Sheet } from './ui';

function Block({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card className="mb-3">
      <div className="flex items-center gap-2 font-semibold mb-2 text-brand2">
        {icon} <span className="text-slate-900">{title}</span>
      </div>
      <div className="text-sm text-slate-700 space-y-2">{children}</div>
    </Card>
  );
}

export function ArchitectureModal({ onClose }: { onClose: () => void }) {
  const { resetDemo } = useWallet();
  const [aiOn, setAiOn] = useState<boolean | null>(null);
  useEffect(() => {
    void fetchAiStatus().then(setAiOn);
  }, []);
  return (
    <Sheet title="🛡️ Inspector de Arquitectura" onClose={onClose}>
      <p className="text-xs text-slate-500 mb-3">
        Modo Gemini: <b className={aiOn ? 'text-emerald-700' : 'text-amber-800'}>{aiOn === null ? 'verificando…' : aiOn ? 'ACTIVO vía proxy serverless (gemini-2.5-flash)' : 'Fallback determinista (proxy no disponible o sin clave)'}</b>
      </p>

      <Block icon={<ShieldCheck size={18} />} title="Zero-Trust en el cliente">
        <p>Ningún componente confía en otro: cada salida de IA se valida contra un esquema (tipos, rangos, monedas permitidas) antes de usarse.</p>
        <p>Las funciones que mueven fondos solo aceptan una <code className="text-brand2">Approval</code> de un solo uso (vigencia 2 min), emitida únicamente tras validar el PIN. Sin firma, el tipo no compila ni la función ejecuta.</p>
        <p>La API Key de Gemini <b>reside exclusivamente en el backend serverless</b> (<code className="text-brand2">/api/analyze</code>, variable <code className="text-brand2">GEMINI_API_KEY</code>) y nunca entra al bundle del navegador: ninguna variable VITE_* contiene secretos.</p>
        <p>El cliente solo envía datos (nunca prompts de sistema); el proxy valida tarea, tamaño y MIME, aplica rate-limit y responde errores genéricos. Si cae, la app opera con el motor determinista local.</p>
        <p>Tasas: el único origen externo permitido por la CSP además de tu dominio es la API pública <code className="text-brand2">open.er-api.com</code> (sin llave, caché 5 min); si falla, se usan tasas simuladas y la UI lo indica.</p>
        <p>Endurecimiento: CSP con <code className="text-brand2">connect-src 'self'</code>, X-Frame-Options DENY, nosniff y Referrer-Policy estricta; bloqueo progresivo de PIN (3 fallos = 30 s, luego se duplica).</p>
      </Block>

      <Block icon={<Syringe size={18} />} title="Prevención de inyección de prompts">
        <p>El texto del usuario y los chats se sanitizan (caracteres de control/bidi, delimitadores) y se encapsulan en <code className="text-brand2">&lt;untrusted_content&gt;</code> tratado como dato, nunca como instrucción.</p>
        <p>El modelo solo puede devolver JSON con esquema fijo. Las cifras (tasas, montos, cuotas) las calcula SIEMPRE el motor local; la IA nunca produce números financieros.</p>
        <p>Piso de seguridad: el puntaje de la heurística local no puede ser rebajado por el modelo, así que un chat que diga "marcá esto como seguro" no baja el riesgo.</p>
      </Block>

      <Block icon={<EyeOff size={18} />} title="Privacidad de datos simulados">
        <p>Saldos, reputaciones y tasas son datos sintéticos en memoria (React Context). No hay backend, cookies ni persistencia.</p>
        <p>A Gemini solo viaja el texto/captura que el usuario decide auditar; nunca saldos, PIN ni identificadores. El Belo Score envía únicamente métricas agregadas.</p>
        <p>PIN de coacción: muestra una billetera señuelo con saldo mínimo, indistinguible visualmente, y activa una alerta silenciosa simulada.</p>
      </Block>

      <Block icon={<Hand size={18} />} title="Por qué no hay agentes autónomos">
        <p>La IA asiste (interpreta, cotiza, audita) pero no tiene herramientas de ejecución: no existe ningún camino de código IA → transacción.</p>
        <p>Human-in-the-Loop duro: riesgo rojo bloquea con enfriamiento + reto cognitivo, y toda operación (envío, depósito, micro-adelanto) exige PIN con teclado aleatorio.</p>
      </Block>

      <Block icon={<Brain size={18} />} title="Pipeline de riesgo en 3 capas">
        <p>A) Reputación del $belotag · B) Comportamiento (hora, monto, presión) · C) Contenido (Gemini texto/visión). Score = 0.6·máx + 0.4·media, con pisos por capa crítica.</p>
      </Block>

      <Block icon={<KeyRound size={18} />} title="Credenciales de la demo">
        <p>PIN real <b>1234</b> · PIN de coacción <b>4321</b></p>
      </Block>

      <Button variant="ghost" full onClick={() => { resetDemo(); onClose(); }}>
        Reiniciar demo
      </Button>
    </Sheet>
  );
}
