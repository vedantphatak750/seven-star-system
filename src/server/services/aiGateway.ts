import crypto from 'crypto';
import net from 'net';
import { GoogleGenAI, Type } from '@google/genai';
import { and, desc, eq, gte } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  aiCoachMessages,
  aiProviderConfigs,
  aiUsageLogs,
  profiles,
  rankDefinitions,
  rankProgression,
  recoveryFeedback,
  trainingSessions,
  userEntitlements,
} from '../../db/schema.ts';
import {
  buildRoutedSystemInstruction,
  DEFAULT_RECKLESS_SYSTEM_PROMPT,
  DEFAULT_STANDARD_SYSTEM_PROMPT,
} from '../prompts/masterAiPrompt.ts';

export type AiConfigKey = 'STANDARD' | 'RECKLESS';
export type AiProviderType = 'google-genai' | 'openai' | 'anthropic' | 'custom-openai';

const VALID_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
]);

const GEMINI_4_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
]);

// Separate sliding window rate limiters per (userId + configKey)
const userRequestTimestamps = new Map<string, number[]>();

function checkRateLimit(userId: number, configKey: AiConfigKey, limitPerMinute: number): boolean {
  const key = `${userId}:${configKey}`;
  const now = Date.now();
  const windowStart = now - 60_000;
  const timestamps = (userRequestTimestamps.get(key) ?? []).filter((t) => t > windowStart);
  if (timestamps.length >= limitPerMinute) {
    return false;
  }
  timestamps.push(now);
  userRequestTimestamps.set(key, timestamps);
  return true;
}

// Server-side symmetric encryption for stored provider API keys
let ephemeralRuntimeKey: Buffer | null = null;
function getCredentialKey(): Buffer {
  const secretSeed =
    process.env.AI_CONFIG_ENCRYPTION_KEY ||
    process.env.SQL_ADMIN_PASSWORD ||
    process.env.GEMINI_API_KEY;
  if (secretSeed && secretSeed.trim()) {
    return crypto.createHash('sha256').update(`srj-ai-cred:${secretSeed}`).digest();
  }
  if (!ephemeralRuntimeKey) {
    ephemeralRuntimeKey = crypto.randomBytes(32);
  }
  return ephemeralRuntimeKey;
}

export function encryptApiKey(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getCredentialKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptApiKey(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const parts = payload.split(':');
  if (parts.length !== 3) return null;
  try {
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getCredentialKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 4) return '••••';
  if (trimmed.length <= 8) return `••••${trimmed.slice(-2)}`;
  return `${trimmed.slice(0, 3)}••••••${trimmed.slice(-4)}`;
}

// SSRF protection for custom OpenAI-compatible base URLs
function validateSafeHttpsEndpoint(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return 'https://api.openai.com/v1';

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid custom provider base URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Custom provider base URL must use https://.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Custom provider URL cannot target loopback or internal hosts.');
  }

  if (net.isIP(host)) {
    const parts = host.split('.').map(Number);
    if (
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd')
    ) {
      throw new Error('Custom provider URL cannot target private or link-local IP ranges.');
    }
  }

  return trimmed.replace(/\/+$/, '');
}

function getServerEnvGeminiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return apiKey;
}

export async function getOrSeedConfig(configKey: AiConfigKey) {
  const rows = await db
    .select()
    .from(aiProviderConfigs)
    .where(eq(aiProviderConfigs.configKey, configKey));

  if (rows.length > 0) return rows[0];

  const [created] = await db
    .insert(aiProviderConfigs)
    .values({
      configKey,
      provider: 'google-genai',
      baseUrl: '',
      useServerEnvKey: true,
      model: 'gemini-4-hydrogen',
      outputFormat: 'json_schema',
      systemPrompt:
        configKey === 'RECKLESS'
          ? DEFAULT_RECKLESS_SYSTEM_PROMPT
          : DEFAULT_STANDARD_SYSTEM_PROMPT,
      temperature: configKey === 'RECKLESS' ? 0.8 : 0.65,
      maxTokens: configKey === 'RECKLESS' ? 1600 : 1200,
      rateLimitPerMinute: configKey === 'RECKLESS' ? 25 : 20,
      fallbackEnabled: true,
      isEnabled: true,
    })
    .returning();

  return created;
}

