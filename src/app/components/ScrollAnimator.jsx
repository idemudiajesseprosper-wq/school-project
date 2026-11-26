"use client";

/**
 * ScrollAnimator
 * --------------
 * Mounts once (via AppChrome) and wires GSAP ScrollTrigger animations to the
 * whole public site using CSS-selector batching — no per-page changes needed.
 *
 * Animation groups (processed in order, each selector only matched once):
 *   fade-up   → section kickers, headings, body text, timeline steps, form cards
 *   fade-left → stat counters, feature/benefit cards (odd-index)
 *   fade-right→ feature/benefit cards (even-index)
 *   scale-in  → avatar / photo / icon circles, logo marks
 *   stagger   → grid children (story cards, gallery items, list items)
 *
 * Respects prefers-reduced-motion — animations are skipped entirely for users
 * who have that preference set.
 */

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Portal routes that should NOT receive scroll animations
const SKIP_PREFIXES = ["/admin", "/student", "/teacher", "/applicant", "/apply"];

export default function ScrollAnimator() {
  const pathname = usePathname();

  useEffect(() => {
    // Skip portal / auth-only routes
    if (SKIP_PREFIXES.some((p) => pathname?.startsWith(p))) return;

    // Respect reduced-motion preference
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let gsap, ScrollTrigger, ctx;

    async function init() {
      const gsapModule = await import("gsap");
      const stModule = await import("gsap/ScrollTrigger");

      gsap = gsapModule.gsap;
      ScrollTrigger = stModule.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);

      ctx = gsap.context(() => {
        // ── Shared ScrollTrigger defaults ────────────────────────────────
        const triggerDefaults = {
          start: "top 88%",
          toggleActions: "play none none none",
        };

        // ── 1. Fade-up — the default for most text/section elements ──────
        const fadeUpSelectors = [
          // section kickers / labels
          ".alumni-section-kicker",
          ".alumni-section-heading p",
          // headings
          "section h1:not(.hero-exempt)",
          "section h2",
          "section h3",
          // paragraph bodies
          "section > div > p",
          ".footer-brand-desc",
          ".footer-motto",
          // step / timeline cards
          ".alumni-form-note",
          "[class*='step']",
          "[class*='timeline']",
          // form wrappers
          ".alumni-form-card",
          ".alumni-form-intro > *",
          // contact items
          ".footer-contact-item",
          ".footer-col-title",
          // generic section wrappers that aren't grids
          ".alumni-section-wrap > *:not([class*='grid']):not([class*='Grid'])",
        ];

        gsap.utils.toArray(fadeUpSelectors.join(", ")).forEach((el) => {
          gsap.fromTo(
            el,
            { opacity: 0, y: 40 },
            {
              opacity: 1,
              y: 0,
              duration: 0.75,
              ease: "power2.out",
              scrollTrigger: { trigger: el, ...triggerDefaults },
            }
          );
        });

        // ── 2. Stagger grid children ─────────────────────────────────────
        const staggerGrids = [
          ".alumni-story-grid",
          "[class*='gallery-grid']",
          "[class*='card-grid']",
          "[class*='features-grid']",
          "[class*='offers-grid']",
          "[class*='steps-grid']",
          "[class*='stats-row']",
          "[class*='icon-row']",
          "ul.footer-links",
        ];

        staggerGrids.forEach((selector) => {
          gsap.utils.toArray(selector).forEach((grid) => {
            const children = gsap.utils.toArray(grid.children);
            if (!children.length) return;
            gsap.fromTo(
              children,
              { opacity: 0, y: 50 },
              {
                opacity: 1,
                y: 0,
                duration: 0.6,
                ease: "power2.out",
                stagger: 0.1,
                scrollTrigger: { trigger: grid, ...triggerDefaults },
              }
            );
          });
        });

        // ── 3. Scale-in — avatars, icons, logo circles ───────────────────
        const scaleSelectors = [
          ".alumni-avatar",
          ".alumni-empty-icon",
          "[class*='icon-circle']",
          "[class*='logo-circle']",
          "[class*='avatar']",
          "footer .social-btn",
        ];

        gsap.utils.toArray(scaleSelectors.join(", ")).forEach((el) => {
          gsap.fromTo(
            el,
            { opacity: 0, scale: 0.7 },
            {
              opacity: 1,
              scale: 1,
              duration: 0.55,
              ease: "back.out(1.4)",
              scrollTrigger: { trigger: el, ...triggerDefaults },
            }
          );
        });

        // ── 4. Fade-left — CTA band / left-aligned accent blocks ─────────
        const fadeLeftSelectors = [
          ".footer-top > div:first-child",
          "[class*='hero-text']",
          "[class*='intro-text']",
          "[class*='cta-text']",
        ];

        gsap.utils.toArray(fadeLeftSelectors.join(", ")).forEach((el) => {
          gsap.fromTo(
            el,
            { opacity: 0, x: -40 },
            {
              opacity: 1,
              x: 0,
              duration: 0.75,
              ease: "power2.out",
              scrollTrigger: { trigger: el, ...triggerDefaults },
            }
          );
        });

        // ── 5. Fade-right — CTA buttons / right-aligned blocks ───────────
        const fadeRightSelectors = [
          ".footer-cta-btn",
          "[class*='cta-btn']",
          "[class*='hero-cta']",
        ];

        gsap.utils.toArray(fadeRightSelectors.join(", ")).forEach((el) => {
          gsap.fromTo(
            el,
            { opacity: 0, x: 40 },
            {
              opacity: 1,
              x: 0,
              duration: 0.7,
              ease: "power2.out",
              scrollTrigger: { trigger: el, ...triggerDefaults },
            }
          );
        });

        // ── 6. Navbar fade-in on mount (not scroll-triggered) ────────────
        gsap.fromTo(
          "nav, header nav",
          { opacity: 0, y: -20 },
          { opacity: 1, y: 0, duration: 0.6, ease: "power2.out", delay: 0.1 }
        );

        ScrollTrigger.refresh();
      });
    }

    init().catch(() => {
      // GSAP failed to load — silent fallback, page still works fine
    });

    return () => {
      ctx?.revert();
    };
  }, [pathname]);

  return null;
}
