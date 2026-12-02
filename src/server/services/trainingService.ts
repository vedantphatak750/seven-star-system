import crypto from 'crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  bossAttempts,
  bossChallenges,
  dailyPlans,
  exerciseLibrary,
  exerciseLogs,
  planExercises,
  profiles,
  rankProgression,
  recoveryFeedback,
  trainingSessions,
  userEntitlements,
} from '../../db/schema.ts';
import { generateStructuredPlanWithAi } from './aiGateway.ts';
import { validateSessionIntegrity } from './integrityService.ts';
import {
  awardXpTransaction,
  ProgressionAwardResult,
  recordConsistencyAndCheckMilestones,
  XP_ECONOMY,
} from './progressionEngine.ts';

const BANNED_SAFETY_PATTERNS = [
  /wall[- ]?punch/i,
  /punch(ing)?\s+(the\s+)?wall/i,
  /knuckle\s+condition/i,
  /train\s+through\s+pain/i,
  /ignore\s+pain/i,
  /1000\s+burpees/i,
  /max\s+effort\s+until\s+collapse/i,
];

function sanitizeUnsafeText(text: string): boolean {
  return !BANNED_SAFETY_PATTERNS.some((rx) => rx.test(text));
}

function getDayAbbrev(dateStr: string): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const d = new Date(`${dateStr}T00:00:00Z`);
  return days[d.getUTCDay()] ?? 'Mon';
}

function buildDeterministicFallbackExercises(
  tier: string,
  equipment: string[],
  availableMinutes: number,
  library: Array<typeof exerciseLibrary.$inferSelect>
) {
  const equipSet = new Set(['bodyweight', ...equipment.map((e) => e.toLowerCase())]);
  const compatible = library.filter((ex) =>
    ex.equipmentRequired.some((req) => equipSet.has(req.toLowerCase()))
  );

  const pickByCategory = (cat: string, skipSlug?: string) => {
    const pool = compatible.filter((e) => e.category === cat && e.slug !== skipSlug);
    const tierMatch = pool.find((e) => e.difficultyTier === tier) ?? pool[0];
    return tierMatch ?? library.find((e) => e.category === cat) ?? library[0];
  };

  const slotCount = availableMinutes <= 20 ? 5 : 7;
  const mobility1 = pickByCategory('MOBILITY');
  const balance = pickByCategory('BALANCE');
  const strength1 = pickByCategory('STRENGTH');
  const strength2 = pickByCategory('STRENGTH', strength1.slug);
  const cardio = pickByCategory('CARDIO');
  const challenge = pickByCategory('CHALLENGING_VARIATION');
  const mobility2 = pickByCategory('MOBILITY', mobility1.slug);

  const prescriptionFor = (cat: string) => {
    if (tier === 'ADVANCED') {
      if (cat === 'MOBILITY') return '2 sets × 60s controlled flow';
      if (cat === 'BALANCE') return '3 sets × 35s per side';
      if (cat === 'CARDIO') return '4 rounds × 45s steady · 15s nasal recovery';
      if (cat === 'CHALLENGING_VARIATION') return '3 sets × 8–10 slow-tempo reps';
      return '3 sets × 12–15 crisp reps';
    }
    if (tier === 'INTERMEDIATE') {
      if (cat === 'MOBILITY') return '2 sets × 45s controlled flow';
      if (cat === 'BALANCE') return '2 sets × 30s per side';
      if (cat === 'CARDIO') return '3 rounds × 40s steady · 20s recovery';
      if (cat === 'CHALLENGING_VARIATION') return '2 sets × 6–8 controlled reps';
      return '3 sets × 10–12 reps';
    }
    // BEGINNER
    if (cat === 'MOBILITY') return '2 sets × 30s gentle range';
    if (cat === 'BALANCE') return '2 sets × 20s per side (support nearby)';
    if (cat === 'CARDIO') return '3 rounds × 30s conversational pace · 30s rest';
    if (cat === 'CHALLENGING_VARIATION') return '2 sets × 5–6 assisted or scaled reps';
    return '2 sets × 8–10 smooth reps';
  };

  const ordered = [
    mobility1,
    balance,
    strength1,
    cardio,
    strength2,
    challenge,
    mobility2,
  ].slice(0, slotCount);

  return ordered.map((ex, idx) => ({
    exerciseId: ex.id,
    slotOrder: idx + 1,
    exerciseName: ex.name,
    category: ex.category,
    instructions: `${ex.instructions} Safety: ${ex.safetyNotes}`,
    setsRepsOrDuration: prescriptionFor(ex.category),
    restGuidance: ex.category === 'CARDIO' ? '30–45s slow breathing between intervals' : '45–60s recovery between sets',
    xpReward: XP_ECONOMY.EXERCISE[ex.category] ?? 8,
  }));
}

