import { useState } from 'react';
import { Home, Landmark, Send, ShieldHalf } from 'lucide-react';
import { ArchitectureModal } from './components/ArchitectureModal';
import { HomeTab } from './components/HomeTab';
import { SendTab } from './components/SendTab';
import { ShieldTab } from './components/ShieldTab';
import { VaultsTab } from './components/VaultsTab';
import { useWallet } from './context/WalletContext';
import type { Tab } from './types';

const TABS: Array<{ id: Tab; label: string; Icon: typeof Home }> = [
  { id: 'home', label: 'Inicio', Icon: Home },
  { id: 'send', label: 'Enviar', Icon: Send },
  { id: 'vaults', label: 'Bóvedas & Score', Icon: Landmark },
  { id: 'shield', label: 'Escudo IA', Icon: ShieldHalf },
];

export default function App() {
  const { tab, setTab, state } = useWallet();
  const [showArch, setShowArch] = useState(false);
  const scenarioKey = state.activeScenario ?? 'none';

  return (
    <div className="h-dvh w-full flex items-center justify-center md:p-6 bg-slate-100">
      <div className="relative flex flex-col w-full h-full md:w-[400px] md:h-[820px] md:max-h-full bg-slate-50 overflow-hidden md:rounded-[2.5rem] md:border-[6px] md:border-slate-200 md:shadow-2xl">
        <header className="flex items-center justify-between px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-3">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-brand flex items-center justify-center font-bold">B</div>
            <div className="leading-tight">
              <p className="text-sm font-semibold">Belo Shield & Puente</p>
              <p className="text-[10px] text-slate-500">{state.tag}</p>
            </div>
          </div>
          <button
            onClick={() => setShowArch(true)}
            className="text-[11px] px-3 py-1.5 rounded-full bg-white shadow-sm border border-slate-200 text-slate-700 active:scale-95 transition hover:border-brand2/60"
          >
            🛡️ Arquitectura
          </button>
        </header>

        <main className="flex-1 overflow-y-auto no-scrollbar px-5 pb-6">
          {tab === 'home' && <HomeTab />}
          {tab === 'send' && <SendTab key={scenarioKey} />}
          {tab === 'vaults' && <VaultsTab key={scenarioKey} />}
          {tab === 'shield' && <ShieldTab />}
        </main>

        <nav className="grid grid-cols-4 bg-white shadow-sm/95 backdrop-blur border-t border-slate-200 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2">
          {TABS.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button key={id} onClick={() => setTab(id)} className="flex flex-col items-center gap-1 py-1 active:scale-90 transition">
                <span className={`p-1.5 rounded-xl transition-all ${active ? 'bg-brand text-white shadow-md shadow-indigo-200' : 'text-slate-500'}`}>
                  <Icon size={20} />
                </span>
                <span className={`text-[10px] ${active ? "text-indigo-700 font-medium" : "text-slate-500"}`}>{label}</span>
              </button>
            );
          })}
        </nav>

        {showArch && <ArchitectureModal onClose={() => setShowArch(false)} />}
      </div>
    </div>
  );
}
