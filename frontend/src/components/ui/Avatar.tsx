import React, { useState } from 'react';

interface AvatarProps {
  name: string;
  src?: string;
  size?: number;
  className?: string;
}

/** Profile photo, falling back to initials on a brand-tinted circle (also if the image fails to load). */
export const Avatar: React.FC<AvatarProps> = ({ name, src, size = 40, className = '' }) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0]!.toUpperCase())
    .join('');
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };

  if (src && failedSrc !== src) {
    return (
      <img
        src={src}
        alt=""
        style={style}
        onError={() => setFailedSrc(src)}
        className={`rounded-full object-cover bg-gray-100 shrink-0 ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={style}
      className={`rounded-full bg-rose-100 text-rose-800 font-black flex items-center justify-center shrink-0 ${className}`}
    >
      {initials || '?'}
    </span>
  );
};
