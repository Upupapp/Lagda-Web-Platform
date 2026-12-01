// Each section overview's hero picture (HeroVisual): its landing photo and the
// pills that name what the section covers. Kept together so the sections read
// as one set and no two overviews open on the same photo by accident.

import {
  BadgeCheck, BookOpen, CircleHelp, Clock, FileText, Hourglass, KeyRound, Landmark,
  LayoutTemplate, LifeBuoy, LockKeyhole, Mail, Palette, PenLine, QrCode, Scale, ScrollText,
  Search, ShieldCheck, Sparkles, Users, Workflow,
} from "lucide-react";
import { HeroVisual } from "./HeroVisual";
import imgBusiness from "@/assets/landing/p12-business.webp";
import imgHandshake from "@/assets/landing/p20-handshake.webp";
import imgPhoneCheck from "@/assets/landing/p10-phone-check.webp";
import imgColleagues from "@/assets/landing/p19-colleagues.webp";
import imgTabletSign from "@/assets/landing/p07-tablet-sign.webp";
import imgCityHall from "@/assets/landing/p13-cityhall.webp";
import imgLawyer from "@/assets/landing/p11-lawyer.webp";
import imgHr from "@/assets/landing/p16-hr.webp";

export function SolutionsHeroVisual() {
  return (
    <HeroVisual
      photo={imgBusiness}
      chips={[
        { icon: FileText, label: "Prepare" },
        { icon: PenLine, label: "Sign" },
        { icon: Clock, label: "Track" },
        { icon: ShieldCheck, label: "Verify" },
      ]}
    />
  );
}

export function PricingHeroVisual() {
  return (
    <HeroVisual
      photo={imgHandshake}
      chips={[
        { icon: Sparkles, label: "Start free" },
        { icon: Palette, label: "Your branding" },
        { icon: LayoutTemplate, label: "Templates" },
        { icon: Users, label: "Your team" },
      ]}
    />
  );
}

export function SecurityHeroVisual() {
  return (
    <HeroVisual
      photo={imgPhoneCheck}
      chips={[
        { icon: LockKeyhole, label: "Account security" },
        { icon: KeyRound, label: "Signer authentication" },
        { icon: ScrollText, label: "Audit trail" },
        { icon: QrCode, label: "Verification ID" },
      ]}
    />
  );
}

export function ResourcesHeroVisual() {
  return (
    <HeroVisual
      photo={imgColleagues}
      chips={[
        { icon: BookOpen, label: "Guides" },
        { icon: ShieldCheck, label: "Verification" },
        { icon: Scale, label: "Legal framework" },
        { icon: CircleHelp, label: "Help Center" },
      ]}
    />
  );
}

export function FeaturesHeroVisual() {
  return (
    <HeroVisual
      photo={imgTabletSign}
      chips={[
        { icon: FileText, label: "Prepare" },
        { icon: Workflow, label: "Route" },
        { icon: PenLine, label: "Sign" },
        { icon: QrCode, label: "Verification ID" },
      ]}
    />
  );
}

export function EnotaryHeroVisual() {
  return (
    <HeroVisual
      tone="purple"
      photo={imgCityHall}
      chips={[
        { icon: Hourglass, label: "Coming Soon" },
        { icon: BadgeCheck, label: "Accreditation" },
        { icon: Landmark, label: "Notary directory" },
        { icon: CircleHelp, label: "Your questions" },
      ]}
    />
  );
}

export function HelpHeroVisual() {
  return (
    <HeroVisual
      photo={imgLawyer}
      chips={[
        { icon: Search, label: "Search guides" },
        { icon: BookOpen, label: "How-to articles" },
        { icon: LifeBuoy, label: "Support" },
      ]}
    />
  );
}

export function ContactHeroVisual() {
  return (
    <HeroVisual
      photo={imgHr}
      chips={[
        { icon: Mail, label: "Sales" },
        { icon: CircleHelp, label: "Product questions" },
        { icon: LifeBuoy, label: "Account support" },
      ]}
    />
  );
}
