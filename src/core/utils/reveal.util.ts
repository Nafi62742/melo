/**
 * Scroll-reveal DOM helper using `IntersectionObserver` for storefront sections.
 */

/** Observes elements matching `selector`, adds `activeClass` once on viewport entry, or returns `null` on SSR. */
export function initRevealObserver(selector: string = '.reveal', activeClass: string = 'revealed') {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
    return null;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add(activeClass);
          observer.unobserve(entry.target);
        }
      });
    },
    {
      threshold: 0.12,
      rootMargin: '0px 0px -40px 0px',
    }
  );

  document.querySelectorAll(selector).forEach((el) => observer.observe(el));
  return observer;
}