/**
 * Central Server-Side AI Router
 * Determines the configuration key exclusively from the user's persisted backend entitlement.
 * Never allows client requests to override configKey, and NEVER switches a RECKLESS user to STANDARD.
 */
export async function resolveAiConfigForUser(userId: number) {
  const [entitlement] = await db
    .select()
    .from(userEntitlements)
    .where(eq(userEntitlements.userId, userId));

  const isRecklessEntitled = Boolean(
    entitlement?.recklessAiEnabled || entitlement?.specialAiEnabled
  );
  const configKey: AiConfigKey = isRecklessEntitled ? 'RECKLESS' : 'STANDARD';
  const config = await getOrSeedConfig(configKey);

  return { configKey, config };
}

function resolveEffectiveApiKey(config: typeof aiProviderConfigs.$inferSelect): string | null {
  const decrypted = decryptApiKey(config.apiKeyEncrypted);
  if (decrypted && decrypted.trim()) {
    return decrypted.trim();
  }
  if (config.provider === 'google-genai' && config.useServerEnvKey) {
    return getServerEnvGeminiKey();
  }
  return null;
}

interface ProviderCompletionParams {
  config: typeof aiProviderConfigs.$inferSelect;
  systemInstruction: string;
  userPrompt: string;
  jsonSchema?: Record<string, unknown>;
}

interface ProviderCompletionResult {
  text: string;
  promptTokens: number;
  responseTokens: number;
  resolvedModel: string;
}

async function invokeConfiguredProvider(
  params: ProviderCompletionParams
): Promise<ProviderCompletionResult> {
  const { config, systemInstruction, userPrompt, jsonSchema } = params;
  const apiKey = resolveEffectiveApiKey(config);

  if (!apiKey) {
    throw new Error(
      `No API credentials configured for the ${config.configKey} AI configuration.`
    );
  }

  const provider = config.provider as AiProviderType;

  if (provider === 'google-genai') {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const model = VALID_GEMINI_MODELS.has(config.model) ? config.model : config.model || 'gemini-4-hydrogen';
    const isGemini4 = GEMINI_4_MODELS.has(model);

    const generationConfig: Record<string, unknown> = {
      systemInstruction,
    };

    if (!isGemini4 && Number.isFinite(config.temperature)) {
      generationConfig.temperature = Math.min(2, Math.max(0, config.temperature));
    }
    if (config.maxTokens > 0 && !isGemini4) {
      generationConfig.maxOutputTokens = config.maxTokens;
    }

    if (jsonSchema && config.outputFormat === 'json_schema') {
      generationConfig.responseMimeType = 'application/json';
      generationConfig.responseSchema = jsonSchema;
    } else if (jsonSchema) {
      generationConfig.responseMimeType = 'application/json';
    }

    const response = await ai.models.generateContent({
      model,
      contents: userPrompt,
      config: generationConfig,
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new Error('Empty response received from Google GenAI provider.');
    }

    return {
      text: rawText,
      promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
      responseTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
      resolvedModel: model,
    };
  }

  if (provider === 'openai' || provider === 'custom-openai') {
    const baseUrl =
      provider === 'custom-openai'
        ? validateSafeHttpsEndpoint(config.baseUrl)
        : 'https://api.openai.com/v1';

    const body: Record<string, unknown> = {
      model: config.model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userPrompt },
      ],
      temperature: Math.min(2, Math.max(0, config.temperature ?? 0.7)),
      max_tokens: Math.min(8192, Math.max(128, config.maxTokens || 1200)),
    };

    if (jsonSchema) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || `OpenAI-compatible request failed (${res.status})`);
    }

    const text = String(data?.choices?.[0]?.message?.content ?? '').trim();
    if (!text) {
      throw new Error('Empty response received from OpenAI-compatible provider.');
    }

    return {
      text,
      promptTokens: Number(data?.usage?.prompt_tokens ?? 0),
      responseTokens: Number(data?.usage?.completion_tokens ?? 0),
      resolvedModel: String(data?.model || config.model),
    };
  }

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: config.model || 'claude-3-5-sonnet-latest',
        system: systemInstruction,
        messages: [{ role: 'user', content: userPrompt }],
        temperature: Math.min(1, Math.max(0, config.temperature ?? 0.7)),
        max_tokens: Math.min(8192, Math.max(128, config.maxTokens || 1200)),
      }),
    });

    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || `Anthropic request failed (${res.status})`);
    }

    const text = String(data?.content?.[0]?.text ?? '').trim();
    if (!text) {
      throw new Error('Empty response received from Anthropic provider.');
    }

    return {
      text,
      promptTokens: Number(data?.usage?.input_tokens ?? 0),
      responseTokens: Number(data?.usage?.output_tokens ?? 0),
      resolvedModel: String(data?.model || config.model),
    };
  }

  throw new Error(`Unsupported AI provider: ${config.provider}`);
}