export async function getOrGenerateDailyPlan(
  userId: number,
  planDate: string,
  forceRegenerate = false
) {
  if (!forceRegenerate) {
    const existing = await db
      .select()
      .from(dailyPlans)
      .where(and(eq(dailyPlans.userId, userId), eq(dailyPlans.planDate, planDate)));

    if (existing.length > 0) {
      const plan = existing[0];
      const exercises = await db
        .select()
        .from(planExercises)
        .where(eq(planExercises.planId, plan.id))
        .orderBy(planExercises.slotOrder);
      const bosses = await db
        .select()
        .from(bossChallenges)
        .where(and(eq(bossChallenges.userId, userId), eq(bossChallenges.planDate, planDate)));
      const attempts = await db
        .select()
        .from(bossAttempts)
        .where(eq(bossAttempts.userId, userId));

      return { plan, exercises, bosses, attempts };
    }
  } else {
    // Only regenerate if no exercises have been completed yet today
    const existing = await db
      .select()
      .from(dailyPlans)
      .where(and(eq(dailyPlans.userId, userId), eq(dailyPlans.planDate, planDate)));
    if (existing.length > 0) {
      const exs = await db
        .select()
        .from(planExercises)
        .where(eq(planExercises.planId, existing[0].id));
      const anyDone = exs.some((e) => e.status !== 'PENDING');
      if (anyDone) {
        throw new Error('Today’s plan already has recorded exercises and cannot be overwritten.');
      }
      await db.delete(dailyPlans).where(eq(dailyPlans.id, existing[0].id));
      await db
        .delete(bossChallenges)
        .where(and(eq(bossChallenges.userId, userId), eq(bossChallenges.planDate, planDate)));
    }
  }

  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  const [entitlement] = await db
    .select()
    .from(userEntitlements)
    .where(eq(userEntitlements.userId, userId));
  const library = await db
    .select()
    .from(exerciseLibrary)
    .where(eq(exerciseLibrary.isActive, true));

  const coachMode =
    entitlement?.recklessAiEnabled || entitlement?.specialAiEnabled
      ? 'RECKLESS'
      : 'STANDARD';

  const dayName = getDayAbbrev(planDate);
  const preferredDays = profile?.preferredDays ?? ['Mon', 'Wed', 'Fri'];
  const isScheduledTrainingDay = preferredDays.includes(dayName);

  // Check recent recovery flag
  const [latestRecovery] = await db
    .select()
    .from(recoveryFeedback)
    .where(eq(recoveryFeedback.userId, userId))
    .orderBy(desc(recoveryFeedback.createdAt))
    .limit(1);

  const recoveryPauseSuggested =
    latestRecovery?.feedbackDate === planDate &&
    (latestRecovery.painOrIllnessFlag || latestRecovery.restDayRequested);

  if (!isScheduledTrainingDay || recoveryPauseSuggested) {
    const [restPlan] = await db
      .insert(dailyPlans)
      .values({
        userId,
        planDate,
        status: recoveryPauseSuggested ? 'RECOVERY_PAUSED' : 'REST_DAY',
        coachMode,
        focusSummary: recoveryPauseSuggested
          ? 'Honoured Recovery & Restoration Day'
          : `Scheduled Rest Day (${dayName})`,
        aiReasoning: recoveryPauseSuggested
          ? 'Your recent recovery check-in flagged pain, illness, or a needed rest pause. Consistency remains protected with zero penalties.'
          : `${dayName} is outside your planned ${preferredDays.join('/')} training cadence. Active recovery keeps your streak intact.`,
        targetDurationMinutes: 10,
      })
      .returning();

    // Still provide one optional gentle mobility flow if player chooses light movement
    const mobilityEx = library.find((e) => e.category === 'MOBILITY') ?? library[0];
    const [restMobility] = await db
      .insert(planExercises)
      .values({
        planId: restPlan.id,
        userId,
        exerciseId: mobilityEx.id,
        slotOrder: 1,
        exerciseName: mobilityEx.name,
        category: 'MOBILITY',
        instructions: `Optional gentle recovery flow: ${mobilityEx.instructions}`,
        setsRepsOrDuration: '1–2 relaxed sets × 30s',
        restGuidance: 'Move smoothly with zero strain',
        xpReward: XP_ECONOMY.EXERCISE.MOBILITY,
      })
      .returning();

    return {
      plan: restPlan,
      exercises: [restMobility],
      bosses: [],
      attempts: [],
    };
  }

  const tier = profile?.refinedTier ?? 'BEGINNER';
  const aiResult = await generateStructuredPlanWithAi(
    userId,
    planDate,
    library.map((e) => ({
      name: e.name,
      category: e.category,
      difficultyTier: e.difficultyTier,
      equipmentRequired: e.equipmentRequired,
      muscleGroups: e.muscleGroups,
      instructions: e.instructions,
    }))
  );

  let focusSummary = `Balanced ${tier.toLowerCase()} 7-slot session`;
  let aiReasoning = `Tailored to your ${profile?.availableMinutes ?? 30}m window, ${
    (profile?.availableEquipment ?? ['bodyweight']).join(', ') || 'bodyweight'
  } setup, and current ${tier} readiness.`;
  let targetDuration = profile?.availableMinutes ?? 30;
  let exerciseInputs: Array<{
    exerciseId: number | null;
    slotOrder: number;
    exerciseName: string;
    category: string;
    instructions: string;
    setsRepsOrDuration: string;
    restGuidance: string;
    xpReward: number;
  }> = [];

  let bossInputs: Array<{
    title: string;
    description: string;
    objectives: string[];
    completionCriteria: string;
    difficulty: 'STANDARD' | 'ADVANCED';
  }> = [];

  if (aiResult.plan && aiResult.plan.exercises.length >= 4) {
    const safeExercises = aiResult.plan.exercises
      .filter((e) => sanitizeUnsafeText(`${e.exerciseName} ${e.instructions}`))
      .slice(0, 7);

    if (safeExercises.length >= 4) {
      focusSummary = aiResult.plan.focusSummary;
      aiReasoning = aiResult.plan.aiReasoning;
      targetDuration = Math.min(90, Math.max(15, aiResult.plan.targetDurationMinutes || targetDuration));
      exerciseInputs = safeExercises.map((e, i) => ({
        exerciseId:
          library.find((lib) => lib.name.toLowerCase() === e.exerciseName.toLowerCase())?.id ?? null,
        slotOrder: i + 1,
        exerciseName: e.exerciseName,
        category: XP_ECONOMY.EXERCISE[e.category] ? e.category : 'STRENGTH',
        instructions: e.instructions,
        setsRepsOrDuration: e.setsRepsOrDuration,
        restGuidance: e.restGuidance,
        xpReward: XP_ECONOMY.EXERCISE[e.category] ?? 8,
      }));

      const maxBosses = tier === 'ADVANCED' ? 3 : 2;
      bossInputs = aiResult.plan.bosses
        .filter((b) => sanitizeUnsafeText(`${b.title} ${b.description} ${b.completionCriteria}`))
        .slice(0, maxBosses)
        .map((b) => ({
          title: b.title,
          description: b.description,
          objectives: b.objectives.slice(0, 4),
          completionCriteria: b.completionCriteria,
          difficulty: b.difficulty === 'ADVANCED' && tier !== 'BEGINNER' ? 'ADVANCED' : 'STANDARD',
        }));
    }
  }

  if (exerciseInputs.length === 0) {
    exerciseInputs = buildDeterministicFallbackExercises(
      tier,
      profile?.availableEquipment ?? ['bodyweight'],
      profile?.availableMinutes ?? 30,
      library
    );
  }

  if (bossInputs.length === 0) {
    bossInputs = [
      {
        title: 'Trial of Unbroken Form',
        description:
          'Complete your primary strength anchors with strict 3-second lowering tempo and calm nasal breathing between sets.',
        objectives: [
          'Maintain smooth, controlled tempo on every repetition',
          'Observe full rest intervals without rushing',
          'Stop immediately if sharp discomfort occurs',
        ],
        completionCriteria: 'All prescribed strength sets completed with controlled tempo.',
        difficulty: 'STANDARD',
      },
      ...(tier !== 'BEGINNER'
        ? [
            {
              title: 'Crucible of Precision Balance',
              description:
                'Hold your unilateral balance and core stabilization drills cleanly without momentum or rushed transitions.',
              objectives: [
                'Complete both left and right balance durations cleanly',
                'Keep pelvis and ribcage stacked throughout core holds',
              ],
              completionCriteria: 'Unbroken balance & core holds across prescribed sets.',
              difficulty: (tier === 'ADVANCED' ? 'ADVANCED' : 'STANDARD') as 'STANDARD' | 'ADVANCED',
            },
          ]
        : []),
    ];
  }

  const [createdPlan] = await db
    .insert(dailyPlans)
    .values({
      userId,
      planDate,
      status: 'ACTIVE',
      coachMode,
      focusSummary,
      aiReasoning,
      targetDurationMinutes: targetDuration,
    })
    .returning();

  const insertedExercises = await db
    .insert(planExercises)
    .values(
      exerciseInputs.map((ex) => ({
        planId: createdPlan.id,
        userId,
        exerciseId: ex.exerciseId,
        slotOrder: ex.slotOrder,
        exerciseName: ex.exerciseName,
        category: ex.category,
        instructions: ex.instructions,
        setsRepsOrDuration: ex.setsRepsOrDuration,
        restGuidance: ex.restGuidance,
        xpReward: ex.xpReward,
      }))
    )
    .returning();

  const insertedBosses = await db
    .insert(bossChallenges)
    .values(
      bossInputs.map((b) => ({
        userId,
        planDate,
        title: b.title,
        description: b.description,
        objectives: b.objectives,
        completionCriteria: b.completionCriteria,
        difficulty: b.difficulty,
        xpReward: b.difficulty === 'ADVANCED' ? XP_ECONOMY.BOSS_ADVANCED : XP_ECONOMY.BOSS_STANDARD,
      }))
    )
    .returning();

  const attempts = await db
    .select()
    .from(bossAttempts)
    .where(eq(bossAttempts.userId, userId));

  return {
    plan: createdPlan,
    exercises: insertedExercises,
    bosses: insertedBosses,
    attempts,
  };
}

