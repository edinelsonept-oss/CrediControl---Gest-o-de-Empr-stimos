import React from 'react';

interface BrandMascotProps {
  className?: string;
  size?: number;
  title?: string;
}

/**
 * CrediControl Mascot:
 * - Strictly 3 flat colors only:
 *   1. #0B1120 (Navy-black thick contour & facial features)
 *   2. #F7F2E8 (Warm off-white flat body fill)
 *   3. #C9B99B (Warm sand flat coin & ear fill)
 * - Flat vector (zero gradients, zero shadows)
 * - Thick uniform outline stroke (strokeWidth=3.2)
 */
export const BrandMascot: React.FC<BrandMascotProps> = ({
  className = '',
  size = 44,
  title = 'Mascote CrediControl',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={title}
    >
      {/* Flat coin above piggy bank */}
      <circle
        cx="32"
        cy="12"
        r="7"
        fill="#C9B99B"
        stroke="#0B1120"
        strokeWidth="3.2"
      />
      <line
        x1="32"
        y1="9"
        x2="32"
        y2="15"
        stroke="#0B1120"
        strokeWidth="2.8"
        strokeLinecap="round"
      />

      {/* Back ear */}
      <path
        d="M21 24 L17 15 L27 20 Z"
        fill="#C9B99B"
        stroke="#0B1120"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Legs */}
      <rect
        x="20"
        y="46"
        width="7"
        height="9"
        rx="3"
        fill="#F7F2E8"
        stroke="#0B1120"
        strokeWidth="3.2"
      />
      <rect
        x="37"
        y="46"
        width="7"
        height="9"
        rx="3"
        fill="#F7F2E8"
        stroke="#0B1120"
        strokeWidth="3.2"
      />

      {/* Curly tail */}
      <path
        d="M14 35 C9 35 8 29 12 28"
        stroke="#0B1120"
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Main Piggy Body (Flat warm off-white) */}
      <rect
        x="14"
        y="22"
        width="36"
        height="27"
        rx="13.5"
        fill="#F7F2E8"
        stroke="#0B1120"
        strokeWidth="3.2"
      />

      {/* Front ear */}
      <path
        d="M36 22 L41 13 L45 23 Z"
        fill="#C9B99B"
        stroke="#0B1120"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Coin slot */}
      <line
        x1="27"
        y1="26"
        x2="37"
        y2="26"
        stroke="#0B1120"
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Snout */}
      <rect
        x="45"
        y="31"
        width="9"
        height="11"
        rx="4.5"
        fill="#C9B99B"
        stroke="#0B1120"
        strokeWidth="3.2"
      />

      {/* Eye */}
      <circle cx="40" cy="32" r="2.3" fill="#0B1120" />
    </svg>
  );
};
