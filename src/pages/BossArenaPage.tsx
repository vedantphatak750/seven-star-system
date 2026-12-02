import React, { useEffect, useState } from 'react';
import { CheckCircle2, Swords } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { BossAttempt, BossChallenge, ProgressionAwardEvent } from '../types/game';

export const BossArenaPage: React.FC<{
  onAwardEvent: (event: ProgressionAwardEvent) => void;
  onRefresh: () => void;
}> = ({ onAwardEvent, onRefresh }) => {
  const [bosses, setBosses] = useState<BossChallenge[]>([]);
  const [attempts, setAttempts] = useState<BossAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notesByBoss, setNotesByBoss] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  const loadArena = async () => {
    setLoading(true);
    try {
      const [planRes, historyRes] = await Promise.all([
        apiFetch<{ bosses: BossChallenge[]; attempts: BossAttempt[] }>(
          `/api/plans/today?date=${todayStr}`
        ),
        apiFetch<{ bossAttempts: BossAttempt[] }>('/api/history'),
      ]);
      setBosses(planRes.bosses);
      setAttempts(historyRes.bossAttempts);
    } catch (err: any) {
      setError(err?.message || 'Could not load Boss Arena.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadArena();
  }, [todayStr]);

  const handleDefeatBoss = async (
    boss: BossChallenge,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setBusyId(boss.id);
    setError(null);
    try {
      const res = await apiFetch<{ awardResult: ProgressionAwardEvent }>(
        `/api/bosses/${boss.id}/complete`,
        {
          method: 'POST',
          body: JSON.stringify({ notes: notesByBoss[boss.id] || '' }),
        }
      );

      if (res.awardResult && res.awardResult.awardedXp > 0) {
        onAwardEvent({
          ...res.awardResult,
          sourceRect: { x: rect.left + rect.width * 0.5, y: rect.top },
        });
      }
      await loadArena();
      onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to record boss victory.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="obsidian-panel rounded-xl p-6">
        <div className="flex items-center gap-4">
          <div className="fortress-surface h-12 w-12 rounded-lg flex items-center justify-center shrink-0 border-[var(--accent-arcane)]/45">
            <Swords className="w-6 h-6 text-[var(--accent-arcane)]" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
              Boss Arena
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Complementary daily trials scaled to your capability. Each boss can only be rewarded
              once per encounter.
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: 'var(--status-danger-bg)',
            borderColor: 'var(--status-danger-border)',
            color: 'var(--status-danger)',
          }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="obsidian-panel rounded-xl p-8 text-center text-sm text-[var(--text-secondary)]">
          Loading boss encounters...
        </div>
      ) : bosses.length === 0 ? (
        <div className="obsidian-panel rounded-xl p-8 text-center">
          <p className="text-sm text-[var(--text-primary)]">
            No boss challenges scheduled today (Rest or Recovery day).
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Rest days protect your recovery without penalty.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {bosses.map((boss) => {
            const defeated = !boss.isActive;
            return (
              <article
                key={boss.id}
                className={`obsidian-panel rounded-xl p-6 flex flex-col justify-between gap-5 ${
                  defeated
                    ? 'border-[var(--accent-prestige)]/55'
                    : 'border-[var(--accent-arcane)]/50'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span>
                      {boss.difficulty} Boss · <span className="font-mono">{boss.planDate}</span>
                    </span>
                    <span className="font-mono font-semibold text-[var(--accent-arcane)]">
                      +{boss.xpReward} XP
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-semibold tracking-wide text-[var(--text-primary)]">
                    {boss.title}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {boss.description}
                  </p>

                  <div className="void-inset rounded-lg p-3.5">
                    <p className="text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      Objectives
                    </p>
                    <ul className="space-y-1 text-xs text-[var(--text-primary)] list-disc pl-4">
                      {boss.objectives.map((obj, idx) => (
                        <li key={idx}>{obj}</li>
                      ))}
                    </ul>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] pt-0.5">
                    Completion Criteria:{' '}
                    <span className="text-[var(--text-primary)]">{boss.completionCriteria}</span>
                  </p>
                </div>

                {defeated ? (
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent-prestige)] pt-3 border-t border-[var(--border-subtle)]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Challenge Completed & Recorded</span>
                  </div>
                ) : (
                  <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]">
                    <input
                      type="text"
                      value={notesByBoss[boss.id] || ''}
                      onChange={(e) =>
                        setNotesByBoss((prev) => ({ ...prev, [boss.id]: e.target.value }))
                      }
                      placeholder="Optional encounter notes..."
                      className="void-inset w-full rounded-lg px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-arcane)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busyId === boss.id}
                      onClick={(e) => handleDefeatBoss(boss, e)}
                      className="btn-arcane w-full rounded-lg px-4 py-2.5 text-xs font-semibold disabled:opacity-60 transition-all min-h-[44px]"
                    >
                      {busyId === boss.id
                        ? 'Recording Victory...'
                        : `Record Boss Victory (+${boss.xpReward} XP)`}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Previous Boss Encounters */}
      <section className="obsidian-panel rounded-xl p-6">
        <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
          Previous Boss Encounters
        </h3>
        {attempts.length === 0 ? (
          <p className="mt-3 text-xs text-[var(--text-muted)]">No boss encounters recorded yet.</p>
        ) : (
          <div className="mt-4 divide-y divide-[var(--border-subtle)]">
            {attempts.map((att) => (
              <div key={att.attemptUuid} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm text-[var(--text-primary)]">
                    {att.notes || 'Boss challenge completed'}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {att.status} ·{' '}
                    <span className="font-mono">{new Date(att.createdAt).toLocaleString()}</span>
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[var(--accent-arcane)] shrink-0">
                  +{att.xpAwarded} XP
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
