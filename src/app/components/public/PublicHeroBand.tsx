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
//
// Some heroes were drawn for a dark navy background that the band replaced, in
// white or pale text. Each time it measures, the band also checks every text in
// the hero against what is really behind it (the band, or a card or button
// background over it) and marks any that falls under the WCAG AA minimum
// (4.5:1, 3:1 for large text) with data-pub-ink, which gives it the landing
// page's dark ink (public-shell.css). A pale outline button becomes the
// landing's ghost button. Text on a dark card of its own is left alone.

import { useEffect, useState, type RefObject } from "react";
import { AppWaveBackdrop } from "../platform/AppWaveBackdrop";

const MIN = 260;
const MAX = 820;

// The band's darkest wash (.app-waves--hero), the worst case behind hero text.
const BAND: Rgba = { r: 242, g: 246, b: 251, a: 1 };

interface Rgba { r: number; g: number; b: number; a: number }

function parseColor(value: string): Rgba | null {
  const m = /rgba?\(([^)]+)\)/.exec(value);
  if (!m) return null;
  const [r = 0, g = 0, b = 0, a = 1] = (m[1] ?? "").split(/[\s,/]+/).filter(Boolean).map(Number);
  return { r, g, b, a };
}
function over(top: Rgba, below: Rgba): Rgba {
  const k = top.a;
  return { r: top.r * k + below.r * (1 - k), g: top.g * k + below.g * (1 - k), b: top.b * k + below.b * (1 - k), a: 1 };
}
function luminance(c: Rgba): number {
  const f = (x: number) => { const y = x / 255; return y <= 0.03928 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
function contrast(a: Rgba, b: Rgba): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Marks hero text too faint on the light band (see the note above). */
function inkHero(hero: Element, root: Element, purple: boolean): void {
  const walker = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT);
  const seen = new Set<Element>();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || seen.has(el) || !node.textContent?.trim() || el.closest(".pub-hv")) continue;
    seen.add(el);
    const style = getComputedStyle(el);
    // What is behind the text: the background colours above the band.
    const layers: Rgba[] = [];
    let unknown = false;
    for (let a: Element | null = el; a && a !== root; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.backgroundImage && s.backgroundImage !== "none") { unknown = true; break; }
      const c = parseColor(s.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
    }
    if (unknown) continue;
    let bg = BAND;
    for (const layer of [...layers].reverse()) bg = layer.a >= 1 ? layer : over(layer, bg);
    if (luminance(bg) < 0.5) continue; // its own dark card: drawn for it
    const raw = parseColor(style.color);
    if (!raw) continue;
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (Number(style.fontWeight) >= 700 && size >= 18.66);
    if (contrast(over(raw, bg), bg) >= (large ? 3 : 4.5)) continue;
    const control = el.closest("a, button");
    if (control && hero.contains(control)) {
      const cbg = parseColor(getComputedStyle(control).backgroundColor);
      if (!cbg || cbg.a < 0.6) { control.setAttribute("data-pub-ink", "ghost"); continue; }
    }
    const eyebrow = style.textTransform === "uppercase" || parseFloat(style.letterSpacing) >= size * 0.06;
    const role = /^H[1-3]$/.test(el.tagName) || large ? "head" : eyebrow ? (purple ? "accent-purple" : "accent") : "body";
    el.setAttribute("data-pub-ink", role);
  }
}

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
      inkHero(hero, root, pathname.startsWith("/enotary"));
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
