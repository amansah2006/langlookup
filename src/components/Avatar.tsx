import { useState } from 'react';
import { getInitials } from '../utils/languageLogic';

interface AvatarProps {
  name: string;
  src?: string;
  color: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  flag?: string;
  isOnline?: boolean;
  showPresence?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
};

const DOT_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-2 w-2 border',
  sm: 'h-2.5 w-2.5 border-[1.5px]',
  md: 'h-3 w-3 border-2',
  lg: 'h-3.5 w-3.5 border-2',
  xl: 'h-4 w-4 border-2',
};

export function Avatar({
  name,
  src,
  color,
  size = 'md',
  flag,
  isOnline = false,
  showPresence = false,
  className = '',
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {src && !imgFailed ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover ring-1 ring-slate-200/80 dark:ring-slate-700/80`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_CLASSES[size]} flex items-center justify-center rounded-full font-semibold text-white ring-1 ring-black/5`}
          style={{ backgroundColor: color || '#4F46E5' }}
        >
          {getInitials(name)}
        </div>
      )}

      {showPresence && (
        <span
          title={isOnline ? 'Online now' : 'Offline'}
          aria-label={isOnline ? 'Online now' : 'Offline'}
          className={`absolute -bottom-0.5 -right-0.5 rounded-full border-white dark:border-slate-900 ${
            DOT_CLASSES[size]
          } ${isOnline ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
        />
      )}

      {flag && !showPresence && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[10px] leading-none shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700"
        >
          {flag}
        </span>
      )}
    </div>
  );
}
