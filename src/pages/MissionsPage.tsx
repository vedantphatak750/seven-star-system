import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  BootstrapPayload,
  DailyPlan,
  PlanExercise,
  ProgressionAwardEvent,
} from '../types/game';

export const MissionsPage: React.FC<{
  data: BootstrapPayload;
  onAwardEvent: (event: ProgressionAwardEvent) => void;
  onRefresh: () => void;
}> = ({ data, onAwardEvent, onRefresh }) => {
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [exercises, setExercises] = useState<PlanExercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [busyExId, setBusyExId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Session completion modal state
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState(data.profile.availableMinutes || 30);
  const [difficultyRating, setDifficultyRating] = useState(3);
  const [fatigueRating, setFatigueRating] = useState(2);
  const [feedbackNotes, setFeedbackNotes] = useState('');
  const [stoppedForSafety, setStoppedForSafety] = useState(false);
  const [submittingSession, setSubmittingSession] = useState(false);
  const [sessionDoneMsg, setSessionDoneMsg] = useState<string | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  const loadPlan = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ plan: DailyPlan; exercises: PlanExercise[] }>(
        `/api/plans/today?date=${todayStr}`
      );
      setPlan(res.plan);
      setExercises(res.exercises);
    } catch (err: any) {
      setError(err?.message || 'Failed to load daily missions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlan();
  }, [todayStr]);

  const handleRegenerate = async () => {
    setRegenerating(true);
    setError(null);
    try {
      const res = await apiFetch<{ plan: DailyPlan; exercises: PlanExercise[] }>(
        '/api/plans/regenerate',
        {
          method: 'POST',
          body: JSON.stringify({ date: todayStr }),
        }
      );
      setPlan(res.plan);
      setExercises(res.exercises);
    } catch (err: any) {
      setError(err?.message || 'Could not regenerate plan.');
    } finally {
      setRegenerating(false);
    }
  };

  const handleRecordExercise = async (
    ex: PlanExercise,
    status: 'COMPLETED' | 'PARTIAL' | 'SKIPPED_SAFETY',
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setBusyExId(ex.id);
    setError(null);
    try {
      const res = await apiFetch<{
        exercise: PlanExercise;
        awardResult: ProgressionAwardEvent | null;
      }>(`/api/plans/exercises/${ex.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          completionRatio: status === 'PARTIAL' ? 60 : 100,
        }),
      });

      setExercises((prev) => prev.map((item) => (item.id === ex.id ? res.exercise : item)));

      if (res.awardResult && res.awardResult.awardedXp > 0) {
        onAwardEvent({
          ...res.awardResult,
          sourceRect: { x: rect.left + rect.width * 0.5, y: rect.top },
        });
      }
      onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Could not record exercise.');
    } finally {
      setBusyExId(null);
    }
  };

  const handleCompleteSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan) return;
    setSubmittingSession(true);
    setError(null);
    try {
      const res = await apiFetch<{
        awardResult: ProgressionAwardEvent | null;
        integrityNote: string | null;
      }>('/api/sessions/complete', {
        method: 'POST',
        body: JSON.stringify({
          planId: plan.id,
          durationMinutes,
          difficultyRating,
          fatigueRating,
          feedbackNotes,
          stoppedForSafety,
        }),
      });

      setShowSessionModal(false);
      setSessionDoneMsg(
        stoppedForSafety
          ? 'Session paused safely and recorded with zero consistency penalty.'
          : 'Training session recorded permanently in your history.'
      );
      if (res.awardResult && res.awardResult.awardedXp > 0) {
        onAwardEvent(res.awardResult);
      }
      await loadPlan();
      onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to finalize session.');
    } finally {
      setSubmittingSession(false);
    }
  };

  const anyPending = exercises.some((e) => e.status === 'PENDING');
  const anyCompleted = exercises.some((e) => e.status === 'COMPLETED' || e.status === 'PARTIAL');
  const allResolved = exercises.length > 0 && !anyPending;
  const planClosed = plan?.status === 'COMPLETED';
  const completedCount = exercises.filter(
    (e) => e.status === 'COMPLETED' || e.status === 'PARTIAL'
  ).length;
  const progressPct =
    exercises.length > 0 ? Math.round((completedCount / exercises.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <section className="obsidian-panel rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs text-[var(--text-secondary)]">
            <span className="font-mono">{todayStr}</span> ·{' '}
            <span className="font-mono text-[var(--text-primary)]">{plan?.status ?? 'ACTIVE'}</span>
          </p>
          <h2 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            {plan?.focusSummary || 'Daily Training Missions'}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {plan?.aiReasoning || 'Generating missions tailored to your profile and history...'}
          </p>
          {exercises.length > 0 && (
            <div className="pt-2 max-w-sm">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] mb-1.5">
                <span>Session Completion</span>
                <span className="font-mono text-[var(--text-primary)] tabular-nums">
                  {completedCount}/{exercises.length} ({progressPct}%)
                </span>
              </div>
              <div className="void-inset h-2 w-full overflow-hidden rounded-full p-0.5">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${progressPct}%`,
                    background:
                      'linear-gradient(90deg, var(--accent-secondary) 0%, var(--accent-primary) 75%, var(--accent-prestige) 100%)',
                  }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!anyCompleted && !planClosed && (
            <button
              type="button"
              onClick={handleRegenerate}
              disabled={regenerating || loading}
              className="btn-secondary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium disabled:opacity-50 transition-colors min-h-[44px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
              <span>Regenerate Plan</span>
            </button>
          )}
          {!planClosed && exercises.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSessionModal(true)}
              className="btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition-all min-h-[44px]"
            >
              <Check className="w-4 h-4" />
              <span>{allResolved ? 'Finalize Session (+12 XP)' : 'Finish / Pause Session'}</span>
            </button>
          )}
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

      {sessionDoneMsg && (
        <div
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: 'var(--status-success-bg)',
            borderColor: 'var(--status-success-border)',
            color: 'var(--status-success)',
          }}
        >
          {sessionDoneMsg}
        </div>
      )}

      {/* Exercises List */}
      {loading ? (
        <div className="obsidian-panel rounded-xl p-8 text-center text-sm text-[var(--text-secondary)]">
          Building your personalized missions...
        </div>
      ) : (
        <div className="space-y-4">
          {exercises.map((ex) => {
            const isDone = ex.status !== 'PENDING';
            const isBusy = busyExId === ex.id;
            const isCompleted = ex.status === 'COMPLETED';
            const isPartial = ex.status === 'PARTIAL';
            const isSkipped = ex.status === 'SKIPPED_SAFETY';

            return (
              <article
                key={ex.id}
                className={`obsidian-panel rounded-xl p-5 sm:p-6 transition-colors ${
                  isCompleted
                    ? 'border-[var(--accent-prestige)]/55'
                    : isPartial
                    ? 'border-[var(--accent-primary)]/50'
                    : isSkipped
                    ? 'opacity-70'
                    : ''
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                  <div className="space-y-2 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <span className="font-mono text-[var(--text-primary)]">
                        Slot {ex.slotOrder}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ex.category.replace('_', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-medium text-[var(--accent-primary)]">
                        +{ex.xpReward} XP
                      </span>
                      {isDone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              isCompleted
                                ? 'text-[var(--accent-prestige)]'
                                : isPartial
                                ? 'text-[var(--accent-primary)]'
                                : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {isCompleted && <CheckCircle2 className="w-3.5 h-3.5" />}
                            <span>{ex.status.replace('_', ' ')}</span>
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
                      {ex.exerciseName}
                    </h3>
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                      {ex.instructions}
                    </p>
                    <div className="pt-1.5 flex flex-wrap gap-x-6 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span>
                        Prescription:{' '}
                        <strong className="font-mono font-medium text-[var(--text-primary)]">
                          {ex.setsRepsOrDuration}
                        </strong>
                      </span>
                      <span>
                        Rest:{' '}
                        <strong className="font-medium text-[var(--text-primary)]">
                          {ex.restGuidance}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {!isDone && !planClosed && (
                    <div className="flex flex-wrap lg:flex-col gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => handleRecordExercise(ex, 'COMPLETED', e)}
                        className="btn-primary rounded-lg px-4 py-2.5 text-xs font-semibold disabled:opacity-60 transition-all min-h-[44px]"
                      >
                        {isBusy ? 'Saving...' : 'Complete Exercise'}
                      </button>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleRecordExercise(ex, 'PARTIAL', e)}
                          className="btn-secondary rounded-lg px-3 py-2 text-xs font-medium disabled:opacity-60 transition-colors min-h-[40px]"
                        >
                          Partial (60%)
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleRecordExercise(ex, 'SKIPPED_SAFETY', e)}
                          className="btn-secondary rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-prestige)] disabled:opacity-60 transition-colors min-h-[40px]"
                        >
                          Pause / Skip
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Complete Session Modal */}
      {showSessionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCompleteSession}
            className="obsidian-panel w-full max-w-md rounded-xl p-6 space-y-4"
          >
            <h3 className="font-display text-xl font-semibold tracking-wide text-[var(--text-primary)]">
              Record Training Session
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Session feedback refines future AI routines. Stopping for pain or safety never penalizes
              your consistency or lifetime XP.
            </p>

            <div>
              <label className="flex justify-between text-xs text-[var(--text-secondary)]">
                <span>Duration (minutes)</span>
                <span className="font-mono text-[var(--text-primary)]">{durationMinutes} min</span>
              </label>
              <input
                type="number"
                min={1}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="void-inset mt-1.5 w-full rounded-lg px-3 py-2.5 text-sm font-mono text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs text-[var(--text-secondary)]">
                <span>Perceived Difficulty (1 Easy – 5 Max)</span>
                <span className="font-mono text-[var(--text-primary)]">{difficultyRating}/5</span>
              </label>
              <input
                type="range"
                min={1}
                max={5}
                value={difficultyRating}
                onChange={(e) => setDifficultyRating(Number(e.target.value))}
                className="mt-1 w-full accent-[var(--accent-primary)]"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs text-[var(--text-secondary)]">
                <span>Post-Session Fatigue (1 Fresh – 5 Exhausted)</span>
                <span className="font-mono text-[var(--text-primary)]">{fatigueRating}/5</span>
              </label>
              <input
                type="range"
                min={1}
                max={5}
                value={fatigueRating}
                onChange={(e) => setFatigueRating(Number(e.target.value))}
                className="mt-1 w-full accent-[var(--accent-primary)]"
              />
            </div>

            <label className="fortress-surface flex items-start gap-2.5 rounded-lg p-3 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={stoppedForSafety}
                onChange={(e) => setStoppedForSafety(e.target.checked)}
                className="mt-0.5 accent-[var(--accent-prestige)]"
              />
              <span>
                <strong className="flex items-center gap-1.5 text-[var(--accent-prestige)]">
                  <ShieldAlert className="w-3.5 h-3.5" /> Stopped early for pain, illness, or safety
                </strong>
                <span className="block text-[var(--text-secondary)] mt-0.5">
                  Protects your consistency record and adapts upcoming sessions.
                </span>
              </span>
            </label>

            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                Session Notes
              </label>
              <textarea
                rows={2}
                value={feedbackNotes}
                onChange={(e) => setFeedbackNotes(e.target.value)}
                placeholder="How did your joints, breathing, and pacing feel?"
                className="void-inset w-full rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowSessionModal(false)}
                className="btn-secondary flex-1 rounded-lg py-2.5 text-xs font-medium min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingSession}
                className="btn-primary flex-1 rounded-lg py-2.5 text-xs font-semibold disabled:opacity-60 min-h-[44px]"
              >
                {submittingSession ? 'Recording...' : 'Save Session'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
