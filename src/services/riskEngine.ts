import type { ContentAnalysis, Reputation, RiskFactor, RiskLevel, RiskReport } from '../types';

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export const PRESSURE_RE = /urgente|inmediat|ahora mismo|\b\d+\s*min(uto)?s?\b|suspendid|bloquead|últim[oa] oportunidad|no avis|no le cuentes/i;

interface Pattern {
  re: RegExp;
  weight: number;
  tactic: string;
}

const PATTERNS: Pattern[] = [
  { re: /urgente|inmediat|ahora mismo|\b\d+\s*min(uto)?s?\b|suspendid|bloquead/i, weight: 25, tactic: 'Presión de tiempo / urgencia artificial' },
  { re: /soporte|asistencia|seguridad|verificaci[oó]n|equipo de belo/i, weight: 15, tactic: 'Suplantación de soporte o autoridad' },
  { re: /transfer[ií]|envi[aá]|deposit[aá]|pag[aá]\s|mand[aá]/i, weight: 20, tactic: 'Pide mover dinero para "validar" o "resolver"' },
  { re: /c[oó]digo|\bpin\b|clave|semilla|seed|frase secreta|sms/i, weight: 25, tactic: 'Solicita códigos, PIN o frases de recuperación' },
  { re: /https?:\/\/|bit\.ly|t\.me|wa\.me|\.top\b|\.xyz\b/i, weight: 15, tactic: 'Enlace externo sospechoso' },
  { re: /no avis|no le cuentes|secreto|confidencial/i, weight: 15, tactic: 'Aislamiento: te pide no consultar a nadie' },
  { re: /ganaste|premio|duplic|garantizad|rendimiento|inversi[oó]n segura/i, weight: 25, tactic: 'Promesa de ganancia garantizada' },
  { re: /se devuelve|te lo devolvemos|reembols/i, weight: 10, tactic: 'Falsa promesa de devolución automática' },
];

/** Heurística determinista (modo Fallback) para el Auditor de Chats. */
export function localContentAnalysis(text: string): ContentAnalysis {
  const hits = PATTERNS.filter((p) => p.re.test(text));
  const riskScore = text.trim() ? clamp(hits.reduce((s, p) => s + p.weight, 0)) : 0;
  const tactics = hits.map((h) => h.tactic);
  let summary = 'No se detectaron señales claras de ingeniería social.';
  let recommendation = 'Aun así, verificá por un canal oficial antes de enviar dinero.';
  if (riskScore >= 60) {
    summary = 'El mensaje combina urgencia, suplantación de soporte y pedido de dinero/códigos: patrón típico de estafa.';
    recommendation = 'NO transfieras ni compartas códigos. Belo nunca te pide enviar dinero para "validar" tu cuenta.';
  } else if (riskScore >= 30) {
    summary = 'Hay señales de presión o pedidos sensibles. Podría ser legítimo, pero conviene verificar.';
    recommendation = 'Confirmá con la persona por otro medio (llamada) antes de continuar.';
  }
  return { riskScore, tactics, summary, recommendation, editedProofSuspected: false, source: 'fallback' };
}

export interface RiskInput {
  reputation: Reputation;
  amountUsdc: number;
  hour: number;
  avgAmountUsdc: number;
  balanceUsdc: number;
  pressureText: string;
  content: ContentAnalysis | null;
}

export function levelFor(score: number): RiskLevel {
  return score >= 60 ? 'red' : score >= 30 ? 'yellow' : 'green';
}

