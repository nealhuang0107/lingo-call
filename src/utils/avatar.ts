export interface AvatarTone {
  bg: string;
  fg: string;
}

const AVATAR_TONES: readonly AvatarTone[] = [
  { bg: '#FFDBCF', fg: '#91330D' }, // Warm Terracotta
  { bg: '#A8F0E7', fg: '#045C56' }, // Calm Teal
  { bg: '#B7E7FF', fg: '#245669' }, // Soft Sky
  { bg: '#D6E6E2', fg: '#273533' }, // Sage Mist
  { bg: '#FFDBCA', fg: '#7A3500' }, // Soft Apricot
  { bg: '#D8F5DC', fg: '#005323' }, // Fresh Mint
  { bg: '#E5DFF8', fg: '#49357A' }, // Soft Lavender
  { bg: '#FCE0E6', fg: '#7F2940' }, // Warm Rose
];

export function getAvatarTone(seed: string): AvatarTone {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function getAvatarColor(seed: string): string {
  return getAvatarTone(seed).bg;
}

export function getAvatarInitial(displayName: string): string {
  const trimmed = displayName.trim();
  if (!trimmed) return '?';
  const chars = Array.from(trimmed);
  return chars[0].toUpperCase();
}
