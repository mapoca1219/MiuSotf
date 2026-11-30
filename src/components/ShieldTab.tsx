import { useRef, useState } from 'react';
import { ImagePlus, ScanSearch, Search, ShieldAlert, X } from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { FRAUD_WHATSAPP, lookupReputation } from '../data/mockScenarios';
import { analyzeContent, type ImageInput } from '../services/geminiService';
import { evaluateTransfer, levelFor } from '../services/riskEngine';
import { Button, Card, SectionTitle, SourceBadge, Spinner } from './ui';
import { LEVEL_STYLE, RiskSemaphore, Traffic } from './RiskSemaphore';

const MAX_BYTES = 4 * 1024 * 1024;

export function ShieldTab() {
  const { draft, setDraft, contentAnalysis, setContentAnalysis, state } = useWallet();
  const [text, setText] = useState(draft.chatText);
  const [image, setImage] = useState<(ImageInput & { preview: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [tag, setTag] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = (f: File | undefined) => {
    setErr('');
    if (!f) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) return setErr('Formato no soportado (PNG, JPG o WEBP).');
    if (f.size > MAX_BYTES) return setErr('La imagen supera 4 MB.');
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      setImage({ mimeType: f.type, base64: url.split(',')[1] ?? '', preview: url });
    };
    reader.readAsDataURL(f);
  };

  const run = async () => {
    setBusy(true);
    setErr('');
    const res = await analyzeContent(text, image);
    setContentAnalysis(res);
    setDraft({ chatText: text });
    setBusy(false);
  };

  const rep = tag.trim() ? lookupReputation(tag) : null;
  const repReport = rep
    ? evaluateTransfer({ reputation: rep, amountUsdc: state.avgTxUsdc, hour: 14, avgAmountUsdc: state.avgTxUsdc, balanceUsdc: state.balanceUsdc, pressureText: '', content: null })
    : null;
  const level = contentAnalysis ? levelFor(contentAnalysis.riskScore) : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Escudo IA</h1>
        <p className="text-xs text-slate-500">Auditá mensajes y comprobantes antes de enviar. La IA te avisa; vos decidís.</p>
      </div>

      <Card>
        <p className="text-sm font-semibold flex items-center gap-2"><ScanSearch size={16} className="text-brand2" /> Auditor de chats y comprobantes</p>
        <textarea
          aria-label="Mensaje sospechoso"
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Pegá acá el mensaje de WhatsApp sospechoso…"
          className="w-full mt-3 rounded-xl bg-slate-100 border border-slate-200 p-3 text-sm outline-none focus:border-brand2 transition resize-none"
        />
        <div className="flex gap-2 mt-2">
          <button onClick={() => setText(FRAUD_WHATSAPP)} className="text-[11px] rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-slate-700 active:scale-95 transition">Usar ejemplo de estafa</button>
          <button onClick={() => fileRef.current?.click()} className="text-[11px] rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-slate-700 active:scale-95 transition flex items-center gap-1"><ImagePlus size={12} /> Subir captura</button>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        {image && (
          <div className="relative mt-3 w-24">
            <img src={image.preview} alt="Captura adjunta" className="rounded-xl border border-slate-200 h-24 w-24 object-cover" />
            <button aria-label="Quitar captura" onClick={() => setImage(null)} className="absolute -top-2 -right-2 p-1 rounded-full bg-red-600 active:scale-90"><X size={12} /></button>
          </div>
        )}
        {err && <p className="text-xs text-red-700 mt-2">{err}</p>}
        <Button full className="mt-3" disabled={busy || (!text.trim() && !image)} onClick={() => void run()}>
          {busy ? <Spinner /> : <ShieldAlert size={16} />} Analizar con Gemini
        </Button>
      </Card>

      {contentAnalysis && level && (
        <Card className={`${LEVEL_STYLE[level].border} ${LEVEL_STYLE[level].bg}`}>
          <div className="flex gap-3">
            <Traffic level={level} />
            <div className="flex-1">
              <div className="flex justify-between items-start gap-2">
                <p className={`font-semibold ${LEVEL_STYLE[level].text}`}>{level === 'red' ? 'Alto riesgo: parece una estafa' : level === 'yellow' ? 'Precaución: verificá antes' : 'Sin señales claras de fraude'}</p>
                <SourceBadge source={contentAnalysis.source} />
              </div>
              <p className="text-sm text-slate-700 mt-1">{contentAnalysis.summary}</p>
              <p className="text-[11px] text-slate-500 mt-1">Riesgo del contenido: {contentAnalysis.riskScore}/100</p>
            </div>
          </div>
          {contentAnalysis.editedProofSuspected && <p className="text-xs text-red-700 mt-2">⚠️ Posible comprobante editado.</p>}
          {contentAnalysis.tactics.length > 0 && (
            <ul className="mt-3 list-disc list-inside text-xs text-slate-700 space-y-1">{contentAnalysis.tactics.map((t) => <li key={t}>{t}</li>)}</ul>
          )}
          <p className="text-xs mt-3 font-medium">{contentAnalysis.recommendation}</p>
        </Card>
      )}

      <SectionTitle>Reputación de un $belotag</SectionTitle>
      <Card>
        <div className="flex gap-2">
          <input aria-label="belotag" value={tag} onChange={(e) => setTag(e.target.value.slice(0, 40))} placeholder="$soporte_belo_urgente" className="flex-1 rounded-xl bg-slate-100 border border-slate-200 p-3 text-sm outline-none focus:border-brand2 transition" />
          <span className="rounded-xl bg-indigo-50 text-brand2 px-3 flex items-center"><Search size={16} /></span>
        </div>
        <div className="flex gap-2 mt-2">
          {['$mama.cali', '$soporte_belo_urgente', '$nuevo.usuario'].map((t) => (
            <button key={t} onClick={() => setTag(t)} className="text-[11px] rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-slate-700 active:scale-95 transition">{t}</button>
          ))}
        </div>
        {rep && repReport && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-slate-600">{rep.displayName} · {rep.known ? `${rep.accountAgeDays} días · ${rep.cleanTransfers} envíos limpios · ${rep.reports} reportes` : 'sin historial'}</p>
            <RiskSemaphore report={repReport} />
          </div>
        )}
      </Card>
    </div>
  );
}
