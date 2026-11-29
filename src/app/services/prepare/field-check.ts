// What the Place Fields "Check fields" panel shows: every placement problem,
// said plainly, grouped by the person it concerns and then by page, with a
// field and its linked copies on other pages counted ONCE.
//
// Pure, so the grouping, the wording and the "count copies once" rule are
// unit-tested without rendering the editor. The panel renders this and wires
// each item's action to the editor.
//
// The raw issues come from the placement validator (mock/field-editor.service)
// and the real-backend checks (field-autofix.computeBackendFieldIssues). Their
// own `message` strings are not shown here: they repeat themselves, name the
// field type in code ("(signature)"), and one copy per page made a margin
// signature on a 20-page deed read as 20 separate problems.

import type {
  EditorDocument,
  FieldDefinition,
  FieldId,
  FieldIssueCode,
  FieldPlacementValidation,
  FieldValidationIssue,
} from "../../models/field-editor";
import { FIELD_ISSUE_CODES, FIELD_TYPE_LABELS } from "../../models/field-editor";
import type { PrepParticipant, PrepParticipantRole } from "../../models/prepare";
import { PREP_PARTICIPANT_ROLE_LABELS } from "../../models/prepare";
import { eligibleParticipants } from "./field-autofix";

/** What an item's button does. The panel maps each to an editor call. */
export type CheckAction =
  /** No signature / review stamp / checkbox: place one FOR that person. */
  | "place-for"
  /** Nobody, someone removed, or the wrong role: pick who fills it in. */
  | "choose-person"
  | "move-onto-page"
  | "make-optional"
  /** Two fields overlap: show both, the sender decides which moves. */
  | "show-both"
  | "move-inside-margin"
  | "remove-field"
  | "go-to-document"
  | "go-to-documents-step";

export interface CheckCandidate {
  readonly id:   string;
  readonly name: string;
  readonly role: PrepParticipantRole;
}

export interface CheckItem {
  /** Stable across re-checks, so a fixed item can be recognised as fixed. */
  readonly key:         string;
  readonly code:        FieldIssueCode;
  readonly severity:    "error" | "warning";
  /** One short sentence. The group heading supplies who or where. */
  readonly text:        string;
  readonly action:      CheckAction;
  readonly actionLabel: string;
  /**
   * Every field the problem covers: a field and all its affected copies, or
   * the two fields of an overlap (on the first page it happens).
   */
  readonly fieldIds:    readonly FieldId[];
  readonly participantId?: string;
  readonly documentId?: string;
  readonly pageId?:     string;
  /** choose-person only: who CAN fill this field. Empty: nobody can. */
  readonly candidates?: readonly CheckCandidate[];
}

export interface CheckGroup {
  readonly key:   string;
  readonly kind:  "general" | "person" | "page" | "document";
  readonly title: string;
  /**
   * Where the group sits: the document list first, then each person in the
   * order they were added, then pages in document and page order, then
   * documents. Compared element by element (compareGroupOrder).
   */
  readonly order: readonly number[];
  readonly items: readonly CheckItem[];
}

