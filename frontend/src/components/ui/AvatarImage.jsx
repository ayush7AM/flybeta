import { useState } from 'react';

/** A profile photo that shows `fallback` when there is no photo or it can't be loaded. */
export default function AvatarImage({ src, alt = '', fallback }) {
  const [brokenSrc, setBrokenSrc] = useState(null);
  if (!src || src === brokenSrc) return fallback;
  return <img src={src} alt={alt} className="w-full h-full object-cover" onError={() => setBrokenSrc(src)} />;
}