export async function getPlayerContextForAi(userId: number) {
  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  const [prog] = await db
    .select()
    .from(rankProgression)
    .where(eq(rankProgression.userId, userId));
  const ranks = await db.select().from(rankDefinitions).orderBy(rankDefinitions.rankOrder);
  const currentRank = ranks.find((r) => r.rankOrder === (prog?.currentRankOrder ?? 1));

  const recentSessions = await db
    .select()
    .from(trainingSessions)
    .where(eq(trainingSessions.userId, userId))
    .orderBy(desc(trainingSessions.createdAt))
    .limit(10);

  const recentRecovery = await db
    .select()
    .from(recoveryFeedback)
    .where(eq(recoveryFeedback.userId, userId))
    .orderBy(desc(recoveryFeedback.createdAt))
    .limit(5);

  return {
    profile,
    progression: prog,
    currentRank,
    recentSessions,
    recentRecovery,
  };
}

export interface GeneratedDailyPlanPayload {
  focusSummary: string;
  aiReasoning: string;
  targetDurationMinutes: number;
  isRestDayRecommended: boolean;
  exercises: Array<{
    slotOrder: number;
    exerciseName: string;
    category: 'MOBILITY' | 'BALANCE' | 'CARDIO' | 'STRENGTH' | 'CHALLENGING_VARIATION';
    instructions: string;
    setsRepsOrDuration: string;
    restGuidance: string;
  }>;
  bosses: Array<{
    title: string;
    description: string;
    objectives: string[];
    completionCriteria: string;
    difficulty: 'STANDARD' | 'ADVANCED';
  }>;
}

