import { useId } from 'react';

interface HexaCareLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'w-7 h-7', text: 'text-base' },
  md: { box: 'w-9 h-9', text: 'text-xl' },
  lg: { box: 'w-14 h-14', text: 'text-2xl sm:text-3xl' },
  xl: { box: 'w-16 h-16 sm:w-20 sm:h-20', text: 'text-3xl sm:text-4xl' },
};

export default function HexaCareLogo({
  size = 'md',
  showWordmark = false,
  className = '',
}: HexaCareLogoProps) {
  const uid = useId().replace(/:/g, '');
  const dims = SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 select-none ${className}`}>
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${dims.box} shrink-0 drop-shadow-xs`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`hc-top-${uid}`} x1="32" y1="3" x2="57" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
          <linearGradient id={`hc-right-${uid}`} x1="57" y1="18" x2="57" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
          <linearGradient id={`hc-bottom-right-${uid}`} x1="57" y1="46" x2="32" y2="61" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
          <linearGradient id={`hc-bottom-left-${uid}`} x1="32" y1="61" x2="7" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#F43F5E" />
          </linearGradient>
          <linearGradient id={`hc-left-${uid}`} x1="7" y1="46" x2="7" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F43F5E" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>
          <linearGradient id={`hc-top-left-${uid}`} x1="7" y1="18" x2="32" y2="3" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#0EA5E9" />
          </linearGradient>
          <linearGradient id={`hc-cross-${uid}`} x1="20" y1="20" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0284C7" />
            <stop offset="55%" stopColor="#0D9488" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>

        {/* Six colorful geometric hexagon segments representing HexaCare's multi-specialty care */}
        <path d="M32 3 L57 17.5 L47 23.2 L32 14.5 Z" fill={`url(#hc-top-${uid})`} />
        <path d="M57 17.5 L57 46.5 L47 40.8 L47 23.2 Z" fill={`url(#hc-right-${uid})`} />
        <path d="M57 46.5 L32 61 L32 49.5 L47 40.8 Z" fill={`url(#hc-bottom-right-${uid})`} />
        <path d="M32 61 L7 46.5 L17 40.8 L32 49.5 Z" fill={`url(#hc-bottom-left-${uid})`} />
        <path d="M7 46.5 L7 17.5 L17 23.2 L17 40.8 Z" fill={`url(#hc-left-${uid})`} />
        <path d="M7 17.5 L32 3 L32 14.5 L17 23.2 Z" fill={`url(#hc-top-left-${uid})`} />

        {/* Crisp white inner hexagonal core */}
        <polygon points="32,12.5 49,22.2 49,41.8 32,51.5 15,41.8 15,22.2" fill="#FFFFFF" />

        {/* Medical cross */}
        <rect x="28" y="19.5" width="8" height="25" rx="2.2" fill={`url(#hc-cross-${uid})`} />
        <rect x="19.5" y="28" width="25" height="8" rx="2.2" fill={`url(#hc-cross-${uid})`} />

        {/* Vibrant coral-rose heartbeat pulse line across the cross */}
        <path
          d="M17.5 32 H24.2 L27.2 26.8 L30.8 37.2 L34.2 29.2 L36.6 32 H46.5"
          stroke="#FFFFFF"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M18.5 32 H24.2 L27.2 26.8 L30.8 37.2 L34.2 29.2 L36.6 32 H45.5"
          stroke="#F43F5E"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {showWordmark && (
        <span
          className={`${dims.text} font-bold tracking-tight text-slate-950 whitespace-nowrap leading-none`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Hexa<span className="text-teal-700">Care</span>
        </span>
      )}
    </span>
  );
}
