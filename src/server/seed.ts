import { count, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  aiProviderConfigs,
  aiProviderSettings,
  exerciseLibrary,
  invitations,
  rankDefinitions,
} from '../db/schema.ts';
import {
  DEFAULT_RECKLESS_SYSTEM_PROMPT,
  DEFAULT_STANDARD_SYSTEM_PROMPT,
} from './prompts/masterAiPrompt.ts';

const RANK_SEED_DATA = [
  {
    rankOrder: 1,
    code: 'INITIATE',
    title: 'Initiate',
    subtitle: 'Iron Threshold · Foundation of Discipline',
    xpPerStar: 100,
    starCount: 5,
    totalRankXp: 500,
    requiresMilestones: false,
    minAccountDays: 0,
    minSessions: 0,
    minConsistentWeeks: 0,
    minDevelopmentMilestones: 0,
  },
  {
    rankOrder: 2,
    code: 'DISCIPLE',
    title: 'Disciple',
    subtitle: 'Tempered Steel · Deliberate Rhythm',
    xpPerStar: 140,
    starCount: 5,
    totalRankXp: 700,
    requiresMilestones: false,
    minAccountDays: 0,
    minSessions: 0,
    minConsistentWeeks: 0,
    minDevelopmentMilestones: 0,
  },
  {
    rankOrder: 3,
    code: 'WARRIOR',
    title: 'Warrior',
    subtitle: 'Vanguard Crest · Proven Resilience',
    xpPerStar: 180,
    starCount: 5,
    totalRankXp: 900,
    requiresMilestones: false,
    minAccountDays: 0,
    minSessions: 0,
    minConsistentWeeks: 0,
    minDevelopmentMilestones: 0,
  },
  {
    rankOrder: 4,
    code: 'ELITE',
    title: 'Elite',
    subtitle: 'Astral Ward · Precision Mastery',
    xpPerStar: 230,
    starCount: 5,
    totalRankXp: 1150,
    requiresMilestones: false,
    minAccountDays: 0,
    minSessions: 0,
    minConsistentWeeks: 0,
    minDevelopmentMilestones: 0,
  },
  {
    rankOrder: 5,
    code: 'MASTER',
    title: 'Master',
    subtitle: 'Arcane Seal · Unbroken Cadence',
    xpPerStar: 300,
    starCount: 5,
    totalRankXp: 1500,
    requiresMilestones: false,
    minAccountDays: 0,
    minSessions: 0,
    minConsistentWeeks: 0,
    minDevelopmentMilestones: 0,
  },
  {
    rankOrder: 6,
    code: 'GRAND_ELITE',
    title: 'Grand Elite',
    subtitle: 'Celestial Astrolabe · Sovereign Command',
    xpPerStar: 380,
    starCount: 5,
    totalRankXp: 1900,
    requiresMilestones: false,
    minAccountDays: 0,
    minSessions: 0,
    minConsistentWeeks: 0,
    minDevelopmentMilestones: 0,
  },
  {
    rankOrder: 7,
    code: 'THE_GRANDMASTER',
    title: 'The Grandmaster',
    subtitle: 'Divine Crucible · 180-Day Ascendant Mastery',
    xpPerStar: 480,
    starCount: 5,
    totalRankXp: 2400,
    requiresMilestones: true,
    minAccountDays: 180,
    minSessions: 50,
    minConsistentWeeks: 18,
    minDevelopmentMilestones: 3,
  },
];

