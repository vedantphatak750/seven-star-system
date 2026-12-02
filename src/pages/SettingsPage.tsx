import React, { useState } from 'react';
import { LogOut, Monitor, Moon, Save, Sun } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { AppearanceTheme, BootstrapPayload } from '../types/game';
import { PWAInstallButton } from '../components/PWAInstallButton';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const THEME_OPTIONS: Array<{
  id: AppearanceTheme;
  title: string;
  subtitle: string;
  icon: React.ComponentType<any>;
  swatches: [string, string, string];
}> = [
  {
    id: 'dark',
    title: 'Dark — Royal Plum',
    subtitle: 'Deep celestial obsidian-plum surfaces with muted lavender & gold accents.',
    icon: Moon,
    swatches: ['#100D18', '#1C1628', '#B69AE8'],
  },
  {
    id: 'light',
    title: 'Light — Obsidian & Antique Gold',
    subtitle: 'Illuminated ancient archive parchment with dark obsidian ink and antique gold.',
    icon: Sun,
    swatches: ['#F3EFE6', '#FFF9EE', '#987039'],
  },
  {
    id: 'system',
    title: 'System',
    subtitle: 'Automatically matches your device’s light or dark appearance preference.',
    icon: Monitor,
    swatches: ['#1C1628', '#987039', '#F3EFE6'],
  },
];

