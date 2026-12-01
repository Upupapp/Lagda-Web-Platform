import { Link } from "react-router";
import { FeaturesPageShell } from "../../../components/features/FeaturesSubNav";
import {
  PageHero, PageSection, SectionHeading, RelatedPages, LegalNote,
} from "../../../components/esignature/EsigPageShell";
import { AccountPageCTA } from "../../../components/shell/AccountPageCTA";
import { useAccountCta } from "../../../hooks/useSignedIn";
import { OVERVIEW_CAPABILITIES } from "./content";
import { IconTile } from "@/app/components/public/LineIcon";
import { FeaturesHeroVisual } from "@/app/components/public/SectionHeroVisuals";

const GF = { fontFamily: "'Geist', sans-serif" };
const GM = { fontFamily: "'Geist Mono', monospace" };

// ── Transaction lifecycle strip ────────────────────────────────────────────────
function LifecycleStrip() {
  const steps = [
    { icon: "📄", label: "Prepare", sub: "Upload & configure" },
    { icon: "👥", label: "Assign",  sub: "Add participants" },
    { icon: "📤", label: "Send",    sub: "Invite to sign" },
    { icon: "🔑", label: "Auth",    sub: "Verify identity" },
    { icon: "✍️", label: "Sign",   sub: "Adopt signature" },
    { icon: "📋", label: "Record",  sub: "Audit trail" },
    { icon: "✅", label: "Complete",sub: "All parties done" },
    { icon: "🔍", label: "Verify",  sub: "Confirm document" },
  ];
  return (
    <div style={{ overflowX: "auto", scrollbarWidth: "none" }}>
      <div style={{ display: "flex", gap: 0, minWidth: "max-content" }}>
        {steps.map((s, i) => (
          <div key={s.label} style={{ display: "flex", alignItems: "center" }}>
            <div style={{ textAlign: "center", padding: "12px 14px" }}>
              <IconTile icon={s.icon} size={40} style={{ marginBottom: 8 }} />
              <p style={{ color: "#07111F", ...GF, fontSize: 12, fontWeight: 700, margin: 0 }}>{s.label}</p>
              <p style={{ color: "#64748B", ...GM, fontSize: 10, margin: "2px 0 0" }}>{s.sub}</p>
            </div>
            {i < steps.length - 1 && (
              <div aria-hidden style={{ width: 24, height: 1, background: "rgba(0,120,212,0.4)", flexShrink: 0 }} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Capability map grid ────────────────────────────────────────────────────────
function CapabilityMap({ group }: { group: string }) {
  const caps = OVERVIEW_CAPABILITIES.filter((c) => c.group === group);
  return (
    <div style={{ display: "grid", gap: 12 }} className="cap-map-grid">
      {caps.map((c) => (
        <Link key={c.path} to={c.path} style={{ textDecoration: "none" }}>
          <div style={{
            background: "#ffffff",
            border: "1px solid rgba(0,0,0,0.08)",
            borderRadius: 12, padding: "16px 18px",
            boxShadow: "0 1px 4px rgba(7,17,31,0.07), 0 0 1px rgba(7,17,31,0.04)",
            transition: "border-color 0.15s ease, box-shadow 0.15s ease",
          }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(0,120,212,0.35)"; e.currentTarget.style.boxShadow = "0 4px 16px rgba(7,17,31,0.10), 0 1px 4px rgba(7,17,31,0.05)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; e.currentTarget.style.boxShadow = "0 1px 4px rgba(7,17,31,0.07), 0 0 1px rgba(7,17,31,0.04)"; }}
          >
            <IconTile icon={c.icon} size={40} style={{ marginBottom: 12 }} />
            <p style={{ color: "#07111F", ...GF, fontSize: 13, fontWeight: 700, margin: 0, marginBottom: 4 }}>{c.title}</p>
            <p style={{ color: "#64748B", ...GF, fontSize: 12, lineHeight: 1.5, margin: 0 }}>{c.desc}</p>
          </div>
        </Link>
      ))}
      <style>{`.cap-map-grid { grid-template-columns: repeat(2, 1fr); } @media (max-width: 560px) { .cap-map-grid { grid-template-columns: 1fr; } }`}</style>
    </div>
  );
}

export function FeaturesOverview() {
  const account = useAccountCta();
  return (
    <FeaturesPageShell>
      <PageHero
        eyebrow="Features"
        headingId="feat-h1"
        heading="Everything needed to move a document from preparation to verification."
        sub="LAGDA eSignature combines document preparation, participant management, routing, authentication, audit evidence, verification, templates, and team controls — designed for Philippine professionals and organizations."
        visual={<FeaturesHeroVisual />}
      >
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Link to="/esignature/core-workflow" style={{ background: "#0078D4", color: "white", padding: "12px 24px", borderRadius: 10, ...GF, fontSize: 14, fontWeight: 700, textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: 44 }}>
            Explore Core Workflow →
          </Link>
          <Link to={account.path} style={{ background: "#ffffff", color: "#07111F", border: "1px solid rgba(0,0,0,0.12)", padding: "12px 20px", borderRadius: 10, ...GF, fontSize: 14, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: 44 }}>
            {account.label}
          </Link>
        </div>
      </PageHero>

      {/* Lifecycle */}
      <PageSection id="lifecycle" light bordered>
        <SectionHeading eyebrow="Transaction lifecycle" id="lifecycle-h2" heading="From preparation to verification — every step in one place." sub="LAGDA guides each document through a complete, auditable workflow." />
        <LifecycleStrip />
      </PageSection>

      {/* Core Workflow */}
      <PageSection id="core-workflow">
        <SectionHeading eyebrow="Core Workflow" id="core-h2" heading="Prepare. Route. Sign." sub="The four foundational pages covering how documents are prepared and routed to participants." />
        <CapabilityMap group="Core Workflow" />
      </PageSection>

      {/* Trust & Evidence */}
      <PageSection id="trust-evidence" light bordered>
        <SectionHeading eyebrow="Trust & Evidence" id="trust-h2" heading="Authenticate. Record. Verify." sub="How LAGDA helps increase confidence in who acted, when they acted, and what they signed." />
        <CapabilityMap group="Trust & Evidence" />
      </PageSection>

      {/* Productivity */}
      <PageSection id="productivity">
        <SectionHeading eyebrow="Productivity" id="prod-h2" heading="Build once. Reuse every time." sub="Templates, contacts, branding, and notifications help organizations work with documents repeatedly." />
        <CapabilityMap group="Productivity" />
      </PageSection>

      {/* Team & Scale */}
      <PageSection id="team-scale" light bordered>
        <SectionHeading eyebrow="Team & Scale" id="team-h2" heading="Workspaces, storage, and enterprise integrations." sub="Controls for organizations that send documents at volume — across teams, clients, and systems." />
        <CapabilityMap group="Team & Scale" />
      </PageSection>

      {/* Capability note */}
      <PageSection id="capability-note">
        <div style={{ maxWidth: 720, margin: "0 auto", textAlign: "center" }}>
          <p style={{ color: "#64748B", ...GM, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", marginBottom: 16 }}>CAPABILITY NOTE</p>
          <p style={{ color: "#334155", ...GF, fontSize: 15, lineHeight: 1.7, margin: 0 }}>
            Some capabilities are available on all plans. Others depend on the plan selected or are designed for enterprise organizations. Look for availability labels on each feature page. Contact Sales to discuss enterprise requirements.
          </p>
        </div>
      </PageSection>

      <RelatedPages links={[
        { label: "eSignature Overview",  desc: "The complete eSignature product section", path: "/esignature" },
        { label: "Security Overview",    desc: "How LAGDA protects documents and evidence", path: "/security" },
        { label: "View Plans",           desc: "Compare plans and capabilities by tier", path: "/pricing" },
      ]} />

      <AccountPageCTA
        heading="Start with LAGDA eSignature today."
        sub="Create a free account or explore the Core Workflow to see LAGDA in action."
        primaryLabel="Create Free Account"
        primaryPath="/create-account"
        secondaryLabel="Explore Core Workflow"
        secondaryPath="/esignature/core-workflow"
        signedInSub="Go to your dashboard or explore the Core Workflow to see LAGDA in action."
      />

      <LegalNote showEnotary />
    </FeaturesPageShell>
  );
}