export async function generateStructuredPlanWithAi(
  userId: number,
  planDate: string,
  libraryExercises: Array<{
    name: string;
    category: string;
    difficultyTier: string;
    equipmentRequired: string[];
    muscleGroups: string[];
    instructions: string;
  }>
): Promise<{
  plan: GeneratedDailyPlanPayload | null;
  usedFallback: boolean;
  configKey: AiConfigKey;
  error?: string;
}> {
  const { configKey, config } = await resolveAiConfigForUser(userId);
  const ctx = await getPlayerContextForAi(userId);

  if (!config.isEnabled) {
    await db.insert(aiUsageLogs).values({
      userId,
      configKey,
      endpoint: 'generate_daily_plan',
      provider: config.provider,
      model: config.model,
      coachMode: configKey,
      status: config.fallbackEnabled ? 'FALLBACK' : 'ERROR',
      errorMessage: `${configKey} AI configuration is currently disabled by administrator.`,
    });
    if (!config.fallbackEnabled) {
      throw new Error(`${configKey} AI configuration is currently disabled.`);
    }
    return { plan: null, usedFallback: true, configKey };
  }

  if (!checkRateLimit(userId, configKey, config.rateLimitPerMinute)) {
    return {
      plan: null,
      usedFallback: config.fallbackEnabled,
      configKey,
      error: 'AI rate limit reached.',
    };
  }

  const startMs = Date.now();
  const maxBosses = ctx.profile?.refinedTier === 'ADVANCED' ? 3 : 2;
  const systemInstruction = buildRoutedSystemInstruction(config.systemPrompt, configKey);

  const promptPayload = {
    planDate,
    playerProfile: {
      displayName: ctx.profile?.displayName ?? 'Vanguard',
      ageBand: ctx.profile?.ageBand,
      tier: ctx.profile?.refinedTier ?? 'BEGINNER',
      goals: ctx.profile?.fitnessGoals ?? [],
      equipment: ctx.profile?.availableEquipment ?? ['bodyweight'],
      availableMinutes: ctx.profile?.availableMinutes ?? 30,
      preferredDays: ctx.profile?.preferredDays ?? ['Mon', 'Wed', 'Fri'],
      exercisePreferences: ctx.profile?.exercisePreferences ?? [],
      physicalLimitations: ctx.profile?.physicalLimitations ?? 'None',
      recoveryPreferences: ctx.profile?.recoveryPreferences ?? 'Mobility',
    },
    currentRank: ctx.currentRank?.title ?? 'Initiate',
    starsInRank: ctx.progression?.currentStars ?? 0,
    recentSessions: ctx.recentSessions.map((s) => ({
      date: s.sessionDate,
      status: s.status,
      durationMinutes: s.durationMinutes,
      difficultyRating: s.difficultyRating,
      fatigueRating: s.fatigueRating,
      stoppedForSafety: s.stoppedForSafety,
      notes: s.feedbackNotes,
    })),
    recentRecoveryFeedback: ctx.recentRecovery.map((r) => ({
      date: r.feedbackDate,
      fatigue: r.fatigueLevel,
      soreness: r.sorenessLevel,
      sleep: r.sleepQuality,
      painOrIllnessFlag: r.painOrIllnessFlag,
      restRequested: r.restDayRequested,
    })),
    maxBossesAllowedToday: maxBosses,
    availableLibrarySample: libraryExercises.slice(0, 18),
  };

  const jsonSchema = {
    type: Type.OBJECT,
    properties: {
      focusSummary: { type: Type.STRING },
      aiReasoning: { type: Type.STRING },
      targetDurationMinutes: { type: Type.INTEGER },
      isRestDayRecommended: { type: Type.BOOLEAN },
      exercises: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            slotOrder: { type: Type.INTEGER },
            exerciseName: { type: Type.STRING },
            category: {
              type: Type.STRING,
              enum: ['MOBILITY', 'BALANCE', 'CARDIO', 'STRENGTH', 'CHALLENGING_VARIATION'],
            },
            instructions: { type: Type.STRING },
            setsRepsOrDuration: { type: Type.STRING },
            restGuidance: { type: Type.STRING },
          },
          required: [
            'slotOrder',
            'exerciseName',
            'category',
            'instructions',
            'setsRepsOrDuration',
            'restGuidance',
          ],
        },
      },
      bosses: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            objectives: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            completionCriteria: { type: Type.STRING },
            difficulty: {
              type: Type.STRING,
              enum: ['STANDARD', 'ADVANCED'],
            },
          },
          required: [
            'title',
            'description',
            'objectives',
            'completionCriteria',
            'difficulty',
          ],
        },
      },
    },
    required: [
      'focusSummary',
      'aiReasoning',
      'targetDurationMinutes',
      'isRestDayRecommended',
      'exercises',
      'bosses',
    ],
  };

  try {
    const userPrompt = `Generate a safe, personalised daily training plan JSON and up to ${maxBosses} complementary boss challenge(s) for ${planDate}. Respect all physical limitations, recovery flags, equipment, and available minutes. Return ONLY valid JSON matching the schema keys (focusSummary, aiReasoning, targetDurationMinutes, isRestDayRecommended, exercises, bosses). Context:\n${JSON.stringify(
      promptPayload
    )}`;

    const completion = await invokeConfiguredProvider({
      config,
      systemInstruction,
      userPrompt,
      jsonSchema,
    });

    const latencyMs = Date.now() - startMs;
    const cleanedJson = completion.text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleanedJson) as GeneratedDailyPlanPayload;

    await db.insert(aiUsageLogs).values({
      userId,
      configKey,
      endpoint: 'generate_daily_plan',
      provider: config.provider,
      model: completion.resolvedModel,
      coachMode: configKey,
      promptTokens: completion.promptTokens,
      responseTokens: completion.responseTokens,
      latencyMs,
      status: 'SUCCESS',
    });

    return { plan: parsed, usedFallback: false, configKey };
  } catch (err: any) {
    const latencyMs = Date.now() - startMs;
    await db.insert(aiUsageLogs).values({
      userId,
      configKey,
      endpoint: 'generate_daily_plan',
      provider: config.provider,
      model: config.model,
      coachMode: configKey,
      latencyMs,
      status: config.fallbackEnabled ? 'FALLBACK' : 'ERROR',
      errorMessage: err?.message ?? 'Unknown AI generation error',
    });

    if (!config.fallbackEnabled) {
      throw new Error(err?.message ?? 'AI plan generation failed.');
    }

    return {
      plan: null,
      usedFallback: true,
      configKey,
      error: err?.message ?? 'AI plan generation failed.',
    };
  }
}

