import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { DecodedIdToken } from 'firebase-admin/auth';
import { db } from '../../db/index.ts';
import {
  profiles,
  rankProgression,
  userEntitlements,
  userPreferences,
  users,
} from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { ensureDatabaseSeeded } from '../seed.ts';

// SHA-256 hex digest for configured private pilot special access code (fallback when env var is not set)
const PILOT_SPECIAL_CODE_SHA256 =
  '523a6a369db7d2825f0571124f1b934ce3a05fe6ab862c33e76a1c46909171c5';

const ADMIN_EMAILS = new Set(['sand.phatak2@gmail.com']);

export interface AppUserRecord {
  id: number;
  uid: string;
  email: string;
  role: string;
  isAllowed: boolean;
  activatedAt: Date;
  createdAt: Date;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  appUser?: AppUserRecord;
}

export function verifySpecialAccessCode(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;

  const envSecret = process.env.SPECIAL_PILOT_ACCESS_CODE?.trim();
  const expectedHash = envSecret
    ? crypto.createHash('sha256').update(envSecret).digest('hex')
    : PILOT_SPECIAL_CODE_SHA256;

  const candidateHash = crypto.createHash('sha256').update(trimmed).digest('hex');

  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function getOrCreateAppUser(
  uid: string,
  email: string,
  displayNameHint?: string
): Promise<AppUserRecord> {
  await ensureDatabaseSeeded();

  const normalizedEmail = email.toLowerCase().trim();
  const isOwnerAdmin = ADMIN_EMAILS.has(normalizedEmail);

  const inserted = await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      role: isOwnerAdmin ? 'admin' : 'player',
      isAllowed: isOwnerAdmin,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: normalizedEmail,
        ...(isOwnerAdmin ? { role: 'admin', isAllowed: true } : {}),
      },
    })
    .returning();

  const appUser = inserted[0];

  // Ensure companion 1:1 records exist idempotently
  await db
    .insert(rankProgression)
    .values({ userId: appUser.id })
    .onConflictDoNothing();

  await db
    .insert(userEntitlements)
    .values({ userId: appUser.id })
    .onConflictDoNothing();

  await db
    .insert(userPreferences)
    .values({ userId: appUser.id })
    .onConflictDoNothing();

  const existingProfile = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.userId, appUser.id));

  if (existingProfile.length === 0) {
    await db
      .insert(profiles)
      .values({
        userId: appUser.id,
        displayName: displayNameHint?.trim() || normalizedEmail.split('@')[0] || 'Vanguard',
      })
      .onConflictDoNothing();
  }

  return appUser;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    const email = decoded.email || `${decoded.uid}@pilot.local`;
    const appUser = await getOrCreateAppUser(decoded.uid, email, decoded.name);
    req.appUser = appUser;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

export function requirePilotAccess(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.appUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!req.appUser.isAllowed && req.appUser.role !== 'admin') {
    res.status(403).json({
      error: 'Private pilot invitation required.',
      code: 'PILOT_INVITE_REQUIRED',
    });
    return;
  }
  next();
}

export function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.appUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.appUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}
