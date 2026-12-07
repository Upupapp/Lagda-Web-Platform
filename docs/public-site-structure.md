# Public site structure (December 2026)

The public site had 93 pages, and the same topics were told several times
across eSignature, Features, Security, Pricing and Resources. Pages that
overlapped are now **sections of one page**. Nothing was deleted: each former
page is rendered unchanged as a section, after a short section header in place
of its hero.

## How a merged page works

- `src/app/components/public/MergedPage.tsx` renders the sections. The first
  page (the lead) keeps its hero; an "On this page" bar follows it and stays at
  the top of the window while the page scrolls.
- The section pages read `useMergedSection()`: `PageHero` and `GuideHero` turn
  into a section header, pages with an inline hero leave it out, related-page
  grids are dropped, and the closing CTA and legal notes are drawn once, by the
  last section. Section and heading ids are prefixed with the section's key.
- The merged pages are in `src/app/pages/public/merged/`.

## The menus

Each header menu lists at most four pages (`TOP_NAV` in
`src/app/config/nav.config.ts`). Pricing has no menu: it opens the plans page.

| Menu | Pages |
|---|---|
| eSignature | How it works, All features, Verification & audit, Document Workflows (coming soon) |
| Solutions | Legal, Business, Government / LGU, Other industries (`/solutions#real-estate`) |
| Pricing | — (`/pricing`; Enterprise is linked from it) |
| Security | Security overview, Privacy & data protection, Trust Center |
| Resources | Help Center, Verify a document, Legal framework, Contact |
| eNotary | Notary Directory, About eNotary, Join the waitlist |

## Where the former pages went

Every former address still routes: it redirects to its section
(`MERGED_REDIRECTS` in `src/router.tsx`). Its route metadata stays, marked not
indexable, and it is out of `public/sitemap.xml`.

| Page | Takes in |
|---|---|
| `/esignature/core-workflow` (How it works) | `/features/document-preparation`, `/features/participant-roles`, `/features/parallel-signing`, `/features/sequential-signing` |
| `/features` (All features) | `/esignature/advanced-capabilities`, `/esignature/templates-and-branding`, `/esignature/team-and-enterprise`, and the feature pages for signer authentication, identity-aware signing, templates, contacts, company branding, notifications, team workspaces, storage & plan limits, API & integrations |
| `/esignature/verification-and-audit` | `/features/audit-trail`, `/features/document-verification` |
| `/solutions` | `/solutions/real-estate`, `/solutions/education`, `/solutions/healthcare-and-wellness` |
| `/solutions/legal` (new) | `/solutions/lawyers`, `/solutions/law-firms` |
| `/solutions/business` (new) | `/solutions/business-teams`, `/solutions/hr-and-recruitment`, `/solutions/finance`, `/solutions/procurement` |
| `/pricing` | `/pricing/compare`, `/pricing/signing-requests`, `/pricing/storage-limits`, `/pricing/templates-by-plan`, `/pricing/authentication-by-plan`, `/pricing/faq` |
| `/security` | the seven security topic pages, `/resources/authentication-guide`, `/resources/security-guide` |
| `/help` | `/resources/faq`, `/resources/templates-guide`; `/resources` and `/resources/guides` (which only listed links) |
| `/verify` | `/resources/document-verification-guide` |
| `/enotary/about` (new) | `/enotary/future-capabilities`, `/enotary/accreditation-roadmap`, `/enotary/faq` |

Unchanged pages: Home, `/workflow`, Government / LGU, Enterprise, Trust
Center, Privacy & data protection, Legal framework, Help articles, Contact,
Service status, Notary Directory, the waitlist, sign-in and account pages,
Book a demo, the legal pages.

`src/app/config/__tests__/merged-pages.test.tsx` checks that every redirect
lands on a real page and an existing section, that each merged page has one
h1 and no repeated id, that its in-page links resolve, and that no menu or
footer link points at a former address.