export const SettingsPage: React.FC<{
  data: BootstrapPayload;
  theme: AppearanceTheme;
  onThemeChange: (next: AppearanceTheme) => void;
  onRefresh: () => void;
  onSignOut: () => void;
}> = ({ data, theme, onThemeChange, onRefresh, onSignOut }) => {
  const [displayName, setDisplayName] = useState(data.profile.displayName);
  const [availableMinutes, setAvailableMinutes] = useState(data.profile.availableMinutes);
  const [preferredDays, setPreferredDays] = useState<string[]>(data.profile.preferredDays);
  const [physicalLimitations, setPhysicalLimitations] = useState(data.profile.physicalLimitations);
  const [recoveryPreferences, setRecoveryPreferences] = useState(data.profile.recoveryPreferences);

  const [soundEnabled, setSoundEnabled] = useState(data.preferences?.soundEnabled ?? true);
  const [reducedMotion, setReducedMotion] = useState(data.preferences?.reducedMotion ?? false);
  const [skipAnimations, setSkipAnimations] = useState(data.preferences?.skipAnimations ?? false);
  const [notifyDaily, setNotifyDaily] = useState(data.preferences?.notifyDailyMissions ?? true);
  const [notifyGuild, setNotifyGuild] = useState(data.preferences?.notifyGuildChallenges ?? true);
  const [notifyRest, setNotifyRest] = useState(data.preferences?.notifyRestReminders ?? true);
  const [shareGuild, setShareGuild] = useState(data.preferences?.shareGuildActivity ?? true);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleDay = (d: string) => {
    setPreferredDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      await Promise.all([
        apiFetch('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            displayName,
            availableMinutes,
            preferredDays: preferredDays.length > 0 ? preferredDays : ['Mon', 'Wed', 'Fri'],
            physicalLimitations,
            recoveryPreferences,
          }),
        }),
        apiFetch('/api/preferences', {
          method: 'PATCH',
          body: JSON.stringify({
            appearanceTheme: theme,
            soundEnabled,
            reducedMotion,
            skipAnimations,
            notifyDailyMissions: notifyDaily,
            notifyGuildChallenges: notifyGuild,
            notifyRestReminders: notifyRest,
            shareGuildActivity: shareGuild,
          }),
        }),
      ]);
      setNotice('Settings saved.');
      onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <section className="obsidian-panel rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Settings
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Account: <span className="text-[var(--text-primary)]">{data.user.email}</span> · Role:{' '}
            <span className="font-mono text-[var(--text-primary)]">{data.user.role}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onSignOut}
            className="btn-secondary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium min-h-[40px]"
          >
            <LogOut className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span>Sign Out</span>
          </button>
        </div>
      </section>

      {notice && (
        <div
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: 'var(--status-success-bg)',
            borderColor: 'var(--status-success-border)',
            color: 'var(--status-success)',
          }}
        >
          {notice}
        </div>
      )}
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

      {/* Appearance Theme Selector */}
      <section className="obsidian-panel rounded-xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
            Appearance
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Choose between Royal Plum dark mode, Obsidian &amp; Antique Gold light mode, or follow
            your device setting. Changes apply instantly.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onThemeChange(opt.id)}
                className={`text-left rounded-xl p-4 border transition-all flex flex-col justify-between gap-3 ${
                  active
                    ? 'fortress-surface border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40'
                    : 'void-inset border-[var(--border-default)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon
                      className={`w-4 h-4 ${
                        active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      {opt.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {opt.swatches.map((hex, i) => (
                      <span
                        key={i}
                        className="w-3 h-3 rounded-full border border-[var(--border-default)]"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {opt.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      <form onSubmit={handleSaveAll} className="obsidian-panel rounded-xl p-6 space-y-6">
        <section className="space-y-4">
          <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
            Training Preferences
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[var(--text-secondary)]">Display Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)]">
                Session Window:{' '}
                <span className="font-mono font-medium text-[var(--accent-primary)]">
                  {availableMinutes} min
                </span>
              </label>
              <input
                type="range"
                min={15}
                max={75}
                step={5}
                value={availableMinutes}
                onChange={(e) => setAvailableMinutes(Number(e.target.value))}
                className="mt-3 w-full accent-[var(--accent-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-2">
              Planned Training Days
            </label>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleDay(d)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium border transition-colors min-h-[40px] ${
                    preferredDays.includes(d)
                      ? 'fortress-surface border-[var(--accent-primary)] text-[var(--text-primary)]'
                      : 'void-inset text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[var(--text-secondary)]">
                Physical Limitations
              </label>
              <textarea
                rows={2}
                value={physicalLimitations}
                onChange={(e) => setPhysicalLimitations(e.target.value)}
                className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)]">
                Recovery Preferences
              </label>
              <textarea
                rows={2}
                value={recoveryPreferences}
                onChange={(e) => setRecoveryPreferences(e.target.value)}
                className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>
        </section>

        <hr className="border-[var(--border-subtle)]" />

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h3 className="font-display text-base font-semibold tracking-wide text-[var(--text-primary)]">
              Sound & Animation Controls
            </h3>
            <label className="flex items-center justify-between text-xs text-[var(--text-primary)] cursor-pointer py-1">
              <span>Harmonic XP & Rank Sound Effects</span>
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-[var(--text-primary)] cursor-pointer py-1">
              <span>Reduced Motion Mode</span>
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-[var(--text-primary)] cursor-pointer py-1">
              <span>Skip XP & Star Ceremonies</span>
              <input
                type="checkbox"
                checked={skipAnimations}
                onChange={(e) => setSkipAnimations(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-base font-semibold tracking-wide text-[var(--text-primary)]">
              Notifications & Privacy
            </h3>
            <label className="flex items-center justify-between text-xs text-[var(--text-primary)] cursor-pointer py-1">
              <span>Daily Mission Reminders</span>
              <input
                type="checkbox"
                checked={notifyDaily}
                onChange={(e) => setNotifyDaily(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-[var(--text-primary)] cursor-pointer py-1">
              <span>Guild Challenge Updates</span>
              <input
                type="checkbox"
                checked={notifyGuild}
                onChange={(e) => setNotifyGuild(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-[var(--text-primary)] cursor-pointer py-1">
              <span>Honoured Recovery Reminders</span>
              <input
                type="checkbox"
                checked={notifyRest}
                onChange={(e) => setNotifyRest(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-[var(--text-primary)] cursor-pointer py-1">
              <span>Show Contribution Totals in Guild Hall</span>
              <input
                type="checkbox"
                checked={shareGuild}
                onChange={(e) => setShareGuild(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
          </div>
        </section>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold disabled:opacity-60 min-h-[44px]"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