export async function chatWithAiCoach(userId: number, userMessage: string) {
  const { configKey, config } = await resolveAiConfigForUser(userId);
  const ctx = await getPlayerContextForAi(userId);

  if (!config.isEnabled) {
    await db.insert(aiUsageLogs).values({
      userId,
      configKey,
      endpoint: 'coach_chat',
      provider: config.provider,
      model: config.model,
      coachMode: configKey,
      status: 'ERROR',
      errorMessage: `${configKey} AI configuration is disabled.`,
    });
    throw new Error(
      'Your assigned AI Coach configuration is currently offline. Please contact an administrator.'
    );
  }

  if (!checkRateLimit(userId, configKey, config.rateLimitPerMinute)) {
    throw new Error('Rate limit exceeded. Please wait a moment before sending another message.');
  }

  // Persist user message first
  await db.insert(aiCoachMessages).values({
    userId,
    role: 'user',
    content: userMessage,
    coachMode: configKey,
  });

  const historyRows = await db
    .select()
    .from(aiCoachMessages)
    .where(eq(aiCoachMessages.userId, userId))
    .orderBy(desc(aiCoachMessages.createdAt))
    .limit(12);

  const orderedHistory = [...historyRows].reverse();
  const startMs = Date.now();

  const systemInstruction = `${buildRoutedSystemInstruction(config.systemPrompt, configKey)}

REAL STORED PLAYER SNAPSHOT (Cite ONLY these true records, never fabricate history):
- Player: ${ctx.profile?.displayName ?? 'Vanguard'} | Tier: ${ctx.profile?.refinedTier ?? 'BEGINNER'}
- Rank: ${ctx.currentRank?.title ?? 'Initiate'} (${ctx.progression?.currentStars ?? 0}/5 stars, ${ctx.progression?.currentStarXp ?? 0}/${ctx.currentRank?.xpPerStar ?? 100} XP toward next star, ${ctx.progression?.lifetimeXp ?? 0} Lifetime XP)
- Accepted Sessions: ${ctx.progression?.acceptedSessionsCount ?? 0} | Qualifying Weeks: ${ctx.progression?.consistentWeeksCount ?? 0}
- Goals: ${(ctx.profile?.fitnessGoals ?? []).join(', ') || 'General fitness'}
- Equipment: ${(ctx.profile?.availableEquipment ?? []).join(', ') || 'Bodyweight'}
- Limitations: ${ctx.profile?.physicalLimitations ?? 'None'}
- Recent Sessions: ${JSON.stringify(
    ctx.recentSessions.slice(0, 5).map((s) => ({
      date: s.sessionDate,
      status: s.status,
      duration: s.durationMinutes,
      xp: s.totalXpEarned,
      difficulty: s.difficultyRating,
      fatigue: s.fatigueRating,
      stoppedForSafety: s.stoppedForSafety,
    }))
  )}
- Recent Recovery Check-ins: ${JSON.stringify(
    ctx.recentRecovery.slice(0, 3).map((r) => ({
      date: r.feedbackDate,
      fatigue: r.fatigueLevel,
      soreness: r.sorenessLevel,
      sleep: r.sleepQuality,
      painOrIllness: r.painOrIllnessFlag,
    }))
  )}`;

  try {
    const conversationPrompt = orderedHistory
      .map((m) => `${m.role === 'user' ? 'Player' : 'Coach'}: ${m.content}`)
      .join('\n\n');

    const completion = await invokeConfiguredProvider({
      config,
      systemInstruction,
      userPrompt: conversationPrompt,
    });

    const latencyMs = Date.now() - startMs;
    await db.insert(aiUsageLogs).values({
      userId,
      configKey,
      endpoint: 'coach_chat',
      provider: config.provider,
      model: completion.resolvedModel,
      coachMode: configKey,
      promptTokens: completion.promptTokens,
      responseTokens: completion.responseTokens,
      latencyMs,
      status: 'SUCCESS',
    });

    const [savedReply] = await db
      .insert(aiCoachMessages)
      .values({
        userId,
        role: 'assistant',
        content: completion.text,
        coachMode: configKey,
      })
      .returning();

    return {
      message: savedReply,
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startMs;
    await db.insert(aiUsageLogs).values({
      userId,
      configKey,
      endpoint: 'coach_chat',
      provider: config.provider,
      model: config.model,
      coachMode: configKey,
      latencyMs,
      status: 'ERROR',
      errorMessage: err?.message ?? 'AI coach error',
    });
    throw new Error(err?.message ?? 'Failed to reach AI Coach.');
  }
}

export function sanitizeAdminConfigForResponse(config: typeof aiProviderConfigs.$inferSelect) {
  return {
    configKey: config.configKey as AiConfigKey,
    provider: config.provider,
    baseUrl: config.baseUrl,
    hasSavedApiKey: Boolean(config.apiKeyEncrypted),
    apiKeyMask: config.apiKeyMask ?? null,
    useServerEnvKey: config.useServerEnvKey,
    serverEnvKeyConfigured: Boolean(getServerEnvGeminiKey()),
    model: config.model,
    outputFormat: config.outputFormat,
    systemPrompt: config.systemPrompt,
    temperature: config.temperature,
    maxTokens: config.maxTokens,
    rateLimitPerMinute: config.rateLimitPerMinute,
    fallbackEnabled: config.fallbackEnabled,
    isEnabled: config.isEnabled,
    lastTestedAt: config.lastTestedAt,
    lastTestStatus: config.lastTestStatus,
    lastTestMessage: config.lastTestMessage,
    updatedAt: config.updatedAt,
  };
}

export async function updateAiProviderConfig(
  configKey: AiConfigKey,
  adminUserId: number,
  body: Record<string, unknown>
) {
  const existing = await getOrSeedConfig(configKey);

  const allowedProviders = new Set(['google-genai', 'openai', 'anthropic', 'custom-openai']);
  const nextProvider =
    typeof body.provider === 'string' && allowedProviders.has(body.provider)
      ? body.provider
      : existing.provider;

  const nextBaseUrl =
    typeof body.baseUrl === 'string'
      ? nextProvider === 'custom-openai' && body.baseUrl.trim()
        ? validateSafeHttpsEndpoint(body.baseUrl)
        : body.baseUrl.trim()
      : existing.baseUrl;

  let apiKeyEncrypted = existing.apiKeyEncrypted;
  let apiKeyMask = existing.apiKeyMask;

  if (body.clearApiKey === true) {
    apiKeyEncrypted = null;
    apiKeyMask = null;
  } else if (typeof body.apiKey === 'string' && body.apiKey.trim().length > 0) {
    const raw = body.apiKey.trim();
    apiKeyEncrypted = encryptApiKey(raw);
    apiKeyMask = maskApiKey(raw);
  }

  const nextTemperature =
    body.temperature !== undefined && Number.isFinite(Number(body.temperature))
      ? Math.min(2, Math.max(0, Number(body.temperature)))
      : existing.temperature;

  const nextMaxTokens =
    body.maxTokens !== undefined && Number.isFinite(Number(body.maxTokens))
      ? Math.min(8192, Math.max(128, Math.round(Number(body.maxTokens))))
      : existing.maxTokens;

  const nextRateLimit =
    body.rateLimitPerMinute !== undefined && Number.isFinite(Number(body.rateLimitPerMinute))
      ? Math.min(120, Math.max(2, Math.round(Number(body.rateLimitPerMinute))))
      : existing.rateLimitPerMinute;

  const [updated] = await db
    .update(aiProviderConfigs)
    .set({
      provider: nextProvider,
      baseUrl: nextBaseUrl,
      apiKeyEncrypted,
      apiKeyMask,
      useServerEnvKey:
        typeof body.useServerEnvKey === 'boolean' ? body.useServerEnvKey : existing.useServerEnvKey,
      model:
        typeof body.model === 'string' && body.model.trim()
          ? body.model.trim()
          : existing.model,
      outputFormat:
        body.outputFormat === 'structured_text' || body.outputFormat === 'json_schema'
          ? body.outputFormat
          : existing.outputFormat,
      systemPrompt:
        typeof body.systemPrompt === 'string' ? body.systemPrompt : existing.systemPrompt,
      temperature: nextTemperature,
      maxTokens: nextMaxTokens,
      rateLimitPerMinute: nextRateLimit,
      fallbackEnabled:
        typeof body.fallbackEnabled === 'boolean' ? body.fallbackEnabled : existing.fallbackEnabled,
      isEnabled: typeof body.isEnabled === 'boolean' ? body.isEnabled : existing.isEnabled,
      updatedByUserId: adminUserId,
      updatedAt: new Date(),
    })
    .where(eq(aiProviderConfigs.configKey, configKey))
    .returning();

  return sanitizeAdminConfigForResponse(updated);
}

export async function testAiProviderConfig(configKey: AiConfigKey, adminUserId: number) {
  const config = await getOrSeedConfig(configKey);
  const startMs = Date.now();

  try {
    const completion = await invokeConfiguredProvider({
      config,
      systemInstruction: buildRoutedSystemInstruction(config.systemPrompt, configKey),
      userPrompt:
        'Connection verification check: reply with one brief sentence confirming readiness.',
    });

    const latencyMs = Date.now() - startMs;
    const message = `Verified (${latencyMs}ms · ${completion.resolvedModel})`;

    await db.insert(aiUsageLogs).values({
      userId: adminUserId,
      configKey,
      endpoint: 'connection_test',
      provider: config.provider,
      model: completion.resolvedModel,
      coachMode: configKey,
      promptTokens: completion.promptTokens,
      responseTokens: completion.responseTokens,
      latencyMs,
      status: 'SUCCESS',
      isTest: true,
    });

    const [updated] = await db
      .update(aiProviderConfigs)
      .set({
        lastTestedAt: new Date(),
        lastTestStatus: 'OK',
        lastTestMessage: message,
      })
      .where(eq(aiProviderConfigs.configKey, configKey))
      .returning();

    return {
      ok: true,
      latencyMs,
      message,
      preview: completion.text.slice(0, 160),
      config: sanitizeAdminConfigForResponse(updated),
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startMs;
    const errMsg = err?.message || 'Connection test failed.';

    await db.insert(aiUsageLogs).values({
      userId: adminUserId,
      configKey,
      endpoint: 'connection_test',
      provider: config.provider,
      model: config.model,
      coachMode: configKey,
      latencyMs,
      status: 'ERROR',
      isTest: true,
      errorMessage: errMsg,
    });

    const [updated] = await db
      .update(aiProviderConfigs)
      .set({
        lastTestedAt: new Date(),
        lastTestStatus: 'ERROR',
        lastTestMessage: errMsg.slice(0, 240),
      })
      .where(eq(aiProviderConfigs.configKey, configKey))
      .returning();

    return {
      ok: false,
      latencyMs,
      message: errMsg,
      config: sanitizeAdminConfigForResponse(updated),
    };
  }
}

async function getStatsAndLogsForConfig(configKey: AiConfigKey) {
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const logs = await db
    .select()
    .from(aiUsageLogs)
    .where(eq(aiUsageLogs.configKey, configKey))
    .orderBy(desc(aiUsageLogs.createdAt))
    .limit(25);

  const recent24h = await db
    .select()
    .from(aiUsageLogs)
    .where(and(eq(aiUsageLogs.configKey, configKey), gte(aiUsageLogs.createdAt, since24h)));

  const calls24h = recent24h.length;
  const errors24h = recent24h.filter((l) => l.status === 'ERROR').length;
  const fallbacks24h = recent24h.filter((l) => l.status === 'FALLBACK').length;
  const tokens24h = recent24h.reduce(
    (sum, l) => sum + (l.promptTokens ?? 0) + (l.responseTokens ?? 0),
    0
  );

  return {
    stats: {
      calls24h,
      errors24h,
      fallbacks24h,
      tokens24h,
    },
    logs,
  };
}

export async function getAiMonitoringData() {
  const [standardConfig, recklessConfig, standardMetrics, recklessMetrics] = await Promise.all([
    getOrSeedConfig('STANDARD'),
    getOrSeedConfig('RECKLESS'),
    getStatsAndLogsForConfig('STANDARD'),
    getStatsAndLogsForConfig('RECKLESS'),
  ]);

  return {
    standard: {
      config: sanitizeAdminConfigForResponse(standardConfig),
      ...standardMetrics,
    },
    reckless: {
      config: sanitizeAdminConfigForResponse(recklessConfig),
      ...recklessMetrics,
    },
  };
}
