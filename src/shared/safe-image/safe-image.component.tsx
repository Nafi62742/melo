'use client';

/**
 * Resilient `next/image` wrapper used for all product and storefront imagery.
 * Falls back to `FALLBACK_IMAGE_SRC` on missing URLs, load errors, or pre-hydration SSR failures.
 */

import React, { useCallback, useState } from 'react';
import Image, { type ImageProps } from 'next/image';

/** Branded placeholder shown when an image URL is empty or fails to load. */
export const FALLBACK_IMAGE_SRC = '/images/fallback-product.svg';

type SafeImageProps = Omit<ImageProps, 'src'> & {
  /** Image URL. Empty, null, or undefined renders the fallback. */
  src?: ImageProps['src'] | null;
  /** Override the default fallback image. */
  fallbackSrc?: string;
};

function getSrcKey(src: SafeImageProps['src']): string {
  if (!src) return '';
  if (typeof src === 'string') return src.trim();
  return 'default' in src ? src.default.src : src.src;
}

/**
 * Drop-in replacement for `next/image` that swaps to a branded fallback image
 * when the source is missing or fails to load (404, bad URL, dead remote host).
 */
export function SafeImage({
  src,
  fallbackSrc = FALLBACK_IMAGE_SRC,
  alt,
  onError,
  ...rest
}: SafeImageProps) {
  const srcKey = getSrcKey(src);
  // Remember which URL failed, so a new `src` gets a fresh attempt.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showFallback = !srcKey || failedSrc === srcKey;

  // Catches images that already failed during server rendering, before React
  // attached its onError handler (the error event would otherwise be missed).
  const detectEarlyFailure = useCallback(
    (img: HTMLImageElement | null) => {
      if (img && !showFallback && img.complete && img.naturalWidth === 0) {
        setFailedSrc(srcKey);
      }
    },
    [showFallback, srcKey]
  );

  const handleError: ImageProps['onError'] = (event) => {
    if (!showFallback) {
      setFailedSrc(srcKey);
    }
    onError?.(event);
  };

  return (
    <Image
      {...rest}
      ref={detectEarlyFailure}
      src={showFallback ? fallbackSrc : src!}
      alt={alt}
      onError={handleError}
      data-fallback={showFallback ? 'true' : undefined}
    />
  );
}
