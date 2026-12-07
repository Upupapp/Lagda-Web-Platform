import { ON_LIGHT } from "../../../utils/on-light";
import { Link } from "react-router";
import {
  PricingPageShell, PricingSection, PricingHeading,
} from "../../../components/pricing/PricingComponents";
import { IconTile } from "@/app/components/public/LineIcon";
import { HeroSplit } from "@/app/components/public/HeroSplit";
import { useMergedSection } from "@/app/components/public/MergedPage";

const GF = { fontFamily: "'Geist', sans-serif" };
const GM = { fontFamily: "'Geist Mono', monospace" };

const TEMPLATE_DIMENSIONS = [
  { icon: "📑", title: "Templates (Free: 3, blank only)", free: true,  personal: true,  business: true,  enterprise: true  },
  { icon: "✨", title: "Ready-made templates",            free: false, personal: true,  business: true,  enterprise: true  },
  { icon: "🤖", title: "LAGDA Chatbot",                   free: false, personal: true,  business: true,  enterprise: true  },
  { icon: "🎨", title: "Your logo and colours",           free: false, personal: true,  business: true,  enterprise: true  },
  { icon: "🏢", title: "Shared with your team",           free: false, personal: false, business: true,  enterprise: true  },
  { icon: "🔒", title: "Template administrator role",     free: false, personal: false, business: true,  enterprise: true  },
  { icon: "👥", title: "Participant-role placeholders",   free: true,  personal: true,  business: true,  enterprise: true  },
];

const TEMPLATE_USES = [
  { title: "Engagement letter",    desc: "Professional services engagement template with variable client details." },
  { title: "Employee onboarding",  desc: "Multi-document onboarding packet with sequential participant flow." },
  { title: "Vendor agreement",     desc: "Vendor or supplier agreement with configurable participants and authentication." },
  { title: "Lease workflow",        desc: "Property lease with tenant, lessor, and witness participant roles." },
  { title: "Internal approval",    desc: "Department approval template with sequential routing." },
  { title: "Client acknowledgment",desc: "Service acknowledgment with client and staff countersign." },
];

