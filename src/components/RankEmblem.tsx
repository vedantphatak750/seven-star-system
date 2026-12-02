import React from 'react';
import { motion } from 'motion/react';

export const RANK_ACCENTS: Record<
  number,
  {
    primary: string;
    secondary: string;
    glow: string;
    textClass: string;
    borderClass: string;
  }
> = {
  1: {
    primary: '#B8AE9E',
    secondary: '#6B6054',
    glow: 'rgba(184, 174, 158, 0.22)',
    textClass: 'text-[var(--text-primary)]',
    borderClass: 'border-[var(--border-default)]',
  },
  2: {
    primary: '#A88EE0',
    secondary: '#8A7663',
    glow: 'rgba(168, 142, 224, 0.24)',
    textClass: 'text-[var(--accent-primary)]',
    borderClass: 'border-[var(--accent-primary)]/45',
  },
  3: {
    primary: '#B69AE8',
    secondary: '#C6A15B',
    glow: 'rgba(182, 154, 232, 0.28)',
    textClass: 'text-[var(--accent-primary)]',
    borderClass: 'border-[var(--accent-primary)]/55',
  },
  4: {
    primary: '#9C7FE0',
    secondary: '#C6A15B',
    glow: 'rgba(156, 127, 224, 0.30)',
    textClass: 'text-[var(--accent-primary)]',
    borderClass: 'border-[var(--accent-primary)]/55',
  },
  5: {
    primary: '#9D75E0',
    secondary: '#D4B274',
    glow: 'rgba(157, 117, 224, 0.32)',
    textClass: 'text-[var(--accent-arcane)]',
    borderClass: 'border-[var(--accent-arcane)]/55',
  },
  6: {
    primary: '#C6A15B',
    secondary: '#9C7FE0',
    glow: 'rgba(198, 161, 91, 0.32)',
    textClass: 'text-[var(--accent-prestige)]',
    borderClass: 'border-[var(--accent-prestige)]/55',
  },
  7: {
    primary: '#C6A15B',
    secondary: '#B69AE8',
    glow: 'rgba(198, 161, 91, 0.42)',
    textClass: 'text-[var(--accent-prestige)]',
    borderClass: 'border-[var(--accent-prestige)]/70',
  },
};