export async function completePlanExercise(params: {
  userId: number;
  planExerciseId: number;
  status: 'COMPLETED' | 'PARTIAL' | 'SKIPPED_SAFETY';
  completionRatio?: number;
}): Promise<{
  exercise: typeof planExercises.$inferSelect;
  awardResult: ProgressionAwardResult | null;
}> {
  const { userId, planExerciseId, status, completionRatio = 100 } = params;

  const [ex] = await db
    .select()
    .from(planExercises)
    .where(and(eq(planExercises.id, planExerciseId), eq(planExercises.userId, userId)));

  if (!ex) {
    throw new Error('Assigned mission exercise not found.');
  }

  if (ex.status !== 'PENDING') {
    throw new Error('This mission exercise has already been recorded.');
  }

  const clampedRatio =
    status === 'COMPLETED'
      ? 100
      : status === 'PARTIAL'
      ? Math.min(90, Math.max(25, Math.round(completionRatio)))
      : 0;

  const [updated] = await db
    .update(planExercises)
    .set({
      status,
      completionRatio: clampedRatio,
      completedAt: new Date(),
    })
    .where(eq(planExercises.id, ex.id))
    .returning();

  if (status === 'SKIPPED_SAFETY') {
    return { exercise: updated, awardResult: null };
  }

  const xpToAward =
    status === 'COMPLETED'
      ? ex.xpReward
      : Math.max(1, Math.round((ex.xpReward * clampedRatio) / 100));

  const awardResult = await awardXpTransaction({
    userId,
    idempotencyKey: `exercise:${userId}:${ex.id}`,
    sourceActivity: 'EXERCISE',
    sourceLabel: `${ex.exerciseName}${status === 'PARTIAL' ? ` (${clampedRatio}%)` : ''}`,
    xpAmount: xpToAward,
    validationStatus: 'RECORDED',
  });

  return { exercise: updated, awardResult };
}

