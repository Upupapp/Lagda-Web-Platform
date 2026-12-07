// The hero picture for any public page that does not pass its own: the photo
// that fits the page (lawyers get the lawyer, real estate the keys) or else its
// section's photo, with two or three of the section's pills. The section
// overviews pass their own, larger pictures (SectionHeroVisuals.tsx).
//
// Pages with nothing to picture (legal texts, the status page, a missing page)
// get none, and their hero stays a single column.

import { useLocation } from "react-router";
import {
  BadgeCheck, BookOpen, CircleHelp, FileText, Hourglass, KeyRound, Landmark, LockKeyhole,
  PenLine, QrCode, ScrollText, ShieldCheck, Sparkles, Users, Workflow, type LucideIcon,
} from "lucide-react";
import { HeroVisual } from "./HeroVisual";
import imgContract from "@/assets/landing/p01-hero-contract.webp";
import imgTabletSign from "@/assets/landing/p07-tablet-sign.webp";
import imgPhoneCheck from "@/assets/landing/p10-phone-check.webp";
import imgLawyer from "@/assets/landing/p11-lawyer.webp";
import imgBusiness from "@/assets/landing/p12-business.webp";
import imgCityHall from "@/assets/landing/p13-cityhall.webp";
import imgKeys from "@/assets/landing/p14-keys.webp";
import imgHr from "@/assets/landing/p16-hr.webp";
import imgFinance from "@/assets/landing/p17-finance.webp";
import imgEducation from "@/assets/landing/p18-education.webp";
import imgColleagues from "@/assets/landing/p19-colleagues.webp";
import imgHandshake from "@/assets/landing/p20-handshake.webp";

type Chip = { icon: LucideIcon; label: string };

const WORKFLOW: Chip[] = [
  { icon: FileText, label: "Prepare" },
  { icon: PenLine, label: "Sign" },
  { icon: ShieldCheck, label: "Verify" },
];
const SECURITY: Chip[] = [
  { icon: LockKeyhole, label: "Account security" },
  { icon: ScrollText, label: "Audit trail" },
  { icon: QrCode, label: "Verification ID" },
];
const PRICING: Chip[] = [
  { icon: Sparkles, label: "Start free" },
  { icon: Users, label: "Your team" },
  { icon: ShieldCheck, label: "Audit trail included" },
];
const RESOURCES: Chip[] = [
  { icon: BookOpen, label: "Guides" },
  { icon: ShieldCheck, label: "Verification" },
  { icon: CircleHelp, label: "Answers" },
];
const ENOTARY: Chip[] = [
  { icon: Hourglass, label: "Coming Soon" },
  { icon: BadgeCheck, label: "Accreditation" },
  { icon: Landmark, label: "Notary directory" },
];
const FEATURES: Chip[] = [
  { icon: FileText, label: "Prepare" },
  { icon: Workflow, label: "Route" },
  { icon: QrCode, label: "Verification ID" },
];

/** First match wins: exact pages before their section. */
const RULES: { test: RegExp; photo?: string; chips?: Chip[]; tone?: "navy" | "purple" }[] = [
  { test: /^\/(legal|status|404)(\/|$)/ },
  { test: /^\/solutions\/(legal|lawyers|law-firms)/, photo: imgLawyer, chips: WORKFLOW },
  { test: /^\/solutions\/real-estate/, photo: imgKeys, chips: WORKFLOW },
  { test: /^\/solutions\/hr-and-recruitment/, photo: imgHr, chips: WORKFLOW },
  { test: /^\/solutions\/finance/, photo: imgFinance, chips: WORKFLOW },
  { test: /^\/solutions\/education/, photo: imgEducation, chips: WORKFLOW },
  { test: /^\/solutions\/government-and-lgu/, photo: imgCityHall, chips: WORKFLOW },
  { test: /^\/solutions\/healthcare/, photo: imgColleagues, chips: WORKFLOW },
  { test: /^\/solutions/, photo: imgBusiness, chips: WORKFLOW },
  { test: /^\/(features|security)\/(document-verification|audit-trail)/, photo: imgPhoneCheck, chips: [
    { icon: ScrollText, label: "Audit trail" }, { icon: QrCode, label: "Verification ID" }, { icon: ShieldCheck, label: "Verify" },
  ] },
  { test: /^\/features\/(signer-authentication|identity)/, photo: imgPhoneCheck, chips: [
    { icon: KeyRound, label: "Email code" }, { icon: LockKeyhole, label: "Secure link" }, { icon: PenLine, label: "Sign" },
  ] },
  { test: /^\/features\/(team|company-branding|templates|contacts)/, photo: imgColleagues, chips: FEATURES },
  { test: /^\/features/, photo: imgTabletSign, chips: FEATURES },
  { test: /^\/security/, photo: imgPhoneCheck, chips: SECURITY },
  { test: /^\/pricing\/enterprise/, photo: imgBusiness, chips: PRICING },
  { test: /^\/pricing/, photo: imgHandshake, chips: PRICING },
  { test: /^\/esignature\/core-workflow/, photo: imgTabletSign, chips: WORKFLOW },
  { test: /^\/esignature\/verification/, photo: imgPhoneCheck, chips: SECURITY },
  { test: /^\/esignature\/team/, photo: imgBusiness, chips: WORKFLOW },
  { test: /^\/esignature/, photo: imgContract, chips: WORKFLOW },
  { test: /^\/enotary/, photo: imgCityHall, chips: ENOTARY, tone: "purple" },
  { test: /^\/resources\/legal-framework/, photo: imgLawyer, chips: RESOURCES },
  { test: /^\/(resources|help|contact)/, photo: imgColleagues, chips: RESOURCES },
  { test: /^\/book-a-demo/, photo: imgHandshake, chips: WORKFLOW },
  { test: /^\/verify/, photo: imgPhoneCheck, chips: [
    { icon: QrCode, label: "Verification ID" }, { icon: FileText, label: "Compare the file" }, { icon: ShieldCheck, label: "Verify" },
  ] },
];

/** The current page's hero picture, or null when it should have none. */
export function useSectionHeroVisual(): React.ReactNode {
  const { pathname } = useLocation();
  const rule = RULES.find((r) => r.test.test(pathname));
  if (!rule?.photo || !rule.chips) return null;
  return <HeroVisual photo={rule.photo} chips={rule.chips} tone={rule.tone} size="sm" />;
}