export const RankEmblem: React.FC<{
  rankOrder: number;
  size?: number;
  locked?: boolean;
  centerpiece?: boolean;
  className?: string;
}> = ({ rankOrder, size = 64, locked = false, centerpiece = false, className = '' }) => {
  const palette = RANK_ACCENTS[rankOrder] ?? RANK_ACCENTS[1];
  const uid = `rank-${rankOrder}-${size}-${centerpiece ? 'cp' : 'std'}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-40 grayscale' : ''
      } ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {!locked && (
        <span
          className="pointer-events-none absolute inset-[-18%] rounded-full"
          style={{
            background: `radial-gradient(circle, ${palette.glow} 0%, transparent 70%)`,
          }}
        />
      )}

      <svg
        viewBox="0 0 120 120"
        width={size}
        height={size}
        className="relative overflow-visible"
      >
        <defs>
          <radialGradient id={`${uid}-bg`} cx="50%" cy="34%" r="68%">
            <stop offset="0%" stopColor={palette.primary} stopOpacity="0.24" />
            <stop offset="68%" stopColor="#1C1628" stopOpacity="0.97" />
            <stop offset="100%" stopColor="#100D18" stopOpacity="1" />
          </radialGradient>
          <linearGradient id={`${uid}-metal`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F4ECD8" />
            <stop offset="50%" stopColor={palette.primary} />
            <stop offset="100%" stopColor={palette.secondary} />
          </linearGradient>
          <linearGradient id={`${uid}-bezel`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#7C6A52" />
            <stop offset="50%" stopColor="#463954" />
            <stop offset="100%" stopColor="#261E32" />
          </linearGradient>
        </defs>

        {/* Outer metallic obsidian & gold ceremonial bezel */}
        <circle
          cx="60"
          cy="60"
          r="55"
          fill={`url(#${uid}-bg)`}
          stroke={`url(#${uid}-bezel)`}
          strokeWidth="2.5"
        />
        <circle
          cx="60"
          cy="60"
          r="49"
          fill="none"
          stroke={palette.primary}
          strokeOpacity={locked ? '0.14' : '0.30'}
          strokeWidth="1"
        />

        {/* Rank 1: INITIATE — Forged Chevron & Spark Diamond */}
        {rankOrder === 1 && (
          <g>
            <polygon
              points="60,19 91,42 91,79 60,101 29,79 29,42"
              fill="none"
              stroke="#6D5E53"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <polyline
              points="40,68 60,40 80,68"
              fill="none"
              stroke={`url(#${uid}-metal)`}
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polygon points="60,54 68,66 60,78 52,66" fill={palette.primary} />
          </g>
        )}

        {/* Rank 2: DISCIPLE — Twin-Blade Sigil */}
        {rankOrder === 2 && (
          <g>
            <polygon
              points="60,15 97,46 83,95 37,95 23,46"
              fill="none"
              stroke="#5A4B6C"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M42 84 L54 28 L60 44 L66 28 L78 84 L60 72 Z"
              fill="#140F1E"
              stroke={`url(#${uid}-metal)`}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <polygon points="60,44 68,60 60,78 52,60" fill={palette.primary} />
            <circle cx="60" cy="24" r="3" fill={palette.primary} />
          </g>
        )}

        {/* Rank 3: WARRIOR — Shield & Crossed Spear Crest */}
        {rankOrder === 3 && (
          <g>
            <circle
              cx="60"
              cy="60"
              r="44"
              fill="none"
              stroke={palette.primary}
              strokeOpacity="0.35"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
            <line x1="28" y1="28" x2="92" y2="92" stroke="#A69788" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="92" y1="28" x2="28" y2="92" stroke="#A69788" strokeWidth="2.8" strokeLinecap="round" />
            <path
              d="M60 20 L89 34 V64 C89 83 75 95 60 101 C45 95 31 83 31 64 V34 Z"
              fill="#140F1E"
              stroke={`url(#${uid}-metal)`}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <polygon points="60,36 73,58 60,84 47,58" fill={palette.primary} fillOpacity="0.92" />
          </g>
        )}

        {/* Rank 4: ELITE — Astral Octagon Compass & Crowned Blade */}
        {rankOrder === 4 && (
          <g>
            <polygon
              points="60,13 84,23 101,44 101,76 84,97 60,107 36,97 19,76 19,44 36,23"
              fill="none"
              stroke={palette.primary}
              strokeOpacity="0.52"
              strokeWidth="1.8"
            />
            <polygon
              points="60,21 70,48 97,60 70,72 60,99 50,72 23,60 50,48"
              fill="#140F1E"
              stroke={`url(#${uid}-metal)`}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <circle cx="60" cy="60" r="10.5" fill={palette.secondary} />
            <circle cx="60" cy="60" r="4.5" fill="#F4ECD8" />
          </g>
        )}

        {/* Rank 5: MASTER — Arcane Constellation Seal */}
        {rankOrder === 5 && (
          <g>
            <circle cx="60" cy="60" r="45" fill="none" stroke={palette.primary} strokeWidth="1.8" strokeOpacity="0.6" />
            <circle cx="60" cy="60" r="37" fill="none" stroke={palette.secondary} strokeWidth="1.2" strokeDasharray="4 4" />
            <polygon
              points="60,17 95,78 25,78"
              fill="none"
              stroke={`url(#${uid}-metal)`}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <polygon
              points="60,103 95,42 25,42"
              fill="none"
              stroke={palette.primary}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <polygon points="60,42 74,60 60,78 46,60" fill={palette.primary} />
            <circle cx="60" cy="60" r="4.5" fill="#F4ECD8" />
          </g>
        )}

        {/* Rank 6: GRAND ELITE — Celestial Astrolabe & Sovereign Halo */}
        {rankOrder === 6 && (
          <g>
            <circle cx="60" cy="60" r="47" fill="none" stroke="#C6A15B" strokeOpacity="0.55" strokeWidth="1.4" strokeDasharray="7 4" />
            <circle cx="60" cy="60" r="40" fill="none" stroke={palette.primary} strokeWidth="2" />
            <path
              d="M60 13 L68 38 L93 27 L82 52 L107 60 L82 68 L93 93 L68 82 L60 107 L52 82 L27 93 L38 68 L13 60 L38 52 L27 27 L52 38 Z"
              fill="#171222"
              stroke={`url(#${uid}-metal)`}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="60" cy="60" r="13.5" fill="none" stroke="#C6A15B" strokeWidth="2.4" />
            <polygon points="60,48 70,60 60,72 50,60" fill="#C6A15B" />
          </g>
        )}

        {/* Rank 7: THE GRANDMASTER — Divine Radiant Crucible Mandala */}
        {rankOrder === 7 && (
          <g>
            <circle cx="60" cy="60" r="49" fill="none" stroke="#C6A15B" strokeWidth="1.8" strokeOpacity="0.8" />
            <circle cx="60" cy="60" r="42" fill="none" stroke="#B69AE8" strokeWidth="1.4" strokeDasharray="3 3" />
            <path
              d="M60 8 L66 32 L88 17 L76 42 L103 36 L82 54 L112 60 L82 66 L103 84 L76 78 L88 103 L66 88 L60 112 L54 88 L32 103 L44 78 L17 84 L38 66 L8 60 L38 54 L17 36 L44 42 L32 17 L54 32 Z"
              fill="#171222"
              stroke="#C6A15B"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <polygon
              points="60,29 83,60 60,91 37,60"
              fill="#231938"
              stroke={`url(#${uid}-metal)`}
              strokeWidth="2.4"
            />
            <circle cx="60" cy="60" r="9.5" fill="#C6A15B" />
            <circle cx="60" cy="60" r="4" fill="#FAF3E2" />
          </g>
        )}
      </svg>
    </div>
  );
};