export async function completeTrainingSession(params: {
  userId: number;
  planId: number;
  durationMinutes: number;
  difficultyRating: number;
  fatigueRating: number;
  feedbackNotes: string;
  stoppedForSafety: boolean;
}) {
  const {
    userId,
    planId,
    durationMinutes,
    difficultyRating,
    fatigueRating,
    feedbackNotes,
    stoppedForSafety,
  } = params;

  const [plan] = await db
    .select()
    .from(dailyPlans)
    .where(and(eq(dailyPlans.id, planId), eq(dailyPlans.userId, userId)));

  if (!plan) {
    throw new Error('Daily training plan not found.');
  }

  const existingSession = await db
    .select()
    .from(trainingSessions)
    .where(and(eq(trainingSessions.planId, planId), eq(trainingSessions.userId, userId)));

  if (existingSession.length > 0) {
    throw new Error('This training session has already been recorded.');
  }

  const exercises = await db
    .select()
    .from(planExercises)
    .where(eq(planExercises.planId, planId))
    .orderBy(planExercises.slotOrder);

  const completedOrPartial = exercises.filter(
    (e) => e.status === 'COMPLETED' || e.status === 'PARTIAL'
  );

  if (completedOrPartial.length === 0 && !stoppedForSafety) {
    throw new Error('Record at least one completed or partial exercise before finishing the session.');
  }

  const integrity = await validateSessionIntegrity({
    userId,
    sessionDate: plan.planDate,
    durationMinutes: Math.max(1, durationMinutes),
    exercisesCompletedCount: completedOrPartial.length,
  });

  const [progBefore] = await db
    .select()
    .from(rankProgression)
    .where(eq(rankProgression.userId, userId));

  const sessionUuid = `sess_${crypto.randomUUID()}`;
  const completionRatio = exercises.length > 0 ? completedOrPartial.length / exercises.length : 1;
  const sessionStatus = stoppedForSafety
    ? 'STOPPED_SAFETY'
    : completionRatio >= 0.99
    ? integrity.validationStatus
    : 'PARTIAL';

  const [session] = await db
    .insert(trainingSessions)
    .values({
      sessionUuid,
      userId,
      planId,
      sessionDate: plan.planDate,
      status: sessionStatus,
      durationMinutes: Math.max(1, Math.min(240, durationMinutes)),
      historicalStreakSnapshot: progBefore?.currentStreakWeeks ?? 0,
      totalXpEarned: 0,
      exercisesCompletedCount: completedOrPartial.length,
      bossesCompletedCount: 0,
      starsUnlockedSummary: [],
      difficultyRating: Math.min(5, Math.max(1, difficultyRating)),
      fatigueRating: Math.min(5, Math.max(1, fatigueRating)),
      feedbackNotes: feedbackNotes.trim() || null,
      stoppedForSafety,
    })
    .returning();

  // Log individual exercises cleanly
  for (const ex of exercises) {
    await db.insert(exerciseLogs).values({
      sessionId: session.id,
      userId,
      planExerciseId: ex.id,
      exerciseName: ex.exerciseName,
      category: ex.category,
      prescribedTarget: ex.setsRepsOrDuration,
      actualPerformance:
        ex.status === 'COMPLETED'
          ? 'Completed as prescribed'
          : ex.status === 'PARTIAL'
          ? `Partial (${ex.completionRatio}%)`
          : ex.status === 'SKIPPED_SAFETY'
          ? 'Paused for safety/comfort'
          : 'Not logged',
      completionStatus: ex.status,
      xpAwarded:
        ex.status === 'COMPLETED'
          ? ex.xpReward
          : ex.status === 'PARTIAL'
          ? Math.round((ex.xpReward * ex.completionRatio) / 100)
          : 0,
    });
  }

  // Session completion XP (+12 XP full, proportionate if partial >= 50%, zero pressure if stopped for safety)
  let sessionXpToAward = 0;
  if (!stoppedForSafety) {
    if (completionRatio >= 0.8) {
      sessionXpToAward = XP_ECONOMY.SESSION_COMPLETED;
    } else if (completionRatio >= 0.4) {
      sessionXpToAward = Math.round(XP_ECONOMY.SESSION_COMPLETED * completionRatio);
    }
  } else if (completedOrPartial.length >= 2) {
    sessionXpToAward = Math.max(4, Math.round(XP_ECONOMY.SESSION_COMPLETED * 0.5));
  }

  let awardResult: ProgressionAwardResult | null = null;
  if (sessionXpToAward > 0) {
    awardResult = await awardXpTransaction({
      userId,
      idempotencyKey: `session_complete:${userId}:${planId}`,
      sourceActivity: 'SESSION',
      sourceLabel: stoppedForSafety
        ? `Safety-First Session (${plan.planDate})`
        : `Completed Training Session (${plan.planDate})`,
      xpAmount: sessionXpToAward,
      relatedSessionId: session.id,
      validationStatus: integrity.validationStatus,
      incrementAcceptedSessions: true,
    });
  } else {
    // Still mark accepted session when stopped cleanly for safety so user isn't punished
    await db
      .update(rankProgression)
      .set({
        acceptedSessionsCount: (progBefore?.acceptedSessionsCount ?? 0) + 1,
        updatedAt: new Date(),
      })
      .where(eq(rankProgression.userId, userId));
  }

  const consistencyOutcome = await recordConsistencyAndCheckMilestones(
    userId,
    plan.planDate,
    stoppedForSafety
  );

  const exerciseXpSum = completedOrPartial.reduce(
    (acc, e) =>
      acc +
      (e.status === 'COMPLETED'
        ? e.xpReward
        : Math.round((e.xpReward * e.completionRatio) / 100)),
    0
  );
  const totalSessionXp =
    exerciseXpSum +
    (awardResult?.awardedXp ?? 0) +
    (consistencyOutcome.weeklyBonusAwarded ? XP_ECONOMY.WEEKLY_CONSISTENCY : 0) +
    consistencyOutcome.milestonesUnlocked.reduce((s, m) => s + m.xpAwarded, 0);

  const starsLabels = (awardResult?.starsUnlocked ?? []).map(
    (s) => `${s.rankTitle} Star ${s.starNumber}`
  );
  const promoLabel = awardResult?.rankPromotion
    ? `Promoted to ${awardResult.rankPromotion.toRankTitle}`
    : null;

  const [finalSession] = await db
    .update(trainingSessions)
    .set({
      totalXpEarned: totalSessionXp,
      starsUnlockedSummary: starsLabels,
      rankPromotionSummary: promoLabel,
    })
    .where(eq(trainingSessions.id, session.id))
    .returning();

  await db
    .update(dailyPlans)
    .set({ status: stoppedForSafety ? 'RECOVERY_PAUSED' : 'COMPLETED' })
    .where(eq(dailyPlans.id, plan.id));

  // Adaptive tier refinement based on actual feedback
  if (difficultyRating === 1 && !stoppedForSafety) {
    const [prof] = await db.select().from(profiles).where(eq(profiles.userId, userId));
    if (prof?.refinedTier === 'BEGINNER') {
      await db
        .update(profiles)
        .set({ refinedTier: 'INTERMEDIATE', updatedAt: new Date() })
        .where(eq(profiles.userId, userId));
    }
  }

  return {
    session: finalSession,
    awardResult,
    consistencyOutcome,
    integrityNote: integrity.flagNote,
  };
}

