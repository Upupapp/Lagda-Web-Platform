// The layout inside a public page's hero: the words on the left, a picture on
// the right, in the public site's content width (.pub-wrap: the same left edge
// as the sections below and, up to 1368px wide windows, as the header's logo).
// Stacked on narrow screens. Styles: .pub-hero-split in styles/public-shell.css.
//
// `visual`: omitted, the page's own section picture (useSectionHeroVisual);
// null, none, and the words keep a single column.

import { useSectionHeroVisual } from "./useSectionHeroVisual";

export function HeroSplit({ children, visual }: { children: React.ReactNode; visual?: React.ReactNode }) {
  const auto = useSectionHeroVisual();
  const picture = visual === undefined ? auto : visual;
  return (
    <div className="pub-wrap pub-hero-split" data-single={picture ? undefined : ""}>
      <div className="pub-hero-split-text">{children}</div>
      {picture ? <div className="pub-hero-split-visual">{picture}</div> : null}
    </div>
  );
}
