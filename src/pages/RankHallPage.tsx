import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  Achievement,
  GrandmasterEligibility,
  RankDefinition,
  RankProgression,
} from '../types/game';
import { RANK_ACCENTS, RankEmblem, StarTrack } from '../components/RankEmblem';

interface RankHistoryItem {
  id: number;
  eventType: string;
  fromRankOrder: number;
  toRankOrder: number;
  starNumber: number | null;
  xpAtEvent: number;
  createdAt: string;
}

export const RankHallPage: React.FC = () => {
  const [ranks, setRanks] = useState<RankDefinition[]>([]);
  const [progression, setProgression] = useState<RankProgression | null>(null);
  const [history, setHistory] = useState<RankHistoryItem[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [gm, setGm] = useState<GrandmasterEligibility | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{
      ranks: RankDefinition[];
      progression: RankProgression;
      history: RankHistoryItem[];
      achievements: Achievement[];
      grandmasterEligibility: GrandmasterEligibility;
    }>('/api/progression/rank-hall')
      .then((res) => {
        setRanks(res.ranks);
        setProgression(res.progression);
        setHistory(res.history);
        setAchievements(res.achievements);
        setGm(res.grandmasterEligibility);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !progression) {
    return (
      <div className="obsidian-panel rounded-xl p-8 text-center text-sm text-[var(--text-secondary)]">
        Loading Rank Hall...
      </div>
    );
  }

  const currentRankDef = ranks.find((r) => r.rankOrder === progression.currentRankOrder);
  const xpPerStar = currentRankDef?.xpPerStar ?? 100;
  const xpNeededForNextStar = Math.max(0, xpPerStar - progression.currentStarXp);
  const starsRemainingInRank = Math.max(0, 5 - progression.currentStars);
  const starProgressPct = Math.min(
    100,
    Math.round((progression.currentStarXp / xpPerStar) * 100)
  );
  const currentAccent = RANK_ACCENTS[progression.currentRankOrder] ?? RANK_ACCENTS[1];

  return (
    <div className="space-y-6">
      {/* Active Rank Overview */}
      <section
        className="obsidian-panel rounded-xl p-6 sm:p-7"
        style={{
          backgroundImage: `radial-gradient(circle at 12% 50%, ${currentAccent.glow}, transparent 45%), var(--panel-gradient)`,
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <RankEmblem
              rankOrder={progression.currentRankOrder}
              size={84}
              centerpiece
            />
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Seven-Rank Progression · Rank {progression.currentRankOrder} of 7
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-wide text-[var(--text-primary)]">
                Rank Hall · 9,050 Total Mastery XP
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Earn all five stars within your current rank to ascend. Lifetime XP remains permanent
                across promotions.
              </p>
            </div>
          </div>

          <div className="fortress-surface rounded-xl px-5 py-4 text-xs space-y-2 lg:w-80 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Next Star Required</span>
              <strong className="font-mono text-[var(--accent-primary)] tabular-nums">
                {xpNeededForNextStar} XP
              </strong>
            </div>
            <div className="void-inset h-2 w-full overflow-hidden rounded-full p-0.5">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${starProgressPct}%`,
                  background:
                    'linear-gradient(90deg, var(--accent-secondary) 0%, var(--accent-primary) 75%, var(--accent-prestige) 100%)',
                }}
              />
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-[var(--border-subtle)]">
              <span className="text-[var(--text-secondary)]">Stars Remaining in Rank</span>
              <strong className="font-mono text-[var(--text-primary)] tabular-nums">
                {starsRemainingInRank} / 5
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* All 7 Ranks Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {ranks.map((rank) => {
          const isCurrent = rank.rankOrder === progression.currentRankOrder;
          const isCompleted = rank.rankOrder < progression.currentRankOrder;
          const isLocked = rank.rankOrder > progression.currentRankOrder;
          const earnedStars = isCompleted
            ? 5
            : isCurrent
            ? progression.currentStars
            : 0;
          const accent = RANK_ACCENTS[rank.rankOrder] ?? RANK_ACCENTS[1];

          return (
            <article
              key={rank.id}
              className={`obsidian-panel rounded-xl p-5 flex flex-col justify-between gap-4 ${
                isCurrent
                  ? accent.borderClass
                  : isCompleted
                  ? 'border-[var(--accent-prestige)]/50'
                  : 'opacity-80'
              }`}
            >
              <div className="flex items-center gap-4">
                <RankEmblem
                  rankOrder={rank.rankOrder}
                  size={74}
                  locked={isLocked}
                  centerpiece={isCurrent}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="font-mono">Rank {rank.rankOrder}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isCurrent
                          ? 'text-[var(--accent-primary)] font-medium'
                          : isCompleted
                          ? 'text-[var(--accent-prestige)] font-medium'
                          : 'text-[var(--text-muted)]'
                      }
                    >
                      {isCurrent ? 'Active' : isCompleted ? 'Completed' : 'Locked'}
                    </span>
                  </div>
                  <h3
                    className={`mt-1 font-display text-lg font-bold tracking-wide ${
                      isLocked ? 'text-[var(--text-muted)]' : accent.textClass
                    }`}
                  >
                    {rank.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{rank.subtitle}</p>
                </div>
              </div>

              <div className="pt-3.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <StarTrack earnedStars={earnedStars} rankOrder={rank.rankOrder} size="sm" />
                <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                  {rank.xpPerStar} XP/star · {rank.totalRankXp.toLocaleString()} XP
                </span>
              </div>
            </article>
          );
        })}
      </section>

      {/* Grandmaster Ascension Gates */}
      {gm && (
        <section className="obsidian-panel rounded-xl p-6 border-[var(--accent-prestige)]/45">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--accent-prestige)]">
                The Grandmaster Ascension Requirements
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Rank VII cannot be reached through XP alone. All four sustained consistency gates
                must be satisfied after completing Grand Elite.
              </p>
            </div>
            {!gm.eligible && <Lock className="w-5 h-5 text-[var(--accent-prestige)]/80 shrink-0" />}
          </div>

          <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="void-inset rounded-lg p-3.5">
              <p className="text-xs text-[var(--text-secondary)]">Account Tenure</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
                {gm.accountDays} / {gm.minDays} days
              </p>
            </div>
            <div className="void-inset rounded-lg p-3.5">
              <p className="text-xs text-[var(--text-secondary)]">Accepted Sessions</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
                {gm.sessionsCount} / {gm.minSessions}
              </p>
            </div>
            <div className="void-inset rounded-lg p-3.5">
              <p className="text-xs text-[var(--text-secondary)]">Qualifying Weeks</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
                {gm.consistentWeeks} / {gm.minWeeks}
              </p>
            </div>
            <div className="void-inset rounded-lg p-3.5">
              <p className="text-xs text-[var(--text-secondary)]">Development Milestones</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
                {gm.milestoneCount} / {gm.minMilestones}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Permanent Rank & Milestone History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="obsidian-panel rounded-xl p-6">
          <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
            Star & Promotion Log
          </h3>
          {history.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--text-muted)]">
              No stars unlocked yet. Earn 100 XP in Initiate to illuminate your first star.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[var(--border-subtle)]">
              {history.map((h) => (
                <div key={h.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                  <span
                    className={
                      h.eventType === 'RANK_PROMOTION'
                        ? 'font-medium text-[var(--accent-prestige)]'
                        : 'text-[var(--text-primary)]'
                    }
                  >
                    {h.eventType === 'RANK_PROMOTION'
                      ? `Promoted from Rank ${h.fromRankOrder} to Rank ${h.toRankOrder}`
                      : `Unlocked Rank ${h.toRankOrder} · Star ${h.starNumber}`}
                  </span>
                  <span className="font-mono text-[var(--text-secondary)] shrink-0">
                    {h.xpAtEvent} XP · {new Date(h.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="obsidian-panel rounded-xl p-6">
          <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
            Development Milestones
          </h3>
          {achievements.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--text-muted)]">
              Complete sessions and qualifying weeks to unlock one-time +15 XP milestones.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[var(--border-subtle)]">
              {achievements.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">{a.title}</p>
                    <p className="text-[var(--text-secondary)]">{a.description}</p>
                  </div>
                  <span className="font-mono font-semibold text-[var(--accent-prestige)] shrink-0">
                    +{a.xpAwarded} XP
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