const EXERCISE_SEED_DATA = [
  // MOBILITY (6 XP)
  {
    slug: 'thoracic-world-greatest-stretch',
    name: 'World’s Greatest Thoracic Flow',
    category: 'MOBILITY',
    baseXp: 6,
    muscleGroups: ['hips', 'thoracic_spine', 'hamstrings'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'BEGINNER',
    instructions:
      'Step into a long lunge, plant the opposite hand, and rotate your torso toward the front knee with a slow exhale. Alternate sides with controlled breathing.',
    safetyNotes: 'Move strictly within pain-free range; lower the back knee if hip flexors feel tight.',
  },
  {
    slug: 'cat-cow-scapular-glide',
    name: 'Spinal Wave & Scapular Glide',
    category: 'MOBILITY',
    baseXp: 6,
    muscleGroups: ['spine', 'shoulders'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'BEGINNER',
    instructions:
      'On hands and knees, articulate through spinal flexion and extension while keeping elbows softly unlocked and shoulders drawing away from ears.',
    safetyNotes: 'Keep neck neutral and avoid forcing end-range lumbar compression.',
  },
  {
    slug: '90-90-hip-switches',
    name: '90/90 Controlled Hip Switches',
    category: 'MOBILITY',
    baseXp: 6,
    muscleGroups: ['hips', 'glutes'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'INTERMEDIATE',
    instructions:
      'Sit tall with knees bent at 90 degrees. Smoothly rotate both knees across to the opposite side without leaning heavily onto your hands.',
    safetyNotes: 'Use hands behind you for support if hips feel restricted or knees feel torque.',
  },
  {
    slug: 'ankle-dorsiflexion-rock',
    name: 'Loaded Ankle & Calf Mobility Rock',
    category: 'MOBILITY',
    baseXp: 6,
    muscleGroups: ['ankles', 'calves'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'BEGINNER',
    instructions:
      'From a half-kneeling stance, glide the front knee forward over the middle toes while keeping the entire heel flat on the floor. Hold 2 seconds per rep.',
    safetyNotes: 'Stop before the heel lifts or sharp pinching appears at the front of the ankle.',
  },
  // BALANCE (6 XP)
  {
    slug: 'single-leg-clock-reach',
    name: 'Single-Leg Compass Reach',
    category: 'BALANCE',
    baseXp: 6,
    muscleGroups: ['ankles', 'glutes', 'core'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'BEGINNER',
    instructions:
      'Balance on one foot with a soft knee. Lightly tap the free toes forward, diagonally, and backward while keeping your pelvis level.',
    safetyNotes: 'Stand near a wall or chair for fingertip support if balance feels unsteady.',
  },
  {
    slug: 'dead-bug-cross-control',
    name: 'Contralateral Dead Bug Control',
    category: 'BALANCE',
    baseXp: 6,
    muscleGroups: ['core', 'coordination'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'BEGINNER',
    instructions:
      'Lie supine with knees stacked over hips. Slowly extend opposite arm and leg while pressing the lower back gently into the floor.',
    safetyNotes: 'Shorten the leg extension angle if your lower back begins to arch off the mat.',
  },
  {
    slug: 'bird-dog-tempo-hold',
    name: 'Quadruped Bird-Dog Pause',
    category: 'BALANCE',
    baseXp: 6,
    muscleGroups: ['core', 'posterior_chain', 'shoulders'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'INTERMEDIATE',
    instructions:
      'Extend opposite arm and leg smoothly until parallel to the floor, pause for 3 full seconds without torso shift, and return with control.',
    safetyNotes: 'Avoid kicking the heel high above hip height.',
  },
  {
    slug: 'single-leg-eyes-horizon-hold',
    name: 'Single-Leg Stance & Head-Turn Drill',
    category: 'BALANCE',
    baseXp: 6,
    muscleGroups: ['ankles', 'vestibular', 'core'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'INTERMEDIATE',
    instructions:
      'Hold a clean single-leg balance for 30 seconds while slowly turning your gaze left and right to challenge proprioceptive stability.',
    safetyNotes: 'Keep a sturdy surface within arm’s reach.',
  },
  // CARDIO (8 XP)
  {
    slug: 'tempo-shadow-march-step',
    name: 'Brisk Cadence Step & Arm Drive',
    category: 'CARDIO',
    baseXp: 8,
    muscleGroups: ['cardiorespiratory', 'legs'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'BEGINNER',
    instructions:
      'Maintain a steady, rhythmic high-knee march or step-jack sequence at a conversational yet purposeful pace for the prescribed intervals.',
    safetyNotes: 'Keep landings soft and quiet; reduce knee height if hip flexors fatigue.',
  },
  {
    slug: 'mountain-climber-steady-tempo',
    name: 'Controlled Mountain Climber Intervals',
    category: 'CARDIO',
    baseXp: 8,
    muscleGroups: ['cardiorespiratory', 'core', 'shoulders'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'INTERMEDIATE',
    instructions:
      'From a strong plank (or elevated hands on bench), drive knees alternately toward chest at a steady, sustainable cadence.',
    safetyNotes: 'Elevate hands on a sturdy bench or wall if wrists or lower back feel strained.',
  },
  {
    slug: 'low-impact-skater-stride',
    name: 'Lateral Skater Bound & Stick',
    category: 'CARDIO',
    baseXp: 8,
    muscleGroups: ['glutes', 'legs', 'cardiorespiratory'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'INTERMEDIATE',
    instructions:
      'Step or lightly bound laterally from foot to foot, absorbing each landing softly with bent knees and chest proud.',
    safetyNotes: 'Use a smooth step-and-reach instead of jumping for joint-friendly conditioning.',
  },
  {
    slug: 'kettlebell-or-backpack-march-circuit',
    name: 'Zone-2 Tempo Shuttle / Step Circuit',
    category: 'CARDIO',
    baseXp: 8,
    muscleGroups: ['cardiorespiratory', 'full_body'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'ADVANCED',
    instructions:
      'Alternate 40 seconds of brisk shadow-pace step-ins or burpee step-backs with 20 seconds of nasal-recovery pacing.',
    safetyNotes: 'Stay below breathlessness where form degrades; focus on rhythmic breathing.',
  },
  {
    slug: 'jump-rope-or-phantom-skip',
    name: 'Rhythmic Jump Rope / Phantom Skip',
    category: 'CARDIO',
    baseXp: 8,
    muscleGroups: ['calves', 'cardiorespiratory'],
    equipmentRequired: ['jump_rope', 'bodyweight'],
    difficultyTier: 'INTERMEDIATE',
    instructions:
      'Bounce lightly on the balls of your feet with relaxed shoulders and compact wrist turns. Use phantom rope motion if training indoors without a rope.',
    safetyNotes: 'Switch to alternating step-taps if calves or shins feel tight.',
  },
  // STRENGTH (10 XP)
  {
    slug: 'goblet-or-bodyweight-tempo-squat',
    name: '3-Second Tempo Squat',
    category: 'STRENGTH',
    baseXp: 10,
    muscleGroups: ['quads', 'glutes', 'core'],
    equipmentRequired: ['bodyweight', 'dumbbells', 'kettlebell'],
    difficultyTier: 'BEGINNER',
    instructions:
      'Lower for a full 3-second count keeping knees tracking over toes and heels planted, pause 1 second at comfortable depth, and drive up cleanly.',
    safetyNotes: 'Use a chair behind you as a depth target if needed.',
  },
  {
    slug: 'incline-or-floor-pushup',
    name: 'Controlled Press / Push-Up',
    category: 'STRENGTH',
    baseXp: 10,
    muscleGroups: ['chest', 'triceps', 'shoulders', 'core'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'BEGINNER',
    instructions:
      'Keep elbows angled ~45 degrees from your ribs and body in one straight line from head to heels. Elevate hands on a stable counter or bench to scale cleanly.',
    safetyNotes: 'Never sag through the lower back; elevate hands higher whenever form bends.',
  },
  {
    slug: 'glute-bridge-march',
    name: 'Glute Bridge with Controlled Hold',
    category: 'STRENGTH',
    baseXp: 10,
    muscleGroups: ['glutes', 'hamstrings', 'core'],
    equipmentRequired: ['bodyweight', 'resistance_bands'],
    difficultyTier: 'BEGINNER',
    instructions:
      'Drive through heels to lift hips until shoulders, hips, and knees align without hyperextending the lower back. Pause 2 seconds at the top.',
    safetyNotes: 'Keep ribs softly tucked so glutes—not lower back—perform the lift.',
  },
  {
    slug: 'dumbbell-or-band-bent-row',
    name: 'Scapular Bent-Over Row',
    category: 'STRENGTH',
    baseXp: 10,
    muscleGroups: ['upper_back', 'lats', 'biceps'],
    equipmentRequired: ['dumbbells', 'resistance_bands', 'kettlebell'],
    difficultyTier: 'INTERMEDIATE',
    instructions:
      'Hinge cleanly at the hips with a flat back. Pull elbows back toward your pockets, squeeze shoulder blades for 1 second, and lower smoothly.',
    safetyNotes: 'Keep neck neutral and avoid rounding the lower spine.',
  },
  {
    slug: 'prone-ytw-back-anchor',
    name: 'Prone Y-T-W Upper Back Anchor',
    category: 'STRENGTH',
    baseXp: 10,
    muscleGroups: ['upper_back', 'rear_delts', 'posture'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'BEGINNER',
    instructions:
      'Lie face down or hinge at 45 degrees. Slowly raise arms into Y, T, and W positions with thumbs pointing up, squeezing mid-back muscles.',
    safetyNotes: 'Move slowly without shrugging shoulders toward ears.',
  },
  {
    slug: 'split-squat-isometric-drive',
    name: 'Split Squat Anchor',
    category: 'STRENGTH',
    baseXp: 10,
    muscleGroups: ['quads', 'glutes', 'hips'],
    equipmentRequired: ['bodyweight', 'dumbbells'],
    difficultyTier: 'INTERMEDIATE',
    instructions:
      'Take a staggered stance, lower the back knee straight toward the floor under control, and press strongly through the front midfoot.',
    safetyNotes: 'Hold a doorway or chair lightly for balance if needed.',
  },
  {
    slug: 'forearm-plank-brace',
    name: 'Hollow / Forearm Brace Plank',
    category: 'STRENGTH',
    baseXp: 10,
    muscleGroups: ['core', 'shoulders'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'BEGINNER',
    instructions:
      'Press forearms firmly into the floor, lightly tuck tailbone, and breathe steadily while holding total-body tension.',
    safetyNotes: 'Drop to knees whenever hips dip or lower back feels strained.',
  },
  // CHALLENGING VARIATION (12 XP)
  {
    slug: 'bulgarian-split-squat-tempo',
    name: 'Rear-Foot-Elevated Split Squat',
    category: 'CHALLENGING_VARIATION',
    baseXp: 12,
    muscleGroups: ['quads', 'glutes', 'balance'],
    equipmentRequired: ['bodyweight', 'dumbbells'],
    difficultyTier: 'ADVANCED',
    instructions:
      'Rest your rear laces on a low bench or step. Lower with a 3-second tempo and drive powerfully through the front heel.',
    safetyNotes: 'Keep elevation low (6-12 inches) to protect the lower back and front knee.',
  },
  {
    slug: 'pike-pushup-scapular-press',
    name: 'Elevated Pike Shoulder Press',
    category: 'CHALLENGING_VARIATION',
    baseXp: 12,
    muscleGroups: ['shoulders', 'triceps', 'core'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'ADVANCED',
    instructions:
      'Form an inverted-V hinge, lower the crown of the head slightly forward of the hands with elbows tucked, and press cleanly back through the shoulders.',
    safetyNotes: 'Stop well before neck compression or shoulder impingement; bend knees to reduce load.',
  },
  {
    slug: 'single-leg-rdl-reach',
    name: 'Single-Leg Hinge & Lockout',
    category: 'CHALLENGING_VARIATION',
    baseXp: 12,
    muscleGroups: ['hamstrings', 'glutes', 'balance', 'core'],
    equipmentRequired: ['bodyweight', 'dumbbells', 'kettlebell'],
    difficultyTier: 'INTERMEDIATE',
    instructions:
      'Hinge from the standing hip as the back leg extends straight behind you, keeping hips square to the ground. Drive back upright via the glute.',
    safetyNotes: 'Tap the rear toe down lightly between reps if balance falters.',
  },
  {
    slug: 'side-plank-star-abduction',
    name: 'Side Plank with Top-Leg Lift',
    category: 'CHALLENGING_VARIATION',
    baseXp: 12,
    muscleGroups: ['obliques', 'glute_medius', 'shoulders'],
    equipmentRequired: ['bodyweight'],
    difficultyTier: 'INTERMEDIATE',
    instructions:
      'Stack shoulders and hips in a crisp side plank (knee or full foot), then lift the top leg slowly for 2 seconds without letting hips drop.',
    safetyNotes: 'Keep bottom knee bent on the floor for a joint-friendly variation.',
  },
  {
    slug: 'pullup-or-inverted-row-eccentric',
    name: 'Slow-Lowering Pull-Up / Inverted Row',
    category: 'CHALLENGING_VARIATION',
    baseXp: 12,
    muscleGroups: ['lats', 'upper_back', 'biceps', 'core'],
    equipmentRequired: ['pullup_bar', 'gym_access'],
    difficultyTier: 'ADVANCED',
    instructions:
      'Pull chest smoothly toward the bar (or step up to top position) and lower for a controlled 4-second descent without dropping into the shoulders.',
    safetyNotes: 'Avoid kipping or snapping elbows at the bottom.',
  },
];

const PILOT_INVITE_CODES = [
  { inviteCode: 'SRJ-PILOT-01', label: 'Pilot Vanguard Slot 1' },
  { inviteCode: 'SRJ-PILOT-02', label: 'Pilot Vanguard Slot 2' },
  { inviteCode: 'SRJ-PILOT-03', label: 'Pilot Vanguard Slot 3' },
  { inviteCode: 'SRJ-PILOT-04', label: 'Pilot Vanguard Slot 4' },
];

let seeded = false;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seeded) return;

  try {
    const [{ value: rankCount }] = await db.select({ value: count() }).from(rankDefinitions);
    if (rankCount === 0) {
      await db.insert(rankDefinitions).values(RANK_SEED_DATA).onConflictDoNothing();
    }

    const [{ value: exCount }] = await db.select({ value: count() }).from(exerciseLibrary);
    if (exCount === 0) {
      await db.insert(exerciseLibrary).values(EXERCISE_SEED_DATA).onConflictDoNothing();
    }

    const [{ value: aiCount }] = await db.select({ value: count() }).from(aiProviderSettings);
    if (aiCount === 0) {
      await db.insert(aiProviderSettings).values({
        provider: 'google-genai',
        model: 'gemini-4-hydrogen',
        outputFormat: 'json_schema',
        rateLimitPerMinute: 20,
        fallbackEnabled: true,
        customSystemPromptAddendum: '',
      });
    }

    const legacyRows = await db.select().from(aiProviderSettings).limit(1);
    const legacy = legacyRows[0];

    const existingStandard = await db
      .select({ id: aiProviderConfigs.id })
      .from(aiProviderConfigs)
      .where(eq(aiProviderConfigs.configKey, 'STANDARD'));

    if (existingStandard.length === 0) {
      await db
        .insert(aiProviderConfigs)
        .values({
          configKey: 'STANDARD',
          provider: legacy?.provider ?? 'google-genai',
          baseUrl: '',
          useServerEnvKey: true,
          model: legacy?.model ?? 'gemini-4-hydrogen',
          outputFormat: legacy?.outputFormat ?? 'json_schema',
          systemPrompt: legacy?.customSystemPromptAddendum?.trim()
            ? `${DEFAULT_STANDARD_SYSTEM_PROMPT}\n\nADMIN GUIDANCE:\n${legacy.customSystemPromptAddendum.trim()}`
            : DEFAULT_STANDARD_SYSTEM_PROMPT,
          temperature: 0.65,
          maxTokens: 1200,
          rateLimitPerMinute: legacy?.rateLimitPerMinute ?? 20,
          fallbackEnabled: legacy?.fallbackEnabled ?? true,
          isEnabled: true,
        })
        .onConflictDoNothing();
    }

    const existingReckless = await db
      .select({ id: aiProviderConfigs.id })
      .from(aiProviderConfigs)
      .where(eq(aiProviderConfigs.configKey, 'RECKLESS'));

    if (existingReckless.length === 0) {
      await db
        .insert(aiProviderConfigs)
        .values({
          configKey: 'RECKLESS',
          provider: 'google-genai',
          baseUrl: '',
          useServerEnvKey: true,
          model: 'gemini-4-hydrogen',
          outputFormat: 'json_schema',
          systemPrompt: DEFAULT_RECKLESS_SYSTEM_PROMPT,
          temperature: 0.8,
          maxTokens: 1600,
          rateLimitPerMinute: 25,
          fallbackEnabled: true,
          isEnabled: true,
        })
        .onConflictDoNothing();
    }

    const [{ value: inviteCount }] = await db.select({ value: count() }).from(invitations);
    if (inviteCount === 0) {
      await db.insert(invitations).values(PILOT_INVITE_CODES).onConflictDoNothing();
    }

    seeded = true;
  } catch (err) {
    console.error('Database seed check failed:', err);
    throw err;
  }
}
