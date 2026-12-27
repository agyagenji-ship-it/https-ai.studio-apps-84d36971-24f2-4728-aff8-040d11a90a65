import React, { useState } from 'react';
import { Disc3 } from 'lucide-react';

interface ArtworkCoverProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  iconSize?: number;
}

const FALLBACK_GRADIENTS = [
  'from-[#26201D] via-[#171A20] to-[#0F1216]',
  'from-[#1B222C] via-[#15181F] to-[#111318]',
  'from-[#271C1B] via-[#161920] to-[#101216]',
  'from-[#1D2322] via-[#14181C] to-[#0F1215]',
];

function pickGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return FALLBACK_GRADIENTS[Math.abs(hash) % FALLBACK_GRADIENTS.length];
}

export const ArtworkCover: React.FC<ArtworkCoverProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
  iconSize = 24,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const gradient = pickGradient(fallbackLabel || alt || 'OpenSpin');
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br ${gradient} text-[#7A8494] ${className}`}
        aria-label={alt}
      >
        <Disc3 style={{ width: iconSize, height: iconSize }} className="opacity-70" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
      loading="lazy"
    />
  );
};
