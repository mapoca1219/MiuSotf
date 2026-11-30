# Belo Shield & Puente

PWA mobile-first (React + TypeScript + Tailwind) con seguridad Human-in-the-Loop: Escudo anti-estafas, remesas inteligentes multimoneda LATAM, bóvedas de ahorro y Belo Score alternativo.

## Correr
```bash
npm install
npm run dev        # modo determinista local (sin IA)
npm run build      # typecheck + build
```
Para IA real, desplegar en Vercel y definir `GEMINI_API_KEY` (solo backend, ver `.env.example`). Local con proxy: `vercel dev`.

## Seguridad
- La API key vive solo en `/api/analyze` (serverless); nunca en el bundle.
- Toda operación exige PIN (demo: real `1234`, coacción `4321`) con teclado aleatorio y bloqueo progresivo.
- Cabeceras de seguridad en `vercel.json`.
