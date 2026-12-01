// The right-hand picture in a section overview's hero: a landing-page photo in
// a 22px-rounded card, with three or four white pills floating round its edges,
// each naming one thing the section is about (Prepare, Sign, Verify ...). It
// carries over the floating badges of the old eSignature hero, with line icons.
//
// Decorative: the words repeat what the page says, so the whole picture is
// hidden from assistive technology and the photo has an empty alt. On narrow
// screens it stacks under the hero's words, the pills tucked inside the card's
// edges so nothing reaches past the screen (styles/public-shell.css, .pub-hv).

import type { LucideIcon } from "lucide-react";

export interface HeroChip {
  icon: LucideIcon;
  label: string;
}

export function HeroVisual({
  photo, chips, tone = "navy", position,
}: {
  /** An image from src/assets/landing. */
  photo: string;
  /** Three or four; placed top left, top right, lower right, bottom left. */
  chips: HeroChip[];
  tone?: "navy" | "purple";
  /** CSS object-position for the photo, when its subject is off centre. */
  position?: string;
}) {
  return (
    <div className="pub-hv" data-tone={tone} aria-hidden="true">
      <div className="pub-hv-card">
        <img src={photo} alt="" decoding="async" style={position ? { objectPosition: position } : undefined} />
      </div>
      {chips.slice(0, 4).map(({ icon: Icon, label }, i) => (
        <span key={label} className={`pub-hv-chip pub-hv-chip--${i + 1}`}>
          <span className="pub-hv-chip-ic">
            <Icon size={14} strokeWidth={2.2} aria-hidden focusable={false} />
          </span>
          {label}
        </span>
      ))}
    </div>
  );
}

/**
 * Two columns for a hero that was a single centred column: its words on the
 * left, `visual` on the right; stacked on narrow screens.
 */
export function HeroSplit({ children, visual }: { children: React.ReactNode; visual: React.ReactNode }) {
  return (
    <div className="pub-hero-split">
      <div className="pub-hero-split-text">{children}</div>
      <div className="pub-hero-split-visual">{visual}</div>
    </div>
  );
}
