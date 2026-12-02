import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { XpTransaction } from '../types/game';

interface ExerciseLogItem {
  id: number;
  exerciseName: string;
  category: string;
  prescribedTarget: string;
  actualPerformance: string;
  completionStatus: string;
  xpAwarded: number;
}

interface SessionItem {
  id: number;
  sessionUuid: string;
  sessionDate: string;
  status: string;
  durationMinutes: number;
  historicalStreakSnapshot: number;
  totalXpEarned: number;
  exercisesCompletedCount: number;
  bossesCompletedCount: number;
  starsUnlockedSummary: string[];
  rankPromotionSummary: string | null;
  difficultyRating: number | null;
  fatigueRating: number | null;
  feedbackNotes: string | null;
  stoppedForSafety: boolean;
  createdAt: string;
  exerciseLogs: ExerciseLogItem[];
}

interface ConsistencyItem {
  id: number;
  weekStartDate: string;
  plannedDaysCount: number;
  completedDaysCount: number;
  restOrRecoveryDaysCount: number;
  isQualifyingWeek: boolean;
  bonusXpAwarded: boolean;
}

export const HistoryPage: React.FC = () => {
  const [tab, setTab] = useState<'sessions' | 'ledger' | 'consistency'>('sessions');
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [transactions, setTransactions] = useState<XpTransaction[]>([]);
  const [consistency, setConsistency] = useState<ConsistencyItem[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{
      sessions: SessionItem[];
      transactions: XpTransaction[];
      consistencyRecords: ConsistencyItem[];
    }>('/api/history')
      .then((res) => {
        setSessions(res.sessions);
        setTransactions(res.transactions);
        setConsistency(res.consistencyRecords);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <section className="obsidian-panel rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Player History
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Permanent training timeline, historical streak snapshots, and verified XP transactions.
          </p>
        </div>

        <div className="void-inset flex items-center gap-1 rounded-lg p-1 self-start">
          {(
            [
              { id: 'sessions', label: 'Sessions' },
              { id: 'ledger', label: 'XP Ledger' },
              { id: 'consistency', label: 'Consistency' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap min-h-[36px] ${
                tab === item.id
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--accent-primary)]/50'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="obsidian-panel rounded-xl p-8 text-center text-sm text-[var(--text-secondary)]">
          Loading permanent history...
        </div>
      ) : tab === 'sessions' ? (
        sessions.length === 0 ? (
          <div className="obsidian-panel rounded-xl p-8 text-center text-sm text-[var(--text-secondary)]">
            No completed sessions recorded yet. Finish today’s missions to create your first
            permanent entry.
          </div>
        ) : (
          <div className="space-y-4">
            {sessions.map((s) => {
              const isOpen = expandedId === s.id;
              return (
                <article
                  key={s.sessionUuid}
                  className="obsidian-panel rounded-xl overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : s.id)}
                    className="w-full p-5 sm:p-6 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--bg-elevated)]/45 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <span className="font-mono text-[var(--text-primary)]">{s.sessionDate}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">
                          {new Date(s.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Streak Snapshot:{' '}
                          <span className="font-mono text-[var(--text-primary)]">
                            {s.historicalStreakSnapshot} wk
                          </span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[var(--text-muted)]">{s.status}</span>
                      </div>
                      <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
                        {s.stoppedForSafety
                          ? 'Safety-Paused Training Session'
                          : `Training Session (${s.exercisesCompletedCount} Exercises)`}
                      </h3>
                      {(s.starsUnlockedSummary.length > 0 || s.rankPromotionSummary) && (
                        <p className="text-xs font-medium text-[var(--accent-prestige)]">
                          {[...s.starsUnlockedSummary, s.rankPromotionSummary]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className="font-mono text-sm font-semibold text-[var(--accent-primary)]">
                          +{s.totalXpEarned} XP
                        </p>
                        <p className="font-mono text-xs text-[var(--text-secondary)]">
                          {s.durationMinutes} min
                        </p>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[var(--text-secondary)]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--text-secondary)]" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-inset)] p-5 sm:p-6 space-y-4">
                      <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-[var(--text-secondary)]">
                        <span>
                          Difficulty:{' '}
                          <strong className="font-mono text-[var(--text-primary)]">
                            {s.difficultyRating ?? '—'}/5
                          </strong>
                        </span>
                        <span>
                          Fatigue:{' '}
                          <strong className="font-mono text-[var(--text-primary)]">
                            {s.fatigueRating ?? '—'}/5
                          </strong>
                        </span>
                        {s.feedbackNotes && (
                          <span>
                            Feedback:{' '}
                            <strong className="text-[var(--text-primary)]">{s.feedbackNotes}</strong>
                          </span>
                        )}
                      </div>

                      <div className="divide-y divide-[var(--border-subtle)]">
                        {s.exerciseLogs.map((log) => (
                          <div
                            key={log.id}
                            className="py-2.5 flex items-center justify-between gap-4 text-xs"
                          >
                            <div>
                              <p className="font-medium text-[var(--text-primary)]">
                                {log.exerciseName}
                              </p>
                              <p className="text-[var(--text-secondary)]">
                                <span className="font-mono">{log.prescribedTarget}</span> ·{' '}
                                {log.actualPerformance}
                              </p>
                            </div>
                            <span className="font-mono font-medium text-[var(--accent-primary)] shrink-0">
                              +{log.xpAwarded} XP
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : tab === 'ledger' ? (
        <div className="obsidian-panel rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)] bg-[var(--bg-inset)]">
              <tr>
                <th className="py-3.5 px-4 font-medium">Timestamp</th>
                <th className="py-3.5 px-4 font-medium">Source Activity</th>
                <th className="py-3.5 px-4 font-medium">Status</th>
                <th className="py-3.5 px-4 font-medium text-right">XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {transactions.map((tx) => (
                <tr key={tx.txUuid} className="hover:bg-[var(--bg-elevated)]/40 transition-colors">
                  <td className="py-3 px-4 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                    {new Date(tx.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-[var(--text-primary)]">{tx.sourceLabel}</td>
                  <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                    {tx.validationStatus}
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-[var(--accent-primary)] text-right">
                    +{tx.xpAmount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="obsidian-panel rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)] bg-[var(--bg-inset)]">
              <tr>
                <th className="py-3.5 px-4 font-medium">Week Starting</th>
                <th className="py-3.5 px-4 font-medium text-right">Planned Days</th>
                <th className="py-3.5 px-4 font-medium text-right">Completed</th>
                <th className="py-3.5 px-4 font-medium text-right">Recovery Pauses</th>
                <th className="py-3.5 px-4 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {consistency.map((c) => (
                <tr key={c.id} className="hover:bg-[var(--bg-elevated)]/40 transition-colors">
                  <td className="py-3 px-4 font-mono text-[var(--text-primary)]">
                    {c.weekStartDate}
                  </td>
                  <td className="py-3 px-4 font-mono text-[var(--text-secondary)] text-right">
                    {c.plannedDaysCount}
                  </td>
                  <td className="py-3 px-4 font-mono text-[var(--text-primary)] text-right">
                    {c.completedDaysCount}
                  </td>
                  <td className="py-3 px-4 font-mono text-[var(--text-muted)] text-right">
                    {c.restOrRecoveryDaysCount}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-medium ${
                      c.isQualifyingWeek
                        ? 'text-[var(--accent-prestige)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {c.isQualifyingWeek ? 'Qualifying (+20 XP)' : 'In Progress'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
