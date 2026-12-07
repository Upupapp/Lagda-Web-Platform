// The public site's merged pages and the redirects from the pages they took in.
//
// WHY THIS EXISTS. Overlapping public pages were merged: each former page is a
// section of one page now (components/public/MergedPage.tsx), and its old
// address redirects to that section (MERGED_REDIRECTS in router.tsx). Three
// things can drift without any page visibly breaking:
//   - a redirect pointing at an address the router does not have, or at
//     another redirect;
//   - a redirect's #section that the page no longer draws, which lands the
//     visitor at the top of the wrong part of a long page;
//   - a menu or footer link still pointing at an old address, which works
//     (through the redirect) but costs a hop and hides that the link is stale.

import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { ComponentType } from "react";
import { router, MERGED_REDIRECTS } from "../../../router";
import { getRouteMeta } from "../routes";
import { TOP_NAV, FOOTER_COLUMNS } from "../nav.config";
import { isStaticSitePath } from "../enotary-directory";
import { HowItWorksPage } from "../../pages/public/merged/HowItWorksPage";
import { AllFeaturesPage } from "../../pages/public/merged/AllFeaturesPage";
import { VerificationAuditPage } from "../../pages/public/merged/VerificationAuditPage";
import { SolutionsPage } from "../../pages/public/merged/SolutionsPage";
import { LegalPage } from "../../pages/public/merged/LegalPage";
import { BusinessPage } from "../../pages/public/merged/BusinessPage";
import { PricingPage } from "../../pages/public/merged/PricingPage";
import { SecurityPage } from "../../pages/public/merged/SecurityPage";
import { HelpPage } from "../../pages/public/merged/HelpPage";
import { VerifyPage } from "../../pages/public/merged/VerifyPage";
import { AboutEnotaryPage } from "../../pages/public/merged/AboutEnotaryPage";

const MERGED: Record<string, ComponentType> = {
  "/esignature/core-workflow": HowItWorksPage,
  "/features": AllFeaturesPage,
  "/esignature/verification-and-audit": VerificationAuditPage,
  "/solutions": SolutionsPage,
  "/solutions/legal": LegalPage,
  "/solutions/business": BusinessPage,
  "/pricing": PricingPage,
  "/security": SecurityPage,
  "/help": HelpPage,
  "/verify": VerifyPage,
  "/enotary/about": AboutEnotaryPage,
};

interface RouteNode { path?: string; index?: boolean; children?: RouteNode[] }

function registeredPaths(): Set<string> {
  const out = new Set<string>();
  const walk = (routes: RouteNode[], prefix: string) => {
    for (const r of routes) {
      let full = prefix;
      if (r.path) full = r.path.startsWith("/") ? r.path : `${prefix.replace(/\/$/, "")}/${r.path}`;
      if (r.path || r.index) out.add(full.replace(/\/{2,}/g, "/") || "/");
      if (r.children) walk(r.children, full);
    }
  };
  walk(router.routes, "");
  return out;
}

const REGISTERED = registeredPaths();
const split = (to: string) => {
  const [path = "", hash] = to.split("#");
  return { path, hash };
};

describe("merged public pages", () => {
  it("keeps a route for every former page, and each redirects to a real page", () => {
    for (const [from, to] of Object.entries(MERGED_REDIRECTS)) {
      expect(REGISTERED.has(from), `${from} is no longer routed: old links would 404`).toBe(true);
      const { path } = split(to);
      expect(REGISTERED.has(path), `${from} -> ${to}: no such route`).toBe(true);
      expect(MERGED_REDIRECTS[path], `${from} -> ${to}: redirects again`).toBeUndefined();
      expect(getRouteMeta(path), `${to} has no metadata`).toBeDefined();
    }
  });

  it("never lists a former page in the sitemap's place: their metadata is not indexable", () => {
    for (const from of Object.keys(MERGED_REDIRECTS)) {
      expect(getRouteMeta(from)?.isIndexable, `${from} is a redirect`).toBe(false);
    }
  });

  it.each(Object.entries(MERGED))("%s draws every section a redirect points at", (path, Page) => {
    const { container } = render(<MemoryRouter initialEntries={[path]}><Page /></MemoryRouter>);
    const wanted = Object.values(MERGED_REDIRECTS)
      .map(split)
      .filter((t) => t.path === path && t.hash)
      .map((t) => t.hash!);
    for (const id of wanted) {
      expect(container.querySelector(`[id="${id}"]`), `${path}#${id}`).not.toBeNull();
    }
    // Every in-page link lands somewhere (a former page's "#prepare" must
    // follow its section's prefixed id).
    for (const a of container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
      const id = decodeURIComponent(a.getAttribute("href")!.slice(1));
      expect(container.querySelector(`[id="${id}"]`), `${path}: link to #${id}`).not.toBeNull();
    }
    // One page, one heading 1: every former page's hero became a section
    // header or was left out.
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    // No id twice on one page.
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it("points the menus and the footer at current pages, never at a redirect", () => {
    const links = [
      ...TOP_NAV.flatMap((s) => [s.path, ...s.items.map((i) => i.path)]),
      ...FOOTER_COLUMNS.flatMap((c) => c.links.map((l) => l.path)),
    ];
    for (const link of links) {
      if (isStaticSitePath(link)) continue;
      const { path } = split(link);
      expect(MERGED_REDIRECTS[path], `${link} is an old address`).toBeUndefined();
      expect(REGISTERED.has(path), `${link} is not routed`).toBe(true);
    }
  });

  it("keeps each menu short", () => {
    for (const section of TOP_NAV) {
      expect(section.items.length, section.label).toBeLessThanOrEqual(4);
    }
  });
});
