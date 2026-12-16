import { useState } from 'react';
import type { Team } from '../types/festival';

interface TeamLogoBadgeProps {
  team?: Pick<Team, 'name' | 'colorHex' | 'logoUrl'> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function TeamLogoBadge({ team, size = 'md' }: TeamLogoBadgeProps) {
  const [imgError, setImgError] = useState(false);

  const dims =
    size === 'xs'
      ? 'w-5 h-5 text-[10px] rounded'
      : size === 'sm'
        ? 'w-7 h-7 text-xs rounded-md'
        : size === 'lg'
          ? 'w-11 h-11 text-base rounded-xl'
          : 'w-9 h-9 text-sm rounded-lg';

  const name = team?.name || 'T';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'T';

  const colorHex = team?.colorHex || '#4F46E5';
  const showImage = Boolean(team?.logoUrl && !imgError);

  if (showImage) {
    return (
      <img
        src={team!.logoUrl}
        alt={`${name} logo`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${dims} object-cover border border-slate-200 bg-white shrink-0`}
      />
    );
  }

  return (
    <span
      className={`${dims} inline-flex items-center justify-center font-display font-bold text-white shrink-0 select-none shadow-xs`}
      style={{ backgroundColor: colorHex }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
