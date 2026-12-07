// One public page made of several former pages, each kept as a section.
//
// The public site used to give every topic its own page (93 of them), so the
// same subject was told several times across eSignature, Features, Security,
// Pricing and Resources. The pages that overlapped are now sections of one
// page: the first page (the "lead") keeps its hero, a bar of "On this page"
// links follows it, and every other page follows as a section with a short
// header in place of its hero. The old addresses redirect to the matching
// section (router.tsx), so links and bookmarks keep working.
//
// The section pages are the same components as before. They read
// `useMergedSection()` to adapt:
//   • PageHero / GuideHero become a section header (h2) outside the lead.
//   • Pages whose hero is written inline leave it out as a section
//     (`useMergedSection()?.role === "section"`), and the section's `header`
//     from MergedPage is shown instead.
//   • Related-page grids are dropped; the closing CTA and the legal notes are
//     drawn once, by the last section.
//   • Section and heading ids are prefixed with the section's key, so two
//     former pages can never put the same id on one page.

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

const GF = { fontFamily: "'Geist', sans-serif" };
const SERIF = { fontFamily: "'Libre Caslon Display', 'Libre Caslon Text', Georgia, 'Times New Roman', serif" };
const NAVY = "#1b3a66";
const INK = "#14294d";

export interface MergedSectionState {
  /** "lead": the page's first section, which keeps its hero. */
  role: "lead" | "section";
  /** The section's anchor, e.g. "parallel-signing". */
  key: string;
  /** Only the last section draws the closing CTA and legal notes. */
  isLast: boolean;
}

const SectionContext = createContext<MergedSectionState | null>(null);
const NavContext = createContext<{ label: string; items: { id: string; label: string }[] } | null>(null);

export interface LeadHero {
  eyebrow: string;
  heading: string;
  sub: string;
}
const LeadHeroContext = createContext<LeadHero | null>(null);

/**
 * The hero words for a merged page whose lead page's own words describe only
 * part of it (Legal: lawyers and law firms). Null: the lead keeps its words.
 */
export function useLeadHero(): LeadHero | null {
  const s = useContext(SectionContext);
  const hero = useContext(LeadHeroContext);
  return s?.role === "lead" ? hero : null;
}

/** The merged section this component is drawn in, or null on a normal page. */
export function useMergedSection(): MergedSectionState | null {
  return useContext(SectionContext);
}

/** Whether a closing element (CTA, legal note) should be drawn here. */
export function useShowClosing(): boolean {
  const s = useContext(SectionContext);
  return !s || s.isLast;
}

/** An element id, made unique within a merged page. */
export function useMergedId(id: string): string;
export function useMergedId(id: string | undefined): string | undefined;
export function useMergedId(id: string | undefined): string | undefined {
  const s = useContext(SectionContext);
  if (!id || !s) return id;
  return `${s.key}--${id}`;
}

export interface MergedSectionHeaderProps {
  eyebrow: string;
  heading: string;
  sub?: ReactNode;
  id: string;
}

/** The header that stands in for a former page's hero. */
export function MergedSectionHeader({ eyebrow, heading, sub, id }: MergedSectionHeaderProps) {
  return (
    <header className="pub-wrap lg-merged-head" style={{ padding: "64px 24px 8px", maxWidth: 1200, margin: "0 auto" }}>
      <p style={{ color: NAVY, ...GF, fontSize: 12, fontWeight: 600, letterSpacing: "0.14em", textTransform: "uppercase", margin: "0 0 12px" }}>
        {eyebrow}
      </p>
      <h2 id={id} style={{ color: INK, ...SERIF, fontSize: "clamp(28px, 2.8vw, 40px)", fontWeight: 400, lineHeight: 1.12, letterSpacing: "-0.01em", margin: "0 0 12px", maxWidth: 820 }}>
        {heading}
      </h2>
      {sub ? (
        <p style={{ color: "#3D4A63", ...GF, fontSize: 17, lineHeight: 1.65, margin: 0, maxWidth: 720 }}>{sub}</p>
      ) : null}
    </header>
  );
}

