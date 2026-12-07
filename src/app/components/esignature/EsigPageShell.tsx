import { ON_LIGHT } from "../../utils/on-light";
import { Link } from "react-router";
import {
  LEGAL_NOTE,
  ENOTARY_NOTE,
} from "../../pages/public/esignature/content";
import { PublicSection, PublicHeading } from "../public/PublicKit";
import type {
  PublicSectionProps,
  PublicHeadingProps,
} from "../public/PublicKit";
import { IconTile } from "../public/LineIcon";
import { useSectionHeroVisual } from "../public/useSectionHeroVisual";
import {
  MergedJumpNav, MergedSectionHeader, useMergedSection, useShowClosing, useMergedId, useLeadHero,
} from "../public/MergedPage";

const GF = { fontFamily: "'Geist', sans-serif" };
const GM = { fontFamily: "'Geist Mono', monospace" };
// Headings: Libre Caslon Display (styles/fonts.css), with Georgia behind it.
const SERIF = { fontFamily: "'Libre Caslon Display', 'Libre Caslon Text', Georgia, 'Times New Roman', serif" };
const NAVY = "#1b3a66";
const INK = "#14294d";

// ── Reusable section container ────────────────────────────────────────────────
// Section and heading are the shared public primitives. Kept exported under
// their original names so the 43 pages importing them did not have to change.
export function PageSection(props: PublicSectionProps) {
  return <PublicSection {...props} />;
}

export function SectionHeading(props: PublicHeadingProps) {
  return <PublicHeading {...props} />;
}

// ── Related pages nav ─────────────────────────────────────────────────────────
export function RelatedPages({
  links,
}: {
  links: { label: string; desc: string; path: string }[];
}) {
  // A merged page's sections are the related pages; the grid would only
  // point back at them (components/public/MergedPage.tsx).
  if (useMergedSection()) return null;
  return (
    <section
      style={{ borderTop: "1px solid rgba(27,58,102,0.08)", background: "rgba(255,255,255,0.6)" }}
    >
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "48px 24px" }}>
        <p
          style={{
            color: ON_LIGHT.slate,
            ...GM,
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.1em",
            marginBottom: 20,
          }}
        >
          EXPLORE MORE
        </p>
        <div style={{ display: "grid", gap: 12 }} className="related-grid">
          {links.map((l) => (
            <Link key={l.path} to={l.path} style={{ textDecoration: "none" }}>
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(0,0,0,0.08)",
                  borderRadius: 12,
                  padding: "16px 20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  boxShadow:
                    "0 1px 4px rgba(7,17,31,0.07), 0 0 1px rgba(7,17,31,0.04)",
                  transition: "border-color 0.15s ease, box-shadow 0.15s ease",
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLDivElement).style.borderColor =
                    "rgba(74,154,216,0.6)";
                  (e.currentTarget as HTMLDivElement).style.boxShadow =
                    "0 4px 16px rgba(7,17,31,0.10), 0 1px 4px rgba(7,17,31,0.05)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLDivElement).style.borderColor =
                    "rgba(0,0,0,0.08)";
                  (e.currentTarget as HTMLDivElement).style.boxShadow =
                    "0 1px 4px rgba(7,17,31,0.07), 0 0 1px rgba(7,17,31,0.04)";
                }}
              >
                <div>
                  <p
                    style={{
                      color: "#07111F",
                      ...GF,
                      fontSize: 14,
                      fontWeight: 700,
                      margin: 0,
                    }}
                  >
                    {l.label}
                  </p>
                  <p
                    style={{
                      color: ON_LIGHT.slate,
                      ...GF,
                      fontSize: 13,
                      margin: 0,
                      marginTop: 2,
                    }}
                  >
                    {l.desc}
                  </p>
                </div>
                <span
                  style={{
                    color: ON_LIGHT.azure,
                    ...GF,
                    fontSize: 16,
                    flexShrink: 0,
                  }}
                >
                  →
                </span>
              </div>
            </Link>
          ))}
        </div>
        <style>{`
          .related-grid { grid-template-columns: repeat(2, 1fr); }
          @media (max-width: 640px) { .related-grid { grid-template-columns: 1fr; } }
        `}</style>
      </div>
    </section>
  );
}