export async function completeBossChallenge(params: {
  userId: number;
  bossId: number;
  notes: string;
}) {
  const { userId, bossId, notes } = params;

  const [boss] = await db
    .select()
    .from(bossChallenges)
    .where(and(eq(bossChallenges.id, bossId), eq(bossChallenges.userId, userId)));

  if (!boss) {
    throw new Error('Boss challenge not found.');
  }

  const existingSuccess = await db
    .select()
    .from(bossAttempts)
    .where(
      and(
        eq(bossAttempts.bossId, bossId),
        eq(bossAttempts.userId, userId),
        eq(bossAttempts.status, 'RECORDED')
      )
    );

  if (existingSuccess.length > 0) {
    throw new Error('This boss challenge has already been conquered and rewarded.');
  }

  const attemptUuid = `boss_${crypto.randomUUID()}`;
  const [attempt] = await db
    .insert(bossAttempts)
    .values({
      bossId,
      userId,
      attemptUuid,
      status: 'RECORDED',
      notes: notes.trim() || 'Completed prescribed boss criteria.',
      xpAwarded: boss.xpReward,
    })
    .returning();

  const awardResult = await awardXpTransaction({
    userId,
    idempotencyKey: `boss_complete:${userId}:${bossId}`,
    sourceActivity: 'BOSS',
    sourceLabel: `Boss Defeated: ${boss.title}`,
    xpAmount: boss.xpReward,
    relatedChallengeId: bossId,
    validationStatus: 'RECORDED',
  });

  await db
    .update(bossChallenges)
    .set({ isActive: false })
    .where(eq(bossChallenges.id, bossId));

  return { attempt, boss, awardResult };
}

