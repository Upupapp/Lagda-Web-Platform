// The band behind the top of every public page (PublicLayout): a light wash
// with the app's waves in its top-right and bottom-left corners, reaching from
// the top of the page to the bottom of the page's opening section (its hero),
// and no further. The pages below the hero stay plain white.
//
// The pages draw their heroes in several ways, so rather than each hero
// carrying its own waves, the layout measures the hero and sizes one band to
// match: the page's [data-public-hero] section, or else its first section.
// A hero taller than MAX (a form, a long legal text) gets a band that fades
// out instead of ending in a line part-way down it.
//
// It sits behind the page (z-index -1 inside the layout's isolated stacking
// context), is decorative and still, and is hidden from assistive technology.
// Styles: .pub-hero-band in styles/public-shell.css; the waves: .app-waves.

import { useEffect, useState, type RefObject } from "react";
import { AppWaveBackdrop } from "../platform/AppWaveBackdrop";

const MIN = 260;
const MAX = 820;

function useHeroHeight(content: RefObject<HTMLElement | null>, pathname: string): number | null {
  const [height, setHeight] = useState<number | null>(null);

  // A passive effect, not a layout one: the band renders inside <main>, and a
  // child's layout effects run before its parent's ref is attached.
  useEffect(() => {
    const root = content.current;
    if (!root) return;
    let frame = 0;
    let watched: Element | null = null;
    let resize: ResizeObserver | null = null;

    const measure = () => {
      const hero = root.querySelector("[data-public-hero]") ?? root.querySelector("section");
      if (hero !== watched) {
        if (watched) resize?.unobserve(watched);
        watched = hero;
        if (hero) resize?.observe(hero);
      }
      if (!hero) { setHeight(null); return; }
      const top = root.getBoundingClientRect();
      const box = hero.getBoundingClientRect();
      // Rects are drawn size; heights are set in CSS pixels. They differ when
      // the page is zoomed (.lgl-page on short laptop screens).
      const scale = root.offsetWidth > 0 ? top.width / root.offsetWidth : 1;
      const h = Math.round((box.bottom - top.top) / (scale || 1));
      setHeight(h > 0 ? h : null);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    // Lazy pages arrive after the layout, and some pages swap their opening
    // (a form and its confirmation), so the hero is looked for again whenever
    // the page's elements change.
    const mutations = new MutationObserver(schedule);
    mutations.observe(root, { childList: true, subtree: true });
    window.addEventListener("resize", schedule);
    measure();

    return () => {
      cancelAnimationFrame(frame);
      resize?.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [content, pathname]);

  return height;
}

export function PublicHeroBand({ content, pathname }: { content: RefObject<HTMLElement | null>; pathname: string }) {
  const measured = useHeroHeight(content, pathname);
  if (measured === null) return null;
  const clipped = measured > MAX;
  const height = Math.min(Math.max(measured, MIN), MAX);
  return (
    <div className="pub-hero-band" data-clipped={clipped ? "" : undefined} style={{ height }} aria-hidden="true">
      <AppWaveBackdrop variant="hero" />
    </div>
  );
}
