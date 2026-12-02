import crypto from 'crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  guildChallenges,
  guildContributions,
  guildMemberships,
  guilds,
  guildXpTransactions,
  profiles,
  rankProgression,
  userPreferences,
} from '../../db/schema.ts';
import { getMondayWeekStart } from './progressionEngine.ts';

const GUILD_XP_PER_RANK = 500;

export function getPersonalGuildTargetForTier(
  tier: string,
  challengeDifficulty: string
): { targetPoints: number; label: string } {
  if (tier === 'ADVANCED') {
    return challengeDifficulty === 'ADVANCED'
      ? { targetPoints: 35, label: '35 Vanguard points (3+ intensive blocks)' }
      : { targetPoints: 25, label: '25 Vanguard points (2 full sessions)' };
  }
  if (tier === 'INTERMEDIATE') {
    return challengeDifficulty === 'ADVANCED'
      ? { targetPoints: 25, label: '25 Stride points (2 steady sessions + skill drill)' }
      : { targetPoints: 20, label: '20 Stride points (2 planned sessions)' };
  }
  // BEGINNER: scaled fairly so beginners contribute equally toward completion percentage
  return challengeDifficulty === 'ADVANCED'
    ? { targetPoints: 18, label: '18 Foundation points (2 adapted sessions)' }
    : { targetPoints: 15, label: '15 Foundation points (1–2 gentle sessions)' };
}

export async function ensureWeeklyGuildBosses(guildId: number, todayDate: string) {
  const weekStart = getMondayWeekStart(todayDate);
  const existing = await db
    .select()
    .from(guildChallenges)
    .where(
      and(
        eq(guildChallenges.guildId, guildId),
        eq(guildChallenges.weekStartDate, weekStart)
      )
    );

  if (existing.length >= 2) return existing;

  const members = await db
    .select()
    .from(guildMemberships)
    .where(eq(guildMemberships.guildId, guildId));

  const memberCount = Math.max(1, members.length);

  const created = await db
    .insert(guildChallenges)
    .values([
      {
        guildId,
        weekStartDate: weekStart,
        title: 'Siege of the Iron Bastion',
        description:
          'Collective weekly endurance & strength effort. Every member contributes within their personal tier target.',
        difficulty: 'STANDARD',
        targetPoints: memberCount * 40,
        currentPoints: 0,
        guildXpReward: 120,
      },
      {
        guildId,
        weekStartDate: weekStart,
        title: 'Ascent of the Astral Spire',
        description:
          'High-consistency guild boss combining mobility mastery, balance precision, and scheduled session adherence.',
        difficulty: 'ADVANCED',
        targetPoints: memberCount * 55,
        currentPoints: 0,
        guildXpReward: 180,
      },
    ])
    .returning();

  return [...existing, ...created];
}

export async function createGuild(params: {
  userId: number;
  name: string;
  emblemType: string;
  description: string;
}) {
  const { userId, name, emblemType, description } = params;

  const existingMembership = await db
    .select()
    .from(guildMemberships)
    .where(eq(guildMemberships.userId, userId));

  if (existingMembership.length > 0) {
    throw new Error('You already belong to a guild. Leave your current guild first if switching.');
  }

  const [guild] = await db
    .insert(guilds)
    .values({
      name: name.trim(),
      emblemType: emblemType || 'AEGIS',
      description: description.trim() || 'A steadfast company of players advancing through the Seven Ranks.',
      createdByUserId: userId,
    })
    .returning();

  await db.insert(guildMemberships).values({
    guildId: guild.id,
    userId,
    role: 'FOUNDER',
  });

  const today = new Date().toISOString().slice(0, 10);
  await ensureWeeklyGuildBosses(guild.id, today);

  return guild;
}

export async function joinGuild(userId: number, guildId: number) {
  const existingMembership = await db
    .select()
    .from(guildMemberships)
    .where(eq(guildMemberships.userId, userId));

  if (existingMembership.length > 0) {
    throw new Error('You are already a member of a guild.');
  }

  const [guild] = await db.select().from(guilds).where(eq(guilds.id, guildId));
  if (!guild) {
    throw new Error('Guild not found.');
  }

  const [membership] = await db
    .insert(guildMemberships)
    .values({
      guildId,
      userId,
      role: 'MEMBER',
    })
    .returning();

  return { guild, membership };
}

