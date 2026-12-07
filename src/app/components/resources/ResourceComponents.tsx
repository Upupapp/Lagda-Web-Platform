import { Link, useLocation } from "react-router";
import { RESOURCES_SUBNAV, EDU_DISCLAIMER } from "../../pages/public/resources/content";
import {
  LayoutDashboard, CircleHelp, BookOpen, Scale, FileCheck2, KeyRound, LayoutTemplate, ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { SectionTabs } from "../public/SectionTabs";
import { PublicSection, PublicHeading } from "../public/PublicKit";
import type { PublicSectionProps, PublicHeadingProps } from "../public/PublicKit";
import { IconTile } from "@/app/components/public/LineIcon";
import { HeroSplit } from "../public/HeroSplit";
import { MergedJumpNav, MergedSectionHeader, useMergedId, useMergedSection, useShowClosing } from "../public/MergedPage";

const GF = { fontFamily: "'Geist', sans-serif" };
const GM = { fontFamily: "'Geist Mono', monospace" };

// ── Resources sub-nav ─────────────────────────────────────────────────────────
const RESOURCE_ICONS: Record<string, LucideIcon> = {
  "/resources": LayoutDashboard,
  "/resources/faq": CircleHelp,
  "/resources/guides": BookOpen,
  "/resources/legal-framework": Scale,
  "/resources/document-verification-guide": FileCheck2,
  "/resources/authentication-guide": KeyRound,
  "/resources/templates-guide": LayoutTemplate,
  "/resources/security-guide": ShieldCheck,
};

export function ResourcesSubNav() {
  const { pathname } = useLocation();
  return (
    <SectionTabs
      label="Resources navigation"
      tabs={RESOURCES_SUBNAV.map(({ label, path }) => ({
        key: path,
        label,
        to: path,
        icon: RESOURCE_ICONS[path] ?? BookOpen,
        active: pathname === path || (path !== "/resources" && pathname.startsWith(path + "/")),
      }))}
    />
  );
}

export function ResourcesPageShell({ children }: { children: React.ReactNode }) {
  // A section of a merged page is as tall as its content.
  const merged = useMergedSection();
  return (
    <div style={{ background: "#ffffff", minHeight: merged ? undefined : "100vh", color: "#07111F", ...GF }}>
      {children}
    </div>
  );
}

// ── Guide reading layout (narrow centered) ────────────────────────────────────
export function GuideLayout({ hero, children }: { hero: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      {hero}
      {/* The reading column starts at the hero's left edge (.pub-wrap). */}
      <div className="pub-wrap" style={{ paddingBottom: 80 }}>
        <div style={{ maxWidth: 780 }}>
          {children}
        </div>
      </div>
    </>
  );
}

export function GuideHero({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  const merged = useMergedSection();
  const headingId = useMergedId("guide-h");
  // A later section of a merged page: a section header, not a second hero.
  if (merged?.role === "section") {
    return <MergedSectionHeader eyebrow={eyebrow} heading={title} sub={sub} id={headingId} />;
  }
  return (
    <>
    <section data-public-hero="" style={{ padding: "64px 0 48px" }}>
      <HeroSplit>
        <p style={{ color: "#0B3981", ...GM, fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12 }}>{eyebrow}</p>
        <h1 style={{ color: "#07111F", ...GF, fontSize: "clamp(32px, 3.4vw, 52px)", fontWeight: 900, lineHeight: 1.08, letterSpacing: "-0.02em", margin: "0 0 16px" }}>{title}</h1>
        <p style={{ color: "#3D4A63", ...GF, fontSize: 17, lineHeight: 1.65, margin: 0, maxWidth: 620 }}>{sub}</p>
      </HeroSplit>
    </section>
    <MergedJumpNav />
    </>
  );
}

export function GuideSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  // Unique when the guide is a section of a merged page.
  const sectionId = useMergedId(id);
  return (
    <section id={sectionId} style={{ paddingTop: 40, paddingBottom: 16, borderTop: "1px solid rgba(0,0,0,0.06)", marginTop: 32 }}>
      <h2 id={`${sectionId}-h`} style={{ color: "#07111F", ...GF, fontSize: "clamp(18px, 3vw, 24px)", fontWeight: 800, margin: "0 0 16px", letterSpacing: "-0.01em" }}>{title}</h2>
      {children}
    </section>
  );
}

export function GuidePara({ children }: { children: React.ReactNode }) {
  return <p style={{ color: "#334155", ...GF, fontSize: 15, lineHeight: 1.75, margin: "0 0 14px" }}>{children}</p>;
}

export function GuideCallout({ label, text, color = "#0078D4" }: { label?: string; text: string; color?: string }) {
  return (
    <div style={{ background: `rgba(${color === "#DC2626" ? "220,38,38" : color === "#B45309" ? "180,83,9" : "0,120,212"},0.06)`, border: `1px solid rgba(${color === "#DC2626" ? "220,38,38" : color === "#B45309" ? "180,83,9" : "0,120,212"},0.2)`, borderRadius: 10, padding: "14px 18px", margin: "16px 0" }}>
      {label && <p style={{ color, ...GM, fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", marginBottom: 6 }}>{label}</p>}
      <p style={{ color: "#334155", ...GF, fontSize: 14, lineHeight: 1.6, margin: 0 }}>{text}</p>
    </div>
  );
}

export function GuideList({ items }: { items: string[] }) {
  return (
    <ul style={{ padding: "0 0 0 20px", margin: "0 0 14px" }}>
      {items.map((item) => (
        <li key={item} style={{ color: "#334155", ...GF, fontSize: 14, lineHeight: 1.7, marginBottom: 4 }}>{item}</li>
      ))}
    </ul>
  );
}

export function EduDisclaimer() {
  // Once per merged page, at its end.
  if (!useShowClosing()) return null;
  return (
    <div style={{ background: "#f8fafb", border: "1px solid rgba(0,0,0,0.07)", borderRadius: 10, padding: "14px 18px", marginTop: 32 }}>
      <p style={{ color: "#64748B", ...GF, fontSize: 12, lineHeight: 1.65, margin: 0 }}>
        <strong style={{ color: "#334155", fontWeight: 600 }}>Educational information:</strong> {EDU_DISCLAIMER}
      </p>
    </div>
  );
}

// ── Resource card ─────────────────────────────────────────────────────────────
export function ResourceCard({ icon, title, desc, path, category, audience }: { icon: string; title: string; desc: string; path: string; category: string; audience: string }) {
  return (
    <Link to={path} style={{ textDecoration: "none" }}>
      <div style={{
        background: "#ffffff", border: "1px solid rgba(0,0,0,0.08)",
        borderRadius: 12, padding: "18px 20px", height: "100%",
        display: "flex", flexDirection: "column", gap: 8,
        transition: "border-color 0.15s ease, box-shadow 0.15s ease",
        boxShadow: "0 1px 4px rgba(7,17,31,0.07)",
      }}
        onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(0,120,212,0.35)"; e.currentTarget.style.boxShadow = "0 4px 16px rgba(7,17,31,0.10)"; }}
        onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; e.currentTarget.style.boxShadow = "0 1px 4px rgba(7,17,31,0.07)"; }}
      >
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <IconTile icon={icon} size={44} />
          <span style={{ color: "#0078D4", ...GM, fontSize: 9, fontWeight: 700, letterSpacing: "0.08em" }}>{category.toUpperCase()}</span>
        </div>
        <p style={{ color: "#07111F", ...GF, fontSize: 15, fontWeight: 700, margin: 0 }}>{title}</p>
        <p style={{ color: "#64748B", ...GF, fontSize: 13, margin: 0, lineHeight: 1.5, flex: 1 }}>{desc}</p>
        <p style={{ color: "#94A3B8", ...GM, fontSize: 9, margin: 0 }}>For: {audience}</p>
      </div>
    </Link>
  );
}

// ── FAQ accordion (reused from pricing but standalone) ────────────────────────
// Shared with Pricing — the two copies were character-identical.
export { FaqAccordion } from "../public/PublicKit";

export function ResourcesSection(props: PublicSectionProps) {
  return <PublicSection {...props} />;
}

export function ResourcesHeading(props: PublicHeadingProps) {
  return <PublicHeading {...props} />;
}