/**
 * The "On this page" links. Drawn by the lead's hero (PageHero, PricingHero)
 * or, where the hero is written inline, by the page right after it. Renders
 * nothing outside a merged page's lead.
 */
export function MergedJumpNav() {
  const section = useContext(SectionContext);
  const nav = useContext(NavContext);
  const [current, setCurrent] = useState<string | null>(null);
  // Fixed to the top of the window once scrolled past, until the page's last
  // section ends. (CSS sticky cannot do this: the bar sits inside the lead
  // page's own element, which ends where the second section begins.)
  const [fixed, setFixed] = useState(false);
  const [height, setHeight] = useState(0);
  const slotRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const ids = nav?.items.map((i) => i.id).join("|") ?? "";

  useEffect(() => {
    if (!nav || nav.items.length === 0) return;
    const lastId = nav.items[nav.items.length - 1]!.id;
    let frame = 0;
    const update = () => {
      frame = 0;
      const slot = slotRef.current;
      const bar = barRef.current;
      if (!slot || !bar) return;
      const last = document.getElementById(lastId);
      const below = last ? last.getBoundingClientRect().bottom : 0;
      const h = bar.offsetHeight;
      setHeight(h);
      setFixed(slot.getBoundingClientRect().top < 0 && below > h);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  useEffect(() => {
    if (!nav || typeof IntersectionObserver === "undefined") return;
    const els = nav.items
      .map((i) => document.getElementById(i.id))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) return;
    const visible = new Map<string, number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.set(e.target.id, e.boundingClientRect.top);
          else visible.delete(e.target.id);
        }
        // The topmost section still on screen is the one being read.
        const order = nav.items.map((i) => i.id).filter((id) => visible.has(id));
        setCurrent(order[0] ?? null);
      },
      { rootMargin: "-64px 0px -55% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  if (!section || section.role !== "lead" || !nav) return null;
  return (
    // The slot keeps the bar's place in the page while the bar is fixed.
    <div ref={slotRef} style={{ height: fixed ? height : undefined }}>
    <nav ref={barRef} aria-label={nav.label} className={fixed ? "lg-jump-nav lg-jump-nav-fixed" : "lg-jump-nav"}>
      <div className="pub-wrap lg-jump-nav-inner">
        <span className="lg-jump-nav-title" aria-hidden="true">On this page</span>
        <ul>
          {nav.items.map((item) => (
            <li key={item.id}>
              <a href={`#${item.id}`} aria-current={current === item.id ? "true" : undefined}>
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
    </div>
  );
}

export interface MergedSection {
  /** The anchor, and the key every inner id is prefixed with. */
  id: string;
  /** The link text in "On this page". */
  label: string;
  element: ReactNode;
  /**
   * For a former page whose hero is written inline: the header shown in its
   * place (that page leaves its hero out as a section). Pages using PageHero
   * or GuideHero turn their hero into this header themselves, so leave it out
   * for them.
   */
  header?: Omit<MergedSectionHeaderProps, "id">;
}

export function MergedPage({ label, sections, lead }: { label: string; sections: MergedSection[]; lead?: LeadHero }) {
  const items = sections.map((s) => ({ id: s.id, label: s.label }));
  return (
    <LeadHeroContext.Provider value={lead ?? null}>
    <NavContext.Provider value={{ label, items }}>
      {sections.map((s, i) => (
        <SectionContext.Provider
          key={s.id}
          value={{ role: i === 0 ? "lead" : "section", key: s.id, isLast: i === sections.length - 1 }}
        >
          <div id={s.id} className={i === 0 ? "lg-merged-lead" : "lg-merged-section"}>
            {s.header && i > 0 ? <MergedSectionHeader {...s.header} id={`${s.id}--section-h`} /> : null}
            {s.element}
          </div>
        </SectionContext.Provider>
      ))}
    </NavContext.Provider>
    </LeadHeroContext.Provider>
  );
}