/** Sorts groups into reading order — see CheckGroup.order. */
export function compareGroupOrder(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export interface FieldCheck {
  /** Must be fixed before the document can go on. */
  readonly groups:        readonly CheckGroup[];
  /** Worth a look, never blocking. */
  readonly optional:      readonly CheckGroup[];
  readonly mustFixCount:  number;
  readonly optionalCount: number;
  /** Changes exist only in this browser; Continue (or Save now) saves them. */
  readonly unsaved:       boolean;
  /** Where Continue sends the sender when something must be fixed. */
  readonly firstProblem:  CheckItem | null;
}

export interface FieldCheckInput {
  readonly validation:    FieldPlacementValidation;
  /** Real-backend checks — unsupported field types and unsaved edits. */
  readonly backendIssues: readonly FieldValidationIssue[];
  readonly fields:        readonly FieldDefinition[];
  readonly participants:  readonly Pick<PrepParticipant, "id" | "name" | "role">[];
  readonly documents:     readonly EditorDocument[];
}

const KNOWN_CODES = new Set<string>(FIELD_ISSUE_CODES);

function isKnownCode(code: string): code is FieldIssueCode {
  return KNOWN_CODES.has(code);
}

/** “Signature” — the sender's own label, else the field type's name. */
function fieldName(field: FieldDefinition): string {
  const label = field.label.trim();
  return `“${label === "" ? FIELD_TYPE_LABELS[field.type] : label}”`;
}

/** "a signer", "an approver", "an acknowledgment recipient". */
function aRole(role: PrepParticipantRole): string {
  const label = PREP_PARTICIPANT_ROLE_LABELS[role].toLowerCase();
  return `${/^[aeiou]/.test(label) ? "an" : "a"} ${label}`;
}

/** One field and its linked copies are one subject: their problems count once. */
function subjectOf(field: FieldDefinition): string {
  return field.copyGroup ? `cg:${field.documentId}:${field.copyGroup}` : `f:${field.id}`;
}

interface Draft {
  key:        string;
  code:       FieldIssueCode;
  severity:   "error" | "warning";
  groupKey:   string;
  fields:     FieldDefinition[];
  /** The overlap's second field, on the first page it happens. */
  partner?:   FieldDefinition;
  participantId?: string;
  documentId?: string;
}

export function buildFieldCheck(input: FieldCheckInput): FieldCheck {
  const { validation, backendIssues, fields, participants, documents } = input;
  const fieldById = new Map(fields.map(f => [f.id, f]));
  const personById = new Map(participants.map(p => [p.id, p]));
  const multiDoc = documents.length > 1;

  const pageNumberOf = (documentId: string, pageId: string): number | null =>
    documents.find(d => d.id === documentId)?.pages.find(p => p.id === pageId)?.pageNumber ?? null;
  const docName = (documentId: string): string =>
    documents.find(d => d.id === documentId)?.displayName ?? "This document";

  /** "page 2", or "3 pages" for a field with copies. */
  const whereOf = (affected: readonly FieldDefinition[]): string => {
    const pages = new Set(affected.map(f => `${f.documentId}:${f.pageId}`));
    if (pages.size > 1) return `${pages.size} pages`;
    const first = affected[0];
    const n = first ? pageNumberOf(first.documentId, first.pageId) : null;
    return n === null ? "this page" : `page ${n}`;
  };

  const drafts = new Map<string, Draft>();
  let unsaved = false;

  const add = (d: Omit<Draft, "fields"> & { field?: FieldDefinition }) => {
    const existing = drafts.get(d.key);
    if (existing) {
      if (d.field && !existing.fields.some(f => f.id === d.field!.id)) existing.fields.push(d.field);
      return;
    }
    const { field, ...rest } = d;
    drafts.set(d.key, { ...rest, fields: field ? [field] : [] });
  };

  const pageGroupKey = (f: FieldDefinition) => `page:${f.documentId}:${f.pageId}`;
  const personGroupKey = (id: string) => `person:${id}`;

  for (const issue of [...validation.errors, ...validation.warnings, ...backendIssues]) {
    if (!isKnownCode(issue.code)) continue;
    const code = issue.code;
    const severity = issue.severity;

    if (code === "UNSAVED_EDITS") { unsaved = true; continue; }
    if (code === "NO_DOCUMENTS") {
      add({ key: `${code}|general`, code, severity, groupKey: "general" });
      continue;
    }
    if (code === "DOCUMENT_NO_PARTICIPANT_FIELDS") {
      if (!issue.documentId) continue;
      add({ key: `${code}|${issue.documentId}`, code, severity, groupKey: `doc:${issue.documentId}`, documentId: issue.documentId });
      continue;
    }
    if (code === "SIGNER_MISSING_SIGNATURE" || code === "REVIEWER_MISSING_REVIEW_BLOCK" || code === "ACK_RECIPIENT_MISSING_ACK_FIELD") {
      if (!issue.participantId || !personById.has(issue.participantId)) continue;
      add({ key: `${code}|${issue.participantId}`, code, severity, groupKey: personGroupKey(issue.participantId), participantId: issue.participantId });
      continue;
    }

    // Everything else is about a field.
    const field = issue.fieldId ? fieldById.get(issue.fieldId) : undefined;
    if (!field) continue;

    if (code === "FIELD_OVERLAP") {
      const partner = issue.relatedFieldId ? fieldById.get(issue.relatedFieldId) : undefined;
      const pair = [subjectOf(field), partner ? subjectOf(partner) : "?"].sort().join("~");
      const key = `${code}|${pair}`;
      if (!drafts.has(key)) {
        add({ key, code, severity, groupKey: pageGroupKey(field), field, partner, documentId: field.documentId });
      } else {
        add({ key, code, severity, groupKey: pageGroupKey(field), field });
      }
      continue;
    }

    const key = `${code}|${subjectOf(field)}`;
    // Who the problem is about: an assigned person whose role is the issue
    // (wrong role, or a viewer with a required field) is grouped under them.
    const aboutPerson = (code === "INCOMPATIBLE_ROLE" || code === "BLOCKING_FIELD_ON_NON_BLOCKING_ROLE")
      && field.participantId !== null && personById.has(field.participantId);
    add({
      key, code, severity,
      groupKey: aboutPerson ? personGroupKey(field.participantId!) : pageGroupKey(field),
      field,
      participantId: aboutPerson ? field.participantId! : undefined,
      documentId: field.documentId,
    });
  }

  const candidatesFor = (field: FieldDefinition): CheckCandidate[] =>
    eligibleParticipants(field.type, participants.map(p => ({ id: p.id, role: p.role })))
      .map(e => personById.get(e.id))
      .filter((p): p is Pick<PrepParticipant, "id" | "name" | "role"> => p !== undefined)
      .map(p => ({ id: p.id, name: p.name, role: p.role }));

  const toItem = (d: Draft): CheckItem => {
    const first = d.fields[0];
    const base = {
      key: d.key, code: d.code, severity: d.severity,
      fieldIds: d.fields.map(f => f.id),
      participantId: d.participantId,
      documentId: d.documentId ?? first?.documentId,
      pageId: first?.pageId,
    };
    const many = d.fields.length > 1;
    const named = first ? `${fieldName(first)}${many ? ` (on ${whereOf(d.fields)})` : ""}` : "";
    const person = d.participantId ? personById.get(d.participantId) : undefined;

    switch (d.code) {
      case "NO_DOCUMENTS":
        return { ...base, text: "There's no document to place fields on.", action: "go-to-documents-step", actionLabel: "Go to Documents" };
      case "DOCUMENT_NO_PARTICIPANT_FIELDS":
        return { ...base, text: "Nobody has a field on this document yet.", action: "go-to-document", actionLabel: "Go to document" };
      case "SIGNER_MISSING_SIGNATURE":
        return { ...base, text: "No signature yet.", action: "place-for", actionLabel: "Place a signature" };
      case "REVIEWER_MISSING_REVIEW_BLOCK":
        return { ...base, text: "No review stamp yet, so their review won't show on the document.", action: "place-for", actionLabel: "Place a review stamp" };
      case "ACK_RECIPIENT_MISSING_ACK_FIELD":
        return { ...base, text: "Nothing to tick to confirm they received it.", action: "place-for", actionLabel: "Place a checkbox" };
      case "INCOMPATIBLE_ROLE":
        return {
          ...base,
          text: `${first ? fieldName(first) : "A field"} on ${whereOf(d.fields)} can't be filled by ${person ? aRole(person.role) : "them"}.`,
          action: "choose-person", actionLabel: "Who fills this in?",
          candidates: first ? candidatesFor(first) : [],
        };
      case "BLOCKING_FIELD_ON_NON_BLOCKING_ROLE":
        return {
          ...base,
          text: `${first ? fieldName(first) : "A field"} on ${whereOf(d.fields)} is required, but ${person ? aRole(person.role) : "they"} never fills anything in.`,
          action: "make-optional", actionLabel: "Make optional",
        };
      case "UNASSIGNED_FIELD": {
        const candidates = first ? candidatesFor(first) : [];
        if (candidates.length === 0 && first) {
          return {
            ...base,
            text: `${named}: nobody on this document can fill a ${FIELD_TYPE_LABELS[first.type]}.`,
            action: "remove-field", actionLabel: many ? `Delete all ${d.fields.length} copies` : "Delete field",
          };
        }
        return { ...base, text: `${named} has nobody to fill it in.`, action: "choose-person", actionLabel: "Who fills this in?", candidates };
      }
      case "UNKNOWN_PARTICIPANT":
        return {
          ...base,
          text: `${named} was for someone who is no longer on this document.`,
          action: "choose-person", actionLabel: "Who fills this in?",
          candidates: first ? candidatesFor(first) : [],
        };
      case "FIELD_OUT_OF_BOUNDS":
        return { ...base, text: `${named} goes past the edge of the page.`, action: "move-onto-page", actionLabel: "Move onto the page" };
      case "NEAR_PAGE_EDGE":
        return { ...base, text: `${named} is very close to the edge and may be cut off when printed.`, action: "move-inside-margin", actionLabel: "Move inside the margin" };
      case "FIELD_OVERLAP": {
        const a = first;
        const b = d.partner;
        const pages = d.fields.length > 1 ? ` on ${whereOf(d.fields)}` : "";
        return {
          ...base,
          fieldIds: [a, b].filter((f): f is FieldDefinition => f !== undefined).map(f => f.id),
          text: `${a ? fieldName(a) : "A field"} and ${b ? fieldName(b) : "another field"} overlap${pages}.`,
          action: "show-both", actionLabel: "Show me",
        };
      }
      case "UNSUPPORTED_BACKEND_TYPE":
        return {
          ...base,
          text: `${named} is a ${first ? FIELD_TYPE_LABELS[first.type] : "field type"} field, which can't be sent yet.`,
          action: "remove-field", actionLabel: many ? `Delete all ${d.fields.length} copies` : "Delete field",
        };
      case "UNSAVED_EDITS":
        // Never an item — see `unsaved`. Kept for exhaustiveness.
        return { ...base, text: "Your latest changes aren't saved yet.", action: "go-to-document", actionLabel: "Go to document" };
    }
  };

  // Groups, in reading order: general, then each person in the order they
  // were added, then pages in document and page order, then documents.
  const groupTitle = (key: string): { kind: CheckGroup["kind"]; title: string; order: number[] } => {
    if (key === "general") return { kind: "general", title: "Documents", order: [0] };
    if (key.startsWith("person:")) {
      const id = key.slice("person:".length);
      const p = personById.get(id);
      const index = participants.findIndex(x => x.id === id);
      return {
        kind: "person",
        title: p ? `${p.name} · ${PREP_PARTICIPANT_ROLE_LABELS[p.role]}` : "Participant",
        order: [1, index < 0 ? Number.MAX_SAFE_INTEGER : index],
      };
    }
    if (key.startsWith("page:")) {
      const [, documentId = "", pageId = ""] = key.split(":");
      const docIndex = documents.findIndex(d => d.id === documentId);
      const n = pageNumberOf(documentId, pageId);
      const page = n === null ? "A page" : `Page ${n}`;
      return {
        kind: "page",
        title: multiDoc ? `${docName(documentId)} · ${page}` : page,
        order: [2, docIndex < 0 ? Number.MAX_SAFE_INTEGER : docIndex, n ?? Number.MAX_SAFE_INTEGER],
      };
    }
    const documentId = key.slice("doc:".length);
    const docIndex = documents.findIndex(d => d.id === documentId);
    return { kind: "document", title: docName(documentId), order: [3, docIndex < 0 ? Number.MAX_SAFE_INTEGER : docIndex] };
  };

  const group = (severity: "error" | "warning"): CheckGroup[] => {
    const buckets = new Map<string, CheckItem[]>();
    for (const d of drafts.values()) {
      if (d.severity !== severity) continue;
      const list = buckets.get(d.groupKey) ?? [];
      list.push(toItem(d));
      buckets.set(d.groupKey, list);
    }
    return [...buckets.entries()]
      .map(([key, items]) => ({ key, items, ...groupTitle(key) }))
      .sort((a, b) => compareGroupOrder(a.order, b.order))
      .map(({ key, kind, title, order, items }) => ({ key, kind, title, order, items }));
  };

  const groups = group("error");
  const optional = group("warning");
  const count = (gs: readonly CheckGroup[]) => gs.reduce((n, g) => n + g.items.length, 0);
  return {
    groups,
    optional,
    mustFixCount: count(groups),
    optionalCount: count(optional),
    unsaved,
    firstProblem: groups[0]?.items[0] ?? null,
  };
}

// ── Ticking lines off as they are fixed ─────────────────────────────────────

/** A line of the open panel: still to do, or fixed while the panel was open. */
export interface DisplayItem {
  readonly item:  CheckItem;
  readonly fixed: boolean;
}

export interface DisplayGroup {
  readonly key:   string;
  readonly kind:  CheckGroup["kind"];
  readonly title: string;
  readonly order: readonly number[];
  readonly items: readonly DisplayItem[];
}

/** What the open panel lists: the check, plus the lines fixed since it opened. */
export interface CheckDisplay {
  readonly groups:   readonly DisplayGroup[];
  readonly optional: readonly DisplayGroup[];
}

export const EMPTY_CHECK_DISPLAY: CheckDisplay = { groups: [], optional: [] };

function mergeSection(previous: readonly DisplayGroup[], current: readonly CheckGroup[]): DisplayGroup[] {
  const liveItems = new Map<string, { item: CheckItem; groupKey: string }>();
  for (const g of current) for (const item of g.items) liveItems.set(item.key, { item, groupKey: g.key });

  // The lines already on screen keep their place. One that is gone from the
  // check was fixed: it stays, ticked, so the sender sees the fix land. One
  // that came back (undo) is live again where it was.
  const placed = new Set<string>();
  const groups = previous.map(g => {
    const liveGroup = current.find(c => c.key === g.key);
    return {
      key: g.key,
      kind: g.kind,
      title: liveGroup?.title ?? g.title,
      order: liveGroup?.order ?? g.order,
      items: g.items.flatMap((line): DisplayItem[] => {
        const live = liveItems.get(line.item.key);
        if (!live) return [{ item: line.item, fixed: true }];
        // Its field moved to another page: it is listed under that page below.
        if (live.groupKey !== g.key) return [];
        placed.add(line.item.key);
        return [{ item: live.item, fixed: false }];
      }),
    };
  });

  // New problems join the end of their group, or start a new one.
  for (const cg of current) {
    const fresh = cg.items.filter(item => !placed.has(item.key));
    if (fresh.length === 0) continue;
    let target = groups.find(g => g.key === cg.key);
    if (!target) {
      target = { key: cg.key, kind: cg.kind, title: cg.title, order: cg.order, items: [] };
      groups.push(target);
    }
    target.items.push(...fresh.map(item => ({ item, fixed: false })));
  }

  // Groups in reading order; a group of only ticked lines keeps its place.
  return groups
    .filter(g => g.items.length > 0)
    .sort((a, b) => compareGroupOrder(a.order, b.order));
}

/**
 * The panel's next list, from what it showed and the latest check. Pure, so
 * "a fixed line ticks off in place, a new problem appears in its group" is
 * tested without rendering. Start from EMPTY_CHECK_DISPLAY when the panel
 * opens; nothing is ticked then.
 */
export function mergeCheckDisplay(previous: CheckDisplay, check: FieldCheck): CheckDisplay {
  return {
    groups:   mergeSection(previous.groups, check.groups),
    optional: mergeSection(previous.optional, check.optional),
  };
}
