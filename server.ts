import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  achievements,
  aiCoachMessages,
  bossAttempts,
  consistencyRecords,
  exerciseLogs,
  integrityFlags,
  invitations,
  profiles,
  rankDefinitions,
  rankHistory,
  rankProgression,
  recoveryFeedback,
  trainingSessions,
  userEntitlements,
  userPreferences,
  users,
  xpTransactions,
} from './src/db/schema.ts';
import {
  AuthRequest,
  requireAdmin,
  requireAuth,
  requirePilotAccess,
  verifySpecialAccessCode,
} from './src/server/middleware/auth.ts';
import { ensureDatabaseSeeded } from './src/server/seed.ts';
import {
  AiConfigKey,
  chatWithAiCoach,
  getAiMonitoringData,
  testAiProviderConfig,
  updateAiProviderConfig,
} from './src/server/services/aiGateway.ts';
import {
  contributeToGuildChallenge,
  createGuild,
  getGuildOverviewForUser,
  joinGuild,
} from './src/server/services/guildService.ts';
import { getRecentIntegrityFlags } from './src/server/services/integrityService.ts';
import { evaluateGrandmasterEligibility } from './src/server/services/progressionEngine.ts';
import {
  completeBossChallenge,
  completePlanExercise,
  completeTrainingSession,
  getOrGenerateDailyPlan,
  submitRecoveryCheckIn,
} from './src/server/services/trainingService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getTodayDateString(clientDate?: unknown): string {
  if (typeof clientDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(clientDate)) {
    return clientDate;
  }
  return new Date().toISOString().slice(0, 10);
}

