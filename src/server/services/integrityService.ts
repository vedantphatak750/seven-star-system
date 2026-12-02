import { and, desc, eq, gte } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { integrityFlags, trainingSessions, xpTransactions } from '../../db/schema.ts';

export async function validateSessionIntegrity(params: {
  userId: number;
  sessionDate: string;
  durationMinutes: number;
  exercisesCompletedCount: number;
}): Promise<{
  validationStatus: 'RECORDED' | 'VERIFIED' | 'FLAGGED';
  flagNote: string | null;
}> {
  const { userId, sessionDate, durationMinutes, exercisesCompletedCount } = params;

  // Check if multiple full sessions were submitted on the same date
  const sameDaySessions = await db
    .select()
    .from(trainingSessions)
    .where(
      and(
        eq(trainingSessions.userId, userId),
        eq(trainingSessions.sessionDate, sessionDate)
      )
    );

  // Check recent XP velocity in last 10 minutes
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
  const recentTx = await db
    .select()
    .from(xpTransactions)
    .where(and(eq(xpTransactions.userId, userId), gte(xpTransactions.createdAt, tenMinAgo)));

  if (sameDaySessions.length >= 2) {
    const descText = `Multiple training sessions (${sameDaySessions.length + 1}) logged on ${sessionDate}; flagged for routine review.`;
    await db.insert(integrityFlags).values({
      userId,
      flagType: 'MULTIPLE_SAME_DAY_SESSIONS',
      severity: 'MEDIUM',
      description: descText,
      relatedRecordType: 'training_session',
    });
    return { validationStatus: 'FLAGGED', flagNote: descText };
  }

  if (exercisesCompletedCount >= 5 && durationMinutes < 5) {
    const descText = `Unusually brief session duration (${durationMinutes}m for ${exercisesCompletedCount} exercises) logged for review.`;
    await db.insert(integrityFlags).values({
      userId,
      flagType: 'ABNORMAL_COMPLETION_PACE',
      severity: 'LOW',
      description: descText,
      relatedRecordType: 'training_session',
    });
    return { validationStatus: 'FLAGGED', flagNote: descText };
  }

  if (recentTx.length >= 16) {
    const descText = `High XP transaction frequency (${recentTx.length} transactions in 10 minutes) queued for verification.`;
    await db.insert(integrityFlags).values({
      userId,
      flagType: 'HIGH_TRANSACTION_VELOCITY',
      severity: 'LOW',
      description: descText,
      relatedRecordType: 'xp_transaction',
    });
    return { validationStatus: 'FLAGGED', flagNote: descText };
  }

  // Self-reported activities accepted by backend are strictly 'RECORDED' (never falsely marked physically verified)
  return { validationStatus: 'RECORDED', flagNote: null };
}

export async function getRecentIntegrityFlags(limit = 30) {
  return db
    .select()
    .from(integrityFlags)
    .orderBy(desc(integrityFlags.createdAt))
    .limit(limit);
}