export const StarTrack: React.FC<{
  earnedStars: number;
  totalStars?: number;
  rankOrder: number;
  newlyUnlockedStar?: number | null;
  size?: 'sm' | 'md' | 'lg';
}> = ({ earnedStars, totalStars = 5, newlyUnlockedStar = null, size = 'md' }) => {
  const dim = size === 'sm' ? 18 : size === 'lg' ? 28 : 22;

  return (
    <div
      className="inline-flex items-center gap-2"
      aria-label={`${earnedStars} of ${totalStars} stars earned`}
    >
      {Array.from({ length: totalStars }).map((_, idx) => {
        const starNum = idx + 1;
        const isLit = starNum <= earnedStars;
        const isCelebrating = newlyUnlockedStar === starNum;

        return (
          <motion.div
            key={starNum}
            initial={false}
            animate={
              isCelebrating
                ? { scale: [1, 1.45, 1.1, 1], rotate: [0, 12, -8, 0] }
                : { scale: 1 }
            }
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className="relative flex items-center justify-center"
            style={{ width: dim, height: dim }}
          >
            <svg viewBox="0 0 24 24" width={dim} height={dim}>
              <polygon
                points="12,2 14.9,8.6 22,9.3 16.6,14 18.2,21 12,17.3 5.8,21 7.4,14 2,9.3 9.1,8.6"
                fill={isLit ? 'var(--accent-prestige)' : 'var(--bg-inset)'}
                stroke={isLit ? 'var(--accent-prestige)' : 'var(--border-strong)'}
                strokeOpacity={isLit ? 1 : 0.9}
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              {isLit && (
                <circle cx="12" cy="12" r="2.2" fill="#FFF7E4" fillOpacity="0.9" />
              )}
            </svg>
            {isLit && (
              <span
                className="pointer-events-none absolute inset-0 rounded-full blur-[6px] opacity-30"
                style={{ backgroundColor: 'var(--accent-prestige)' }}
              />
            )}
          </motion.div>
        );
      })}
    </div>
  );
};

export const GuildEmblem: React.FC<{ emblemType?: string; size?: number }> = ({
  emblemType = 'AEGIS',
  size = 48,
}) => {
  const color =
    emblemType === 'VANGUARD'
      ? 'var(--accent-primary)'
      : emblemType === 'CITADEL'
      ? 'var(--accent-arcane)'
      : emblemType === 'SOLARIS'
      ? 'var(--accent-prestige)'
      : 'var(--text-secondary)';

  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className="shrink-0" aria-hidden="true">
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="10"
        fill="var(--bg-inset)"
        stroke="var(--border-default)"
        strokeWidth="2"
      />
      <path
        d="M32 12 L48 20 V34 C48 44 40 50 32 54 C24 50 16 44 16 34 V20 Z"
        fill="var(--bg-surface)"
        stroke={color}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <polygon points="32,20 40,32 32,44 24,32" fill={color} fillOpacity="0.88" />
    </svg>
  );
};