export async function getGuildOverviewForUser(userId: number) {
  const allGuilds = await db.select().from(guilds).orderBy(desc(guilds.guildXp));
  const [membership] = await db
    .select()
    .from(guildMemberships)
    .where(eq(guildMemberships.userId, userId));

  if (!membership) {
    return {
      myGuild: null,
      membership: null,
      members: [],
      challenges: [],
      contributions: [],
      guildXpHistory: [],
      availableGuilds: allGuilds,
    };
  }

  const [myGuild] = await db.select().from(guilds).where(eq(guilds.id, membership.guildId));
  const today = new Date().toISOString().slice(0, 10);
  const challenges = await ensureWeeklyGuildBosses(membership.guildId, today);

  const memberRows = await db
    .select({
      userId: guildMemberships.userId,
      role: guildMemberships.role,
      totalContributedXp: guildMemberships.totalContributedXp,
      joinedAt: guildMemberships.joinedAt,
      displayName: profiles.displayName,
      refinedTier: profiles.refinedTier,
      currentRankOrder: rankProgression.currentRankOrder,
      currentStars: rankProgression.currentStars,
      shareGuildActivity: userPreferences.shareGuildActivity,
    })
    .from(guildMemberships)
    .innerJoin(profiles, eq(guildMemberships.userId, profiles.userId))
    .innerJoin(rankProgression, eq(guildMemberships.userId, rankProgression.userId))
    .leftJoin(userPreferences, eq(guildMemberships.userId, userPreferences.userId))
    .where(eq(guildMemberships.guildId, membership.guildId));

  // Privacy safeguard: never expose private health, limitations, or recovery notes to guildmates
  const safeMembers = memberRows.map((m) => ({
    userId: m.userId,
    role: m.role,
    displayName: m.displayName,
    tier: m.refinedTier,
    currentRankOrder: m.currentRankOrder,
    currentStars: m.currentStars,
    totalContributedXp: m.shareGuildActivity === false && m.userId !== userId ? null : m.totalContributedXp,
    joinedAt: m.joinedAt,
  }));

  const [myProfile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  const myTier = myProfile?.refinedTier ?? 'BEGINNER';

  const enrichedChallenges = challenges.map((c) => ({
    ...c,
    myPersonalTarget: getPersonalGuildTargetForTier(myTier, c.difficulty),
  }));

  const contributions = await db
    .select({
      id: guildContributions.id,
      userId: guildContributions.userId,
      challengeId: guildContributions.challengeId,
      personalTargetLabel: guildContributions.personalTargetLabel,
      contributionPoints: guildContributions.contributionPoints,
      guildXpGenerated: guildContributions.guildXpGenerated,
      validationStatus: guildContributions.validationStatus,
      note: guildContributions.note,
      createdAt: guildContributions.createdAt,
      displayName: profiles.displayName,
    })
    .from(guildContributions)
    .innerJoin(profiles, eq(guildContributions.userId, profiles.userId))
    .where(eq(guildContributions.guildId, membership.guildId))
    .orderBy(desc(guildContributions.createdAt))
    .limit(25);

  const guildXpHistory = await db
    .select()
    .from(guildXpTransactions)
    .where(eq(guildXpTransactions.guildId, membership.guildId))
    .orderBy(desc(guildXpTransactions.createdAt))
    .limit(20);

  return {
    myGuild,
    membership,
    members: safeMembers,
    challenges: enrichedChallenges,
    contributions,
    guildXpHistory,
    availableGuilds: allGuilds,
  };
}

export async function contributeToGuildChallenge(params: {
  userId: number;
  challengeId: number;
  points: number;
  note: string;
}) {
  const { userId, challengeId, points, note } = params;

  const [membership] = await db
    .select()
    .from(guildMemberships)
    .where(eq(guildMemberships.userId, userId));

  if (!membership) {
    throw new Error('Join or create a guild first.');
  }

  const [challenge] = await db
    .select()
    .from(guildChallenges)
    .where(
      and(
        eq(guildChallenges.id, challengeId),
        eq(guildChallenges.guildId, membership.guildId)
      )
    );

  if (!challenge) {
    throw new Error('Guild challenge not found.');
  }

  if (challenge.status === 'COMPLETED') {
    throw new Error('This weekly guild boss challenge is already completed.');
  }

  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  const tier = profile?.refinedTier ?? 'BEGINNER';
  const personalTarget = getPersonalGuildTargetForTier(tier, challenge.difficulty);

  // Cap single contribution reasonably based on tier target
  const sanitizedPoints = Math.min(personalTarget.targetPoints, Math.max(5, Math.round(points)));
  const smallGuildXp = Math.max(5, Math.round(sanitizedPoints * 0.5));

  const [contrib] = await db
    .insert(guildContributions)
    .values({
      guildId: membership.guildId,
      challengeId: challenge.id,
      userId,
      personalTargetLabel: personalTarget.label,
      contributionPoints: sanitizedPoints,
      guildXpGenerated: smallGuildXp,
      validationStatus: 'RECORDED',
      note: note.trim() || 'Logged cooperative training contribution.',
    })
    .returning();

  const nextPoints = Math.min(challenge.targetPoints, challenge.currentPoints + sanitizedPoints);
  const completedNow = nextPoints >= challenge.targetPoints;

  const [updatedChallenge] = await db
    .update(guildChallenges)
    .set({
      currentPoints: nextPoints,
      status: completedNow ? 'COMPLETED' : 'ACTIVE',
    })
    .where(eq(guildChallenges.id, challenge.id))
    .returning();

  let totalAwardedGuildXp = smallGuildXp;
  await db.insert(guildXpTransactions).values({
    txUuid: `gtx_${crypto.randomUUID()}`,
    guildId: membership.guildId,
    userId,
    sourceLabel: `Member Contribution: ${challenge.title}`,
    xpAmount: smallGuildXp,
  });

  if (completedNow) {
    totalAwardedGuildXp += challenge.guildXpReward;
    await db.insert(guildXpTransactions).values({
      txUuid: `gtx_${crypto.randomUUID()}`,
      guildId: membership.guildId,
      userId: null,
      sourceLabel: `Guild Boss Defeated: ${challenge.title}`,
      xpAmount: challenge.guildXpReward,
    });
  }

  const [guild] = await db.select().from(guilds).where(eq(guilds.id, membership.guildId));
  const newGuildXp = (guild?.guildXp ?? 0) + totalAwardedGuildXp;
  const newGuildRank = Math.max(1, Math.floor(newGuildXp / GUILD_XP_PER_RANK) + 1);

  const [updatedGuild] = await db
    .update(guilds)
    .set({
      guildXp: newGuildXp,
      guildRank: newGuildRank,
    })
    .where(eq(guilds.id, membership.guildId))
    .returning();

  await db
    .update(guildMemberships)
    .set({
      totalContributedXp: membership.totalContributedXp + totalAwardedGuildXp,
    })
    .where(eq(guildMemberships.id, membership.id));

  return {
    contribution: contrib,
    challenge: updatedChallenge,
    guild: updatedGuild,
    bossDefeated: completedNow,
  };
}
