// Linked copies of a field on other pages (135) — the pure half of "Place on
// other pages".
//
// A field placed in the left margin of page 1 can be copied to the same spot
// on every page. The copies share a `copyGroup` id and stay linked: move,
// resize, turn or reassign one and every copy follows, until one copy or all
// of them are unlinked and become fields of their own. Shared by the
// preparation editor (FieldEditorContext) and the template editor
// (TemplateFieldsPage), which keep their fields in different shapes — so
// everything here is generic over the few properties it needs.
//
// The link is an EDITING convenience. The server stores it with the draft so
// a reload keeps the copies together, and never copies it into a signing
// request: what a signer signs is a set of independent boxes.

/** The most fields one document (or one template) may carry — the server's limit. */
export const MAX_FIELDS_PER_DOCUMENT = 500;

/** What these helpers need from a field, in either editor. */
export interface CopyableField {
  readonly id: string;
  readonly documentId: string;
  readonly pageId: string;
  readonly layer: number;
  readonly copyGroup?: string | null;
}

/**
 * A fresh copy-group id. Letters, digits, `_` and `-` only, well under 64
 * characters — the shape the server accepts.
 */
export function newCopyGroupId(): string {
  const random = Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "");
  return `cg_${Date.now().toString(36)}${random}`;
}

const groupKey = (field: CopyableField): string | null =>
  field.copyGroup ? `${field.documentId}\u0000${field.copyGroup}` : null;

/**
 * Every member of a field's copy group in its own document, the field itself
 * included — just the field when it has no copies.
 */
export function copyGroupMembers<F extends CopyableField>(fields: readonly F[], field: F): F[] {
  const key = groupKey(field);
  if (key === null) return fields.filter(f => f.id === field.id);
  return fields.filter(f => groupKey(f) === key);
}

/** Whether a field has at least one linked copy on another page. */
export function hasLinkedCopies<F extends CopyableField>(fields: readonly F[], field: F): boolean {
  return copyGroupMembers(fields, field).length > 1;
}

/**
 * Carries each edited field's shared settings onto the other members of its
 * copy group.
 *
 * `changed` are the edited fields in their NEW state. `keys` names what the
 * copies share in this editor — position and size, orientation, who fills
 * the field and what it says; never the id, the page or the z-order, which
 * are each copy's own.
 */
export function propagateToCopies<F extends CopyableField>(
  fields: readonly F[],
  changed: readonly F[],
  keys: readonly (keyof F)[],
): F[] {
  const sourceByGroup = new Map<string, F>();
  for (const field of changed) {
    const key = groupKey(field);
    if (key !== null) sourceByGroup.set(key, field);
  }
  if (sourceByGroup.size === 0) return [...fields];
  const changedIds = new Set(changed.map(f => f.id));

  return fields.map(field => {
    if (changedIds.has(field.id)) return field;
    const key = groupKey(field);
    const source = key === null ? undefined : sourceByGroup.get(key);
    if (source === undefined) return field;
    const next: F = { ...field };
    for (const k of keys) {
      // An optional setting the source does not have, the copy loses too.
      if (k in source) next[k] = source[k];
      else Reflect.deleteProperty(next, k);
    }
    return next;
  });
}

/**
 * Clears the link from any group left with a single member — after a delete
 * or an unlink, a "copy group" of one is just a field.
 */
