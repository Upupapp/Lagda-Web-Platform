import { ON_LIGHT } from "../../../utils/on-light";
import { Link } from "react-router";
import { useSignedIn } from "../../../hooks/useSignedIn";
import { SAMPLE_PLANS, formatPeso } from "../../../config/pricing.config";
import {
  PricingPageShell, PricingSection, PricingHeading,
  CompareTable, EnotarySeparationNote, PlanCards,
} from "../../../components/pricing/PricingComponents";
import { HeroSplit } from "@/app/components/public/HeroSplit";
import { useMergedSection } from "@/app/components/public/MergedPage";

const GF = { fontFamily: "'Geist', sans-serif" };
const GM = { fontFamily: "'Geist Mono', monospace" };

/** The monthly price the app's Plan & Billing shows for a plan. */
function monthly(id: "personal" | "business"): string {
  const price = SAMPLE_PLANS.find(p => p.id === id)?.price;
  return price ? formatPeso(price.monthly) : "";
}

export function ComparePlans() {
  const asSection = useMergedSection()?.role === "section";
  const signedIn = useSignedIn();
  return (
    <PricingPageShell>
      {/* As a section of a merged page, MergedPage draws a section header in
          place of this hero (components/public/MergedPage.tsx). */}
      {!asSection && (
        <section data-public-hero="" style={{ padding: "64px 0 48px" }}>
          <HeroSplit>
            <p style={{ color: "#0078D4", ...GM, fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12 }}>PLAN COMPARISON</p>
            <h1 style={{ color: "#07111F", ...GF, fontSize: "clamp(26px, 4.5vw, 46px)", fontWeight: 900, lineHeight: 1.1, letterSpacing: "-0.03em", margin: "0 0 16px" }}>
              Compare LAGDA eSignature Plans
            </h1>
            <p style={{ color: "#64748B", ...GF, fontSize: 16, lineHeight: 1.65, maxWidth: 640, margin: "0 auto" }}>
              What each plan includes today. Free is free, always; Personal is {monthly("personal")} a month and Business {monthly("business")} per user a month (test-mode prices, final prices confirmed at launch); Enterprise is coming soon.
            </p>
          </HeroSplit>
        </section>
      )}

      {/* On the merged Pricing page the plan cards are already above. */}
      {!asSection && (
        <PricingSection id="plan-cards">
          <PlanCards />
          <div style={{ marginTop: 24 }}>
            <EnotarySeparationNote />
          </div>
        </PricingSection>
      )}

      <PricingSection id="compare-table" light bordered>
        <PricingHeading eyebrow="Full comparison" id="compare-h2" heading="Feature-by-feature breakdown." />

        {/* Legend */}
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginBottom: 28 }}>
          {[
            { sym: "✓ Included",       col: ON_LIGHT.success },
            { sym: "— Not included",   col: ON_LIGHT.muted },
            { sym: "Coming soon",      col: "#7D5C06" },
          ].map(({ sym, col }) => (
            <span key={sym} style={{ color: col, ...GM, fontSize: 10, display: "flex", alignItems: "center", gap: 4 }}>{sym}</span>
          ))}
        </div>

        <CompareTable />

        <p style={{ color: ON_LIGHT.muted, ...GF, fontSize: 12, lineHeight: 1.65, marginTop: 20 }}>
          This comparison lists only what works in LAGDA today. Enterprise is coming soon and will include everything in Business. A workspace has its owner's plan.
        </p>
      </PricingSection>

      {/* Auth methods detail */}
      <PricingSection id="auth-detail">
        <PricingHeading eyebrow="Authentication" id="auth-h2" heading="Authentication on every plan." sub="Every plan has the same signer authentication today." />
        <div style={{ display: "grid", gap: 12 }} className="auth-grid">
          {[
            { method: "Secure invitation link",               note: "All plans" },
            { method: "Email code for signers",               note: "All plans" },
            { method: "Sign from your LAGDA account",          note: "All plans" },
            { method: "Two-step verification for your account", note: "All plans" },
          ].map(({ method, note }) => (
            <div key={method} style={{ background: "#ffffff", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 10, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, boxShadow: "0 1px 4px rgba(7,17,31,0.07)" }}>
              <span style={{ color: "#334155", ...GF, fontSize: 13 }}>{method}</span>
              <span style={{ color: "#64748B", ...GM, fontSize: 10, flexShrink: 0 }}>{note}</span>
            </div>
          ))}
        </div>
        <style>{`.auth-grid { grid-template-columns: 1fr; max-width: 720px; }`}</style>
        <div style={{ marginTop: 16 }}>
          <Link to="/pricing#authentication-by-plan" style={{ color: "#0078D4", ...GF, fontSize: 14, textDecoration: "none", fontWeight: 600 }}>
            Full authentication by plan guide →
          </Link>
        </div>
      </PricingSection>

      {/* CTA */}
      <PricingSection id="cta" light bordered>
        <div style={{ maxWidth: 600, margin: "0 auto", textAlign: "center" }}>
          <h2 style={{ color: "#07111F", ...GF, fontSize: 28, fontWeight: 800, marginBottom: 14 }}>Ready to get started?</h2>
          <p style={{ color: "#64748B", ...GF, fontSize: 15, lineHeight: 1.65, marginBottom: 28 }}>{signedIn ? "Change your plan in Plan & Billing, or contact sales to discuss your requirements." : "Create a free account or contact sales to discuss your requirements."}</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <Link to={signedIn ? "/app/settings/plan" : "/create-account"} style={{ background: "#0078D4", color: "white", ...GF, fontSize: 14, fontWeight: 700, padding: "12px 28px", borderRadius: 8, textDecoration: "none", minHeight: 44, display: "flex", alignItems: "center" }}>{signedIn ? "Manage your plan" : "Create Free Account"}</Link>
            <Link to="/contact" style={{ background: "#ffffff", color: "#07111F", ...GF, fontSize: 14, fontWeight: 600, padding: "12px 28px", borderRadius: 8, textDecoration: "none", minHeight: 44, display: "flex", alignItems: "center", border: "1px solid rgba(0,0,0,0.14)" }}>Contact Sales</Link>
          </div>
        </div>
      </PricingSection>
    </PricingPageShell>
  );
}
