import { useState } from 'react';
import { Trash2, Download } from 'lucide-react';
import { getGestureDefinition, getModeDefinition } from '../constants/modes';
import type { ActivityLogEntry, DispatchStatus } from '../types/gesture';

interface ActivityHistoryTableProps {
  entries: ActivityLogEntry[];
  onClear: () => void;
}

type FilterOption = 'all' | 'dispatched_ws' | 'preview_only' | 'estop_blocked';

function formatTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0').slice(0, 2);
  return `${hh}:${mm}:${ss}.${ms}`;
}

function getStatusText(status: DispatchStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'dispatched_ws':
      return { label: 'Sent to Backend', colorClass: 'text-[#2D7A39]' };
    case 'preview_only':
      return { label: 'Preview Only', colorClass: 'text-[#2B77A8]' };
    case 'cooldown_skipped':
      return { label: 'Cooldown Guard', colorClass: 'text-[#B86A08]' };
    case 'estop_blocked':
      return { label: 'Halted (E-Stop)', colorClass: 'text-[#C43C2E]' };
  }
}

export function ActivityHistoryTable({ entries, onClear }: ActivityHistoryTableProps) {
  const [filter, setFilter] = useState<FilterOption>('all');

  const filtered = entries.filter((entry) => {
    if (filter === 'all') return true;
    return entry.dispatchStatus === filter;
  });

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(entries, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gestureflow-activity-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-label="Activity history" className="doodle-card overflow-hidden">
      {/* Vibrant Marigold Header Bar */}
      <div className="px-4 lg:px-5 py-3.5 border-b-[2.5px] border-[#1E1726] bg-[#EC9C1F] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm">
          <h2 className="font-display text-base font-bold text-[#1E1726]">
            Activity History
          </h2>
          <span aria-hidden="true" className="text-[#1E1726]/60">·</span>
          <span className="text-xs font-bold text-[#1E1726] tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'event' : 'events'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-white border-2 border-[#1E1726]">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'dispatched_ws', label: 'Sent' },
                { id: 'preview_only', label: 'Preview' },
                { id: 'estop_blocked', label: 'E-Stop' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-[#CE267D] text-white border border-[#1E1726]'
                    : 'text-[#4B3F57] hover:text-[#1E1726]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExport}
            disabled={entries.length === 0}
            className="doodle-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#358FC9] text-white cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={2.4} />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={onClear}
            disabled={entries.length === 0}
            className="doodle-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#D45242] text-white cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={2.4} />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-6 py-10 text-center bg-white">
          <p className="font-display text-base font-bold text-[#1E1726]">
            No gesture events logged yet!
          </p>
          <p className="mt-1 text-xs font-semibold text-[#4B3F57]">
            Turn on your camera or open the Gesture Test Pad, then click Start Control to see recognized gestures and Windows actions appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[280px] overflow-y-auto bg-white">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[#E06B8F] border-b-2 border-[#1E1726] text-xs font-bold text-[#1E1726]">
              <tr>
                <th className="py-2.5 px-4">Time</th>
                <th className="py-2.5 px-4">Mode</th>
                <th className="py-2.5 px-4">Detected Gesture</th>
                <th className="py-2.5 px-4">Windows Action</th>
                <th className="py-2.5 px-4 text-right">Confidence</th>
                <th className="py-2.5 px-4 text-right">Dispatch Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E1726]/12 text-xs">
              {filtered.map((entry) => {
                const gestureDef = getGestureDefinition(entry.gesture);
                const modeDef = getModeDefinition(entry.mode);
                const statusInfo = getStatusText(entry.dispatchStatus);
                return (
                  <tr
                    key={entry.id}
                    className="h-[40px] hover:bg-[#F0C419]/25 transition-colors"
                  >
                    <td className="py-2 px-4 font-mono font-semibold text-[#4B3F57] tabular-nums whitespace-nowrap">
                      {formatTime(entry.timestamp)}
                    </td>
                    <td className="py-2 px-4 font-bold text-[#1E1726] whitespace-nowrap">
                      {modeDef.shortLabel}
                    </td>
                    <td className="py-2 px-4 font-bold text-[#1E1726] whitespace-nowrap">
                      {gestureDef?.name ?? entry.gesture}
                    </td>
                    <td className="py-2 px-4 font-semibold text-[#1E1726] whitespace-nowrap">
                      <span>{entry.actionLabel}</span>
                      <span className="ml-2 font-mono text-[11px] text-[#4B3F57]">
                        {entry.windowsEvent}
                      </span>
                    </td>
                    <td className="py-2 px-4 text-right font-mono font-bold text-[#1E1726] tabular-nums whitespace-nowrap">
                      {Math.round(entry.confidence * 100)}%
                    </td>
                    <td className={`py-2 px-4 text-right font-bold whitespace-nowrap ${statusInfo.colorClass}`}>
                      {statusInfo.label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
