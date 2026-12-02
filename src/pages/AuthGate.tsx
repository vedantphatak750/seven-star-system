import React, { useState } from 'react';
import { KeyRound, LogOut, Monitor, Moon, ShieldCheck, Sun } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiFetch } from '../lib/api';
import { AppearanceTheme } from '../types/game';
import { RankEmblem } from '../components/RankEmblem';

export const AuthGate: React.FC<{
  mode: 'LOGIN' | 'INVITE_REQUIRED';
  userEmail?: string;
  theme?: AppearanceTheme;
  onThemeChange?: (next: AppearanceTheme) => void;
  onSuccess: () => void;
  onSignOut: () => void;
}> = ({ mode, userEmail, theme = 'dark', onThemeChange, onSuccess, onSignOut }) => {
  const [loading, setLoading] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [accessNotice, setAccessNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
      onSuccess();
    } catch (err: any) {
      setError(err?.message || 'Sign-in could not be completed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRedeemInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setError(null);
    setAccessNotice(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; accessCodeMessage?: string | null }>(
        '/api/invitations/redeem',
        {
          method: 'POST',
          body: JSON.stringify({
            inviteCode: inviteCode.trim(),
            accessCode: accessCode.trim() || undefined,
          }),
        }
      );
      if (res.accessCodeMessage) {
        setAccessNotice(res.accessCodeMessage);
        window.setTimeout(() => onSuccess(), 1100);
      } else {
        onSuccess();
      }
    } catch (err: any) {
      setError(err?.message || 'Invitation code could not be verified.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-4"
      style={{ backgroundImage: 'var(--ambient-glow)' }}
    >
      <div className="obsidian-panel w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 rounded-xl overflow-hidden">
        {/* Left crest & visual identity */}
        <div className="p-8 sm:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[var(--border-default)] bg-[var(--bg-sidebar)]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium tracking-[0.12em] uppercase text-[var(--accent-prestige)]">
                Private Pilot · Four-Player Order
              </p>
              <h1 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-wide text-[var(--text-primary)] text-balance">
                THE OBSIDIAN ORDER
              </h1>
            </div>

            {onThemeChange && (
              <div className="void-inset inline-flex items-center rounded-lg p-1 shrink-0">
                {(
                  [
                    { id: 'dark', icon: Moon, label: 'Dark mode' },
                    { id: 'light', icon: Sun, label: 'Light mode' },
                    { id: 'system', icon: Monitor, label: 'System theme' },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = theme === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onThemeChange(item.id)}
                      aria-label={item.label}
                      className={`p-1.5 rounded-md transition-colors ${
                        active
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            Seven-Rank Journey — a personalised dark-fantasy training system built around
            sustainable schedules, five-star rank progression, guild challenges, and history-aware
            coaching.
          </p>

          <div className="my-10 flex items-center justify-center gap-5">
            <RankEmblem rankOrder={1} size={56} />
            <RankEmblem rankOrder={4} size={68} />
            <RankEmblem rankOrder={7} size={82} centerpiece />
          </div>

          <div className="flex items-center gap-3 font-mono text-xs text-[var(--text-secondary)]">
            <span>7 Ranks</span>
            <span aria-hidden="true">·</span>
            <span>35 Mastery Stars</span>
            <span aria-hidden="true">·</span>
            <span className="text-[var(--accent-prestige)]">9,050 Lifetime XP</span>
          </div>
        </div>

        {/* Right authentication or invitation gate */}
        <div className="p-8 sm:p-10 flex flex-col justify-center bg-[var(--bg-surface)]">
          {mode === 'LOGIN' ? (
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-wide text-[var(--text-primary)]">
                Enter the Hall
              </h2>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Sign in with your Google account to access your private player profile, daily
                missions, and progression ledger.
              </p>

              {error && (
                <div
                  className="mt-4 rounded-lg border px-4 py-3 text-xs"
                  style={{
                    backgroundColor: 'var(--status-danger-bg)',
                    borderColor: 'var(--status-danger-border)',
                    color: 'var(--status-danger)',
                  }}
                >
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="btn-primary mt-6 w-full inline-flex items-center justify-center gap-3 rounded-lg px-5 py-3 text-sm font-semibold disabled:opacity-60 transition-all min-h-[48px]"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{loading ? 'Signing in...' : 'Sign In with Google'}</span>
              </button>

              <p className="mt-5 text-xs leading-relaxed text-[var(--text-muted)]">
                New pilot accounts require an invitation code issued by the administrator after
                signing in.
              </p>
            </div>
          ) : (
            <form onSubmit={handleRedeemInvite}>
              <h2 className="font-display text-2xl font-semibold tracking-wide text-[var(--text-primary)]">
                Private Pilot Invitation
              </h2>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Signed in as{' '}
                <span className="text-[var(--text-primary)] font-medium">{userEmail}</span>. Enter
                your pilot invitation code to activate your account.
              </p>

              {error && (
                <div
                  className="mt-4 rounded-lg border px-4 py-3 text-xs"
                  style={{
                    backgroundColor: 'var(--status-danger-bg)',
                    borderColor: 'var(--status-danger-border)',
                    color: 'var(--status-danger)',
                  }}
                >
                  {error}
                </div>
              )}

              {accessNotice && (
                <div
                  className="mt-4 rounded-lg border px-4 py-3 text-xs"
                  style={{
                    backgroundColor: 'var(--status-warning-bg)',
                    borderColor: 'var(--status-warning-border)',
                    color: 'var(--status-warning)',
                  }}
                >
                  {accessNotice}
                </div>
              )}

              <label className="mt-5 block text-xs font-medium text-[var(--text-secondary)]">
                Invitation Code
              </label>
              <div className="mt-1.5 relative">
                <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="SRJ-PILOT-01"
                  required
                  className="void-inset w-full rounded-lg pl-10 pr-4 py-3 text-sm font-mono uppercase text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
                />
              </div>

              <label className="mt-4 block text-xs font-medium text-[var(--text-secondary)]">
                Access Code (Optional)
              </label>
              <input
                type="password"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="Leave blank if none"
                autoComplete="off"
                className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
              />

              <button
                type="submit"
                disabled={loading}
                className="btn-primary mt-5 w-full rounded-lg px-5 py-3 text-sm font-semibold disabled:opacity-60 transition-all min-h-[48px]"
              >
                {loading ? 'Verifying...' : 'Activate Pilot Account'}
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="btn-secondary mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium min-h-[44px]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