function classifyInitialTier(experience: string, activityLevel: string): 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' {
  const exp = experience.toLowerCase();
  const act = activityLevel.toLowerCase();
  if (exp.includes('advanced') || exp.includes('3+ years')) {
    return act.includes('sedentary') ? 'INTERMEDIATE' : 'ADVANCED';
  }
  if (exp.includes('intermediate') || exp.includes('1-3') || act.includes('very active')) {
    return 'INTERMEDIATE';
  }
  return 'BEGINNER';
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '1mb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Current authenticated player bootstrap
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureDatabaseSeeded();
      const user = req.appUser!;
      const [profile] = await db.select().from(profiles).where(eq(profiles.userId, user.id));
      const [progression] = await db
        .select()
        .from(rankProgression)
        .where(eq(rankProgression.userId, user.id));
      const [preferences] = await db
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.userId, user.id));
      const ranks = await db.select().from(rankDefinitions).orderBy(rankDefinitions.rankOrder);
      const userAchievements = await db
        .select()
        .from(achievements)
        .where(eq(achievements.userId, user.id))
        .orderBy(desc(achievements.unlockedAt));
      const unseenTransactions = await db
        .select()
        .from(xpTransactions)
        .where(and(eq(xpTransactions.userId, user.id), eq(xpTransactions.animationSeen, false)))
        .orderBy(xpTransactions.createdAt);
      const recentTx = await db
        .select()
        .from(xpTransactions)
        .where(eq(xpTransactions.userId, user.id))
        .orderBy(desc(xpTransactions.createdAt))
        .limit(8);

      const grandmasterEligibility = await evaluateGrandmasterEligibility(user.id);

      res.json({
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          role: user.role,
          isAllowed: user.isAllowed || user.role === 'admin',
          activatedAt: user.activatedAt,
        },
        profile,
        progression,
        preferences,
        ranks,
        achievements: userAchievements,
        unseenTransactions,
        recentTransactions: recentTx,
        grandmasterEligibility,
      });
    } catch (err: any) {
      console.error('GET /api/me failed:', err);
      res.status(500).json({ error: err?.message || 'Failed to load player state.' });
    }
  });

  // Redeem 4-user private pilot invitation code
  app.post('/api/invitations/redeem', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureDatabaseSeeded();
      const user = req.appUser!;
      const inviteCode = String(req.body?.inviteCode ?? '').trim().toUpperCase();
      if (!inviteCode) {
        res.status(400).json({ error: 'Invitation code is required.' });
        return;
      }

      const [invite] = await db
        .select()
        .from(invitations)
        .where(eq(invitations.inviteCode, inviteCode));

      if (!invite || !invite.isActive) {
        res.status(404).json({ error: 'Invitation code is invalid or inactive.' });
        return;
      }

      if (invite.usesCount >= invite.maxUses) {
        res.status(409).json({ error: 'This invitation code has already been claimed.' });
        return;
      }

      if (invite.invitedEmail && invite.invitedEmail.toLowerCase() !== user.email.toLowerCase()) {
        res.status(403).json({ error: 'This invitation is reserved for a different email address.' });
        return;
      }

      await db
        .update(invitations)
        .set({
          usesCount: invite.usesCount + 1,
          claimedByUserId: user.id,
          claimedAt: new Date(),
          isActive: invite.usesCount + 1 < invite.maxUses,
        })
        .where(eq(invitations.id, invite.id));

      await db
        .update(users)
        .set({ isAllowed: true, activatedAt: new Date() })
        .where(eq(users.id, user.id));

      const rawAccessCode =
        typeof req.body?.accessCode === 'string'
          ? req.body.accessCode
          : typeof req.body?.specialAccessCode === 'string'
          ? req.body.specialAccessCode
          : '';

      let accessCodeMessage: string | null = null;
      if (rawAccessCode.trim()) {
        if (verifySpecialAccessCode(rawAccessCode)) {
          await db
            .update(userEntitlements)
            .set({
              recklessAiEnabled: true,
              specialAiEnabled: true,
              activeCoachMode: 'RECKLESS',
              grantedAt: new Date(),
              grantedVia: 'REGISTRATION_ACCESS_CODE',
            })
            .where(eq(userEntitlements.userId, user.id));
        } else {
          accessCodeMessage =
            'Optional access code was not recognized. Your account will proceed with the default configuration.';
        }
      }

      res.json({ ok: true, message: 'Pilot access granted.', accessCodeMessage });
    } catch (err: any) {
      console.error('Redeem invite failed:', err);
      res.status(500).json({ error: 'Failed to redeem invitation code.' });
    }
  });

  // Onboarding
  app.post('/api/onboarding', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const user = req.appUser!;
      const body = req.body ?? {};
      const displayName = String(body.displayName ?? '').trim();
      if (!displayName) {
        res.status(400).json({ error: 'Display name is required.' });
        return;
      }

      const ageBand = String(body.ageBand ?? '18-29');
      const trainingExperience = String(body.trainingExperience ?? 'Starting out');
      const activityLevel = String(body.activityLevel ?? 'Lightly active');
      const initialTier = classifyInitialTier(trainingExperience, activityLevel);

      const heightCm =
        body.heightCm !== undefined && body.heightCm !== null && body.heightCm !== ''
          ? Math.min(250, Math.max(100, Number(body.heightCm)))
          : null;

      const [updatedProfile] = await db
        .update(profiles)
        .set({
          displayName,
          ageBand,
          heightCm: Number.isFinite(heightCm) ? heightCm : null,
          trainingExperience,
          activityLevel,
          fitnessGoals: Array.isArray(body.fitnessGoals) ? body.fitnessGoals.map(String) : ['Strength', 'Mobility'],
          availableEquipment: Array.isArray(body.availableEquipment)
            ? body.availableEquipment.map(String)
            : ['bodyweight'],
          availableMinutes: Math.min(120, Math.max(10, Number(body.availableMinutes) || 30)),
          preferredDays:
            Array.isArray(body.preferredDays) && body.preferredDays.length > 0
              ? body.preferredDays.map(String)
              : ['Mon', 'Wed', 'Fri'],
          exercisePreferences: Array.isArray(body.exercisePreferences)
            ? body.exercisePreferences.map(String)
            : [],
          physicalLimitations: String(body.physicalLimitations ?? 'None reported').trim() || 'None reported',
          recoveryPreferences:
            String(body.recoveryPreferences ?? 'Mobility and light walking').trim() ||
            'Mobility and light walking',
          initialTier,
          refinedTier: initialTier,
          onboardingCompleted: true,
          updatedAt: new Date(),
        })
        .where(eq(profiles.userId, user.id))
        .returning();

      const rawAccessCode =
        typeof body.accessCode === 'string'
          ? body.accessCode
          : typeof body.specialAccessCode === 'string'
          ? body.specialAccessCode
          : '';

      let accessCodeMessage: string | null = null;
      if (rawAccessCode.trim()) {
        if (verifySpecialAccessCode(rawAccessCode)) {
          await db
            .update(userEntitlements)
            .set({
              recklessAiEnabled: true,
              specialAiEnabled: true,
              activeCoachMode: 'RECKLESS',
              grantedAt: new Date(),
              grantedVia: 'ONBOARDING_ACCESS_CODE',
            })
            .where(eq(userEntitlements.userId, user.id));
        } else {
          accessCodeMessage =
            'Access code was not recognized. Standard coaching remains active.';
        }
      }

      res.json({ profile: updatedProfile, accessCodeMessage });
    } catch (err: any) {
      console.error('Onboarding failed:', err);
      res.status(500).json({ error: err?.message || 'Failed to save onboarding profile.' });
    }
  });

  // Update profile
  app.patch('/api/profile', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const user = req.appUser!;
      const body = req.body ?? {};
      const [updated] = await db
        .update(profiles)
        .set({
          displayName: body.displayName ? String(body.displayName).trim() : undefined,
          ageBand: body.ageBand ? String(body.ageBand) : undefined,
          heightCm:
            body.heightCm === null || body.heightCm === ''
              ? null
              : body.heightCm !== undefined
              ? Math.min(250, Math.max(100, Number(body.heightCm)))
              : undefined,
          fitnessGoals: Array.isArray(body.fitnessGoals) ? body.fitnessGoals.map(String) : undefined,
          availableEquipment: Array.isArray(body.availableEquipment)
            ? body.availableEquipment.map(String)
            : undefined,
          availableMinutes:
            body.availableMinutes !== undefined
              ? Math.min(120, Math.max(10, Number(body.availableMinutes)))
              : undefined,
          preferredDays: Array.isArray(body.preferredDays) ? body.preferredDays.map(String) : undefined,
          exercisePreferences: Array.isArray(body.exercisePreferences)
            ? body.exercisePreferences.map(String)
            : undefined,
          physicalLimitations:
            body.physicalLimitations !== undefined ? String(body.physicalLimitations) : undefined,
          recoveryPreferences:
            body.recoveryPreferences !== undefined ? String(body.recoveryPreferences) : undefined,
          updatedAt: new Date(),
        })
        .where(eq(profiles.userId, user.id))
        .returning();

      res.json({ profile: updated });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to update profile.' });
    }
  });

  // Block manual AI entitlement changes & coach mode switching from the client
  app.post('/api/entitlements/special-code', requireAuth, requirePilotAccess, (_req: AuthRequest, res) => {
    res.status(403).json({ error: 'AI configuration is managed automatically on the server.' });
  });

  app.patch('/api/entitlements/coach-mode', requireAuth, requirePilotAccess, (_req: AuthRequest, res) => {
    res.status(403).json({ error: 'Manual AI configuration switching is disabled.' });
  });

  // Update user preferences (appearance theme, sound, reduced motion, skip animations, notifications, privacy)
  app.patch('/api/preferences', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const user = req.appUser!;
      const b = req.body ?? {};
      const validThemes = new Set(['dark', 'light', 'system']);
      const appearanceTheme =
        typeof b.appearanceTheme === 'string' && validThemes.has(b.appearanceTheme)
          ? b.appearanceTheme
          : undefined;

      const [updated] = await db
        .update(userPreferences)
        .set({
          appearanceTheme,
          soundEnabled: typeof b.soundEnabled === 'boolean' ? b.soundEnabled : undefined,
          reducedMotion: typeof b.reducedMotion === 'boolean' ? b.reducedMotion : undefined,
          skipAnimations: typeof b.skipAnimations === 'boolean' ? b.skipAnimations : undefined,
          notifyDailyMissions:
            typeof b.notifyDailyMissions === 'boolean' ? b.notifyDailyMissions : undefined,
          notifyGuildChallenges:
            typeof b.notifyGuildChallenges === 'boolean' ? b.notifyGuildChallenges : undefined,
          notifyRestReminders:
            typeof b.notifyRestReminders === 'boolean' ? b.notifyRestReminders : undefined,
          shareGuildActivity:
            typeof b.shareGuildActivity === 'boolean' ? b.shareGuildActivity : undefined,
          updatedAt: new Date(),
        })
        .where(eq(userPreferences.userId, user.id))
        .returning();

      res.json({ preferences: updated });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to update preferences.' });
    }
  });

  // Daily plan & missions
  app.get('/api/plans/today', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const user = req.appUser!;
      const planDate = getTodayDateString(req.query.date);
      const data = await getOrGenerateDailyPlan(user.id, planDate, false);
      res.json(data);
    } catch (err: any) {
      console.error('GET /api/plans/today failed:', err);
      res.status(500).json({ error: err?.message || 'Failed to load daily missions.' });
    }
  });

  app.post('/api/plans/regenerate', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const user = req.appUser!;
      const planDate = getTodayDateString(req.body?.date);
      const data = await getOrGenerateDailyPlan(user.id, planDate, true);
      res.json(data);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not regenerate daily plan.' });
    }
  });

  app.post(
    '/api/plans/exercises/:id/complete',
    requireAuth,
    requirePilotAccess,
    async (req: AuthRequest, res) => {
      try {
        const user = req.appUser!;
        const planExerciseId = Number(req.params.id);
        const status = req.body?.status;
        if (!['COMPLETED', 'PARTIAL', 'SKIPPED_SAFETY'].includes(status)) {
          res.status(400).json({ error: 'Invalid exercise completion status.' });
          return;
        }
        const result = await completePlanExercise({
          userId: user.id,
          planExerciseId,
          status,
          completionRatio: Number(req.body?.completionRatio ?? 100),
        });
        res.json(result);
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'Failed to record exercise.' });
      }
    }
  );

  app.post('/api/sessions/complete', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const user = req.appUser!;
      const body = req.body ?? {};
      const result = await completeTrainingSession({
        userId: user.id,
        planId: Number(body.planId),
        durationMinutes: Number(body.durationMinutes) || 25,
        difficultyRating: Number(body.difficultyRating) || 3,
        fatigueRating: Number(body.fatigueRating) || 3,
        feedbackNotes: String(body.feedbackNotes ?? ''),
        stoppedForSafety: Boolean(body.stoppedForSafety),
      });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to complete training session.' });
    }
  });

  app.post(
    '/api/bosses/:id/complete',
    requireAuth,
    requirePilotAccess,
    async (req: AuthRequest, res) => {
      try {
        const user = req.appUser!;
        const bossId = Number(req.params.id);
        const result = await completeBossChallenge({
          userId: user.id,
          bossId,
          notes: String(req.body?.notes ?? ''),
        });
        res.json(result);
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'Failed to record boss victory.' });
      }
    }
  );

  app.post('/api/recovery/checkin', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const user = req.appUser!;
      const body = req.body ?? {};
      const feedbackDate = getTodayDateString(body.feedbackDate);
      const result = await submitRecoveryCheckIn({
        userId: user.id,
        feedbackDate,
        fatigueLevel: Number(body.fatigueLevel) || 3,
        sorenessLevel: Number(body.sorenessLevel) || 3,
        sleepQuality: Number(body.sleepQuality) || 3,
        painOrIllnessFlag: Boolean(body.painOrIllnessFlag),
        restDayRequested: Boolean(body.restDayRequested),
        notes: String(body.notes ?? ''),
      });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to record recovery check-in.' });
    }
  });

  // Acknowledge seen progression animations so page reload never replays old rewards
  app.post(
    '/api/progression/ack-animations',
    requireAuth,
    requirePilotAccess,
    async (req: AuthRequest, res) => {
      try {
        const user = req.appUser!;
        const txUuids: string[] = Array.isArray(req.body?.txUuids)
          ? req.body.txUuids.map(String)
          : [];
        if (txUuids.length > 0) {
          await db
            .update(xpTransactions)
            .set({ animationSeen: true })
            .where(
              and(
                eq(xpTransactions.userId, user.id),
                inArray(xpTransactions.txUuid, txUuids)
              )
            );
        }
        res.json({ ok: true });
      } catch (err: any) {
        res.status(500).json({ error: 'Failed to acknowledge animations.' });
      }
    }
  );

  // Rank Hall
  app.get('/api/progression/rank-hall', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const user = req.appUser!;
      const ranks = await db.select().from(rankDefinitions).orderBy(rankDefinitions.rankOrder);
      const [progression] = await db
        .select()
        .from(rankProgression)
        .where(eq(rankProgression.userId, user.id));
      const history = await db
        .select()
        .from(rankHistory)
        .where(eq(rankHistory.userId, user.id))
        .orderBy(desc(rankHistory.createdAt))
        .limit(40);
      const userAchievements = await db
        .select()
        .from(achievements)
        .where(eq(achievements.userId, user.id))
        .orderBy(desc(achievements.unlockedAt));
      const grandmasterEligibility = await evaluateGrandmasterEligibility(user.id);

      res.json({
        ranks,
        progression,
        history,
        achievements: userAchievements,
        grandmasterEligibility,
      });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load Rank Hall.' });
    }
  });

  // Full Player History & XP Ledger
  app.get('/api/history', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const user = req.appUser!;
      const sessions = await db
        .select()
        .from(trainingSessions)
        .where(eq(trainingSessions.userId, user.id))
        .orderBy(desc(trainingSessions.createdAt))
        .limit(50);

      const sessionIds = sessions.map((s) => s.id);
      const logs =
        sessionIds.length > 0
          ? await db
              .select()
              .from(exerciseLogs)
              .where(inArray(exerciseLogs.sessionId, sessionIds))
          : [];

      const txLedger = await db
        .select()
        .from(xpTransactions)
        .where(eq(xpTransactions.userId, user.id))
        .orderBy(desc(xpTransactions.createdAt))
        .limit(100);

      const bossHistory = await db
        .select()
        .from(bossAttempts)
        .where(eq(bossAttempts.userId, user.id))
        .orderBy(desc(bossAttempts.createdAt))
        .limit(30);

      const consistency = await db
        .select()
        .from(consistencyRecords)
        .where(eq(consistencyRecords.userId, user.id))
        .orderBy(desc(consistencyRecords.weekStartDate))
        .limit(24);

      const recoveryLogs = await db
        .select()
        .from(recoveryFeedback)
        .where(eq(recoveryFeedback.userId, user.id))
        .orderBy(desc(recoveryFeedback.createdAt))
        .limit(20);

      const sessionsWithLogs = sessions.map((s) => ({
        ...s,
        exerciseLogs: logs.filter((l) => l.sessionId === s.id),
      }));

      res.json({
        sessions: sessionsWithLogs,
        transactions: txLedger,
        bossAttempts: bossHistory,
        consistencyRecords: consistency,
        recoveryFeedback: recoveryLogs,
      });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load player history.' });
    }
  });

  // Guild Hall
  app.get('/api/guild', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const data = await getGuildOverviewForUser(req.appUser!.id);
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load Guild Hall.' });
    }
  });

  app.post('/api/guild/create', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const guild = await createGuild({
        userId: req.appUser!.id,
        name: String(req.body?.name ?? ''),
        emblemType: String(req.body?.emblemType ?? 'AEGIS'),
        description: String(req.body?.description ?? ''),
      });
      res.json({ guild });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to create guild.' });
    }
  });

  app.post('/api/guild/join', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const result = await joinGuild(req.appUser!.id, Number(req.body?.guildId));
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to join guild.' });
    }
  });

  app.post('/api/guild/contribute', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const result = await contributeToGuildChallenge({
        userId: req.appUser!.id,
        challengeId: Number(req.body?.challengeId),
        points: Number(req.body?.points) || 10,
        note: String(req.body?.note ?? ''),
      });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to record guild contribution.' });
    }
  });

  // AI Coach Chat
  app.get('/api/coach/messages', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const messages = await db
        .select()
        .from(aiCoachMessages)
        .where(eq(aiCoachMessages.userId, req.appUser!.id))
        .orderBy(aiCoachMessages.createdAt)
        .limit(50);
      res.json({ messages });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load coach history.' });
    }
  });

  app.post('/api/coach/chat', requireAuth, requirePilotAccess, async (req: AuthRequest, res) => {
    try {
      const messageText = String(req.body?.message ?? '').trim();
      if (!messageText) {
        res.status(400).json({ error: 'Message cannot be empty.' });
        return;
      }
      const result = await chatWithAiCoach(req.appUser!.id, messageText);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'AI Coach unavailable.' });
    }
  });

  // Admin / AI Configuration Console (two completely independent AI configurations)
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
    try {
      const monitoring = await getAiMonitoringData();
      const inviteList = await db
        .select()
        .from(invitations)
        .orderBy(invitations.createdAt);
      const flags = await getRecentIntegrityFlags(30);
      const playerList = await db
        .select({
          id: users.id,
          email: users.email,
          role: users.role,
          isAllowed: users.isAllowed,
          activatedAt: users.activatedAt,
          displayName: profiles.displayName,
          refinedTier: profiles.refinedTier,
          currentRankOrder: rankProgression.currentRankOrder,
          lifetimeXp: rankProgression.lifetimeXp,
          recklessAiEnabled: userEntitlements.recklessAiEnabled,
        })
        .from(users)
        .leftJoin(profiles, eq(users.id, profiles.userId))
        .leftJoin(rankProgression, eq(users.id, rankProgression.userId))
        .leftJoin(userEntitlements, eq(users.id, userEntitlements.userId))
        .orderBy(users.id);

      res.json({
        ...monitoring,
        invitations: inviteList,
        integrityFlags: flags,
        players: playerList,
      });
    } catch (err: any) {
      console.error('GET /api/admin/overview failed:', err);
      res.status(500).json({ error: 'Failed to load admin overview.' });
    }
  });

  app.patch('/api/admin/ai-configs/:configKey', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const rawKey = String(req.params.configKey || '').toUpperCase();
      if (rawKey !== 'STANDARD' && rawKey !== 'RECKLESS') {
        res.status(400).json({ error: 'Invalid AI configuration key.' });
        return;
      }
      const updated = await updateAiProviderConfig(
        rawKey as AiConfigKey,
        req.appUser!.id,
        (req.body ?? {}) as Record<string, unknown>
      );
      res.json({ config: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update AI configuration.' });
    }
  });

  app.post('/api/admin/ai-configs/:configKey/test', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const rawKey = String(req.params.configKey || '').toUpperCase();
      if (rawKey !== 'STANDARD' && rawKey !== 'RECKLESS') {
        res.status(400).json({ error: 'Invalid AI configuration key.' });
        return;
      }
      const result = await testAiProviderConfig(rawKey as AiConfigKey, req.appUser!.id);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Connection test failed.' });
    }
  });

  app.post('/api/admin/invitations', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const label = String(req.body?.label ?? 'Pilot Slot').trim();
      const invitedEmail = req.body?.invitedEmail ? String(req.body.invitedEmail).trim().toLowerCase() : null;
      const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
      const inviteCode = `SRJ-PILOT-${randomSuffix}`;

      const [created] = await db
        .insert(invitations)
        .values({
          inviteCode,
          label,
          invitedEmail,
          maxUses: 1,
          createdByUserId: req.appUser!.id,
        })
        .returning();

      res.json({ invitation: created });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to create invitation.' });
    }
  });

  app.post('/api/admin/integrity/:id/resolve', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [updated] = await db
        .update(integrityFlags)
        .set({ resolved: true })
        .where(eq(integrityFlags.id, id))
        .returning();
      res.json({ flag: updated });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to resolve integrity flag.' });
    }
  });

  // Mount Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Seven-Rank Journey server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
