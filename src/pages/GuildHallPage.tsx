import React, { useEffect, useState } from 'react';
import { CheckCircle2, Shield, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { GuildEmblem } from '../components/RankEmblem';

interface GuildSummary {
  id: number;
  name: string;
  emblemType: string;
  description: string;
  guildRank: number;
  guildXp: number;
}

interface GuildMember {
  userId: number;
  role: string;
  displayName: string;
  tier: string;
  currentRankOrder: number;
  currentStars: number;
  totalContributedXp: number | null;
}

interface GuildChallenge {
  id: number;
  weekStartDate: string;
  title: string;
  description: string;
  difficulty: string;
  targetPoints: number;
  currentPoints: number;
  guildXpReward: number;
  status: string;
  myPersonalTarget: { targetPoints: number; label: string };
}

interface GuildContribution {
  id: number;
  displayName: string;
  contributionPoints: number;
  guildXpGenerated: number;
  validationStatus: string;
  note: string | null;
  createdAt: string;
}

export const GuildHallPage: React.FC = () => {
  const [myGuild, setMyGuild] = useState<GuildSummary | null>(null);
  const [members, setMembers] = useState<GuildMember[]>([]);
  const [challenges, setChallenges] = useState<GuildChallenge[]>([]);
  const [contributions, setContributions] = useState<GuildContribution[]>([]);
  const [availableGuilds, setAvailableGuilds] = useState<GuildSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create Guild state
  const [newName, setNewName] = useState('');
  const [newEmblem, setNewEmblem] = useState('AEGIS');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);

  // Contribution state
  const [contribPoints, setContribPoints] = useState<Record<number, number>>({});
  const [contribNotes, setContribNotes] = useState<Record<number, string>>({});
  const [busyChallengeId, setBusyChallengeId] = useState<number | null>(null);

  const loadGuild = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        myGuild: GuildSummary | null;
        members: GuildMember[];
        challenges: GuildChallenge[];
        contributions: GuildContribution[];
        availableGuilds: GuildSummary[];
      }>('/api/guild');
      setMyGuild(res.myGuild);
      setMembers(res.members);
      setChallenges(res.challenges);
      setContributions(res.contributions);
      setAvailableGuilds(res.availableGuilds);
    } catch (err: any) {
      setError(err?.message || 'Failed to load Guild Hall.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGuild();
  }, []);

  const handleCreateGuild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await apiFetch('/api/guild/create', {
        method: 'POST',
        body: JSON.stringify({ name: newName, emblemType: newEmblem, description: newDesc }),
      });
      await loadGuild();
    } catch (err: any) {
      setError(err?.message || 'Could not create guild.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinGuild = async (guildId: number) => {
    setError(null);
    try {
      await apiFetch('/api/guild/join', {
        method: 'POST',
        body: JSON.stringify({ guildId }),
      });
      await loadGuild();
    } catch (err: any) {
      setError(err?.message || 'Could not join guild.');
    }
  };

  const handleContribute = async (c: GuildChallenge) => {
    setBusyChallengeId(c.id);
    setError(null);
    try {
      await apiFetch('/api/guild/contribute', {
        method: 'POST',
        body: JSON.stringify({
          challengeId: c.id,
          points: contribPoints[c.id] ?? 10,
          note: contribNotes[c.id] ?? '',
        }),
      });
      await loadGuild();
    } catch (err: any) {
      setError(err?.message || 'Contribution failed.');
    } finally {
      setBusyChallengeId(null);
    }
  };

  if (loading) {
    return (
      <div className="obsidian-panel rounded-xl p-8 text-center text-sm text-[var(--text-secondary)]">
        Loading Guild Hall...
      </div>
    );
  }

  if (!myGuild) {
    return (
      <div className="space-y-6">
        <section className="obsidian-panel rounded-xl p-6">
          <h2 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Guild Hall
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Guild XP is separate from your personal rank. Form a company or join your fellow pilot
            players for cooperative weekly boss challenges.
          </p>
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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateGuild} className="obsidian-panel rounded-xl p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
              Create a Guild
            </h3>
            <div>
              <label className="block text-xs text-[var(--text-secondary)]">Guild Name</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Iron Vanguard"
                className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)]">Emblem Crest</label>
              <select
                value={newEmblem}
                onChange={(e) => setNewEmblem(e.target.value)}
                className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
              >
                <option value="AEGIS">Aegis Steel</option>
                <option value="VANGUARD">Vanguard Crest</option>
                <option value="CITADEL">Citadel Violet</option>
                <option value="SOLARIS">Solaris Gold</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)]">
                Charter Description
              </label>
              <textarea
                rows={2}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Steady consistency and cooperative weekly challenges."
                className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="btn-primary w-full rounded-lg py-3 text-sm font-semibold disabled:opacity-60 min-h-[44px]"
            >
              {creating ? 'Founding Guild...' : 'Create Guild'}
            </button>
          </form>

          <div className="obsidian-panel rounded-xl p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
              Existing Pilot Guilds
            </h3>
            {availableGuilds.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No guilds founded yet. Create the first company for your four-player pilot group.
              </p>
            ) : (
              <div className="space-y-3">
                {availableGuilds.map((g) => (
                  <div
                    key={g.id}
                    className="fortress-surface rounded-lg p-4 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GuildEmblem emblemType={g.emblemType} size={42} />
                      <div className="min-w-0">
                        <p className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                          {g.name}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Rank <span className="font-mono">{g.guildRank}</span> ·{' '}
                          <span className="font-mono text-[var(--accent-prestige)]">
                            {g.guildXp}
                          </span>{' '}
                          Guild XP
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJoinGuild(g.id)}
                      className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold min-h-[40px]"
                    >
                      Join
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Guild Header */}
      <section className="obsidian-panel rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <GuildEmblem emblemType={myGuild.emblemType} size={64} />
          <div>
            <p className="text-xs text-[var(--text-secondary)]">
              Guild Rank <span className="font-mono text-[var(--text-primary)]">{myGuild.guildRank}</span>{' '}
              · Separate Guild Progression
            </p>
            <h2 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
              {myGuild.name}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{myGuild.description}</p>
          </div>
        </div>
        <div className="fortress-surface rounded-lg px-5 py-3 text-right">
          <p className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Guild XP</p>
          <p className="font-mono text-2xl font-semibold text-[var(--accent-prestige)] tabular-nums">
            {myGuild.guildXp.toLocaleString()}
          </p>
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

      {/* Two Weekly Guild Boss Challenges */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {challenges.map((c) => {
          const pct = Math.min(100, Math.round((c.currentPoints / c.targetPoints) * 100));
          const isCompleted = c.status === 'COMPLETED';
          return (
            <article
              key={c.id}
              className={`obsidian-panel rounded-xl p-6 space-y-4 ${
                isCompleted
                  ? 'border-[var(--accent-prestige)]/55'
                  : 'border-[var(--accent-arcane)]/45'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>
                  Weekly Collective Boss · {c.difficulty} · Week{' '}
                  <span className="font-mono">{c.weekStartDate}</span>
                </span>
                <span className="font-mono font-semibold text-[var(--accent-prestige)]">
                  +{c.guildXpReward} Guild XP
                </span>
              </div>
              <h3 className="font-display text-xl font-semibold tracking-wide text-[var(--text-primary)]">
                {c.title}
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {c.description}
              </p>

              <div className="void-inset rounded-lg p-3.5 text-xs">
                <p className="text-[var(--text-secondary)]">
                  Your Tailored Contribution Target:{' '}
                  <strong className="text-[var(--accent-primary)] font-medium">
                    {c.myPersonalTarget.label}
                  </strong>
                </p>
                <div className="mt-2.5 flex items-center justify-between font-mono text-[var(--text-primary)]">
                  <span>Collective Progress</span>
                  <span>
                    {c.currentPoints} / {c.targetPoints} pts ({pct}%)
                  </span>
                </div>
                <div className="void-inset mt-2 h-2.5 w-full rounded-full overflow-hidden p-0.5">
                  <div
                    className="h-full rounded-full transition-all duration-500 ease-out"
                    style={{
                      width: `${pct}%`,
                      background: isCompleted
                        ? 'var(--accent-prestige)'
                        : 'linear-gradient(90deg, var(--accent-secondary) 0%, var(--accent-primary) 75%, var(--accent-prestige) 100%)',
                    }}
                  />
                </div>
              </div>

              {isCompleted ? (
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent-prestige)] pt-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Guild Boss Conquered This Week</span>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="number"
                    min={5}
                    max={c.myPersonalTarget.targetPoints}
                    value={contribPoints[c.id] ?? 10}
                    onChange={(e) =>
                      setContribPoints((prev) => ({ ...prev, [c.id]: Number(e.target.value) }))
                    }
                    className="void-inset w-full sm:w-24 rounded-lg px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[40px]"
                  />
                  <input
                    type="text"
                    value={contribNotes[c.id] ?? ''}
                    onChange={(e) =>
                      setContribNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                    }
                    placeholder="Contribution note..."
                    className="void-inset flex-1 rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[40px]"
                  />
                  <button
                    type="button"
                    disabled={busyChallengeId === c.id}
                    onClick={() => handleContribute(c)}
                    className="btn-prestige rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-60 min-h-[40px]"
                  >
                    {busyChallengeId === c.id ? 'Saving...' : 'Contribute'}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </section>

      {/* Members & Guild Contributions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="obsidian-panel rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-4 h-4 text-[var(--accent-primary)]" />
            <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
              Guild Members ({members.length})
            </h3>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {members.map((m) => (
              <div key={m.userId} className="py-3 flex items-center justify-between text-xs gap-2">
                <div>
                  <p className="font-medium text-[var(--text-primary)]">{m.displayName}</p>
                  <p className="text-[var(--text-secondary)]">
                    {m.role} · Rank <span className="font-mono">{m.currentRankOrder}</span> (
                    <span className="font-mono text-[var(--accent-prestige)]">
                      {m.currentStars}/5 ★
                    </span>
                    ) · {m.tier}
                  </p>
                </div>
                <span className="font-mono font-semibold text-[var(--accent-prestige)] shrink-0">
                  {m.totalContributedXp !== null ? `${m.totalContributedXp} GXP` : 'Private'}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-4 pt-3 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
            Private health, injury, and recovery details are never shared with guildmates.
          </p>
        </section>

        <section className="obsidian-panel rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Shield className="w-4 h-4 text-[var(--accent-prestige)]" />
            <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
              Recent Contributions
            </h3>
          </div>
          {contributions.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No guild contributions logged yet.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {contributions.slice(0, 10).map((ct) => (
                <div key={ct.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--text-primary)] truncate">
                      {ct.displayName} {ct.note ? `· ${ct.note}` : ''}
                    </p>
                    <p className="text-[var(--text-muted)]">
                      {ct.validationStatus} ·{' '}
                      <span className="font-mono">
                        {new Date(ct.createdAt).toLocaleDateString()}
                      </span>
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-[var(--accent-prestige)] shrink-0">
                    +{ct.contributionPoints} pts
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
