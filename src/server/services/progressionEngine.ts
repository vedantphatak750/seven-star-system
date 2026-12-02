import crypto from 'crypto';
import { and, desc, eq, gte } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  achievements,
  consistencyRecords,
  profiles,
  rankDefinitions,
  rankHistory,
  rankProgression,
  xpTransactions,
} from '../../db/schema.ts';

export const XP_ECONOMY = {
  EXERCISE: {
    MOBILITY: 6,
    BALANCE: 6,
    CARDIO: 8,
    STRENGTH: 10,
    CHALLENGING_VARIATION: 12,
  } as Record<string, number>,
  SESSION_COMPLETED: 12,
  BOSS_STANDARD: 25,
  BOSS_ADVANCED: 35,
  WEEKLY_CONSISTENCY: 20,
  MILESTONE: 15,
};

export interface ProgressionAwardResult {
  awardedXp: number;
  duplicate: boolean;
  transaction: typeof xpTransactions.$inferSelect | null;
  progressionBefore: typeof rankProgression.$inferSelect;
  progressionAfter: typeof rankProgression.$inferSelect;
  starsUnlocked: Array<{ rankOrder: number; rankTitle: string; starNumber: number }>;
  rankPromotion: {
    fromRankOrder: number;
    fromRankTitle: string;
    toRankOrder: number;
    toRankTitle: string;
    toRankCode: string;
  } | null;
  grandmasterBlockedReason: string | null;
  milestonesUnlocked: Array<{ code: string; title: string; xpAwarded: number }>;
}

