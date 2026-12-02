import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';

type Props = React.ImgHTMLAttributes<HTMLImageElement> & { brand?: string };

/**
 * Product image with a graceful fallback when the source is missing or broken (e.g. a removed CDN image).
 * Tracks WHICH src failed instead of being re-keyed per src: re-keying would replace the <img> element
 * when the card swaps images on hover, and a mousedown/mouseup split across two elements is not a click.
 */
export const ProductImage: React.FC<Props> = ({ src, alt, className = '', brand, ...rest }) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`${className} flex flex-col items-center justify-center gap-1 bg-[#f5f5f6] text-[#696b79]`}
      >
        <ImageOff className="w-6 h-6" aria-hidden="true" />
        {brand && <span className="text-[10px] font-extrabold uppercase tracking-wider">{brand}</span>}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={className}
      {...rest}
    />
  );
};
