import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  role: text('role').notNull().default('player'), // 'player' | 'admin'
  isAllowed: boolean('is_allowed').notNull().default(false),
  activatedAt: timestamp('activated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  displayName: text('display_name').notNull(),
  ageBand: text('age_band').notNull().default('18-29'),
  heightCm: integer('height_cm'),
  trainingExperience: text('training_experience').notNull().default('Starting out'),
  activityLevel: text('activity_level').notNull().default('Lightly active'),
  fitnessGoals: jsonb('fitness_goals').$type<string[]>().notNull().default([]),
  availableEquipment: jsonb('available_equipment').$type<string[]>().notNull().default([]),
  availableMinutes: integer('available_minutes').notNull().default(30),
  preferredDays: jsonb('preferred_days').$type<string[]>().notNull().default(['Mon', 'Wed', 'Fri']),
  exercisePreferences: jsonb('exercise_preferences').$type<string[]>().notNull().default([]),
  physicalLimitations: text('physical_limitations').notNull().default('None reported'),
  recoveryPreferences: text('recovery_preferences').notNull().default('Mobility and light walking'),
  initialTier: text('initial_tier').notNull().default('BEGINNER'), // BEGINNER | INTERMEDIATE | ADVANCED
  refinedTier: text('refined_tier').notNull().default('BEGINNER'),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userEntitlements = pgTable('user_entitlements', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  recklessAiEnabled: boolean('reckless_ai_enabled').notNull().default(false),
  specialAiEnabled: boolean('special_ai_enabled').notNull().default(false),
  activeCoachMode: text('active_coach_mode').notNull().default('STANDARD'), // Legacy column preserved
  grantedAt: timestamp('granted_at'),
  grantedVia: text('granted_via'),
});