// ── Page-level final CTA ──────────────────────────────────────────────────────
export function PageCTA({
  heading,
  sub,
  primaryLabel,
  primaryPath,
  secondaryLabel,
  secondaryPath,
}: {
  heading: string;
  sub?: string;
  primaryLabel: string;
  primaryPath: string;
  secondaryLabel?: string;
  secondaryPath?: string;
}) {
  // On a merged page, only the last section closes the page.
  if (!useShowClosing()) return null;
  return (
    <section
      style={{
        borderTop: "1px solid rgba(27,58,102,0.08)",
        background: "rgba(255,255,255,0.55)",
      }}
    >
      <div
        style={{
          maxWidth: 720,
          margin: "0 auto",
          padding: "72px 24px",
          textAlign: "center",
        }}
      >
        <h2
          style={{
            color: INK,
            ...SERIF,
            fontSize: "clamp(27px, 3.8vw, 40px)",
            fontWeight: 400,
            lineHeight: 1.15,
            margin: 0,
            marginBottom: sub ? 14 : 26,
            letterSpacing: "-0.01em",
          }}
        >
          {heading}
        </h2>
        {sub && (
          <p
            style={{
              color: "#475569",
              ...GF,
              fontSize: 17,
              lineHeight: 1.7,
              margin: "0 auto 28px",
              maxWidth: 540,
            }}
          >
            {sub}
          </p>
        )}
        <div
          style={{
            display: "flex",
            gap: 12,
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
          <Link
            to={primaryPath}
            style={{
              background: NAVY,
              color: "white",
              padding: "13px 28px",
              borderRadius: 999,
              ...GF,
              fontSize: 15,
              fontWeight: 600,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              boxShadow: "0 12px 24px -14px rgba(27,58,102,0.8)",
              transition: "background-color 0.15s ease, transform 0.15s ease",
              minHeight: 46,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = INK;
              e.currentTarget.style.transform = "translateY(-1px)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = NAVY;
              e.currentTarget.style.transform = "";
            }}
          >
            {primaryLabel}
          </Link>
          {secondaryLabel && secondaryPath && (
            <Link
              to={secondaryPath}
              style={{
                background: "#ffffff",
                color: "#07111F",
                border: "1px solid rgba(0,0,0,0.12)",
                padding: "13px 24px",
                borderRadius: 12,
                ...GF,
                fontSize: 15,
                fontWeight: 600,
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                transition: "background 0.15s ease, border-color 0.15s ease",
                minHeight: 44,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "#f8fafb";
                e.currentTarget.style.borderColor = "rgba(0,0,0,0.2)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "#ffffff";
                e.currentTarget.style.borderColor = "rgba(0,0,0,0.12)";
              }}
            >
              {secondaryLabel}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

// ── Legal responsibility notice ───────────────────────────────────────────────
export function LegalNote({ showEnotary }: { showEnotary?: boolean }) {
  // Once per merged page, at its end.
  if (!useShowClosing()) return null;
  return (
    <div
      style={{
        background: "rgba(255,255,255,0.7)",
        borderTop: "1px solid rgba(27,58,102,0.08)",
        padding: "20px 24px",
      }}
    >
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <p
          style={{
            color: "#475569",
            ...GF,
            fontSize: 12.5,
            lineHeight: 1.65,
            margin: 0,
            marginBottom: showEnotary ? 8 : 0,
          }}
        >
          {LEGAL_NOTE}
        </p>
        {showEnotary && (
          <p
            style={{
              color: "#5b6b7f",
              ...GF,
              fontSize: 12.5,
              lineHeight: 1.65,
              margin: 0,
            }}
          >
            {ENOTARY_NOTE}
          </p>
        )}
      </div>
    </div>
  );
}

// ── Feature card ──────────────────────────────────────────────────────────────
export function FeatureCard({
  icon,
  title,
  desc,
}: {
  icon: string;
  title: string;
  desc: string;
}) {
  return (
    <div
      style={{
        background: "#ffffff",
        border: "1px solid rgba(0,0,0,0.08)",
        borderRadius: 14,
        padding: "20px 20px 18px",
        boxShadow: "0 1px 4px rgba(7,17,31,0.07), 0 0 1px rgba(7,17,31,0.04)",
      }}
    >
      <IconTile icon={icon} size={44} style={{ marginBottom: 14 }} />
      <p
        style={{
          color: "#07111F",
          ...GF,
          fontSize: 14,
          fontWeight: 700,
          margin: 0,
          marginBottom: 6,
        }}
      >
        {title}
      </p>
      <p
        style={{
          color: ON_LIGHT.slate,
          ...GF,
          fontSize: 13,
          lineHeight: 1.55,
          margin: 0,
        }}
      >
        {desc}
      </p>
    </div>
  );
}

// ── Page hero ─────────────────────────────────────────────────────────────────
export function PageHero({
  eyebrow,
  headingId,
  heading,
  sub,
  children,
  gradient,
  visual,
}: {
  eyebrow: string;
  headingId: string;
  heading: string;
  sub: string;
  children?: React.ReactNode;
  gradient?: string;
  // Right-column picture; stacked under the words on narrow screens.
  // Omitted, the page's section picture (useSectionHeroVisual); null, none.
  visual?: React.ReactNode;
}) {
  // No picture passed: the page's own section picture, if it has one.
  const auto = useSectionHeroVisual();
  const picture = visual === undefined ? auto : visual;
  const merged = useMergedSection();
  const sectionHeadingId = useMergedId(headingId);
  // The lead of a merged page may carry words for the whole page.
  const words = useLeadHero() ?? { eyebrow, heading, sub };
  // A later section of a merged page: a section header, not a second hero.
  if (merged?.role === "section") {
    return (
      <>
        <MergedSectionHeader eyebrow={words.eyebrow} heading={words.heading} sub={words.sub} id={sectionHeadingId} />
        {children ? <div className="pub-wrap" style={{ maxWidth: 1200, margin: "0 auto", padding: "16px 24px 0" }}>{children}</div> : null}
      </>
    );
  }
  return (
    <>
    <section
      aria-labelledby={headingId}
      data-public-hero=""
      style={{ position: "relative", overflow: "hidden" }}
    >
      {/* A soft white glow behind the words, over the hero band's waves. */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 0,
          pointerEvents: "none",
          background:
            gradient ??
            "radial-gradient(ellipse 62% 78% at 24% 42%, rgba(255,255,255,0.78) 0%, rgba(255,255,255,0.35) 46%, rgba(255,255,255,0) 72%)",
        }}
      />
      {/* The public content width, words left and picture right
          (.pub-wrap, .pub-hero-split in styles/public-shell.css). */}
      <div
        className="pub-wrap pub-hero-split"
        data-single={picture ? undefined : ""}
        style={{ position: "relative", zIndex: 1 }}
      >
        <div className="pub-hero-split-text">
          <p
            style={{
              color: NAVY,
              ...GF,
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              marginBottom: 16,
            }}
          >
            {words.eyebrow}
          </p>
          <h1
            id={headingId}
            style={{
              color: INK,
              ...SERIF,
              fontSize: "clamp(32px, 3.4vw, 52px)",
              fontWeight: 400,
              lineHeight: 1.08,
              margin: 0,
              marginBottom: 18,
              letterSpacing: "-0.015em",
            }}
          >
            {words.heading}
          </h1>
          <p
            style={{
              color: "#3D4A63",
              ...GF,
              fontSize: "clamp(16px, 1.25vw, 18px)",
              lineHeight: 1.65,
              margin: 0,
              marginBottom: children ? 30 : 0,
              maxWidth: 620,
            }}
          >
            {words.sub}
          </p>
          {children}
        </div>
        {picture ? <div className="pub-hero-split-visual">{picture}</div> : null}
      </div>
    </section>
    {/* The lead of a merged page: its "On this page" links. */}
    <MergedJumpNav />
    </>
  );
}

// ── Availability badge ────────────────────────────────────────────────────────
export function AvailBadge({
  tier,
}: {
  tier: "Core" | "Advanced" | "Enterprise" | "Planned";
}) {
  const configs = {
    Core: {
      bg: "rgba(34,197,94,0.1)",
      border: "rgba(34,197,94,0.3)",
      color: ON_LIGHT.success,
      label: "Available",
    },
    Advanced: {
      bg: "rgba(0,120,212,0.1)",
      border: "rgba(0,120,212,0.3)",
      color: ON_LIGHT.azure,
      label: "Plan dependent",
    },
    Enterprise: {
      bg: "rgba(201,150,12,0.1)",
      border: "rgba(201,150,12,0.3)",
      color: ON_LIGHT.gold,
      label: "Enterprise",
    },
    Planned: {
      bg: "rgba(100,116,139,0.1)",
      border: "rgba(100,116,139,0.3)",
      color: ON_LIGHT.slate,
      label: "Planned",
    },
  };
  const c = configs[tier];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        background: c.bg,
        border: `1px solid ${c.border}`,
        color: c.color,
        borderRadius: 999,
        padding: "2px 8px",
        ...GM,
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: "0.06em",
        flexShrink: 0,
      }}
    >
      {c.label}
    </span>
  );
}

// ── Page shell with sub-nav ───────────────────────────────────────────────────
export function EsigPageShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
    </>
  );
}
