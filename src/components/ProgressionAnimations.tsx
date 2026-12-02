import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FastForward, Sparkles } from 'lucide-react';
import { playRankPromotionFanfare, playStarUnlockSound, playXpChime } from '../lib/sound';
import { ProgressionAwardEvent, UserPreferences } from '../types/game';
import { RANK_ACCENTS, RankEmblem, StarTrack } from './RankEmblem';

export const AnimatedXpCounter: React.FC<{
  value: number;
  reducedMotion?: boolean;
  className?: string;
}> = ({ value, reducedMotion = false, className = '' }) => {
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    if (reducedMotion || displayValue === value) {
      setDisplayValue(value);
      return;
    }

    const start = displayValue;
    const diff = value - start;
    const duration = 520;
    const startTime = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayValue(Math.round(start + diff * eased));
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reducedMotion]);

  return <span className={`font-mono tabular-nums ${className}`}>{displayValue.toLocaleString()}</span>;
};

export const ProgressionCelebrationLayer: React.FC<{
  event: ProgressionAwardEvent | null;
  preferences?: UserPreferences;
  onAcknowledge: (txUuids: string[]) => void;
}> = ({ event, preferences, onAcknowledge }) => {
  const [phase, setPhase] = useState<'idle' | 'xp' | 'star' | 'promotion'>('idle');
  const [activeStarIdx, setActiveStarIdx] = useState(0);
  const [targetPos, setTargetPos] = useState<{ x: number; y: number }>({ x: 300, y: 140 });

  const reduced = Boolean(preferences?.reducedMotion);
  const skip = Boolean(preferences?.skipAnimations);
  const soundOn = preferences?.soundEnabled ?? true;

  const finishAndAck = () => {
    setPhase('idle');
    if (event?.transaction?.txUuid) {
      onAcknowledge([event.transaction.txUuid]);
    } else {
      onAcknowledge([]);
    }
  };

  useEffect(() => {
    if (!event || event.awardedXp <= 0) {
      setPhase('idle');
      return;
    }

    const meterEl = document.querySelector('[data-xp-meter-target="true"]');
    if (meterEl) {
      const rect = meterEl.getBoundingClientRect();
      setTargetPos({
        x: rect.left + rect.width * 0.65,
        y: rect.top + rect.height * 0.5,
      });
    } else {
      setTargetPos({ x: window.innerWidth * 0.5, y: 96 });
    }

    if (skip) {
      if (event.rankPromotion) playRankPromotionFanfare(soundOn);
      else if (event.starsUnlocked.length > 0) playStarUnlockSound(soundOn);
      else playXpChime(soundOn);
      finishAndAck();
      return;
    }

    setPhase('xp');
    playXpChime(soundOn);

    const timers: number[] = [];

    if (event.starsUnlocked.length > 0) {
      timers.push(
        window.setTimeout(() => {
          setPhase('star');
          setActiveStarIdx(0);
          playStarUnlockSound(soundOn);
        }, reduced ? 400 : 950)
      );
    }

    if (event.rankPromotion) {
      const promoDelay = event.starsUnlocked.length > 0 ? (reduced ? 1000 : 2500) : 950;
      timers.push(
        window.setTimeout(() => {
          setPhase('promotion');
          playRankPromotionFanfare(soundOn);
        }, promoDelay)
      );
    } else {
      const doneDelay = event.starsUnlocked.length > 0 ? (reduced ? 1400 : 2800) : reduced ? 700 : 1450;
      timers.push(
        window.setTimeout(() => {
          finishAndAck();
        }, doneDelay)
      );
    }

    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [event?.transaction?.txUuid]);

  if (!event || phase === 'idle') return null;

  const originX = event.sourceRect?.x ?? window.innerWidth * 0.5;
  const originY = event.sourceRect?.y ?? window.innerHeight * 0.55;
  const unlockedStar = event.starsUnlocked[activeStarIdx];
  const promo = event.rankPromotion;

  return (
    <AnimatePresence>
      {/* Phase 1: XP Particle Trail & Floating Award */}
      {phase === 'xp' && (
        <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.92 }}
            animate={{ opacity: [0, 1, 1, 0], y: -44, scale: 1 }}
            transition={{ duration: reduced ? 0.5 : 1.15 }}
            style={{ left: originX - 48, top: originY - 28 }}
            className="fixed rounded-lg border border-[var(--accent-primary)]/60 bg-[var(--bg-surface)]/95 px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)] shadow-lg"
          >
            <span className="font-mono text-[var(--accent-primary)]">+{event.awardedXp} XP</span>
          </motion.div>

          {!reduced &&
            Array.from({ length: 6 }).map((_, idx) => (
              <motion.div
                key={idx}
                initial={{
                  x: originX + (idx - 2.5) * 10,
                  y: originY + (idx % 2 === 0 ? -6 : 8),
                  scale: 0.6,
                  opacity: 0.95,
                }}
                animate={{
                  x: targetPos.x,
                  y: targetPos.y,
                  scale: [0.9, 1.25, 0.4],
                  opacity: [0.95, 1, 0],
                }}
                transition={{
                  duration: 0.72 + idx * 0.06,
                  delay: idx * 0.04,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="fixed h-2.5 w-2.5 rounded-full bg-[var(--accent-primary)] shadow-[0_0_10px_var(--accent-primary)]"
              />
            ))}
        </div>
      )}

      {/* Phase 2: Prestige Gold Star Illumination Ceremony */}
      {phase === 'star' && unlockedStar && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="obsidian-panel relative w-full max-w-sm rounded-xl p-6 text-center"
          >
            <div className="mx-auto flex justify-center">
              <RankEmblem rankOrder={unlockedStar.rankOrder} size={88} centerpiece />
            </div>
            <p className="mt-4 text-xs font-medium tracking-[0.14em] text-[var(--accent-prestige)] uppercase">
              Star Illuminated
            </p>
            <h3 className="mt-1 font-display text-2xl font-semibold text-[var(--text-primary)]">
              {unlockedStar.rankTitle} · Star {unlockedStar.starNumber}
            </h3>
            <div className="mt-4 flex justify-center">
              <StarTrack
                earnedStars={unlockedStar.starNumber}
                rankOrder={unlockedStar.rankOrder}
                newlyUnlockedStar={unlockedStar.starNumber}
                size="lg"
              />
            </div>
            <p className="mt-4 text-xs text-[var(--text-secondary)]">
              Confirmed progression stored permanently in your record.
            </p>
            <button
              type="button"
              onClick={finishAndAck}
              className="btn-secondary mt-5 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium min-h-[40px]"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>Continue</span>
            </button>
          </motion.div>
        </motion.div>
      )}

      {/* Phase 3: Full-Screen Rank Ascension Ceremony */}
      {phase === 'promotion' && promo && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={reduced ? { opacity: 1 } : { scale: 0.84, opacity: 0, y: 18 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="obsidian-panel relative w-full max-w-md rounded-xl border-[var(--accent-prestige)]/50 p-8 text-center"
            style={{
              boxShadow: `0 0 80px ${RANK_ACCENTS[promo.toRankOrder]?.glow ?? 'rgba(198,161,91,0.32)'}`,
            }}
          >
            <motion.div
              initial={reduced ? {} : { scale: 0.65, rotate: -10 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto flex justify-center"
            >
              <RankEmblem rankOrder={promo.toRankOrder} size={132} centerpiece />
            </motion.div>

            <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.12em] uppercase text-[var(--accent-prestige)]">
              <Sparkles className="w-4 h-4" />
              <span>Rank Ascension Confirmed</span>
            </div>

            <h2 className="mt-2 font-display text-3xl font-bold tracking-wide text-[var(--text-primary)]">
              {promo.toRankTitle}
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Five stars of {promo.fromRankTitle} completed. Your lifetime XP remains permanent as
              a new threshold begins.
            </p>

            <div className="void-inset mt-5 flex flex-col items-center gap-2 rounded-lg py-3.5 px-4">
              <span className="text-xs text-[var(--text-secondary)]">Previous Rank Mastery</span>
              <StarTrack earnedStars={5} rankOrder={promo.fromRankOrder} size="md" />
            </div>

            <button
              type="button"
              onClick={finishAndAck}
              className="btn-prestige mt-6 w-full rounded-lg px-5 py-3 text-sm font-semibold min-h-[44px]"
            >
              Enter {promo.toRankTitle} Rank
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
