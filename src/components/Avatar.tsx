import { getAvatarInitial, getAvatarTone } from '../utils/avatar';

interface AvatarProps {
  name: string;
  seed?: string;
  size?: 'sm' | 'header' | 'md' | 'lg' | 'xl';
  online?: boolean;
  ring?: boolean;
}

export function Avatar({ name, seed, size = 'md', online, ring = false }: AvatarProps) {
  const tone = getAvatarTone(seed ?? name);
  const initial = getAvatarInitial(name);

  return (
    <span
      className={`avatar avatar--${size} ${ring ? 'avatar--ring' : ''}`}
      style={{ backgroundColor: tone.bg, color: tone.fg }}
      role="img"
      aria-label={name}
    >
      <span className="avatar__initial">{initial}</span>
      {online === true && <span className="avatar__dot avatar__dot--online" aria-hidden="true" />}
    </span>
  );
}
