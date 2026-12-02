import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Award,
  Clock,
  LayoutDashboard,
  ListChecks,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Settings,
  Shield,
  Sun,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, setAuthToken } from './lib/api';
import { auth } from './lib/firebase';
import { useAppearanceTheme } from './hooks/useTheme';
import { AppearanceTheme, BootstrapPayload, ProgressionAwardEvent } from './types/game';
import { RankEmblem } from './components/RankEmblem';
import { ProgressionCelebrationLayer } from './components/ProgressionAnimations';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AuthGate } from './pages/AuthGate';
import { OnboardingPage } from './pages/OnboardingPage';
import { DashboardPage, NavDestination } from './pages/DashboardPage';
import { MissionsPage } from './pages/MissionsPage';
import { BossArenaPage } from './pages/BossArenaPage';
import { RankHallPage } from './pages/RankHallPage';
import { HistoryPage } from './pages/HistoryPage';
import { GuildHallPage } from './pages/GuildHallPage';
import { CoachPage } from './pages/CoachPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPage } from './pages/AdminPage';

const NAV_ITEMS: Array<{ id: NavDestination; label: string; icon: React.ComponentType<any> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'missions', label: 'Missions', icon: ListChecks },
  { id: 'arena', label: 'Boss Arena', icon: Swords },
  { id: 'rank-hall', label: 'Rank Hall', icon: Award },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'guild', label: 'Guild Hall', icon: Users },
  { id: 'coach', label: 'AI Coach', icon: MessageSquare },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const THEME_BUTTONS: Array<{
  id: AppearanceTheme;
  label: string;
  icon: React.ComponentType<any>;
}> = [
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'system', label: 'System', icon: Monitor },
];

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [bootstrap, setBootstrap] = useState<BootstrapPayload | null>(null);
  const [inviteRequired, setInviteRequired] = useState(false);
  const [loadingBootstrap, setLoadingBootstrap] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<NavDestination>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingAwardEvent, setPendingAwardEvent] = useState<ProgressionAwardEvent | null>(null);

  const { theme, setTheme } = useAppearanceTheme(bootstrap?.preferences?.appearanceTheme);

  const loadBootstrap = useCallback(async () => {
    setLoadingBootstrap(true);
    setBootError(null);
    setInviteRequired(false);
    try {
      const data = await apiFetch<BootstrapPayload>('/api/me');
      if (!data?.user) {
        throw new Error(
          (data as { error?: string } | null)?.error || 'Invalid player profile payload received.'
        );
      }
      setBootstrap(data);
      if (!data.user.isAllowed && data.user.role !== 'admin') {
        setInviteRequired(true);
      }
    } catch (err: any) {
      if (err?.code === 'PILOT_INVITE_REQUIRED' || err?.status === 403) {
        setInviteRequired(true);
      } else {
        setBootError(err?.message || 'Unable to load player workspace.');
      }
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const token = await user.getIdToken();
        setAuthToken(token, async () => {
          const u = auth.currentUser;
          return u ? u.getIdToken(true) : null;
        });
        await loadBootstrap();
      } else {
        setAuthToken(null);
        setBootstrap(null);
        setInviteRequired(false);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [loadBootstrap]);

  const handleSignOut = async () => {
    await signOut(auth);
    setAuthToken(null);
    setBootstrap(null);
    setInviteRequired(false);
  };

  const handleAcknowledgeAnimations = async (txUuids: string[]) => {
    setPendingAwardEvent(null);
    if (txUuids.length > 0) {
      try {
        await apiFetch('/api/progression/ack-animations', {
          method: 'POST',
          body: JSON.stringify({ txUuids }),
        });
      } catch {
        // Ignore transient ack failures
      }
    }
  };

  if (!authReady || (firebaseUser && loadingBootstrap && !bootstrap)) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-secondary)] flex items-center justify-center p-6">
        <div className="text-center space-y-4">
          <RankEmblem rankOrder={1} size={64} centerpiece />
          <p className="font-display text-lg tracking-wide text-[var(--text-primary)]">
            Entering The Obsidian Order
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        <AuthGate
          mode="LOGIN"
          theme={theme}
          onThemeChange={(t) => setTheme(t, false)}
          onSuccess={loadBootstrap}
          onSignOut={handleSignOut}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (
    inviteRequired ||
    (bootstrap?.user && !bootstrap.user.isAllowed && bootstrap.user.role !== 'admin')
  ) {
    return (
      <>
        <AuthGate
          mode="INVITE_REQUIRED"
          userEmail={firebaseUser.email || ''}
          theme={theme}
          onThemeChange={(t) => setTheme(t, false)}
          onSuccess={loadBootstrap}
          onSignOut={handleSignOut}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (bootError || !bootstrap || !bootstrap.user || !bootstrap.profile) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-6">
        <div className="obsidian-panel max-w-md w-full rounded-xl p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            Connection Issue
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {bootError || 'Failed to load account.'}
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={loadBootstrap}
              className="btn-primary flex-1 rounded-lg py-2.5 text-xs font-semibold min-h-[44px]"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="btn-secondary rounded-lg px-4 py-2.5 text-xs font-medium min-h-[44px]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!bootstrap.profile.onboardingCompleted) {
    return (
      <>
        <OnboardingPage
          initialDisplayName={bootstrap.profile.displayName}
          theme={theme}
          onThemeChange={(t) => setTheme(t, true)}
          onCompleted={loadBootstrap}
        />
        <OfflineIndicator />
      </>
    );
  }

  const allNav =
    bootstrap.user.role === 'admin'
      ? [...NAV_ITEMS, { id: 'admin' as NavDestination, label: 'Admin', icon: Shield }]
      : NAV_ITEMS;

  const currentRank =
    bootstrap.ranks.find((r) => r.rankOrder === bootstrap.progression.currentRankOrder) ??
    bootstrap.ranks[0];

  const mobileTabs: Array<{ id: NavDestination; label: string; icon: React.ComponentType<any> }> = [
    { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
    { id: 'missions', label: 'Missions', icon: ListChecks },
    { id: 'arena', label: 'Arena', icon: Swords },
    { id: 'guild', label: 'Guild', icon: Users },
    { id: 'coach', label: 'Coach', icon: MessageSquare },
  ];

  const pageTitle = allNav.find((n) => n.id === activePage)?.label ?? 'Dashboard';

  const ThemeQuickSwitcher = () => (
    <div
      className="void-inset grid grid-cols-3 gap-1 rounded-lg p-1"
      role="group"
      aria-label="Theme switcher"
    >
      {THEME_BUTTONS.map((opt) => {
        const Icon = opt.icon;
        const selected = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => void setTheme(opt.id, true)}
            className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 px-2 text-[11px] font-medium transition-colors min-h-[32px] ${
              selected
                ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex transition-colors duration-200"
      style={{
        backgroundImage: 'var(--ambient-glow)',
      }}
    >
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
        <div className="h-16 px-6 flex items-center border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <span className="font-display text-[14px] font-semibold tracking-[0.07em] text-[var(--text-primary)] block whitespace-nowrap">
              THE OBSIDIAN ORDER
            </span>
            <span className="text-[10px] tracking-[0.12em] uppercase text-[var(--text-muted)] block">
              Seven-Rank Journey
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {allNav.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`relative w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-all whitespace-nowrap min-h-[42px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60 ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--accent-primary)]/50'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-[var(--border-subtle)] space-y-3 bg-[var(--bg-sidebar)]">
          <ThemeQuickSwitcher />
          <div className="flex items-center gap-3 pt-1">
            <RankEmblem rankOrder={bootstrap.progression.currentRankOrder} size={40} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {bootstrap.profile.displayName}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {currentRank?.title} ·{' '}
                <span className="font-mono text-[var(--accent-prestige)]">
                  {bootstrap.progression.currentStars}/5 ★
                </span>
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="btn-secondary lg:hidden inline-flex items-center justify-center rounded-lg min-h-[40px] min-w-[40px]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base lg:text-lg font-semibold tracking-wide text-[var(--text-primary)] truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setActivePage('missions')}
              className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 min-h-[38px]"
            >
              Today’s Missions
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-12 max-w-7xl w-full mx-auto">
          {activePage === 'dashboard' && (
            <DashboardPage
              data={bootstrap}
              onNavigate={setActivePage}
              onRefresh={loadBootstrap}
            />
          )}
          {activePage === 'missions' && (
            <MissionsPage
              data={bootstrap}
              onAwardEvent={setPendingAwardEvent}
              onRefresh={loadBootstrap}
            />
          )}
          {activePage === 'arena' && (
            <BossArenaPage
              onAwardEvent={setPendingAwardEvent}
              onRefresh={loadBootstrap}
            />
          )}
          {activePage === 'rank-hall' && <RankHallPage />}
          {activePage === 'history' && <HistoryPage />}
          {activePage === 'guild' && <GuildHallPage />}
          {activePage === 'coach' && <CoachPage />}
          {activePage === 'settings' && (
            <SettingsPage
              data={bootstrap}
              theme={theme}
              onThemeChange={(next) => setTheme(next, true)}
              onRefresh={loadBootstrap}
              onSignOut={handleSignOut}
            />
          )}
          {activePage === 'admin' && bootstrap.user.role === 'admin' && <AdminPage />}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/95 backdrop-blur-md grid grid-cols-5 items-center">
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activePage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActivePage(tab.id)}
              className={`flex flex-col items-center justify-center h-full transition-colors ${
                active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium mt-0.5">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[var(--bg-sidebar)] border-r border-[var(--border-default)] p-5 flex flex-col justify-between z-10">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
                <span className="font-display text-sm font-semibold tracking-wider text-[var(--text-primary)]">
                  THE OBSIDIAN ORDER
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-4 space-y-1">
                {allNav.map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActivePage(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium min-h-[44px] ${
                        active
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--accent-primary)]/50'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 ${
                          active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                        }`}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
              <ThemeQuickSwitcher />
              <div className="flex items-center gap-3">
                <RankEmblem rankOrder={bootstrap.progression.currentRankOrder} size={38} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {bootstrap.profile.displayName}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    {currentRank?.title} ·{' '}
                    <span className="font-mono text-[var(--accent-prestige)]">
                      {bootstrap.progression.lifetimeXp} XP
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Backend-Verified XP & Rank Celebrations */}
      <ProgressionCelebrationLayer
        event={pendingAwardEvent}
        preferences={bootstrap.preferences}
        onAcknowledge={handleAcknowledgeAnimations}
      />

      <OfflineIndicator />
    </div>
  );
}
