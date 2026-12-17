import { getAvatarColor, getAvatarInitial } from '../utils/avatar';

interface AvatarProps {
  name: string;
  seed?: string;
  size?: 'sm' | 'md' | 'lg';
  online?: boolean;
}

export function Avatar({ name, seed, size = 'md', online }: AvatarProps) {
  const bg = getAvatarColor(seed ?? name);
  const initial = getAvatarInitial(name);

  return (
    <span className={`avatar avatar--${size}`} style={{ backgroundColor: bg }} aria-hidden="true">
      {initial}
      {online !== undefined && (
        <span
          className={`avatar__dot ${online ? 'avatar__dot--online' : 'avatar__dot--offline'}`}
        />
      )}
    </span>
  );
}
