export interface UserInfo {
  id: number;
  uid: string;
  email: string;
  role: 'player' | 'admin' | string;
  isAllowed: boolean;
  activatedAt: string;
}

export interface PlayerProfile {
  id: number;
  userId: number;
  displayName: string;
  ageBand: string;
  heightCm: number | null;
  trainingExperience: string;
  activityLevel: string;
  fitnessGoals: string[];
  availableEquipment: string[];
  availableMinutes: number;
  preferredDays: string[];
  exercisePreferences: string[];
  physicalLimitations: string;
  recoveryPreferences: string;
  initialTier: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | string;
  refinedTier: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | string;
  onboardingCompleted: boolean;
}

export interface RankDefinition {
  id: number;
  rankOrder: number;
  code: string;
  title: string;
  subtitle: string;
  xpPerStar: number;
  starCount: number;
  totalRankXp: number;
  requiresMilestones: boolean;
  minAccountDays: number;
  minSessions: number;
  minConsistentWeeks: number;
  minDevelopmentMilestones: number;
}

export interface RankProgression {
  id: number;
  userId: number;
  currentRankOrder: number;
  currentStars: number;
  currentStarXp: number;
  currentRankXp: number;
  lifetimeXp: number;
  acceptedSessionsCount: number;
  consistentWeeksCount: number;
  currentStreakWeeks: number;
  grandmasterMasteryStars: number;
}

export type AppearanceTheme = 'dark' | 'light' | 'system';

export interface UserPreferences {
  appearanceTheme?: AppearanceTheme;
  soundEnabled: boolean;
  reducedMotion: boolean;
  skipAnimations: boolean;
  notifyDailyMissions: boolean;
  notifyGuildChallenges: boolean;
  notifyRestReminders: boolean;
  shareGuildActivity: boolean;
}

export interface Achievement {
  id: number;
  code: string;
  title: string;
  description: string;
  category: string;
  xpAwarded: number;
  unlockedAt: string;
}

export interface XpTransaction {
  id: number;
  txUuid: string;
  sourceActivity: string;
  sourceLabel: string;
  xpAmount: number;
  validationStatus: 'RECORDED' | 'VERIFIED' | 'FLAGGED' | string;
  animationSeen: boolean;
  createdAt: string;
}

export interface GrandmasterEligibility {
  eligible: boolean;
  accountDays: number;
  minDays: number;
  sessionsCount: number;
  minSessions: number;
  consistentWeeks: number;
  minWeeks: number;
  milestoneCount: number;
  minMilestones: number;
  missing: string[];
}

export interface BootstrapPayload {
  user: UserInfo;
  profile: PlayerProfile;
  progression: RankProgression;
  preferences: UserPreferences;
  ranks: RankDefinition[];
  achievements: Achievement[];
  unseenTransactions: XpTransaction[];
  recentTransactions: XpTransaction[];
  grandmasterEligibility: GrandmasterEligibility;
}

export interface DailyPlan {
  id: number;
  planDate: string;
  status: 'ACTIVE' | 'REST_DAY' | 'COMPLETED' | 'RECOVERY_PAUSED' | string;
  aiReasoning: string;
  focusSummary: string;
  targetDurationMinutes: number;
}

export interface PlanExercise {
  id: number;
  planId: number;
  slotOrder: number;
  exerciseName: string;
  category: string;
  instructions: string;
  setsRepsOrDuration: string;
  restGuidance: string;
  xpReward: number;
  status: 'PENDING' | 'COMPLETED' | 'PARTIAL' | 'SKIPPED_SAFETY' | string;
  completionRatio: number;
  completedAt: string | null;
}

export interface BossChallenge {
  id: number;
  planDate: string;
  title: string;
  description: string;
  objectives: string[];
  completionCriteria: string;
  difficulty: 'STANDARD' | 'ADVANCED' | string;
  xpReward: number;
  isActive: boolean;
}

export interface BossAttempt {
  id: number;
  bossId: number;
  attemptUuid: string;
  status: string;
  notes: string | null;
  xpAwarded: number;
  createdAt: string;
}

export interface ProgressionAwardEvent {
  awardedXp: number;
  duplicate: boolean;
  transaction: XpTransaction | null;
  progressionBefore: RankProgression;
  progressionAfter: RankProgression;
  starsUnlocked: Array<{ rankOrder: number; rankTitle: string; starNumber: number }>;
  rankPromotion: {
    fromRankOrder: number;
    fromRankTitle: string;
    toRankOrder: number;
    toRankTitle: string;
    toRankCode: string;
  } | null;
  grandmasterBlockedReason: string | null;
  sourceRect?: { x: number; y: number };
}