export function TemplatesByPlan() {
  const asSection = useMergedSection()?.role === "section";
  return (
    <PricingPageShell>
      {/* As a section of a merged page, MergedPage draws a section header in
          place of this hero (components/public/MergedPage.tsx). */}
      {!asSection && (
        <section data-public-hero="" style={{ padding: "64px 0 48px" }}>
          <HeroSplit>
            <p style={{ color: "#0078D4", ...GM, fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12 }}>TEMPLATES BY PLAN</p>
            <h1 style={{ color: "#07111F", ...GF, fontSize: "clamp(26px, 4.5vw, 44px)", fontWeight: 900, lineHeight: 1.1, letterSpacing: "-0.03em", margin: "0 0 16px" }}>
              Template access by plan.
            </h1>
            <p style={{ color: "#64748B", ...GF, fontSize: 16, lineHeight: 1.65 }}>
              A LAGDA template is a reusable document workflow that may retain document files, fields, participant roles, routing, authentication rules, and branding.
            </p>
          </HeroSplit>
        </section>
      )}

      <PricingSection id="what-is-template" light bordered>
        <div style={{ maxWidth: 720, margin: 0 }}>
          <PricingHeading eyebrow="What is a template?" id="def-h2" heading="A template is a reusable workflow, not just a file." sub="Unlike a stored document, a LAGDA template preserves the full workflow configuration — participant roles, routing order, authentication requirements, field placement, and branding." />
          <p style={{ color: "#64748B", ...GF, fontSize: 14, lineHeight: 1.65 }}>
            When you use a template to start a new transaction, a new copy of the document is prepared with the template's configuration pre-applied. You can adjust participant details without changing the underlying template.
          </p>
        </div>
      </PricingSection>

      <PricingSection id="availability">
        <PricingHeading eyebrow="Availability" id="avail-h2" heading="Template access across plans." />
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 520 }} aria-label="Template availability by plan">
            <thead>
              <tr style={{ borderBottom: "1px solid rgba(0,0,0,0.1)" }}>
                <th style={{ textAlign: "left", padding: "10px 16px 10px 0", color: "#64748B", ...GF, fontSize: 13, fontWeight: 600, width: "50%" }}>Template feature</th>
                <th style={{ textAlign: "center", padding: "10px 12px", color: "#334155", ...GF, fontSize: 12, fontWeight: 700 }}>Free</th>
                <th style={{ textAlign: "center", padding: "10px 12px", color: "#334155", ...GF, fontSize: 12, fontWeight: 700 }}>Personal</th>
                <th style={{ textAlign: "center", padding: "10px 12px", color: "#0078D4", ...GF, fontSize: 12, fontWeight: 700 }}>Business</th>
                <th style={{ textAlign: "center", padding: "10px 12px", color: "#64748B", ...GF, fontSize: 12, fontWeight: 700 }}>Enterprise<span style={{ display: "block", ...GM, fontSize: 9, color: "#7D5C06" }}>COMING SOON</span></th>
              </tr>
            </thead>
            <tbody>
              {TEMPLATE_DIMENSIONS.map(({ icon, title, free, personal, business, enterprise }) => (
                <tr key={title} style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                  <td style={{ padding: "10px 16px 10px 0", color: "#334155", ...GF, fontSize: 13 }}>
                    <IconTile icon={icon} size={26} style={{ marginRight: 10, verticalAlign: "middle" }} />{title}
                  </td>
                  <td style={{ textAlign: "center", padding: "10px 12px" }}>
                    {free ? <span style={{ color: ON_LIGHT.success }}>✓</span> : <span style={{ color: ON_LIGHT.muted }}>—</span>}
                  </td>
                  <td style={{ textAlign: "center", padding: "10px 12px" }}>
                    {personal ? <span style={{ color: ON_LIGHT.success }}>✓</span> : <span style={{ color: ON_LIGHT.muted }}>—</span>}
                  </td>
                  <td style={{ textAlign: "center", padding: "10px 12px", background: "rgba(0,120,212,0.04)" }}>
                    {business ? <span style={{ color: ON_LIGHT.success }}>✓</span> : <span style={{ color: ON_LIGHT.muted }}>—</span>}
                  </td>
                  <td style={{ textAlign: "center", padding: "10px 12px" }}>
                    {enterprise ? <span style={{ color: ON_LIGHT.success }}>✓</span> : <span style={{ color: ON_LIGHT.muted }}>—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ color: ON_LIGHT.muted, ...GF, fontSize: 12, marginTop: 12 }}>
          Free holds 3 blank templates; Personal 25; Business unlimited, shared with the team.
        </p>
      </PricingSection>

      <PricingSection id="examples" light bordered>
        <PricingHeading eyebrow="Example uses" id="ex-h2" heading="Common template scenarios." center />
        <div style={{ display: "grid", gap: 12, maxWidth: 900, margin: 0 }} className="ex-grid">
          {TEMPLATE_USES.map(({ title, desc }) => (
            <div key={title} style={{ background: "#ffffff", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 10, padding: "14px 18px", boxShadow: "0 1px 4px rgba(7,17,31,0.06)" }}>
              <p style={{ color: "#07111F", ...GF, fontSize: 13, fontWeight: 700, margin: "0 0 4px" }}>{title}</p>
              <p style={{ color: "#64748B", ...GF, fontSize: 13, margin: 0, lineHeight: 1.5 }}>{desc}</p>
            </div>
          ))}
        </div>
        <style>{`.ex-grid { grid-template-columns: repeat(2, 1fr); } @media (max-width: 640px) { .ex-grid { grid-template-columns: 1fr; } }`}</style>
      </PricingSection>

      <PricingSection id="cta">
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <h2 style={{ color: "#07111F", ...GF, fontSize: 24, fontWeight: 800, margin: "0 0 8px" }}>Explore templates in the product.</h2>
            <p style={{ color: "#64748B", ...GF, fontSize: 14, margin: 0 }}>See how templates are built, shared, and managed across your workspace.</p>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link to="/features#templates" style={{ background: "#0078D4", color: "white", ...GF, fontSize: 14, fontWeight: 700, padding: "11px 24px", borderRadius: 8, textDecoration: "none", minHeight: 44, display: "flex", alignItems: "center" }}>Explore Templates</Link>
            <Link to="/pricing#compare" style={{ background: "#ffffff", color: "#07111F", ...GF, fontSize: 14, fontWeight: 600, padding: "11px 24px", borderRadius: 8, textDecoration: "none", minHeight: 44, display: "flex", alignItems: "center", border: "1px solid rgba(0,0,0,0.14)" }}>Compare Plans</Link>
          </div>
        </div>
      </PricingSection>
    </PricingPageShell>
  );
}
