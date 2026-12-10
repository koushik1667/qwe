import { useEffect, useState } from 'react';
import { Cpu, Radio, Send, Sparkles, Terminal } from 'lucide-react';
import type { AgentId, SimulationState } from '@shared/types.js';

const AGENT_COLORS: Record<AgentId, string> = {
  WeatherSentinel: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
  DemandTriage: 'text-rose-300 border-rose-500/40 bg-rose-500/10',
  SupplyOptimizer: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
  RouteDispatcher: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
  SwarmOrchestrator: 'text-purple-300 border-purple-500/40 bg-purple-500/10',
};

type MsgFilter = 'ALL' | 'ALERTS' | 'REROUTES' | 'DISPATCH';

interface SwarmOverviewTabProps {
  state: SimulationState;
  onSendCommand: (command: string) => Promise<string | undefined>;
}

export function SwarmOverviewTab({ state, onSendCommand }: SwarmOverviewTabProps) {
  const [msgFilter, setMsgFilter] = useState<MsgFilter>('ALL');
  const [cmdInput, setCmdInput] = useState('');
  const [cmdReply, setCmdReply] = useState<string | null>(null);
  const [submittingCmd, setSubmittingCmd] = useState(false);

  useEffect(() => {
    setCmdReply(null);
  }, [state.scenarioId]);

  const handleCommandSubmit = async (cmdText: string) => {
    const trimmed = cmdText.trim();
    if (!trimmed || submittingCmd) return;
    setSubmittingCmd(true);
    try {
      const reply = await onSendCommand(trimmed);
      if (reply) setCmdReply(reply);
      setCmdInput('');
    } finally {
      setSubmittingCmd(false);
    }
  };

  const filteredMessages = state.messages.filter((m) => {
    if (msgFilter === 'ALL') return true;
    if (msgFilter === 'ALERTS') return m.kind === 'HAZARD_ALERT' || m.kind === 'DEMAND_TRIAGE';
    if (msgFilter === 'REROUTES') return m.kind === 'AUTONOMOUS_REROUTE' || m.kind === 'NEGOTIATION';
    if (msgFilter === 'DISPATCH') return m.kind === 'DISPATCH' || m.kind === 'DELIVERY_COMPLETE';
    return true;
  });

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      {/* 5-Agent Swarm Network */}
      <section aria-labelledby="swarm-agents-heading" className="shrink-0">
        <div className="mb-1.5 flex items-center justify-between">
          <h2
            id="swarm-agents-heading"
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300"
          >
            <Cpu className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            Collaborative Agent Swarm
          </h2>
          <span className="font-mono text-[10px] text-emerald-400">
            {state.agents.length}/{state.agents.length} ONLINE
          </span>
        </div>
        <ul className="space-y-1">
          {state.agents.map((ag) => (
            <li
              key={ag.id}
              className="rounded-lg border border-slate-800/90 bg-slate-900/60 px-2.5 py-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${AGENT_COLORS[ag.id]}`}
                  >
                    {ag.id}
                  </span>
                  <span className="truncate text-[10px] text-slate-400">{ag.role}</span>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-cyan-300">
                  {ag.state} · #{ag.decisionsCount}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-200">{ag.lastAction}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Agent-to-Agent Comms Bus */}
      <section
        aria-labelledby="comms-bus-heading"
        className="flex min-h-[120px] flex-1 flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#070b14]"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-2.5 py-1.5">
          <h3
            id="comms-bus-heading"
            className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300"
          >
            <Radio className="h-3.5 w-3.5 text-emerald-400 animate-pulse" aria-hidden="true" />
            Swarm Comms Bus
          </h3>
          <div role="group" aria-label="Filter swarm messages" className="flex gap-1 text-[10px]">
            {(['ALL', 'ALERTS', 'REROUTES', 'DISPATCH'] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={msgFilter === f}
                onClick={() => setMsgFilter(f)}
                className={`rounded px-1.5 py-0.5 transition ${
                  msgFilter === f
                    ? 'bg-cyan-500/20 font-semibold text-cyan-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div
          role="log"
          aria-live="off"
          aria-relevant="additions"
          aria-label="Agent communication messages"
          className="flex-1 space-y-1.5 overflow-y-auto p-2 font-mono text-[11px]"
        >
          {filteredMessages.map((m) => (
            <article
              key={m.id}
              className={`rounded-md border px-2 py-1.5 ${
                m.severity === 'critical'
                  ? 'border-rose-500/40 bg-rose-950/25'
                  : m.severity === 'warn'
                    ? 'border-amber-500/35 bg-amber-950/20'
                    : m.severity === 'success'
                      ? 'border-emerald-500/35 bg-emerald-950/20'
                      : 'border-slate-800 bg-slate-900/50'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>
                  <strong className="text-cyan-300">{m.from}</strong> →{' '}
                  <span className="text-slate-200">{m.to}</span>
                </span>
                <span>T+{m.tick}</span>
              </div>
              <p className="mt-0.5 font-sans text-[11px] leading-snug text-slate-200">{m.summary}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Swarm Ops Command Console */}
      <section aria-labelledby="ops-console-heading" className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <h3
            id="ops-console-heading"
            className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300"
          >
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            Swarm Ops Console
          </h3>
          <Sparkles className="h-3 w-3 text-cyan-400" aria-hidden="true" />
        </div>

        {cmdReply && (
          <div
            role="status"
            aria-live="polite"
            className="mb-2 rounded-md border border-cyan-500/30 bg-cyan-950/30 px-2 py-1.5 text-[11px] text-cyan-100"
          >
            {cmdReply}
          </div>
        )}

        <div role="group" aria-label="Quick command presets" className="mb-2 flex flex-wrap gap-1">
          {[
            'sitrep',
            'send 60 medical to St. Jude',
            'send 80 water to Riverside',
            'flood eastport',
            'reroute',
            'help',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => void handleCommandSubmit(preset)}
              className="rounded border border-slate-700/80 bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-200"
            >
              {preset}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleCommandSubmit(cmdInput);
          }}
          className="flex gap-1.5"
        >
          <label htmlFor="swarm-cmd-input" className="sr-only">
            Swarm command directive
          </label>
          <input
            id="swarm-cmd-input"
            type="text"
            value={cmdInput}
            onChange={(e) => setCmdInput(e.target.value)}
            placeholder='Directive: "send 50 water to Oak Valley"...'
            className="flex-1 rounded-lg border border-slate-700 bg-[#070b14] px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-500"
          />
          <button
            type="submit"
            disabled={submittingCmd}
            aria-busy={submittingCmd}
            aria-label="Send swarm command"
            className="inline-flex min-h-8 min-w-8 items-center justify-center gap-1 rounded-lg bg-cyan-500/25 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/40 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>
      </section>
    </div>
  );
}
