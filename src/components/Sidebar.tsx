import { motion } from 'motion/react';
import {
  LayoutDashboard,
  SlidersHorizontal,
  Workflow,
  PlugZap,
  Unplug,
  RefreshCw,
} from 'lucide-react';
import { BrandMark, DoodleSquiggle } from './GestureIcon';
import type { ActiveView, BackendConnectionStatus } from '../types/gesture';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  backendStatus: BackendConnectionStatus;
  wsUrl: string;
  onConnectWs: () => void;
  onDisconnectWs: () => void;
}

const NAV_ITEMS: Array<{
  id: ActiveView;
  label: string;
  activeBg: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Live Studio', activeBg: 'bg-[#F0C419]', icon: LayoutDashboard },
  { id: 'mappings', label: 'Gesture Mappings', activeBg: 'bg-[#D5E03B]', icon: Workflow },
  { id: 'settings', label: 'Settings & Cam', activeBg: 'bg-[#EC9C1F]', icon: SlidersHorizontal },
  { id: 'bridge', label: 'Python Bridge', activeBg: 'bg-[#E06B8F]', icon: PlugZap },
];

export function Sidebar({
  activeView,
  onSelectView,
  backendStatus,
  wsUrl,
  onConnectWs,
  onDisconnectWs,
}: SidebarProps) {
  const isConnected = backendStatus === 'connected';
  const isConnecting = backendStatus === 'connecting';

  const statusText =
    backendStatus === 'connected'
      ? 'Connected'
      : backendStatus === 'connecting'
      ? 'Connecting...'
      : backendStatus === 'error'
      ? 'Preview Mode'
      : 'Disconnected';

  return (
    <aside className="w-full lg:w-[264px] shrink-0 border-b-[2.5px] lg:border-b-0 lg:border-r-[2.5px] border-[#1E1726] bg-[#8E52A6] text-white flex flex-col justify-between">
      <div className="p-4 lg:p-5">
        {/* Brand Zone */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b-2 border-dashed border-white/30">
          <div className="flex items-center gap-3">
            <BrandMark className="w-11 h-11 shrink-0" />
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap block leading-none">
                GestureFlow AI
              </span>
              <DoodleSquiggle className="w-24 h-2.5 text-[#D5E03B] mt-1" />
            </div>
          </div>

          {/* Compact mobile bridge quick-toggle */}
          <div className="lg:hidden shrink-0">
            {isConnected || isConnecting ? (
              <button
                type="button"
                onClick={onDisconnectWs}
                className="doodle-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-[#3BA84D] text-white cursor-pointer whitespace-nowrap"
              >
                {statusText}
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectWs}
                className="doodle-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-[#F0C419] text-[#1E1726] cursor-pointer whitespace-nowrap"
              >
                Connect Python
              </button>
            )}
          </div>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Workspace navigation" className="mt-4 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                onClick={() => onSelectView(item.id)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0C419] ${
                  active
                    ? `${item.activeBg} text-[#1E1726] border-2 border-[#1E1726] shadow-[3px_3px_0px_#1E1726]`
                    : 'text-white/95 hover:text-white hover:bg-white/15 border-2 border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#1E1726]' : 'text-white'}`}
                  strokeWidth={2.5}
                />
                <span>{item.label}</span>
              </motion.button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Modular Python Backend Status (Vibrant Leaf Green Card) */}
      <div className="hidden lg:block p-4 border-t-2 border-dashed border-white/30">
        <div className="rounded-2xl p-3.5 bg-[#428346] text-white border-2 border-[#1E1726] shadow-[3.5px_3.5px_0px_#1E1726]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xs font-bold text-white">
              Python Backend
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                isConnected
                  ? 'text-[#D5E03B]'
                  : isConnecting
                  ? 'text-[#F0C419]'
                  : 'text-white/90'
              }`}
            >
              {(isConnected || isConnecting) && (
                <span
                  className={`w-2 h-2 rounded-full border border-[#1E1726] ${
                    isConnected ? 'bg-[#D5E03B]' : 'bg-[#F0C419] animate-pulse'
                  }`}
                  aria-hidden="true"
                />
              )}
              {statusText}
            </span>
          </div>

          <p
            className="mt-1.5 text-[11px] font-mono font-semibold text-white truncate bg-[#1E1726]/25 px-2.5 py-1 rounded-lg border border-[#1E1726]/40"
            title={wsUrl}
          >
            {wsUrl}
          </p>

          <p className="mt-2.5 text-[11px] leading-relaxed font-semibold text-white/90">
            Windows cursor &amp; keys run safely through your local Python WebSocket server.
          </p>

          <div className="mt-3">
            {isConnected || isConnecting ? (
              <button
                type="button"
                onClick={onDisconnectWs}
                className="doodle-btn w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#D45242] text-white cursor-pointer whitespace-nowrap"
              >
                <Unplug className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>Disconnect</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectWs}
                className="doodle-btn w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#F0C419] text-[#1E1726] cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>Connect Bridge</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