export async function submitRecoveryCheckIn(params: {
  userId: number;
  feedbackDate: string;
  fatigueLevel: number;
  sorenessLevel: number;
  sleepQuality: number;
  painOrIllnessFlag: boolean;
  restDayRequested: boolean;
  notes: string;
}) {
  const {
    userId,
    feedbackDate,
    fatigueLevel,
    sorenessLevel,
    sleepQuality,
    painOrIllnessFlag,
    restDayRequested,
    notes,
  } = params;

  const [saved] = await db
    .insert(recoveryFeedback)
    .values({
      userId,
      feedbackDate,
      fatigueLevel: Math.min(5, Math.max(1, fatigueLevel)),
      sorenessLevel: Math.min(5, Math.max(1, sorenessLevel)),
      sleepQuality: Math.min(5, Math.max(1, sleepQuality)),
      painOrIllnessFlag,
      restDayRequested,
      notes: notes.trim() || null,
    })
    .returning();

  let consistencyOutcome = null;
  if (painOrIllnessFlag || restDayRequested) {
    await db
      .update(dailyPlans)
      .set({ status: 'RECOVERY_PAUSED' })
      .where(and(eq(dailyPlans.userId, userId), eq(dailyPlans.planDate, feedbackDate)));

    consistencyOutcome = await recordConsistencyAndCheckMilestones(userId, feedbackDate, true);
  }

  return { feedback: saved, consistencyOutcome };
}
