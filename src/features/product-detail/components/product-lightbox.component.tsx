'use client';

/**
 * Fullscreen portal image viewer with 2.2x cursor/touch pan-zoom, thumbnail strip, and keyboard navigation.
 * Used by `ProductDetailFeature` when enlarging gallery images; locks body scroll while open.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { SafeImage, FALLBACK_IMAGE_SRC } from '@/shared/safe-image/safe-image.component';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Loader2,
} from 'lucide-react';

interface ProductLightboxProps {
  images: string[];
  initialIndex?: number;
  productName: string;
  isOpen: boolean;
  onClose: () => void;
}

/** Portals the fullscreen image lightbox into `document.body` and locks background scroll while open. */
export function ProductLightbox({
  images,
  initialIndex = 0,
  productName,
  isOpen,
  onClose,
}: ProductLightboxProps) {
  // Lock background scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (typeof document === 'undefined' || !isOpen || images.length === 0) return null;

  return createPortal(
    <ProductLightboxContent
      key={initialIndex}
      images={images}
      initialIndex={initialIndex}
      productName={productName}
      onClose={onClose}
    />,
    document.body
  );
}

interface ProductLightboxContentProps {
  images: string[];
  initialIndex: number;
  productName: string;
  onClose: () => void;
}

function ProductLightboxContent({
  images,
  initialIndex,
  productName,
  onClose,
}: ProductLightboxContentProps) {
  const { t } = useI18n();
  const [currentIndex, setCurrentIndex] = useState<number>(initialIndex);
  const [isZoomed, setIsZoomed] = useState<boolean>(false);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number }>({ x: 50, y: 50 });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);

  const handlePrev = useCallback(() => {
    setIsZoomed(false);
    setIsLoading(true);
    setHasError(false);
    setCurrentIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1));
  }, [images.length]);

  const handleNext = useCallback(() => {
    setIsZoomed(false);
    setIsLoading(true);
    setHasError(false);
    setCurrentIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1));
  }, [images.length]);

  const handleSelectThumbnail = (idx: number) => {
    setIsZoomed(false);
    setIsLoading(true);
    setHasError(false);
    setCurrentIndex(idx);
  };

  // Keyboard navigation: Escape to close, Arrows to paginate
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, handlePrev, handleNext]);

  const currentImage = images[currentIndex] || images[0];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isZoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isZoomed || e.touches.length === 0) return;
    const touch = e.touches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((touch.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((touch.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  const toggleZoom = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (hasError) return;
    setIsZoomed((prev) => !prev);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={fill(t.lightbox.viewer, { name: productName })}
      className="fixed inset-0 flex flex-col text-canvas select-none animate-in fade-in duration-200"
      style={{ zIndex: 99999, backgroundColor: 'var(--store-night-deep)' }}
      onClick={onClose}
    >
      {/* Centered Floating Header Pill - Name, Zoom & Close grouped together */}
      <div
        className="sticky top-0 z-30 w-full pt-3 sm:pt-4 px-3 sm:px-4 flex justify-center pointer-events-none"
        style={{ zIndex: 100000 }}
      >
        <div
          className="pointer-events-auto flex items-center justify-between gap-3 sm:gap-5 px-4 py-2 sm:px-5 sm:py-2.5 bg-night border border-night-line-strong rounded-full shadow-2xl max-w-xl w-full"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Product Name & Index */}
          <div className="flex items-center gap-2.5 truncate min-w-0 pr-1">
            <span className="font-serif-display text-sm sm:text-base font-semibold tracking-wide text-white truncate">
              {productName}
            </span>
            <span className="text-[11px] font-mono text-accent-soft bg-night-raised border border-night-line-strong px-2 py-0.5 rounded-full flex-shrink-0">
              {currentIndex + 1} / {images.length}
            </span>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Zoom In / Out Toggle Button */}
            {!hasError && (
              <button
                type="button"
                onClick={toggleZoom}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-night-raised hover:bg-night-hover border border-night-line-strong text-xs font-medium text-white transition rounded-full cursor-pointer shadow-sm"
                title={isZoomed ? t.lightbox.zoomOut : t.lightbox.zoomIn}
              >
                {isZoomed ? (
                  <>
                    <ZoomOut className="w-3.5 h-3.5 text-accent" />
                    <span className="hidden sm:inline">{t.lightbox.normalLabel}</span>
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-3.5 h-3.5 text-accent" />
                    <span className="hidden sm:inline">{t.lightbox.zoomLabel}</span>
                  </>
                )}
              </button>
            )}

            {isZoomed && !hasError && (
              <button
                type="button"
                onClick={() => setIsZoomed(false)}
                className="p-1.5 bg-night-raised hover:bg-night-hover border border-night-line-strong text-xs text-canvas transition rounded-full cursor-pointer"
                title={t.lightbox.resetZoom}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Prominent High-Contrast Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-red-900/95 hover:bg-red-800 border border-red-500/80 text-white font-medium text-xs transition cursor-pointer rounded-full shadow-md"
              aria-label={t.lightbox.closeViewer}
              title={t.lightbox.closeEsc}
            >
              <X className="w-3.5 h-3.5" />
              <span>{t.common.close}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Large Image Viewing Area */}
      <div
        className="relative flex-1 flex items-center justify-center p-3 sm:p-6 overflow-hidden cursor-pointer"
        onClick={onClose}
      >
        {/* Floating "Exit Zoom" Pill when zoomed in */}
        {isZoomed && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsZoomed(false);
            }}
            className="absolute top-20 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-4 py-2 bg-brand hover:bg-night-raised border border-accent text-xs font-medium text-canvas rounded-full shadow-2xl transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-accent" />
            <span>{t.lightbox.exitZoom}</span>
          </button>
        )}

        {/* Previous Image Button */}
        {images.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlePrev();
            }}
            className="absolute left-3 sm:left-6 z-30 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-night hover:bg-night-raised text-white transition border border-night-line-strong shadow-xl cursor-pointer"
            aria-label={t.lightbox.previous}
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {/* Loading Spinner */}
        {isLoading && !hasError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-ink-subtle z-10 pointer-events-none">
            <Loader2 className="w-8 h-8 animate-spin text-accent" />
            <span className="text-xs tracking-wider">{t.lightbox.loadingImage}</span>
          </div>
        )}

        {/* Error Fallback */}
        {hasError ? (
          <div
            className="flex flex-col items-center justify-center p-8 text-center max-w-md z-20"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={FALLBACK_IMAGE_SRC}
              alt={fill(t.lightbox.unavailable, { name: productName })}
              className="max-h-[70vh] max-w-[80vw] object-contain shadow-2xl rounded-xs select-none"
            />
          </div>
        ) : (
          /* Scaled Image Frame */
          <div
            onClick={(e) => {
              e.stopPropagation();
              setIsZoomed((prev) => !prev);
            }}
            onMouseMove={handleMouseMove}
            onTouchMove={handleTouchMove}
            className={`relative transition-transform duration-200 ease-out flex items-center justify-center ${
              isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
            }`}
            style={{
              transform: isZoomed ? 'scale(2.2)' : 'scale(1)',
              transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
            }}
          >
            {/* Native <img> guarantees support for all local/remote formats and uncompressed raw display */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={(el) => {
                if (el && el.complete && el.naturalWidth > 0 && isLoading) {
                  setIsLoading(false);
                }
              }}
              src={currentImage}
              alt={fill(t.lightbox.viewN, { name: productName, n: currentIndex + 1 })}
              onLoad={() => setIsLoading(false)}
              onError={() => {
                setIsLoading(false);
                setHasError(true);
              }}
              className="max-h-[82vh] sm:max-h-[86vh] max-w-[92vw] object-contain shadow-2xl transition-opacity duration-300 select-none rounded-xs"
              style={{ opacity: isLoading ? 0 : 1 }}
            />
          </div>
        )}

        {/* Next Image Button */}
        {images.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            className="absolute right-3 sm:right-6 z-30 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-night hover:bg-night-raised text-white transition border border-night-line-strong shadow-xl cursor-pointer"
            aria-label={t.lightbox.next}
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Bottom Thumbnail Strip */}
      {images.length > 1 && (
        <div
          className="border-t border-night-line bg-night-deep p-3 sm:p-4 z-20 flex items-center justify-center gap-2 overflow-x-auto flex-shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((img, idx) => (
            <button
              key={`${img}-${idx}`}
              type="button"
              onClick={() => handleSelectThumbnail(idx)}
              className={`relative h-14 w-14 sm:h-16 sm:w-16 flex-shrink-0 overflow-hidden border-2 transition rounded-xs cursor-pointer ${
                currentIndex === idx
                  ? 'border-accent ring-2 ring-accent/40 opacity-100 scale-105'
                  : 'border-night-line-strong opacity-60 hover:opacity-100'
              }`}
            >
              <SafeImage
                src={img}
                alt={fill(t.lightbox.thumbnail, { n: idx + 1 })}
                fill
                unoptimized
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
