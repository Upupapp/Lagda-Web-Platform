// Centralized navigation and footer data.
// All path-based navigation derives from these definitions.
// PublicHeader and MobileDrawer read TOP_NAV; PublicFooter reads FOOTER_COLUMNS.

import { ENOTARY_DIRECTORY_PATH } from "./enotary-directory";

export interface NavItem {
  label: string;
  path: string;
  description: string;
  isComingSoon?: boolean;
}

export interface NavSection {
  id: string;
  label: string;
  path: string;
  matchPrefix: string;
  badge?: string;
  isComingSoon?: boolean;
  accent: "azure" | "burgundy";
  menuTitle: string;
  menuDescription: string;
  menuCtaLabel: string;
  menuCtaNote?: string;
  items: NavItem[];
}

// Six sections; each menu lists only pages that are truly different (four at
// most). Topics that several pages used to repeat are sections of one page
// now (components/public/MergedPage.tsx), and their old addresses redirect
// there (MERGED_REDIRECTS in router.tsx). Pricing has no menu: it opens the
// plans page, which holds the comparison, the limits and the FAQ.
export const TOP_NAV: NavSection[] = [
  {
    id: "esignature",
    label: "eSignature",
    path: "/esignature",
    matchPrefix: "/esignature",
    accent: "azure",
    menuTitle: "LAGDA eSignature",
    menuDescription: "Send, sign, track, and verify documents online.",
    menuCtaLabel: "Explore eSignature",
    items: [
      { label: "How it works",         path: "/esignature/core-workflow",          description: "Prepare, send, sign and verify, step by step." },
      { label: "All features",         path: "/features",                           description: "Every capability on one page, by topic." },
      { label: "Verification & audit", path: "/esignature/verification-and-audit", description: "Audit trail, QR codes and Verification IDs." },
      { label: "Document Workflows",   path: "/workflow",                          description: "Coming soon: reusable multi-stage processes.", isComingSoon: true },
    ],
  },
  {
    id: "solutions",
    label: "Solutions",
    path: "/solutions",
    matchPrefix: "/solutions",
    accent: "azure",
    menuTitle: "Solutions",
    menuDescription: "Use LAGDA across legal, business, and institutional workflows.",
    menuCtaLabel: "Find Your Use Case",
    items: [
      { label: "Legal",            path: "/solutions/legal",              description: "Lawyers, solo practices and law firms." },
      { label: "Business",         path: "/solutions/business",           description: "Approvals, HR, finance and procurement." },
      { label: "Government / LGU", path: "/solutions/government-and-lgu", description: "Official documents and public sector workflows." },
      { label: "Other industries", path: "/solutions#real-estate",        description: "Real estate, education and healthcare." },
    ],
  },
  {
    id: "pricing",
    label: "Pricing",
    path: "/pricing",
    matchPrefix: "/pricing",
    accent: "azure",
    menuTitle: "Pricing",
    menuDescription: "Plans, limits, templates, storage, and enterprise options.",
    menuCtaLabel: "View Pricing",
    menuCtaNote: "Start on Free. Business is recommended for teams.",
    // No menu: Pricing opens the plans page; Enterprise is linked from it.
    items: [],
  },
  {
    id: "security",
    label: "Security",
    path: "/security",
    matchPrefix: "/security",
    accent: "azure",
    menuTitle: "Security & Trust",
    menuDescription: "Understand identity, audit, verification, and document protection.",
    menuCtaLabel: "Explore Security",
    items: [
      { label: "Security overview",         path: "/security",                              description: "Accounts, signers, audit trail and storage on one page." },
      { label: "Privacy & data protection", path: "/security/privacy-and-data-protection", description: "What LAGDA collects and how it is protected." },
      { label: "Trust Center",              path: "/security/trust-center",                description: "Policies, contacts and responsible disclosure." },
    ],
  },
  {
    id: "resources",
    label: "Resources",
    path: "/help",
    matchPrefix: "/help",
    accent: "azure",
    menuTitle: "Resources",
    menuDescription: "Help, guides, legal framework, and support.",
    menuCtaLabel: "Visit the Help Center",
    items: [
      { label: "Help Center",       path: "/help",                      description: "Guides, FAQ and step-by-step articles." },
      { label: "Verify a document", path: "/verify",                    description: "Check a Verification ID or a file." },
      { label: "Legal framework",   path: "/resources/legal-framework", description: "Philippine law on electronic signatures." },
      { label: "Contact",           path: "/contact",                   description: "Reach the LAGDA team." },
    ],
  },
  {
    id: "enotary",
    label: "eNotary",
    // The static Notary Directory (config/enotary-directory): a full page load.
    path: ENOTARY_DIRECTORY_PATH,
    matchPrefix: "/enotary",
    accent: "burgundy",
    menuTitle: "LAGDA eNotary",
    menuDescription: "Future electronic notarization — subject to Supreme Court accreditation.",
    menuCtaLabel: "Browse the Notary Directory",
    items: [
      { label: "Notary Directory",  path: ENOTARY_DIRECTORY_PATH, description: "Browse notaries and register your interest. Sessions are not open yet." },
      { label: "About eNotary",     path: "/enotary/about",       description: "What it will do and the road to accreditation.", isComingSoon: true },
      { label: "Join the waitlist", path: "/enotary/waitlist",    description: "Hear first when sessions open.",                 isComingSoon: true },
    ],
  },
];

export interface FooterLink {
  label: string;
  path: string;
  isComingSoon?: boolean;
}

export interface FooterColumn {
  heading: string;
  isComingSoon?: boolean;
  links: FooterLink[];
}

export const FOOTER_COLUMNS: FooterColumn[] = [
  {
    heading: "Product",
    links: [
      { label: "eSignature",           path: "/esignature" },
      { label: "How it works",         path: "/esignature/core-workflow" },
      { label: "All features",         path: "/features" },
      { label: "Verification & audit", path: "/esignature/verification-and-audit" },
      { label: "Document Workflows",   path: "/workflow", isComingSoon: true },
      { label: "Pricing",              path: "/pricing" },
    ],
  },
  {
    heading: "Solutions",
    links: [
      { label: "Legal",            path: "/solutions/legal" },
      { label: "Business",         path: "/solutions/business" },
      { label: "Government / LGU", path: "/solutions/government-and-lgu" },
      { label: "Other industries", path: "/solutions#real-estate" },
    ],
  },
  {
    heading: "Security & Trust",
    links: [
      { label: "Security overview",         path: "/security" },
      { label: "Privacy & data protection", path: "/security/privacy-and-data-protection" },
      { label: "Trust Center",              path: "/security/trust-center" },
    ],
  },
  {
    heading: "Resources",
    links: [
      { label: "Help Center",       path: "/help" },
      { label: "Verify a document", path: "/verify" },
      { label: "Legal framework",   path: "/resources/legal-framework" },
      { label: "Contact",           path: "/contact" },
      { label: "Service Status",    path: "/service-status" },
    ],
  },
  {
    heading: "eNotary",
    links: [
      { label: "Notary Directory", path: ENOTARY_DIRECTORY_PATH },
      { label: "About eNotary",    path: "/enotary/about",    isComingSoon: true },
      { label: "Join Waitlist",    path: "/enotary/waitlist", isComingSoon: true },
    ],
  },
  {
    heading: "Legal",
    links: [
      { label: "Privacy Policy",   path: "/legal/privacy" },
      { label: "Terms of Service", path: "/legal/terms" },
      { label: "Accessibility",    path: "/legal/accessibility" },
    ],
  },
];