export const invitations = pgTable('invitations', {
  id: serial('id').primaryKey(),
  inviteCode: text('invite_code').notNull().unique(),
  invitedEmail: text('invited_email'),
  label: text('label').notNull(),
  maxUses: integer('max_uses').notNull().default(1),
  usesCount: integer('uses_count').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  claimedByUserId: integer('claimed_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  claimedAt: timestamp('claimed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rankDefinitions = pgTable('rank_definitions', {
  id: serial('id').primaryKey(),
  rankOrder: integer('rank_order').notNull().unique(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull(),
  xpPerStar: integer('xp_per_star').notNull(),
  starCount: integer('star_count').notNull().default(5),
  totalRankXp: integer('total_rank_xp').notNull(),
  requiresMilestones: boolean('requires_milestones').notNull().default(false),
  minAccountDays: integer('min_account_days').notNull().default(0),
  minSessions: integer('min_sessions').notNull().default(0),
  minConsistentWeeks: integer('min_consistent_weeks').notNull().default(0),
  minDevelopmentMilestones: integer('min_development_milestones').notNull().default(0),
});

export const rankProgression = pgTable('rank_progression', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  currentRankOrder: integer('current_rank_order').notNull().default(1),
  currentStars: integer('current_stars').notNull().default(0),
  currentStarXp: integer('current_star_xp').notNull().default(0),
  currentRankXp: integer('current_rank_xp').notNull().default(0),
  lifetimeXp: integer('lifetime_xp').notNull().default(0),
  acceptedSessionsCount: integer('accepted_sessions_count').notNull().default(0),
  consistentWeeksCount: integer('consistent_weeks_count').notNull().default(0),
  currentStreakWeeks: integer('current_streak_weeks').notNull().default(0),
  grandmasterMasteryStars: integer('grandmaster_mastery_stars').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rankHistory = pgTable(
  'rank_history',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    eventType: text('event_type').notNull(), // 'STAR_UNLOCKED' | 'RANK_PROMOTION'
    fromRankOrder: integer('from_rank_order').notNull(),
    toRankOrder: integer('to_rank_order').notNull(),
    starNumber: integer('star_number'),
    xpAtEvent: integer('xp_at_event').notNull(),
    txId: text('tx_id').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('rank_history_user_idx').on(table.userId)]
);

export const achievements = pgTable(
  'achievements',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull(), // 'CONSISTENCY' | 'MILESTONE' | 'BOSS' | 'RANK'
    xpAwarded: integer('xp_awarded').notNull().default(0),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('achievements_user_code_idx').on(table.userId, table.code)]
);

export const exerciseLibrary = pgTable('exercise_library', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(), // MOBILITY | BALANCE | CARDIO | STRENGTH | CHALLENGING_VARIATION
  baseXp: integer('base_xp').notNull(), // 6 | 6 | 8 | 10 | 12
  muscleGroups: jsonb('muscle_groups').$type<string[]>().notNull().default([]),
  equipmentRequired: jsonb('equipment_required').$type<string[]>().notNull().default([]),
  difficultyTier: text('difficulty_tier').notNull().default('BEGINNER'),
  instructions: text('instructions').notNull(),
  safetyNotes: text('safety_notes').notNull(),
  isActive: boolean('is_active').notNull().default(true),
});

export const dailyPlans = pgTable(
  'daily_plans',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    planDate: text('plan_date').notNull(), // YYYY-MM-DD
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | REST_DAY | COMPLETED | RECOVERY_PAUSED
    coachMode: text('coach_mode').notNull().default('STANDARD'),
    aiReasoning: text('ai_reasoning').notNull().default(''),
    focusSummary: text('focus_summary').notNull().default(''),
    targetDurationMinutes: integer('target_duration_minutes').notNull().default(30),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('daily_plans_user_date_idx').on(table.userId, table.planDate)]
);

export const planExercises = pgTable(
  'plan_exercises',
  {
    id: serial('id').primaryKey(),
    planId: integer('plan_id')
      .references(() => dailyPlans.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    exerciseId: integer('exercise_id').references(() => exerciseLibrary.id, {
      onDelete: 'set null',
    }),
    slotOrder: integer('slot_order').notNull(),
    exerciseName: text('exercise_name').notNull(),
    category: text('category').notNull(),
    instructions: text('instructions').notNull(),
    setsRepsOrDuration: text('sets_reps_or_duration').notNull(),
    restGuidance: text('rest_guidance').notNull(),
    xpReward: integer('xp_reward').notNull(),
    status: text('status').notNull().default('PENDING'), // PENDING | COMPLETED | PARTIAL | SKIPPED_SAFETY
    completionRatio: integer('completion_ratio').notNull().default(100),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('plan_exercises_plan_idx').on(table.planId)]
);

export const trainingSessions = pgTable(
  'training_sessions',
  {
    id: serial('id').primaryKey(),
    sessionUuid: text('session_uuid').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    planId: integer('plan_id').references(() => dailyPlans.id, { onDelete: 'set null' }),
    sessionDate: text('session_date').notNull(),
    status: text('status').notNull(), // RECORDED | VERIFIED | PARTIAL | STOPPED_SAFETY
    durationMinutes: integer('duration_minutes').notNull(),
    historicalStreakSnapshot: integer('historical_streak_snapshot').notNull().default(0),
    totalXpEarned: integer('total_xp_earned').notNull().default(0),
    exercisesCompletedCount: integer('exercises_completed_count').notNull().default(0),
    bossesCompletedCount: integer('bosses_completed_count').notNull().default(0),
    starsUnlockedSummary: jsonb('stars_unlocked_summary').$type<string[]>().notNull().default([]),
    rankPromotionSummary: text('rank_promotion_summary'),
    difficultyRating: integer('difficulty_rating'),
    fatigueRating: integer('fatigue_rating'),
    feedbackNotes: text('feedback_notes'),
    stoppedForSafety: boolean('stopped_for_safety').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('training_sessions_user_idx').on(table.userId)]
);

export const exerciseLogs = pgTable(
  'exercise_logs',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .references(() => trainingSessions.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    planExerciseId: integer('plan_exercise_id').references(() => planExercises.id, {
      onDelete: 'set null',
    }),
    exerciseName: text('exercise_name').notNull(),
    category: text('category').notNull(),
    prescribedTarget: text('prescribed_target').notNull(),
    actualPerformance: text('actual_performance').notNull(),
    completionStatus: text('completion_status').notNull(),
    xpAwarded: integer('xp_awarded').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('exercise_logs_session_idx').on(table.sessionId)]
);

export const bossChallenges = pgTable(
  'boss_challenges',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    planDate: text('plan_date').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    objectives: jsonb('objectives').$type<string[]>().notNull().default([]),
    completionCriteria: text('completion_criteria').notNull(),
    difficulty: text('difficulty').notNull(), // STANDARD | ADVANCED
    xpReward: integer('xp_reward').notNull(), // 25 | 35
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('boss_challenges_user_date_idx').on(table.userId, table.planDate)]
);

export const bossAttempts = pgTable(
  'boss_attempts',
  {
    id: serial('id').primaryKey(),
    bossId: integer('boss_id')
      .references(() => bossChallenges.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    attemptUuid: text('attempt_uuid').notNull().unique(),
    status: text('status').notNull(), // RECORDED | VERIFIED | FAILED
    notes: text('notes'),
    xpAwarded: integer('xp_awarded').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('boss_attempts_user_idx').on(table.userId)]
);

export const recoveryFeedback = pgTable(
  'recovery_feedback',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    feedbackDate: text('feedback_date').notNull(),
    fatigueLevel: integer('fatigue_level').notNull(), // 1..5
    sorenessLevel: integer('soreness_level').notNull(), // 1..5
    sleepQuality: integer('sleep_quality').notNull(), // 1..5
    painOrIllnessFlag: boolean('pain_or_illness_flag').notNull().default(false),
    notes: text('notes'),
    restDayRequested: boolean('rest_day_requested').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('recovery_feedback_user_idx').on(table.userId)]
);

export const xpTransactions = pgTable(
  'xp_transactions',
  {
    id: serial('id').primaryKey(),
    txUuid: text('tx_uuid').notNull().unique(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    sourceActivity: text('source_activity').notNull(), // EXERCISE | SESSION | BOSS | WEEKLY_CONSISTENCY | MILESTONE
    sourceLabel: text('source_label').notNull(),
    xpAmount: integer('xp_amount').notNull(),
    relatedSessionId: integer('related_session_id'),
    relatedChallengeId: integer('related_challenge_id'),
    validationStatus: text('validation_status').notNull().default('RECORDED'),
    animationSeen: boolean('animation_seen').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('xp_transactions_user_idx').on(table.userId)]
);

export const consistencyRecords = pgTable(
  'consistency_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    weekStartDate: text('week_start_date').notNull(),
    plannedDaysCount: integer('planned_days_count').notNull(),
    completedDaysCount: integer('completed_days_count').notNull().default(0),
    restOrRecoveryDaysCount: integer('rest_or_recovery_days_count').notNull().default(0),
    isQualifyingWeek: boolean('is_qualifying_week').notNull().default(false),
    bonusXpAwarded: boolean('bonus_xp_awarded').notNull().default(false),
    notes: text('notes'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('consistency_user_week_idx').on(table.userId, table.weekStartDate)]
);

export const guilds = pgTable('guilds', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  emblemType: text('emblem_type').notNull().default('AEGIS'),
  description: text('description').notNull().default(''),
  guildRank: integer('guild_rank').notNull().default(1),
  guildXp: integer('guild_xp').notNull().default(0),
  createdByUserId: integer('created_by_user_id')
    .references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const guildMemberships = pgTable('guild_memberships', {
  id: serial('id').primaryKey(),
  guildId: integer('guild_id')
    .references(() => guilds.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  role: text('role').notNull().default('MEMBER'), // FOUNDER | MEMBER
  totalContributedXp: integer('total_contributed_xp').notNull().default(0),
  joinedAt: timestamp('joined_at').defaultNow().notNull(),
});

export const guildChallenges = pgTable(
  'guild_challenges',
  {
    id: serial('id').primaryKey(),
    guildId: integer('guild_id')
      .references(() => guilds.id, { onDelete: 'cascade' })
      .notNull(),
    weekStartDate: text('week_start_date').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    difficulty: text('difficulty').notNull().default('STANDARD'),
    targetPoints: integer('target_points').notNull(),
    currentPoints: integer('current_points').notNull().default(0),
    guildXpReward: integer('guild_xp_reward').notNull(),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | COMPLETED
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('guild_challenges_guild_idx').on(table.guildId)]
);

export const guildContributions = pgTable(
  'guild_contributions',
  {
    id: serial('id').primaryKey(),
    guildId: integer('guild_id')
      .references(() => guilds.id, { onDelete: 'cascade' })
      .notNull(),
    challengeId: integer('challenge_id').references(() => guildChallenges.id, {
      onDelete: 'set null',
    }),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    personalTargetLabel: text('personal_target_label').notNull().default('Tailored contribution'),
    contributionPoints: integer('contribution_points').notNull(),
    guildXpGenerated: integer('guild_xp_generated').notNull(),
    validationStatus: text('validation_status').notNull().default('RECORDED'),
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('guild_contributions_guild_idx').on(table.guildId)]
);

export const guildXpTransactions = pgTable(
  'guild_xp_transactions',
  {
    id: serial('id').primaryKey(),
    txUuid: text('tx_uuid').notNull().unique(),
    guildId: integer('guild_id')
      .references(() => guilds.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    sourceLabel: text('source_label').notNull(),
    xpAmount: integer('xp_amount').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('guild_xp_tx_guild_idx').on(table.guildId)]
);

export const integrityFlags = pgTable(
  'integrity_flags',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    flagType: text('flag_type').notNull(),
    severity: text('severity').notNull().default('LOW'), // LOW | MEDIUM | HIGH
    description: text('description').notNull(),
    relatedRecordType: text('related_record_type'),
    relatedRecordId: integer('related_record_id'),
    resolved: boolean('resolved').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('integrity_flags_user_idx').on(table.userId)]
);

export const aiProviderSettings = pgTable('ai_provider_settings', {
  id: serial('id').primaryKey(),
  provider: text('provider').notNull().default('google-genai'),
  model: text('model').notNull().default('gemini-4-hydrogen'),
  outputFormat: text('output_format').notNull().default('json_schema'),
  rateLimitPerMinute: integer('rate_limit_per_minute').notNull().default(20),
  fallbackEnabled: boolean('fallback_enabled').notNull().default(true),
  customSystemPromptAddendum: text('custom_system_prompt_addendum').notNull().default(''),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiProviderConfigs = pgTable('ai_provider_configs', {
  id: serial('id').primaryKey(),
  configKey: text('config_key').notNull().unique(), // 'STANDARD' | 'RECKLESS'
  provider: text('provider').notNull().default('google-genai'), // 'google-genai' | 'openai' | 'anthropic' | 'custom-openai'
  baseUrl: text('base_url').notNull().default(''),
  apiKeyEncrypted: text('api_key_encrypted'),
  apiKeyMask: text('api_key_mask'),
  useServerEnvKey: boolean('use_server_env_key').notNull().default(true),
  model: text('model').notNull().default('gemini-4-hydrogen'),
  outputFormat: text('output_format').notNull().default('json_schema'),
  systemPrompt: text('system_prompt').notNull().default(''),
  temperature: doublePrecision('temperature').notNull().default(0.7),
  maxTokens: integer('max_tokens').notNull().default(1200),
  rateLimitPerMinute: integer('rate_limit_per_minute').notNull().default(20),
  fallbackEnabled: boolean('fallback_enabled').notNull().default(true),
  isEnabled: boolean('is_enabled').notNull().default(true),
  lastTestedAt: timestamp('last_tested_at'),
  lastTestStatus: text('last_test_status'),
  lastTestMessage: text('last_test_message'),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiUsageLogs = pgTable(
  'ai_usage_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    configKey: text('config_key').notNull().default('STANDARD'), // 'STANDARD' | 'RECKLESS'
    endpoint: text('endpoint').notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    coachMode: text('coach_mode').notNull().default('STANDARD'),
    promptTokens: integer('prompt_tokens').notNull().default(0),
    responseTokens: integer('response_tokens').notNull().default(0),
    latencyMs: integer('latency_ms').notNull().default(0),
    status: text('status').notNull(), // SUCCESS | FALLBACK | ERROR
    isTest: boolean('is_test').notNull().default(false),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('ai_usage_logs_created_idx').on(table.createdAt)]
);

export const aiCoachMessages = pgTable(
  'ai_coach_messages',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(), // 'user' | 'assistant'
    content: text('content').notNull(),
    coachMode: text('coach_mode').notNull().default('STANDARD'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('ai_coach_messages_user_idx').on(table.userId)]
);

export const userPreferences = pgTable('user_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  appearanceTheme: text('appearance_theme').notNull().default('dark'), // 'dark' | 'light' | 'system'
  soundEnabled: boolean('sound_enabled').notNull().default(true),
  reducedMotion: boolean('reduced_motion').notNull().default(false),
  skipAnimations: boolean('skip_animations').notNull().default(false),
  notifyDailyMissions: boolean('notify_daily_missions').notNull().default(true),
  notifyGuildChallenges: boolean('notify_guild_challenges').notNull().default(true),
  notifyRestReminders: boolean('notify_rest_reminders').notNull().default(true),
  shareGuildActivity: boolean('share_guild_activity').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
