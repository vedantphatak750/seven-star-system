import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, HeartHandshake, Shield, Swords, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { BootstrapPayload, BossChallenge, DailyPlan, PlanExercise } from '../types/game';
import { RANK_ACCENTS, RankEmblem, StarTrack } from '../components/RankEmblem';
import { AnimatedXpCounter } from '../components/ProgressionAnimations';

export type NavDestination =
  | 'dashboard'
  | 'missions'
  | 'arena'
  | 'rank-hall'
  | 'history'
  | 'guild'
  | 'coach'
  | 'settings'
  | 'admin';

export const DashboardPage: React.FC<{
  data: BootstrapPayload;
  onNavigate: (dest: NavDestination) => void;
  onRefresh: () => void;
}> = ({ data, onNavigate, onRefresh }) => {
  const [todayPlan, setTodayPlan] = useState<DailyPlan | null>(null);
  const [exercises, setExercises] = useState<PlanExercise[]>([]);
  const [bosses, setBosses] = useState<BossChallenge[]>([]);
  const [guildSummary, setGuildSummary] = useState<{
    name: string;
    guildRank: number;
    guildXp: number;
  } | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(true);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [fatigue, setFatigue] = useState(2);
  const [soreness, setSoreness] = useState(2);
  const [sleep, setSleep] = useState(4);
  const [painFlag, setPainFlag] = useState(false);
  const [restRequest, setRestRequest] = useState(false);
  const [recoveryNote, setRecoveryNote] = useState('');
  const [savingRecovery, setSavingRecovery] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoadingPlan(true);
      try {
        const [planRes, guildRes] = await Promise.all([
          apiFetch<{ plan: DailyPlan; exercises: PlanExercise[]; bosses: BossChallenge[] }>(
            `/api/plans/today?date=${todayStr}`
          ),
          apiFetch<{ myGuild: { name: string; guildRank: number; guildXp: number } | null }>(
            '/api/guild'
          ),
        ]);
        if (!active) return;
        setTodayPlan(planRes.plan);
        setExercises(planRes.exercises);
        setBosses(planRes.bosses);
        setGuildSummary(guildRes.myGuild);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoadingPlan(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [todayStr]);

  const currentRank =
    data.ranks.find((r) => r.rankOrder === data.progression.currentRankOrder) ?? data.ranks[0];
  const xpPerStar = currentRank?.xpPerStar ?? 100;
  const starProgressPct = Math.min(
    100,
    Math.round((data.progression.currentStarXp / xpPerStar) * 100)
  );
  const accent = RANK_ACCENTS[data.progression.currentRankOrder] ?? RANK_ACCENTS[1];

  const completedExercisesCount = exercises.filter(
    (e) => e.status === 'COMPLETED' || e.status === 'PARTIAL'
  ).length;
  const activeBossesCount = bosses.filter((b) => b.isActive).length;

  const submitRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRecovery(true);
    setRecoveryNotice(null);
    try {
      await apiFetch('/api/recovery/checkin', {
        method: 'POST',
        body: JSON.stringify({
          feedbackDate: todayStr,
          fatigueLevel: fatigue,
          sorenessLevel: soreness,
          sleepQuality: sleep,
          painOrIllnessFlag: painFlag,
          restDayRequested: restRequest,
          notes: recoveryNote,
        }),
      });
      setRecoveryNotice(
        painFlag || restRequest
          ? 'Recovery pause recorded. Your consistency schedule remains protected.'
          : 'Recovery check-in recorded.'
      );
      setRecoveryOpen(false);
      onRefresh();
    } catch (err: any) {
      setRecoveryNotice(err?.message || 'Failed to save recovery check-in.');
    } finally {
      setSavingRecovery(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Primary Ceremonial Rank & XP Progression Panel */}
      <section
        className="obsidian-panel rounded-xl p-6 sm:p-8"
        style={{
          backgroundImage: `radial-gradient(circle at 14% 50%, ${accent.glow}, transparent 42%), var(--panel-gradient)`,
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            <div className="relative flex items-center justify-center self-start sm:self-auto">
              <RankEmblem
                rankOrder={data.progression.currentRankOrder}
                size={104}
                centerpiece
              />
            </div>

            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {data.profile.displayName} · {data.profile.refinedTier} Tier
              </p>
              <h2
                className={`mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-wide ${accent.textClass}`}
              >
                {currentRank?.title ?? 'Initiate'}
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {currentRank?.subtitle}
              </p>
              <div className="mt-4">
                <StarTrack
                  earnedStars={data.progression.currentStars}
                  rankOrder={data.progression.currentRankOrder}
                  size="md"
                />
              </div>
            </div>
          </div>

          {/* Metallic-Framed XP Meter */}
          <div
            data-xp-meter-target="true"
            className="fortress-surface w-full lg:w-[23rem] rounded-xl p-5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                Star Ascension Progress
              </span>
              <span className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                <AnimatedXpCounter
                  value={data.progression.currentStarXp}
                  reducedMotion={data.preferences?.reducedMotion}
                  className="text-[var(--accent-primary)]"
                />{' '}
                <span className="text-[var(--text-secondary)] font-normal">/ {xpPerStar} XP</span>
              </span>
            </div>

            <div className="void-inset mt-3 h-3 w-full overflow-hidden rounded-full p-0.5">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${starProgressPct}%`,
                  background:
                    'linear-gradient(90deg, var(--accent-secondary) 0%, var(--accent-primary) 75%, var(--accent-prestige) 100%)',
                }}
              />
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                Lifetime XP:{' '}
                <strong className="font-mono text-sm text-[var(--text-primary)]">
                  <AnimatedXpCounter
                    value={data.progression.lifetimeXp}
                    reducedMotion={data.preferences?.reducedMotion}
                  />
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('rank-hall')}
                className="text-[var(--accent-primary)] hover:opacity-80 font-medium transition-opacity"
              >
                Rank Hall →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4-KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="obsidian-panel rounded-xl p-4 sm:p-5">
          <p className="text-xs text-[var(--text-secondary)]">Accepted Sessions</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            {data.progression.acceptedSessionsCount}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Permanent record</p>
        </div>
        <div className="obsidian-panel rounded-xl p-4 sm:p-5">
          <p className="text-xs text-[var(--text-secondary)]">Weekly Consistency</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            {data.progression.consistentWeeksCount} wk
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Plan: {data.profile.preferredDays.join(', ')}
          </p>
        </div>
        <div className="obsidian-panel rounded-xl p-4 sm:p-5">
          <p className="text-xs text-[var(--text-secondary)]">Today’s Missions</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[var(--accent-primary)] tabular-nums">
            {loadingPlan ? '—' : `${completedExercisesCount}/${exercises.length}`}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {todayPlan?.status === 'REST_DAY'
              ? 'Scheduled rest day'
              : todayPlan?.status === 'RECOVERY_PAUSED'
              ? 'Recovery paused'
              : `${todayPlan?.targetDurationMinutes ?? data.profile.availableMinutes}m window`}
          </p>
        </div>
        <div className="obsidian-panel rounded-xl p-4 sm:p-5">
          <p className="text-xs text-[var(--text-secondary)]">Guild Standing</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            {guildSummary ? `Rank ${guildSummary.guildRank}` : 'Solo'}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] truncate">
            {guildSummary ? `${guildSummary.name} · ${guildSummary.guildXp} XP` : 'No guild joined'}
          </p>
        </div>
      </section>

      {recoveryNotice && (
        <div
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: 'var(--status-success-bg)',
            borderColor: 'var(--status-success-border)',
            color: 'var(--status-success)',
          }}
        >
          {recoveryNotice}
        </div>
      )}

      {/* Main Split: Today's Missions & Arena + Recovery & Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Today's Missions Snapshot */}
          <div className="obsidian-panel rounded-xl p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
                  Today’s Missions
                </h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {todayPlan?.focusSummary || 'Loading personalized training plan...'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('missions')}
                className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <span>Open Missions</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="mt-4 divide-y divide-[var(--border-subtle)]">
              {loadingPlan ? (
                <div className="py-6 text-sm text-[var(--text-secondary)]">Loading exercises...</div>
              ) : (
                exercises.slice(0, 5).map((ex) => (
                  <div
                    key={ex.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {ex.slotOrder}. {ex.exerciseName}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {ex.category.replace('_', ' ')} ·{' '}
                        <span className="font-mono">{ex.setsRepsOrDuration}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-xs font-medium text-[var(--accent-primary)]">
                        +{ex.xpReward} XP
                      </span>
                      {ex.status === 'COMPLETED' ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--accent-prestige)]" />
                      ) : (
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {ex.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Available Boss Challenges */}
          <div className="obsidian-panel rounded-xl p-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="fortress-surface h-10 w-10 rounded-lg flex items-center justify-center">
                  <Swords className="w-5 h-5 text-[var(--accent-arcane)]" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
                    Boss Arena
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {activeBossesCount > 0
                      ? `${activeBossesCount} individual boss challenge(s) available today`
                      : 'No pending bosses right now'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('arena')}
                className="btn-secondary rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap min-h-[40px]"
              >
                Enter Arena
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Recovery, Achievements & Recent Activity */}
        <div className="space-y-6">
          <div className="obsidian-panel rounded-xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold tracking-wide text-[var(--text-primary)]">
                Recovery Check-In
              </h3>
              <HeartHandshake className="w-4 h-4 text-[var(--accent-primary)]" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Honest fatigue or pain reporting adapts your plan without breaking consistency.
            </p>
            <button
              type="button"
              onClick={() => setRecoveryOpen(!recoveryOpen)}
              className="btn-secondary mt-4 w-full rounded-lg py-2.5 text-xs font-medium min-h-[44px]"
            >
              {recoveryOpen ? 'Hide Check-In' : 'Log Recovery or Rest Day'}
            </button>

            {recoveryOpen && (
              <form
                onSubmit={submitRecovery}
                className="mt-4 space-y-3 border-t border-[var(--border-subtle)] pt-4"
              >
                <div>
                  <label className="flex justify-between text-xs text-[var(--text-secondary)]">
                    <span>Fatigue (1-5)</span>
                    <span className="font-mono text-[var(--text-primary)]">{fatigue}</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={fatigue}
                    onChange={(e) => setFatigue(Number(e.target.value))}
                    className="w-full accent-[var(--accent-primary)]"
                  />
                </div>
                <div>
                  <label className="flex justify-between text-xs text-[var(--text-secondary)]">
                    <span>Soreness (1-5)</span>
                    <span className="font-mono text-[var(--text-primary)]">{soreness}</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={soreness}
                    onChange={(e) => setSoreness(Number(e.target.value))}
                    className="w-full accent-[var(--accent-primary)]"
                  />
                </div>
                <div>
                  <label className="flex justify-between text-xs text-[var(--text-secondary)]">
                    <span>Sleep Quality (1-5)</span>
                    <span className="font-mono text-[var(--text-primary)]">{sleep}</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={sleep}
                    onChange={(e) => setSleep(Number(e.target.value))}
                    className="w-full accent-[var(--accent-primary)]"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={painFlag}
                    onChange={(e) => setPainFlag(e.target.checked)}
                    className="accent-[var(--accent-primary)]"
                  />
                  <span>Experiencing sharp pain or illness</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={restRequest}
                    onChange={(e) => setRestRequest(e.target.checked)}
                    className="accent-[var(--accent-primary)]"
                  />
                  <span>Take a protected recovery rest day</span>
                </label>
                <input
                  type="text"
                  value={recoveryNote}
                  onChange={(e) => setRecoveryNote(e.target.value)}
                  placeholder="Optional note..."
                  className="void-inset w-full rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                <button
                  type="submit"
                  disabled={savingRecovery}
                  className="btn-primary w-full rounded-lg py-2.5 text-xs font-semibold min-h-[44px]"
                >
                  {savingRecovery ? 'Saving...' : 'Save Check-In'}
                </button>
              </form>
            )}
          </div>

          {/* Recent Achievements & Activity */}
          <div className="obsidian-panel rounded-xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold tracking-wide text-[var(--text-primary)]">
                Recent XP Ledger
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs text-[var(--accent-primary)] hover:opacity-80 font-medium"
              >
                Full History
              </button>
            </div>
            {data.recentTransactions.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-muted)]">
                Complete your first mission exercise to record verified XP transactions.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[var(--border-subtle)]">
                {data.recentTransactions.slice(0, 5).map((tx) => (
                  <div key={tx.txUuid} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {tx.sourceLabel}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {tx.validationStatus} ·{' '}
                        <span className="font-mono">
                          {new Date(tx.createdAt).toLocaleDateString()}
                        </span>
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[var(--accent-primary)] shrink-0">
                      +{tx.xpAmount} XP
                    </span>
                  </div>
                ))}
              </div>
            )}

            {data.achievements.length > 0 && (
              <div className="mt-5 pt-4 border-t border-[var(--border-subtle)]">
                <p className="text-xs font-medium text-[var(--accent-prestige)] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[var(--accent-prestige)]" />
                  <span>Unlocked Milestones ({data.achievements.length})</span>
                </p>
                <div className="mt-2 space-y-1.5">
                  {data.achievements.slice(0, 3).map((ach) => (
                    <p key={ach.id} className="text-xs text-[var(--text-secondary)]">
                      {ach.title} ·{' '}
                      <span className="font-mono text-[var(--accent-prestige)]">
                        +{ach.xpAwarded} XP
                      </span>
                    </p>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => onNavigate('guild')}
              className="btn-secondary mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-medium min-h-[40px]"
            >
              <Users className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              <span>Open Guild Hall</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
