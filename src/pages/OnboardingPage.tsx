import React, { useState } from 'react';
import { Check, ChevronRight, Monitor, Moon, Sun } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { AppearanceTheme } from '../types/game';

const GOALS = [
  'Strength',
  'Mobility & Joint Health',
  'Cardio Endurance',
  'Balance & Posture',
  'Stress Relief',
];
const EQUIPMENT = [
  { id: 'bodyweight', label: 'Bodyweight Only' },
  { id: 'dumbbells', label: 'Dumbbells' },
  { id: 'resistance_bands', label: 'Resistance Bands' },
  { id: 'kettlebell', label: 'Kettlebell' },
  { id: 'pullup_bar', label: 'Pull-Up Bar' },
  { id: 'jump_rope', label: 'Jump Rope' },
  { id: 'gym_access', label: 'Full Gym Access' },
];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PREFS = [
  'Slow-Tempo Strength',
  'Low-Impact Cardio',
  'Core & Stability',
  'Deep Mobility',
  'Skill Progressions',
];

export const OnboardingPage: React.FC<{
  initialDisplayName: string;
  theme?: AppearanceTheme;
  onThemeChange?: (next: AppearanceTheme) => void;
  onCompleted: () => void;
}> = ({ initialDisplayName, theme = 'dark', onThemeChange, onCompleted }) => {
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [ageBand, setAgeBand] = useState('18-29');
  const [heightCm, setHeightCm] = useState('');
  const [trainingExperience, setTrainingExperience] = useState('Beginner (< 6 months)');
  const [activityLevel, setActivityLevel] = useState('Lightly active (1-2 days/week)');
  const [fitnessGoals, setFitnessGoals] = useState<string[]>([
    'Strength',
    'Mobility & Joint Health',
  ]);
  const [availableEquipment, setAvailableEquipment] = useState<string[]>(['bodyweight']);
  const [availableMinutes, setAvailableMinutes] = useState(30);
  const [preferredDays, setPreferredDays] = useState<string[]>(['Mon', 'Wed', 'Fri']);
  const [exercisePreferences, setExercisePreferences] = useState<string[]>(['Core & Stability']);
  const [physicalLimitations, setPhysicalLimitations] = useState('None reported');
  const [recoveryPreferences, setRecoveryPreferences] = useState('Light mobility and walking');
  const [accessCode, setAccessCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [neutralNotice, setNeutralNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleItem = (list: string[], setList: (v: string[]) => void, value: string) => {
    setList(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNeutralNotice(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ profile: unknown; accessCodeMessage?: string | null }>(
        '/api/onboarding',
        {
          method: 'POST',
          body: JSON.stringify({
            displayName,
            ageBand,
            heightCm: heightCm ? Number(heightCm) : null,
            trainingExperience,
            activityLevel,
            fitnessGoals,
            availableEquipment:
              availableEquipment.length > 0 ? availableEquipment : ['bodyweight'],
            availableMinutes,
            preferredDays: preferredDays.length > 0 ? preferredDays : ['Mon', 'Wed', 'Fri'],
            exercisePreferences,
            physicalLimitations,
            recoveryPreferences,
            accessCode: accessCode.trim() || undefined,
          }),
        }
      );

      if (res.accessCodeMessage) {
        setNeutralNotice(res.accessCodeMessage);
      } else {
        onCompleted();
      }
    } catch (err: any) {
      setError(err?.message || 'Could not save onboarding profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] py-8 px-4"
      style={{ backgroundImage: 'var(--ambient-glow)' }}
    >
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium tracking-[0.12em] uppercase text-[var(--accent-primary)]">
              Initiate Calibration
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-wide text-[var(--text-primary)]">
              Forge Your Training Profile
            </h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Your daily missions, recovery schedule, and boss challenges are tailored from these
              inputs and refined continuously from your recorded history.
            </p>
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
                    className={`p-2 rounded-md transition-colors ${
                      active
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {neutralNotice ? (
          <div className="obsidian-panel rounded-xl p-8 space-y-5">
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              Training Profile Saved
            </h2>
            <p
              className="rounded-lg border px-4 py-3 text-sm"
              style={{
                backgroundColor: 'var(--status-warning-bg)',
                borderColor: 'var(--status-warning-border)',
                color: 'var(--status-warning)',
              }}
            >
              {neutralNotice}
            </p>
            <button
              type="button"
              onClick={onCompleted}
              className="btn-primary inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold min-h-[46px]"
            >
              <span>Enter Dashboard</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="obsidian-panel space-y-8 rounded-xl p-6 sm:p-8">
            {error && (
              <div
                className="rounded-lg border px-4 py-3 text-sm"
                style={{
                  backgroundColor: 'var(--status-danger-bg)',
                  borderColor: 'var(--status-danger-border)',
                  color: 'var(--status-danger)',
                }}
              >
                {error}
              </div>
            )}

            <section className="space-y-4">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                01. Player Identity & Background
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Age Band
                  </label>
                  <select
                    value={ageBand}
                    onChange={(e) => setAgeBand(e.target.value)}
                    className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
                  >
                    <option value="14-17">14–17</option>
                    <option value="18-29">18–29</option>
                    <option value="30-44">30–44</option>
                    <option value="45-59">45–59</option>
                    <option value="60+">60+</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Training Experience
                  </label>
                  <select
                    value={trainingExperience}
                    onChange={(e) => setTrainingExperience(e.target.value)}
                    className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
                  >
                    <option value="Beginner (< 6 months)">Beginner (&lt; 6 months)</option>
                    <option value="Intermediate (1-3 years)">Intermediate (1–3 years)</option>
                    <option value="Advanced (3+ years)">Advanced (3+ years)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Current Activity Level
                  </label>
                  <select
                    value={activityLevel}
                    onChange={(e) => setActivityLevel(e.target.value)}
                    className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
                  >
                    <option value="Sedentary / Returning">Sedentary / Returning</option>
                    <option value="Lightly active (1-2 days/week)">
                      Lightly active (1–2 days/wk)
                    </option>
                    <option value="Moderately active (3-4 days/week)">
                      Moderately active (3–4 days/wk)
                    </option>
                    <option value="Very active (5+ days/week)">Very active (5+ days/wk)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Height in cm (Optional)
                  </label>
                  <input
                    type="number"
                    min={100}
                    max={250}
                    placeholder="Optional"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
                  />
                </div>
              </div>
            </section>

            <hr className="border-[var(--border-subtle)]" />

            <section className="space-y-4">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                02. Schedule, Equipment & Goals
              </h2>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
                  Preferred Training Days (Rest days remain protected)
                </label>
                <div className="flex flex-wrap gap-2">
                  {DAYS.map((day) => {
                    const active = preferredDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleItem(preferredDays, setPreferredDays, day)}
                        className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors min-h-[40px] border ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                            : 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
                  Available Time per Session:{' '}
                  <span className="font-mono text-[var(--accent-primary)]">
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
                  className="w-full accent-[var(--accent-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
                  Available Equipment
                </label>
                <div className="flex flex-wrap gap-2">
                  {EQUIPMENT.map((item) => {
                    const active = availableEquipment.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          toggleItem(availableEquipment, setAvailableEquipment, item.id)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors min-h-[40px] border ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                            : 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5 text-[var(--accent-primary)]" />}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
                  Fitness Goals
                </label>
                <div className="flex flex-wrap gap-2">
                  {GOALS.map((g) => {
                    const active = fitnessGoals.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => toggleItem(fitnessGoals, setFitnessGoals, g)}
                        className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors min-h-[40px] border ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                            : 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
                  Exercise Style Preferences
                </label>
                <div className="flex flex-wrap gap-2">
                  {PREFS.map((p) => {
                    const active = exercisePreferences.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => toggleItem(exercisePreferences, setExercisePreferences, p)}
                        className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors min-h-[40px] border ${
                          active
                            ? 'border-[var(--accent-prestige)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                            : 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <hr className="border-[var(--border-subtle)]" />

            <section className="space-y-4">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                03. Limitations, Recovery & Access
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Physical Limitations or Joint Restrictions
                  </label>
                  <textarea
                    rows={2}
                    value={physicalLimitations}
                    onChange={(e) => setPhysicalLimitations(e.target.value)}
                    className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Recovery Preferences
                  </label>
                  <textarea
                    rows={2}
                    value={recoveryPreferences}
                    onChange={(e) => setRecoveryPreferences(e.target.value)}
                    className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Access Code (Optional)
                </label>
                <input
                  type="password"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder="Leave blank if none"
                  autoComplete="off"
                  className="void-inset mt-1.5 w-full max-w-xs rounded-lg px-3.5 py-2.5 text-sm font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
                />
              </div>
            </section>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold disabled:opacity-60 transition-all min-h-[48px]"
              >
                <span>{submitting ? 'Saving Profile...' : 'Save & Begin Journey'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