export function getMondayWeekStart(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export async function evaluateGrandmasterEligibility(userId: number) {
  const [prog] = await db
    .select()
    .from(rankProgression)
    .where(eq(rankProgression.userId, userId));
  const [gmDef] = await db
    .select()
    .from(rankDefinitions)
    .where(eq(rankDefinitions.rankOrder, 7));

  const userAchievements = await db
    .select()
    .from(achievements)
    .where(eq(achievements.userId, userId));

  // Query user activation date safely
  const { users } = await import('../../db/schema.ts');
  const [userRow] = await db.select().from(users).where(eq(users.id, userId));

  const accountDays = userRow
    ? Math.floor((Date.now() - new Date(userRow.activatedAt).getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  const minDays = gmDef?.minAccountDays ?? 180;
  const minSessions = gmDef?.minSessions ?? 50;
  const minWeeks = gmDef?.minConsistentWeeks ?? 18;
  const minMilestones = gmDef?.minDevelopmentMilestones ?? 3;

  const sessionsCount = prog?.acceptedSessionsCount ?? 0;
  const consistentWeeks = prog?.consistentWeeksCount ?? 0;
  const milestoneCount = userAchievements.filter((a) => a.category === 'MILESTONE').length;

  const eligible =
    accountDays >= minDays &&
    sessionsCount >= minSessions &&
    consistentWeeks >= minWeeks &&
    milestoneCount >= minMilestones;

  const missing: string[] = [];
  if (accountDays < minDays) missing.push(`${minDays - accountDays} more account days (${accountDays}/${minDays})`);
  if (sessionsCount < minSessions) missing.push(`${minSessions - sessionsCount} more sessions (${sessionsCount}/${minSessions})`);
  if (consistentWeeks < minWeeks) missing.push(`${minWeeks - consistentWeeks} more qualifying weeks (${consistentWeeks}/${minWeeks})`);
  if (milestoneCount < minMilestones) missing.push(`${minMilestones - milestoneCount} more development milestones (${milestoneCount}/${minMilestones})`);

  return {
    eligible,
    accountDays,
    minDays,
    sessionsCount,
    minSessions,
    consistentWeeks,
    minWeeks,
    milestoneCount,
    minMilestones,
    missing,
  };
}

export async function awardXpTransaction(params: {
  userId: number;
  idempotencyKey: string;
  sourceActivity: 'EXERCISE' | 'SESSION' | 'BOSS' | 'WEEKLY_CONSISTENCY' | 'MILESTONE';
  sourceLabel: string;
  xpAmount: number;
  relatedSessionId?: number | null;
  relatedChallengeId?: number | null;
  validationStatus?: 'RECORDED' | 'VERIFIED' | 'FLAGGED';
  incrementAcceptedSessions?: boolean;
}): Promise<ProgressionAwardResult> {
  const {
    userId,
    idempotencyKey,
    sourceActivity,
    sourceLabel,
    xpAmount,
    relatedSessionId = null,
    relatedChallengeId = null,
    validationStatus = 'RECORDED',
    incrementAcceptedSessions = false,
  } = params;

  const [progBefore] = await db
    .select()
    .from(rankProgression)
    .where(eq(rankProgression.userId, userId));

  // Idempotency protection
  const existingTx = await db
    .select()
    .from(xpTransactions)
    .where(eq(xpTransactions.idempotencyKey, idempotencyKey));

  if (existingTx.length > 0) {
    return {
      awardedXp: 0,
      duplicate: true,
      transaction: existingTx[0],
      progressionBefore: progBefore,
      progressionAfter: progBefore,
      starsUnlocked: [],
      rankPromotion: null,
      grandmasterBlockedReason: null,
      milestonesUnlocked: [],
    };
  }

  const sanitizedXp = Math.max(0, Math.round(xpAmount));
  const txUuid = `tx_${crypto.randomUUID()}`;

  const [insertedTx] = await db
    .insert(xpTransactions)
    .values({
      txUuid,
      idempotencyKey,
      userId,
      sourceActivity,
      sourceLabel,
      xpAmount: sanitizedXp,
      relatedSessionId,
      relatedChallengeId,
      validationStatus,
      animationSeen: false,
    })
    .returning();

  const ranks = await db.select().from(rankDefinitions).orderBy(rankDefinitions.rankOrder);
  const rankMap = new Map(ranks.map((r) => [r.rankOrder, r]));

  let currentRankOrder = progBefore.currentRankOrder;
  let currentStars = progBefore.currentStars;
  let currentStarXp = progBefore.currentStarXp + sanitizedXp;
  let currentRankXp = progBefore.currentRankXp + sanitizedXp;
  let lifetimeXp = progBefore.lifetimeXp + sanitizedXp;
  let acceptedSessionsCount =
    progBefore.acceptedSessionsCount + (incrementAcceptedSessions ? 1 : 0);
  let grandmasterMasteryStars = progBefore.grandmasterMasteryStars;

  const starsUnlocked: Array<{ rankOrder: number; rankTitle: string; starNumber: number }> = [];
  let rankPromotion: ProgressionAwardResult['rankPromotion'] = null;
  let grandmasterBlockedReason: string | null = null;

  // Deterministic progression loop
  let safetyLoop = 0;
  while (safetyLoop < 20) {
    safetyLoop++;
    const rankDef = rankMap.get(currentRankOrder);
    if (!rankDef) break;

    if (currentStars >= rankDef.starCount) {
      // Already maxed stars at current rank
      if (currentRankOrder === 7) {
        currentStarXp = rankDef.xpPerStar;
        break;
      }
      break;
    }

    if (currentStarXp < rankDef.xpPerStar) {
      break;
    }

    // Unlock next star!
    currentStarXp -= rankDef.xpPerStar;
    currentStars += 1;
    if (currentRankOrder === 7) {
      grandmasterMasteryStars = currentStars;
    }

    starsUnlocked.push({
      rankOrder: currentRankOrder,
      rankTitle: rankDef.title,
      starNumber: currentStars,
    });

    await db.insert(rankHistory).values({
      userId,
      eventType: 'STAR_UNLOCKED',
      fromRankOrder: currentRankOrder,
      toRankOrder: currentRankOrder,
      starNumber: currentStars,
      xpAtEvent: lifetimeXp,
      txId: txUuid,
    });

    // Check if all 5 stars earned -> promote to next rank
    if (currentStars === rankDef.starCount && currentRankOrder < 7) {
      const nextRankOrder = currentRankOrder + 1;
      const nextDef = rankMap.get(nextRankOrder);

      if (nextRankOrder === 7) {
        const gmCheck = await evaluateGrandmasterEligibility(userId);
        if (!gmCheck.eligible) {
          grandmasterBlockedReason = `Grandmaster Ascension requires: ${gmCheck.missing.join(', ')}.`;
          // Hold at Grand Elite 5/5 until milestones/tenure are satisfied
          currentStarXp = Math.min(currentStarXp, rankDef.xpPerStar);
          break;
        }
      }

      if (nextDef) {
        const fromDef = rankDef;
        currentRankOrder = nextRankOrder;
        currentStars = 0;
        currentRankXp = currentStarXp;

        rankPromotion = {
          fromRankOrder: fromDef.rankOrder,
          fromRankTitle: fromDef.title,
          toRankOrder: nextDef.rankOrder,
          toRankTitle: nextDef.title,
          toRankCode: nextDef.code,
        };

        await db.insert(rankHistory).values({
          userId,
          eventType: 'RANK_PROMOTION',
          fromRankOrder: fromDef.rankOrder,
          toRankOrder: nextDef.rankOrder,
          starNumber: null,
          xpAtEvent: lifetimeXp,
          txId: txUuid,
        });
      }
    }
  }

  const [progAfter] = await db
    .update(rankProgression)
    .set({
      currentRankOrder,
      currentStars,
      currentStarXp,
      currentRankXp,
      lifetimeXp,
      acceptedSessionsCount,
      grandmasterMasteryStars,
      updatedAt: new Date(),
    })
    .where(eq(rankProgression.userId, userId))
    .returning();

  return {
    awardedXp: sanitizedXp,
    duplicate: false,
    transaction: insertedTx,
    progressionBefore: progBefore,
    progressionAfter: progAfter,
    starsUnlocked,
    rankPromotion,
    grandmasterBlockedReason,
    milestonesUnlocked: [],
  };
}

export async function recordConsistencyAndCheckMilestones(
  userId: number,
  activityDate: string,
  isRestOrRecovery: boolean
): Promise<{
  consistencyRecord: typeof consistencyRecords.$inferSelect;
  weeklyBonusAwarded: boolean;
  milestonesUnlocked: Array<{ code: string; title: string; xpAwarded: number }>;
}> {
  const weekStart = getMondayWeekStart(activityDate);
  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  const plannedDaysCount = Math.max(1, (profile?.preferredDays?.length ?? 3));

  const existing = await db
    .select()
    .from(consistencyRecords)
    .where(
      and(
        eq(consistencyRecords.userId, userId),
        eq(consistencyRecords.weekStartDate, weekStart)
      )
    );

  let record: typeof consistencyRecords.$inferSelect;
  if (existing.length === 0) {
    const [created] = await db
      .insert(consistencyRecords)
      .values({
        userId,
        weekStartDate: weekStart,
        plannedDaysCount,
        completedDaysCount: isRestOrRecovery ? 0 : 1,
        restOrRecoveryDaysCount: isRestOrRecovery ? 1 : 0,
        isQualifyingWeek: !isRestOrRecovery && plannedDaysCount <= 1,
        bonusXpAwarded: false,
      })
      .returning();
    record = created;
  } else {
    const cur = existing[0];
    const nextCompleted = cur.completedDaysCount + (isRestOrRecovery ? 0 : 1);
    const nextRest = cur.restOrRecoveryDaysCount + (isRestOrRecovery ? 1 : 0);
    // Qualifying week considers planned sessions plus honoured recovery pauses
    const effectiveAdherence = nextCompleted + Math.min(1, nextRest);
    const isQualifying = effectiveAdherence >= cur.plannedDaysCount;

    const [updated] = await db
      .update(consistencyRecords)
      .set({
        completedDaysCount: nextCompleted,
        restOrRecoveryDaysCount: nextRest,
        isQualifyingWeek: isQualifying,
        updatedAt: new Date(),
      })
      .where(eq(consistencyRecords.id, cur.id))
      .returning();
    record = updated;
  }

  let weeklyBonusAwarded = false;
  if (record.isQualifyingWeek && !record.bonusXpAwarded) {
    const bonusResult = await awardXpTransaction({
      userId,
      idempotencyKey: `weekly_consistency:${userId}:${weekStart}`,
      sourceActivity: 'WEEKLY_CONSISTENCY',
      sourceLabel: `Weekly Schedule Consistency (${weekStart})`,
      xpAmount: XP_ECONOMY.WEEKLY_CONSISTENCY,
    });

    if (!bonusResult.duplicate) {
      weeklyBonusAwarded = true;
      const [updated] = await db
        .update(consistencyRecords)
        .set({ bonusXpAwarded: true })
        .where(eq(consistencyRecords.id, record.id))
        .returning();
      record = updated;

      // Update qualifying weeks count & streak
      const allWeeks = await db
        .select()
        .from(consistencyRecords)
        .where(
          and(
            eq(consistencyRecords.userId, userId),
            eq(consistencyRecords.isQualifyingWeek, true)
          )
        )
        .orderBy(desc(consistencyRecords.weekStartDate));

      await db
        .update(rankProgression)
        .set({
          consistentWeeksCount: allWeeks.length,
          currentStreakWeeks: allWeeks.length,
          updatedAt: new Date(),
        })
        .where(eq(rankProgression.userId, userId));
    }
  }

  // Check one-time development milestones (+15 XP each)
  const [prog] = await db
    .select()
    .from(rankProgression)
    .where(eq(rankProgression.userId, userId));

  const milestoneCandidates = [
    {
      code: 'FIRST_ACCEPTED_SESSION',
      title: 'First Oath Fulfilled',
      description: 'Complete your first recorded training session.',
      condition: (prog?.acceptedSessionsCount ?? 0) >= 1,
    },
    {
      code: 'FIVE_SESSIONS_FORGED',
      title: 'Iron Cadence',
      description: 'Record 5 accepted training sessions.',
      condition: (prog?.acceptedSessionsCount ?? 0) >= 5,
    },
    {
      code: 'FIFTEEN_SESSIONS_STEADFAST',
      title: 'Vanguard Endurance',
      description: 'Record 15 accepted training sessions.',
      condition: (prog?.acceptedSessionsCount ?? 0) >= 15,
    },
    {
      code: 'FIRST_QUALIFYING_WEEK',
      title: 'Scheduled Discipline',
      description: 'Complete your first qualifying weekly training plan.',
      condition: (prog?.consistentWeeksCount ?? 0) >= 1,
    },
  ];

  const milestonesUnlocked: Array<{ code: string; title: string; xpAwarded: number }> = [];

  for (const m of milestoneCandidates) {
    if (!m.condition) continue;
    const existingAch = await db
      .select()
      .from(achievements)
      .where(and(eq(achievements.userId, userId), eq(achievements.code, m.code)));

    if (existingAch.length === 0) {
      await db.insert(achievements).values({
        userId,
        code: m.code,
        title: m.title,
        description: m.description,
        category: 'MILESTONE',
        xpAwarded: XP_ECONOMY.MILESTONE,
      });

      await awardXpTransaction({
        userId,
        idempotencyKey: `milestone:${userId}:${m.code}`,
        sourceActivity: 'MILESTONE',
        sourceLabel: `Milestone: ${m.title}`,
        xpAmount: XP_ECONOMY.MILESTONE,
      });

      milestonesUnlocked.push({
        code: m.code,
        title: m.title,
        xpAwarded: XP_ECONOMY.MILESTONE,
      });
    }
  }

  return {
    consistencyRecord: record,
    weeklyBonusAwarded,
    milestonesUnlocked,
  };
}