export function dissolveLoneGroups<F extends CopyableField>(fields: readonly F[]): F[] {
  const counts = new Map<string, number>();
  for (const field of fields) {
    const key = groupKey(field);
    if (key !== null) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return fields.map(field => {
    const key = groupKey(field);
    return key !== null && counts.get(key) === 1 ? { ...field, copyGroup: null } : field;
  });
}

/**
 * Unlinks every copy of the given fields: each member of their copy groups
 * becomes a field of its own, on its page, exactly where it is. Fields with
 * no copies are left as they are. "Unlink this copy" frees one field; this
 * frees them all.
 */
export function unlinkAllCopies<F extends CopyableField>(fields: readonly F[], sources: readonly F[]): F[] {
  const keys = new Set<string>();
  for (const source of sources) {
    const key = groupKey(source);
    if (key !== null) keys.add(key);
  }
  if (keys.size === 0) return [...fields];
  return fields.map(field => {
    const key = groupKey(field);
    return key !== null && keys.has(key) ? { ...field, copyGroup: null } : field;
  });
}

/** Ids of the fields a delete removes: the fields, or their whole groups. */
export function idsWithCopies<F extends CopyableField>(
  fields: readonly F[],
  ids: readonly string[],
): string[] {
  const out = new Set<string>();
  for (const id of ids) {
    const field = fields.find(f => f.id === id);
    if (field === undefined) continue;
    for (const member of copyGroupMembers(fields, field)) out.add(member.id);
  }
  return [...out];
}

export interface PageCoverageResult<F> {
  /** The whole field list after the change. */
  readonly fields: F[];
  readonly added: number;
  readonly removed: number;
  /** The ids of the copies created, for selecting or announcing them. */
  readonly addedIds: string[];
}

/**
 * Makes each source field's copy group cover exactly the chosen pages.
 *
 * A page that is chosen and has no copy gets one, at the same normalised
 * position; a copy on a page that is not chosen is removed. A source field
 * is never removed — its own page is always covered, chosen or not. Every
 * source and copy ends up in one group per source (a new id where the
 * source had none); a group that ends with one member is dissolved.
 *
 * `makeCopy` builds the new field: the editor decides what a copy carries
 * (a fresh id, demonstration flags). Its layer is set here, on top of what
 * is already on the target page.
 */
export function applyPageCoverage<F extends CopyableField>(
  fields: readonly F[],
  sourceIds: readonly string[],
  targetPageIds: ReadonlySet<string>,
  makeCopy: (source: F, pageId: string, copyGroup: string) => F,
  newGroupId: () => string = newCopyGroupId,
): PageCoverageResult<F> {
  let list = [...fields];
  let added = 0;
  let removed = 0;
  const addedIds: string[] = [];
  const protectedIds = new Set(sourceIds);

  for (const sourceId of sourceIds) {
    const source = list.find(f => f.id === sourceId);
    if (source === undefined) continue;

    // A source on its own joins a new group, so its copies have one to share.
    let group = source.copyGroup ?? null;
    if (group === null || group === "") {
      group = newGroupId();
      const linked: F = { ...source, copyGroup: group };
      list = list.map(f => (f.id === sourceId ? linked : f));
    }
    const current = list.find(f => f.id === sourceId)!;
    const members = list.filter(f => f.documentId === current.documentId && f.copyGroup === group);
    const coveredPages = new Set(members.map(m => m.pageId));

    // Removed first, so a page leaving the set frees its layer for nobody.
    const leaving = members.filter(m => !protectedIds.has(m.id) && !targetPageIds.has(m.pageId));
    if (leaving.length > 0) {
      const leavingIds = new Set(leaving.map(m => m.id));
      list = list.filter(f => !leavingIds.has(f.id));
      removed += leaving.length;
    }

    for (const pageId of targetPageIds) {
      if (coveredPages.has(pageId)) continue;
      const topLayer = list
        .filter(f => f.documentId === current.documentId && f.pageId === pageId)
        .reduce((max, f) => Math.max(max, f.layer), 0);
      const copy: F = { ...makeCopy(current, pageId, group), layer: topLayer + 1 };
      list.push(copy);
      addedIds.push(copy.id);
      coveredPages.add(pageId);
      added += 1;
    }
  }

  return { fields: dissolveLoneGroups(list), added, removed, addedIds };
}

/** Where one selected field is, and where its linked copies are. */
export interface FieldPageCoverage {
  /** The field's own page. It always keeps the field. */
  readonly ownPageId: string;
  /** Every page the field's copy group covers, its own page included. */
  readonly coveredPageIds: ReadonlySet<string>;
}

/**
 * How many copies choosing these pages adds and removes, over every selected
 * field — what the page picker says before anything is applied. A field's
 * own page is never counted: it keeps the field either way.
 */
export function coverageChange(
  coverage: readonly FieldPageCoverage[],
  chosen: ReadonlySet<string>,
): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const field of coverage) {
    for (const id of chosen) if (id !== field.ownPageId && !field.coveredPageIds.has(id)) added += 1;
    for (const id of field.coveredPageIds) if (id !== field.ownPageId && !chosen.has(id)) removed += 1;
  }
  return { added, removed };
}

/** "On this page only", or "On 5 of 8 pages, linked". */
export function describeCoverage(coveredPages: number, totalPages: number): string {
  return coveredPages <= 1
    ? "On this page only"
    : `On ${String(coveredPages)} of ${String(totalPages)} pages, linked`;
}

/** How many fields each document would hold — for the limit check. */
export function fieldCountsByDocument<F extends CopyableField>(fields: readonly F[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const field of fields) counts.set(field.documentId, (counts.get(field.documentId) ?? 0) + 1);
  return counts;
}

/**
 * The page presets the dialog offers, as page ids, for a document's pages in
 * order. "All except the last" fits papers whose last page already carries
 * the full signatures, so only the pages before it need a margin signature
 * (a notarial will under Civil Code art. 805, for one); "all" signs every page.
 */
export function presetPageIds(
  pageIds: readonly string[],
  preset: "all" | "all-but-last",
): string[] {
  return preset === "all" ? [...pageIds] : pageIds.slice(0, Math.max(0, pageIds.length - 1));
}
