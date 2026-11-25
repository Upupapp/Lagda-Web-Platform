// Field-placement editor domain models for /app/prepare/fields.
// All coordinates are NORMALIZED (0–1) relative to the logical page dimensions.
// Frontend-only: no PDF parsing, no real upload, no real signing, no real modification.
// Burgundy (#67023B) is NEVER used here — it is eNotary-only.

import type { PrepParticipantRole } from "./prepare";

// ── Identity types ────────────────────────────────────────────────────────────

export type FieldId          = string;
export type EditorDocumentId = string;
export type EditorPageId     = string;

export function makeFieldId(): FieldId {
  return `field_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

// ── Field types ───────────────────────────────────────────────────────────────
// No eNotary fields, no notarial seals, no password/OTP fields.

export type FieldType =
  | "signature"
  | "signature-block"
  // Server-stamped outcome blocks (the backend fills them, never the
  // recipient): "Reviewed" / "Approved" (or "Skipped") with the date, and the
  // participant's printed name beneath the rule, like a signature-block.
  | "review-block"
  | "approval-block"
  | "initials"
  | "full-name"
  | "date-signed"
  | "text"
  | "multiline-text"
  | "checkbox"
  | "radio-group"
  | "email"
  | "title"
  | "company"
  | "acknowledgment"
  | "sender-text";

// ── Editor interaction modes ──────────────────────────────────────────────────

export type EditorMode =
  | "select"
  | "place-field"
  | "keyboard-place"
  | "field-list";

export type EditorSaveState =
  | "idle"
  | "saved-in-session"
  | "unsaved-changes"
  | "error";

export type EditorLoadState =
  | "initializing"
  | "ready"
  | "error"
  | "draft-unavailable"
  | "document-unavailable"
  | "permission-denied";

// ── Normalized coordinates ────────────────────────────────────────────────────
// x, y, width, height are all 0–1 relative to page dimensions.
// x=0, y=0 is the top-left of the page.
// Conversion to pixels: pixelX = rect.x * pageWidthPx; etc.

export interface NormalizedRect {
  x:      number; // 0–1 from left edge
  y:      number; // 0–1 from top edge
  width:  number; // 0–1 of page width
  height: number; // 0–1 of page height
}

// ── Field size constraints ────────────────────────────────────────────────────
// Normalized values; page is A4 portrait (595x842 CSS px at 100% zoom).
// Width relative to page width (595); height relative to page height (842).

export interface FieldSizeConstraints {
  defaultWidth:  number;
  defaultHeight: number;
  minWidth:      number;
  minHeight:     number;
  maxWidth:      number;
  maxHeight:     number;
  resizable:     boolean;
}

// At 100% zoom: A4 portrait = 595 x 842 CSS px
// checkbox 24×24px → w=24/595≈0.040, h=24/842≈0.028
export const FIELD_SIZE_CONSTRAINTS: Record<FieldType, FieldSizeConstraints> = {
  "signature":      { defaultWidth: 0.302, defaultHeight: 0.059, minWidth: 0.10,  minHeight: 0.030, maxWidth: 0.65, maxHeight: 0.130, resizable: true  },
  // Tall enough for the mark, the rule and an 11pt name beneath it.
  "signature-block":{ defaultWidth: 0.336, defaultHeight: 0.095, minWidth: 0.20,  minHeight: 0.070, maxWidth: 0.65, maxHeight: 0.180, resizable: true  },
  // Same box as a signature-block: stamp above the rule, the name beneath.
  "review-block":   { defaultWidth: 0.336, defaultHeight: 0.095, minWidth: 0.20,  minHeight: 0.070, maxWidth: 0.65, maxHeight: 0.180, resizable: true  },
  "approval-block": { defaultWidth: 0.336, defaultHeight: 0.095, minWidth: 0.20,  minHeight: 0.070, maxWidth: 0.65, maxHeight: 0.180, resizable: true  },
  "initials":       { defaultWidth: 0.118, defaultHeight: 0.047, minWidth: 0.060, minHeight: 0.030, maxWidth: 0.25, maxHeight: 0.090, resizable: true  },
  "full-name":      { defaultWidth: 0.336, defaultHeight: 0.036, minWidth: 0.15,  minHeight: 0.024, maxWidth: 0.75, maxHeight: 0.060, resizable: true  },
  "date-signed":    { defaultWidth: 0.218, defaultHeight: 0.036, minWidth: 0.12,  minHeight: 0.024, maxWidth: 0.42, maxHeight: 0.060, resizable: true  },
  "text":           { defaultWidth: 0.336, defaultHeight: 0.036, minWidth: 0.10,  minHeight: 0.024, maxWidth: 0.80, maxHeight: 0.060, resizable: true  },
  "multiline-text": { defaultWidth: 0.437, defaultHeight: 0.095, minWidth: 0.15,  minHeight: 0.060, maxWidth: 0.85, maxHeight: 0.280, resizable: true  },
  "checkbox":       { defaultWidth: 0.040, defaultHeight: 0.028, minWidth: 0.030, minHeight: 0.021, maxWidth: 0.09, maxHeight: 0.064, resizable: false },
  "radio-group":    { defaultWidth: 0.302, defaultHeight: 0.083, minWidth: 0.15,  minHeight: 0.050, maxWidth: 0.65, maxHeight: 0.250, resizable: true  },
  "email":          { defaultWidth: 0.336, defaultHeight: 0.036, minWidth: 0.15,  minHeight: 0.024, maxWidth: 0.75, maxHeight: 0.060, resizable: true  },
  "title":          { defaultWidth: 0.252, defaultHeight: 0.036, minWidth: 0.10,  minHeight: 0.024, maxWidth: 0.55, maxHeight: 0.060, resizable: true  },
  "company":        { defaultWidth: 0.302, defaultHeight: 0.036, minWidth: 0.10,  minHeight: 0.024, maxWidth: 0.65, maxHeight: 0.060, resizable: true  },
  "acknowledgment": { defaultWidth: 0.504, defaultHeight: 0.042, minWidth: 0.20,  minHeight: 0.028, maxWidth: 0.85, maxHeight: 0.090, resizable: true  },
  "sender-text":    { defaultWidth: 0.403, defaultHeight: 0.036, minWidth: 0.10,  minHeight: 0.024, maxWidth: 0.85, maxHeight: 0.180, resizable: true  },
};

// ── Orientation (135) ─────────────────────────────────────────────────────────

/**
 * Degrees COUNTER-clockwise a field's content is turned — the PDF convention
 * the server draws with.
 *
 *   0   upright
 *   90  reads from bottom to top, the tops of the letters toward the left
 *       edge: the signature up the left margin of a multi-page deed
 *   270 reads from top to bottom
 *
 * The rect is always the box ON THE PAGE, so a turned box is tall and narrow.
 */
export type FieldRotation = 0 | 90 | 270;

export const FIELD_ROTATIONS: readonly FieldRotation[] = [0, 90, 270];

/**
 * The types that may be turned: the ones nobody types into. The same set the
 * server accepts (core `mayRotateFieldType`); a text box is typed into, and
 * typing sideways is the one experience this must not create.
 */
const ROTATABLE_FIELD_TYPES: ReadonlySet<FieldType> = new Set<FieldType>([
  "signature", "initials", "signature-block",
  "full-name", "email", "date-signed",
  "review-block", "approval-block",
]);

export function mayRotateFieldType(type: FieldType): boolean {
  return ROTATABLE_FIELD_TYPES.has(type);
}

/** A field's orientation, reading an absent one as upright. */
export function rotationOf(field: { readonly rotation?: FieldRotation | null }): FieldRotation {
  return field.rotation === 90 || field.rotation === 270 ? field.rotation : 0;
}

/** The Turn action's cycle: upright, then up the side, then down it. */
export function nextRotation(rotation: FieldRotation): FieldRotation {
  return rotation === 0 ? 90 : rotation === 90 ? 270 : 0;
}

export const ROTATION_LABELS: Record<FieldRotation, string> = {
  0:   "Upright",
  90:  "Reads bottom to top",
  270: "Reads top to bottom",
};

/** A4 portrait, WIDTH / HEIGHT — the page the size table above was tuned on. */
export const A4_ASPECT_RATIO = 595 / 842;

/**
 * The size limits of a field's box ON THE PAGE.
 *
 * Upright, the table above. Turned, the box is the same field on its side:
 * its width on the page is the field's height, and its height the field's
 * width. Each is normalised against its own page axis, so moving a length
 * from one axis to the other converts it by the page's shape.
 */
export function constraintsFor(
  type: FieldType,
  rotation: FieldRotation = 0,
  aspectRatio: number = A4_ASPECT_RATIO,
): FieldSizeConstraints {
  const c = FIELD_SIZE_CONSTRAINTS[type];
  if (rotation === 0) return c;
  const ar = aspectRatio > 0 ? aspectRatio : A4_ASPECT_RATIO;
  return {
    defaultWidth:  c.defaultHeight / ar,
    defaultHeight: c.defaultWidth * ar,
    minWidth:      c.minHeight / ar,
    minHeight:     c.minWidth * ar,
    maxWidth:      c.maxHeight / ar,
    maxHeight:     c.maxWidth * ar,
    resizable:     c.resizable,
  };
}

/**
 * A box turned a quarter turn about its own centre: upright to on its side,
 * or back. The field keeps its physical size; only which way it lies
 * changes. The caller clamps the result onto the page.
 */
export function quarterTurnRect(
  rect: NormalizedRect,
  aspectRatio: number = A4_ASPECT_RATIO,
): NormalizedRect {
  const ar = aspectRatio > 0 ? aspectRatio : A4_ASPECT_RATIO;
  const width  = rect.height / ar;
  const height = rect.width * ar;
  return {
    x: rect.x + rect.width / 2 - width / 2,
    y: rect.y + rect.height / 2 - height / 2,
    width,
    height,
  };
}

// ── Field type display metadata ───────────────────────────────────────────────

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  "signature":      "Signature",
  "signature-block":"Signature over Name",
  "review-block":   "Reviewed over Name",
  "approval-block": "Approved over Name",
  "initials":       "Initials",
  "full-name":      "Full Name",
  "date-signed":    "Date Signed",
  "text":           "Text",
  "multiline-text": "Multiline Text",
  "checkbox":       "Checkbox",
  "radio-group":    "Radio Group",
  "email":          "Email",
  "title":          "Title / Position",
  "company":        "Company",
  "acknowledgment": "Acknowledgment",
  "sender-text":    "Sender Text",
};

export const FIELD_TYPE_ICONS: Record<FieldType, string> = {
  "signature":      "✍",
  "signature-block":"✍",
  "review-block":   "✔",
  "approval-block": "✪",
  "initials":       "Ii",
  "full-name":      "Aa",
  "date-signed":    "📅",
  "text":           "T",
  "multiline-text": "¶",
  "checkbox":       "☑",
  "radio-group":    "◉",
  "email":          "@",
  "title":          "Ti",
  "company":        "🏢",
  "acknowledgment": "✓",
  "sender-text":    "S",
};

export const FIELD_TYPE_DESCRIPTIONS: Record<FieldType, string> = {
  "signature":      "Participant handwritten or typed signature",
  "signature-block":"Signature with the participant's full name printed beneath it — they only sign",
  "review-block":   "Stamped 'Reviewed' with the date when the reviewer completes, with their name printed beneath",
  "approval-block": "Stamped 'Approved' (or 'Skipped') with the date, name beneath",
  "initials":       "Participant initials on a page",
  "full-name":      "Participant's legal full name",
  "date-signed":    "Date recorded when participant completes this field",
  "text":           "Single-line text entry",
  "multiline-text": "Multi-line text entry",
  "checkbox":       "Boolean checkbox — checked or unchecked",
  "radio-group":    "Select one option from a defined group",
  "email":          "Participant's email address",
  "title":          "Participant's job title or position",
  "company":        "Participant's organisation name",
  "acknowledgment": "Required explicit acknowledgment by the participant",
  "sender-text":    "Read-only text you provide; visible to all recipients",
};

// "plan-required: null" = available on all plans (demonstration)
export type FieldPlanTier = "all" | "standard" | "enterprise" | "planned";
export const FIELD_PLAN_TIER: Record<FieldType, FieldPlanTier> = {
  "signature":      "all",
  "signature-block":"all",
  "review-block":   "all",
  "approval-block": "all",
  "initials":       "all",
  "full-name":      "all",
  "date-signed":    "all",
  "text":           "all",
  "multiline-text": "all",
  "checkbox":       "all",
  "radio-group":    "standard",
  "email":          "all",
  "title":          "all",
  "company":        "all",
  "acknowledgment": "all",
  "sender-text":    "all",
};

export const FIELD_TYPE_GROUPS: { label: string; types: FieldType[] }[] = [
  { label: "Signature & Identity",  types: ["signature", "signature-block", "review-block", "approval-block", "initials", "full-name", "date-signed"] },
  { label: "Data Entry",            types: ["text", "multiline-text", "checkbox", "radio-group"] },
  { label: "Participant Details",   types: ["email", "title", "company"] },
  { label: "Acknowledgment",        types: ["acknowledgment"] },
  { label: "Sender Content",        types: ["sender-text"] },
];

// ── Role/field compatibility ──────────────────────────────────────────────────
// sender-text is not assigned to participants — it is sender-only.

export const FIELD_ELIGIBLE_ROLES: Record<FieldType, PrepParticipantRole[]> = {
  // Approvers and reviewers may carry a signature too — the backend has
  // always accepted one (`canHoldFields`), and refusing it here was what sent
  // an approver's signature to a signer, or into an unfixable loop. Neither
  // is REQUIRED: an approver completes by approving, with or without fields.
  "signature":      ["signer", "approver", "reviewer"],
  // Signers only: an approver's signature boxes are stamped with the approval
  // outcome instead, and a printed name under that stamp would misstate it.
  "signature-block":["signer"],
  // Reviewer-only / approver-only: the stamp states THEIR outcome.
  "review-block":   ["reviewer"],
  "approval-block": ["approver"],
  "initials":       ["signer", "approver"],
  "full-name":      ["signer", "approver", "reviewer", "acknowledgment-recipient"],
  "date-signed":    ["signer", "approver"],
  "text":           ["signer", "approver", "reviewer", "acknowledgment-recipient"],
  "multiline-text": ["signer", "approver", "reviewer"],
  "checkbox":       ["signer", "approver", "reviewer", "acknowledgment-recipient"],
  "radio-group":    ["signer", "approver", "reviewer", "acknowledgment-recipient"],
  "email":          ["signer", "approver"],
  "title":          ["signer", "approver"],
  "company":        ["signer", "approver"],
  "acknowledgment": ["signer", "approver", "reviewer", "acknowledgment-recipient"],
  "sender-text":    [],  // sender-only; no participant assignment
};

export function isRoleEligibleForField(role: PrepParticipantRole, type: FieldType): boolean {
  return FIELD_ELIGIBLE_ROLES[type].includes(role);
}

/**
 * Whether the sender may choose if a field is required.
 *
 *   "always" — a review-block is how a reviewer's completion is recorded, so
 *              it is inherently required.
 *   "never"  — an approval-block is optional by nature (an approver may skip,
 *              and the stamp then says so); sender text is not completed by
 *              anybody.
 *   "choice" — everything else: the Required toggle decides.
 */
export type FieldRequiredPolicy = "always" | "never" | "choice";

export function fieldRequiredPolicy(type: FieldType): FieldRequiredPolicy {
  if (type === "review-block") return "always";
  if (type === "approval-block" || type === "sender-text") return "never";
  return "choice";
}

/** The `required` a newly placed field of this type starts with. */
export function defaultRequiredFor(type: FieldType): boolean {
  return fieldRequiredPolicy(type) !== "never";
}

/** Blocks drawn as a mark/stamp above a rule with the participant's name beneath. */
export const NAME_BLOCK_FIELD_TYPES: readonly FieldType[] = ["signature-block", "review-block", "approval-block"];

export function isNameBlockType(type: FieldType): boolean {
  return NAME_BLOCK_FIELD_TYPES.includes(type);
}

/** Filled by the server at completion; the recipient never enters a value. */
export function isServerStampedType(type: string): boolean {
  return type === "review-block" || type === "approval-block";
}

// ── Participant visual identity ───────────────────────────────────────────────
// Color is supplemental — labels and initials are the primary identifier.

export const PARTICIPANT_ACCENT_COLORS = [
  "#2E7BB5",  // Blue
  "#5C6BC0",  // Indigo
  "#0F9D9D",  // Teal
  "#4CAF7D",  // Green
  "#F4A261",  // Orange
  "#7B5EA7",  // Purple
  "#546E7A",  // Blue-grey
  "#8D6048",  // Brown
];

export interface ParticipantEditorIdentity {
  participantId: string;
  index:         number;
  label:         string;   // "P1", "P2", …
  initials:      string;   // "AR", "MS", …
  colorHex:      string;   // supplemental only
  displayName:   string;
  role:          PrepParticipantRole;
}

export function buildParticipantIdentity(
  participantId: string,
  index: number,
  name: string,
  role: PrepParticipantRole,
): ParticipantEditorIdentity {
  const words    = name.trim().split(/\s+/).filter(Boolean);
  const initials = words.length >= 2
    ? (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase()
    : (words[0]?.slice(0, 2) ?? "??").toUpperCase();
  return {
    participantId,
    index,
    label:       `P${index + 1}`,
    initials,
    colorHex:    PARTICIPANT_ACCENT_COLORS[index % PARTICIPANT_ACCENT_COLORS.length]!,
    displayName: name || `Participant ${index + 1}`,
    role,
  };
}

// ── Radio option ──────────────────────────────────────────────────────────────

export interface RadioOption {
  id:    string;
  label: string;
}

// ── Field definition ──────────────────────────────────────────────────────────

export interface FieldDefinition {
  id:            FieldId;
  type:          FieldType;
  documentId:    EditorDocumentId;
  pageId:        EditorPageId;
  rect:          NormalizedRect;
  participantId: string | null;   // null = sender field or unassigned
  /**
   * 062/064. A value the SENDER supplied, rendered into the document without
   * pretending a recipient typed it.
   *
   * Set when the field came from a template variable. Mutually exclusive with
   * `participantId`: the backend refuses a field that has both or neither.
   */
  staticValue?: string | null;
  /**
   * 135. Which way the field reads — see FieldRotation. Absent means upright,
   * which is what every field from before 135 is.
   */
  rotation?:     FieldRotation;
  /**
   * 135. Copies of one field placed on other pages ("Place on other pages")
   * share this id, and move, resize, turn and change together. Absent or
   * null: a field on its own. An editing link only — the signing request
   * never sees it.
   */
  copyGroup?:    string | null;
  label:         string;
  required:      boolean;
  layer:         number;          // z-order; higher = on top
  placeholder?:  string;
  multiline?:    boolean;
  requiredChecked?: boolean;
  radioGroupId?: string;
  radioOptions?: RadioOption[];
  senderText?:   string;
  // `true` for a field that only exists in this browser session (not yet
  // saved to a real backend preparation, or the backend integration is
  // off). `false` for a field that was just loaded FROM a real backend
  // preparation — see field-sync.ts's fromBackendField(). Widened from a
  // literal `true` (P1.5 §11) once real persistence made that literal
  // inaccurate for backend-sourced fields; every existing call site that
  // passed `true` still type-checks unchanged.
  demonstrationOnly: boolean;
}

// ── Editor page and document ──────────────────────────────────────────────────

export interface EditorPage {
  id:          EditorPageId;
  documentId:  EditorDocumentId;
  pageNumber:  number;
  aspectRatio: number;   // width / height; A4 portrait ≈ 0.7068
  label:       string;
}

export interface EditorDocument {
  id:          EditorDocumentId;
  prepFileId:  string;  // references PrepFile.id
  displayName: string;
  pageCount:   number;
  pages:       EditorPage[];
}

// ── Editor history ─────────────────────────────────────────────────────────────

export interface EditorHistoryEntry {
  fields:      FieldDefinition[];
  description: string;
}

export const EDITOR_HISTORY_LIMIT = 50;

// ── Validation ─────────────────────────────────────────────────────────────────

/**
 * Every issue code the Place Fields step can raise — the placement validator
 * (mock/field-editor.service) plus the real-backend persistability checks
 * (prepare/field-autofix). The in-editor guide is keyed on this list, so a
 * code added here without an explanation fails to type-check.
 */
export const FIELD_ISSUE_CODES = [
  "NO_DOCUMENTS",
  "UNASSIGNED_FIELD",
  "FIELD_OUT_OF_BOUNDS",
  "UNKNOWN_PARTICIPANT",
  "INCOMPATIBLE_ROLE",
  "BLOCKING_FIELD_ON_NON_BLOCKING_ROLE",
  "SIGNER_MISSING_SIGNATURE",
  "REVIEWER_MISSING_REVIEW_BLOCK",
  "ACK_RECIPIENT_MISSING_ACK_FIELD",
  "FIELD_OVERLAP",
  "NEAR_PAGE_EDGE",
  "DOCUMENT_NO_PARTICIPANT_FIELDS",
  "UNSUPPORTED_BACKEND_TYPE",
  "UNSAVED_EDITS",
] as const;

export type FieldIssueCode = (typeof FIELD_ISSUE_CODES)[number];

export interface FieldValidationIssue {
  id:            string;
  severity:      "error" | "warning";
  code:          string;
  message:       string;
  fieldId?:      FieldId;
  documentId?:   EditorDocumentId;
  pageId?:       EditorPageId;
  participantId?: string;
  /** FIELD_OVERLAP: the other field of the pair, so both can be shown. */
  relatedFieldId?: FieldId;
  suggestion?:   string;
}

export interface ParticipantFieldCoverage {
  participantId:     string;
  name:              string;
  role:              PrepParticipantRole;
  fieldCount:        number;
  requiredFieldCount: number;
  hasSignature:      boolean;
  issues:            FieldValidationIssue[];
  isSatisfied:       boolean;
}

export interface FieldPlacementValidation {
  isValid:            boolean;
  readyToContinue:    boolean;
  errors:             FieldValidationIssue[];
  warnings:           FieldValidationIssue[];
  participantCoverage: ParticipantFieldCoverage[];
  totalFieldCount:    number;
  unassignedCount:    number;
  documentIds:        EditorDocumentId[];
}

// ── Coordinate utilities ──────────────────────────────────────────────────────

export function defaultFieldRect(
  type:   FieldType,
  clickX = 0.35,
  clickY = 0.35,
): NormalizedRect {
  const c = FIELD_SIZE_CONSTRAINTS[type];
  const x = Math.max(0, Math.min(1 - c.defaultWidth,  clickX - c.defaultWidth  / 2));
  const y = Math.max(0, Math.min(1 - c.defaultHeight, clickY - c.defaultHeight / 2));
  return { x, y, width: c.defaultWidth, height: c.defaultHeight };
}

/**
 * A rect held to its type's size limits and onto the page. A turned field is
 * held to the limits of the box on its side — see `constraintsFor`.
 */
export function clampRect(
  rect: NormalizedRect,
  type: FieldType,
  rotation: FieldRotation = 0,
  aspectRatio: number = A4_ASPECT_RATIO,
): NormalizedRect {
  const c = constraintsFor(type, rotation, aspectRatio);
  const width  = Math.max(c.minWidth,  Math.min(c.maxWidth,  rect.width));
  const height = Math.max(c.minHeight, Math.min(c.maxHeight, rect.height));
  const x      = Math.max(0, Math.min(1 - width,  rect.x));
  const y      = Math.max(0, Math.min(1 - height, rect.y));
  return { x, y, width, height };
}

export function clampMoveRect(rect: NormalizedRect): NormalizedRect {
  return {
    ...rect,
    x: Math.max(0, Math.min(1 - rect.width,  rect.x)),
    y: Math.max(0, Math.min(1 - rect.height, rect.y)),
  };
}

// Detect meaningful overlap (> 20% shared area of the smaller field)
export function detectOverlap(a: NormalizedRect, b: NormalizedRect): boolean {
  const overlapX = Math.max(0, Math.min(a.x + a.width,  b.x + b.width)  - Math.max(a.x, b.x));
  const overlapY = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  if (overlapX <= 0 || overlapY <= 0) return false;
  const overlapArea = overlapX * overlapY;
  const minArea     = Math.min(a.width * a.height, b.width * b.height);
  return minArea > 0 && overlapArea / minArea > 0.20;
}

// Safe margin: 3% from each edge is the guidance zone (editor hint only, not a legal/printing guarantee)
export const SAFE_MARGIN = 0.03;

export function isNearPageEdge(rect: NormalizedRect): boolean {
  return (
    rect.x < SAFE_MARGIN ||
    rect.y < SAFE_MARGIN ||
    rect.x + rect.width  > 1 - SAFE_MARGIN ||
    rect.y + rect.height > 1 - SAFE_MARGIN
  );
}

// ── Resize handles ─────────────────────────────────────────────────────────────

export type ResizeHandle = "nw" | "n" | "ne" | "w" | "e" | "sw" | "s" | "se";

export const RESIZE_HANDLES: ResizeHandle[] = ["nw", "n", "ne", "w", "e", "sw", "s", "se"];

export function applyResizeDelta(
  origRect: NormalizedRect,
  handle:   ResizeHandle,
  dx:       number,   // normalized delta
  dy:       number,
  type:     FieldType,
  rotation: FieldRotation = 0,
  aspectRatio: number = A4_ASPECT_RATIO,
): NormalizedRect {
  let { x, y, width, height } = origRect;
  const c = constraintsFor(type, rotation, aspectRatio);

  if (handle.includes("w")) { x += dx; width  -= dx; }
  if (handle.includes("e")) { width  += dx; }
  if (handle.includes("n")) { y += dy; height -= dy; }
  if (handle.includes("s")) { height += dy; }

  width  = Math.max(c.minWidth,  Math.min(c.maxWidth,  width));
  height = Math.max(c.minHeight, Math.min(c.maxHeight, height));
  x      = Math.max(0, Math.min(1 - width,  x));
  y      = Math.max(0, Math.min(1 - height, y));
  return { x, y, width, height };
}

// ── Command 20 recipient-flow preview data ────────────────────────────────────
// A sanitized read-model for Command 20. No sender internals, no private data.

export interface RecipientFlowField {
  id:            FieldId;
  type:          FieldType;
  documentId:    EditorDocumentId;
  pageId:        EditorPageId;
  rect:          NormalizedRect;
  participantId: string | null;
  label:         string;
  required:      boolean;
  layer:         number;
  rotation?:     FieldRotation;
  placeholder?:  string;
  multiline?:    boolean;
  requiredChecked?: boolean;
  radioGroupId?: string;
  radioOptions?: RadioOption[];
}

export interface RecipientFlowPage {
  id:          EditorPageId;
  pageNumber:  number;
  aspectRatio: number;
  fields:      RecipientFlowField[];
}

export interface RecipientFlowDocument {
  id:        EditorDocumentId;
  pages:     RecipientFlowPage[];
  fieldCount: number;
}

export interface RecipientFlowPreview {
  documents:          RecipientFlowDocument[];
  totalFieldCount:    number;
  demonstrationOnly:  true;
}

export function buildRecipientFlowPreview(
  documents: EditorDocument[],
  fields:    FieldDefinition[],
): RecipientFlowPreview {
  const docs = documents.map(doc => {
    const docFields = fields.filter(f => f.documentId === doc.id);
    return {
      id:          doc.id,
      fieldCount:  docFields.length,
      pages:       doc.pages.map(page => ({
        id:          page.id,
        pageNumber:  page.pageNumber,
        aspectRatio: page.aspectRatio,
        fields:      docFields
          .filter(f => f.pageId === page.id)
          .map(f => ({
            id:            f.id,
            type:          f.type,
            documentId:    f.documentId,
            pageId:        f.pageId,
            rect:          f.rect,
            participantId: f.participantId,
            label:         f.label,
            required:      f.required,
            layer:         f.layer,
            ...(f.rotation ? { rotation: f.rotation } : {}),
            placeholder:   f.placeholder,
            multiline:     f.multiline,
            requiredChecked: f.requiredChecked,
            radioGroupId:  f.radioGroupId,
            radioOptions:  f.radioOptions,
          } satisfies RecipientFlowField)),
      })),
    };
  });
  return {
    documents:       docs,
    totalFieldCount: fields.length,
    demonstrationOnly: true,
  };
}
