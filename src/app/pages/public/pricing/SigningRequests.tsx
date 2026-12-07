import { ON_LIGHT } from "../../../utils/on-light";
import { Link } from "react-router";
import {
  PricingPageShell, PricingSection, PricingNotice,
} from "../../../components/pricing/PricingComponents";
import { SIGNING_REQUEST_NOTES } from "./content";
import { IconTile } from "@/app/components/public/LineIcon";
import { HeroSplit } from "@/app/components/public/HeroSplit";
import { useMergedSection } from "@/app/components/public/MergedPage";

const GF = { fontFamily: "'Geist', sans-serif" };
const GM = { fontFamily: "'Geist Mono', monospace" };

function SigningRequestMockup() {
  const txns = [
    { id: "TXN-001", title: "Retainer Agreement — Juan dela Cruz",  status: "COMPLETED",   date: "15 Jul", counted: true },
    { id: "TXN-002", title: "NDA — Northbridge Capital Partners",   status: "IN PROGRESS",  date: "15 Jul", counted: true },
    { id: "TXN-003", title: "Service Agreement — Sofia Navarro",     status: "DRAFT",        date: "14 Jul", counted: false },
    { id: "TXN-004", title: "Employment Contract — Marco Santos",    status: "SENT",         date: "13 Jul", counted: true },
  ];
  const counts = { used: 3, available: null };
  return (
    <div aria-hidden style={{ background: "#ffffff", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 14, overflow: "hidden", maxWidth: 440, width: "100%", boxShadow: "0 4px 16px rgba(7,17,31,0.10), 0 1px 4px rgba(7,17,31,0.05)" }}>
      <div style={{ padding: "12px 16px", borderBottom: "1px solid rgba(0,0,0,0.08)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <p style={{ color: "#07111F", ...GF, fontSize: 12, fontWeight: 700, margin: 0 }}>Signing Requests — July 2026</p>
          <p style={{ color: "#64748B", ...GM, fontSize: 10, margin: "2px 0 0" }}>Northbridge Legal · Business</p>
        </div>
        <div style={{ textAlign: "right" }}>
          <p style={{ color: "#0078D4", ...GM, fontSize: 18, fontWeight: 800, margin: 0 }}>{counts.used}</p>
          <p style={{ color: "#64748B", ...GM, fontSize: 9, margin: 0 }}>SENT THIS PERIOD</p>
        </div>
      </div>
      {txns.map((t, i) => (
        <div key={t.id} style={{ padding: "10px 16px", borderBottom: i < txns.length - 1 ? "1px solid rgba(0,0,0,0.06)" : "none", display: "flex", gap: 10, alignItems: "center" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ color: t.status === "DRAFT" ? ON_LIGHT.muted : "#07111F", ...GF, fontSize: 12, fontWeight: 600, margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.title}</p>
            <p style={{ color: ON_LIGHT.muted, ...GM, fontSize: 9, margin: "2px 0 0" }}>{t.date}</p>
          </div>
          <span style={{ color: t.status === "COMPLETED" ? ON_LIGHT.success : t.status === "DRAFT" ? ON_LIGHT.muted : ON_LIGHT.azure, ...GM, fontSize: 9, fontWeight: 700, flexShrink: 0 }}>{t.status}</span>
          <span style={{ color: t.counted ? "#64748B" : ON_LIGHT.muted, ...GM, fontSize: 9, flexShrink: 0 }}>{t.counted ? "COUNTED" : "NOT COUNTED"}</span>
        </div>
      ))}
      <div style={{ padding: "10px 16px", background: "#f8fafb", display: "flex", justifyContent: "space-between" }}>
        <span style={{ color: ON_LIGHT.muted, ...GM, fontSize: 9 }}>Drafts are not counted until sent</span>
        <span style={{ color: "#0078D4", ...GM, fontSize: 9, fontWeight: 700 }}>3 REQUESTS SENT</span>
      </div>
    </div>
  );
}

export function SigningRequests() {
  const asSection = useMergedSection()?.role === "section";
  return (
    <PricingPageShell>
      {/* As a section of a merged page, MergedPage draws a section header in
          place of this hero (components/public/MergedPage.tsx). */}
      {!asSection && (
        <section data-public-hero="" style={{ padding: "64px 0 48px" }}>
          <HeroSplit>
            <p style={{ color: "#0078D4", ...GM, fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12 }}>SIGNING REQUESTS</p>
            <h1 style={{ color: "#07111F", ...GF, fontSize: "clamp(26px, 4.5vw, 44px)", fontWeight: 900, lineHeight: 1.1, letterSpacing: "-0.03em", margin: "0 0 16px" }}>
              How signing requests are counted.
            </h1>
            <p style={{ color: "#64748B", ...GF, fontSize: 16, lineHeight: 1.65 }}>
              Understanding what counts toward your plan allowance helps you manage your LAGDA workspace effectively.
            </p>
          </HeroSplit>
        </section>
      )}

      <PricingSection id="notes">
        <div style={{ display: "grid", gap: 32 }} className="sr-grid">
          <div>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {SIGNING_REQUEST_NOTES.map(({ icon, title, body }) => (
                <div key={title} style={{ background: "#ffffff", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 12, padding: "16px 20px", display: "flex", gap: 14, boxShadow: "0 1px 4px rgba(7,17,31,0.07)" }}>
                  <IconTile icon={icon} size={36} />
                  <div>
                    <p style={{ color: "#07111F", ...GF, fontSize: 14, fontWeight: 700, margin: "0 0 4px" }}>{title}</p>
                    <p style={{ color: "#64748B", ...GF, fontSize: 13, lineHeight: 1.55, margin: 0 }}>{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <p style={{ color: "#64748B", ...GM, fontSize: 10, fontWeight: 700, letterSpacing: "0.08em" }}>SIGNING REQUEST EXAMPLE</p>
            <SigningRequestMockup />
            <PricingNotice text="This mockup shows illustrative data. Free: 1 document in total. Personal: 50 a month. Business: 200 per user a month." />
          </div>
        </div>
        <style>{`.sr-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } @media (max-width: 800px) { .sr-grid { grid-template-columns: minmax(0, 1fr); } }`}</style>
      </PricingSection>

      <PricingSection id="cta" light bordered>
        <div style={{ maxWidth: 600, margin: "0 auto", textAlign: "center" }}>
          <h2 style={{ color: "#07111F", ...GF, fontSize: 26, fontWeight: 800, marginBottom: 12 }}>Ready to compare plans?</h2>
          <p style={{ color: "#64748B", ...GF, fontSize: 15, lineHeight: 1.65, marginBottom: 24 }}>See what each plan includes, from Free to Business.</p>
          <Link to="/pricing#compare" style={{ background: "#0078D4", color: "white", ...GF, fontSize: 14, fontWeight: 700, padding: "12px 28px", borderRadius: 8, textDecoration: "none", minHeight: 44, display: "inline-flex", alignItems: "center" }}>Compare Plans</Link>
        </div>
      </PricingSection>
    </PricingPageShell>
  );
}