export function evaluateTransfer(i: RiskInput): RiskReport {
  const factors: RiskFactor[] = [];
  const r = i.reputation;

  // Capa A · reputación del destino
  let rep = 0;
  if (!r.known) {
    rep += 45;
    factors.push({ layer: 'reputation', label: 'Destino sin historial', detail: 'Es la primera vez que interactuás con esta cuenta.', score: 45 });
  }
  if (r.accountAgeDays < 3) {
    rep += 45;
    factors.push({ layer: 'reputation', label: 'Cuenta recién creada', detail: `Antigüedad: ${r.accountAgeDays === 0 ? 'menos de 24 h' : r.accountAgeDays + ' días'}.`, score: 45 });
  } else if (r.accountAgeDays < 30) {
    rep += 15;
  }
  if (r.reports > 0) {
    const s = Math.min(40, r.reports * 6);
    rep += s;
    factors.push({ layer: 'reputation', label: `${r.reports} reportes de la comunidad`, detail: 'Otros usuarios marcaron esta cuenta como sospechosa.', score: s });
  }
  if (r.p2pTriangulationFlags > 0) {
    rep += 25;
    factors.push({ layer: 'reputation', label: 'Triangulación P2P detectada', detail: 'Patrón de recibir y reenviar fondos de terceros (mulas de estafa).', score: 25 });
  }
  if (r.verified) rep -= 15;
  if (r.cleanTransfers >= 5) {
    rep -= 15;
    factors.push({ layer: 'reputation', label: 'Historial limpio', detail: `${r.cleanTransfers} transferencias previas sin incidentes · cuenta de ${r.accountAgeDays} días.`, score: 0 });
  }

  // Capa B · comportamiento
  let beh = 0;
  if (i.hour >= 23 || i.hour <= 5) {
    beh += 25;
    factors.push({ layer: 'behavior', label: 'Horario inusual', detail: `Operación a las ${String(i.hour).padStart(2, '0')}:00, fuera de tu patrón.`, score: 25 });
  }
  const ratio = i.avgAmountUsdc > 0 ? i.amountUsdc / i.avgAmountUsdc : 1;
  if (ratio > 3) {
    beh += 30;
    factors.push({ layer: 'behavior', label: 'Monto atípico', detail: `${ratio.toFixed(1)}× tu envío promedio.`, score: 30 });
  } else if (ratio > 1.5) {
    beh += 12;
  }
  if (i.balanceUsdc > 0 && i.amountUsdc / i.balanceUsdc > 0.6) beh += 10;
  if (!r.known || r.cleanTransfers === 0) beh += 10;
  if (PRESSURE_RE.test(i.pressureText)) {
    beh += 35;
    factors.push({ layer: 'behavior', label: 'Presión de tiempo', detail: 'Tu nota o mensaje sugiere que te están apurando.', score: 35 });
  }

  // Capa C · contenido (chat / comprobante)
  const con = i.content ? i.content.riskScore : 0;
  if (i.content && i.content.riskScore >= 30) {
    factors.push({
      layer: 'content',
      label: i.content.editedProofSuspected ? 'Comprobante posiblemente editado' : 'Ingeniería social en el mensaje',
      detail: i.content.tactics.slice(0, 3).join(' · ') || i.content.summary,
      score: i.content.riskScore,
    });
  }

  const layers = { reputation: clamp(rep), behavior: clamp(beh), content: clamp(con) };
  const vals = [layers.reputation, layers.behavior, layers.content];
  const max = Math.max(...vals);
  const mean = vals.reduce((a, b) => a + b, 0) / 3;
  let score = clamp(0.6 * max + 0.4 * mean);
  if (max >= 85) score = Math.max(score, 80);
  else if (max >= 55) score = Math.max(score, 40);
  const level = levelFor(score);

  const copy = {
    green: {
      headline: 'Verificado: todo se ve bien',
      explanation: 'La cuenta destino tiene historial limpio y esta operación encaja con tu comportamiento habitual.',
      actions: ['Revisá el resumen y firmá con tu PIN.'],
    },
    yellow: {
      headline: 'Precaución: confirmá antes de enviar',
      explanation: 'Detectamos señales que no son concluyentes pero merecen una segunda mirada. Verificá con el destinatario por otro canal.',
      actions: ['Llamá a la persona para confirmar la cuenta.', 'Enviá un monto de prueba pequeño primero.'],
    },
    red: {
      headline: 'Alto riesgo: bloqueo preventivo',
      explanation: 'Esta operación coincide con un patrón conocido de estafa. Bloqueamos la firma temporalmente para que puedas pensar con calma.',
      actions: ['No compartas códigos ni PIN con nadie.', 'Belo nunca te pide transferir dinero para "validar" tu cuenta.', 'Resolvé el reto y esperá el enfriamiento para continuar.'],
    },
  }[level];

  factors.sort((a, b) => b.score - a.score);
  return { level, score, headline: copy.headline, explanation: copy.explanation, factors, actions: copy.actions, layers };
}
