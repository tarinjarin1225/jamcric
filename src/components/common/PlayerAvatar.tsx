"use client";

import { useEffect, useState } from "react";

interface PlayerAvatarProps {
  src?: string | null;
  name: string;
  className?: string;
}

/** Portrait image with a broadcast-style vector fallback. */
export default function PlayerAvatar({ src, name, className = "" }: PlayerAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (src && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} className={`object-cover object-top ${className}`} onError={() => setFailed(true)} />;
  }

  return (
    <svg
      className={className}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`${name} player silhouette`}
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="100" height="100" fill="#DCE2E8" />
      <path fill="#FFFFFF" d="M9 100c1-13 5-22 13-28 5-4 12-7 20-9l8 7 8-7c8 2 15 5 20 9 8 6 12 15 13 28H9Z" />
      <path fill="#FFFFFF" d="M38 57h24v16c-3 5-7 8-12 8s-9-3-12-8V57Z" />
      <path fill="#FFFFFF" d="M31 36c0-15 8-25 20-25s20 10 20 25v8c0 15-9 25-20 25S31 59 31 44v-8Z" />
      <path fill="#FFFFFF" d="M31 40c-5-3-7 1-6 7 1 5 4 8 8 8l-2-15Zm38 0c5-3 7 1 6 7-1 5-4 8-8 8l2-15Z" />
      <path fill="#FFFFFF" d="M30 37c-1-14 4-25 14-30 8-4 19-2 25 5 5 6 7 14 5 25-3-3-5-8-6-14-6 5-15 8-26 8-4 0-8 2-12 6Z" />
      <path fill="#FFFFFF" d="M37 65c4 4 8 6 13 6s9-2 13-6l7 4c-5 8-12 12-20 12s-15-4-20-12l7-4Z" />
    </svg>
  );
}
