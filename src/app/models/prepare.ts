// Preparation workflow domain models for /app/prepare/*.
// The preparation flow is FRONTEND-ONLY — no real uploads, no real invitations.
// Extends existing types: RoutingMode (transaction-detail), DocumentFolder/Tag (documents),
// AuthMethod/ParticipantRole (index). Do NOT duplicate stable domain types.
// Burgundy (#67023B) is ONLY for eNotary — never appears here.
// Do NOT add eNotary roles, routing steps, or authentication methods.

import type { RoutingMode } from "./transaction-detail";
import type { DocumentFolder, DocumentTag } from "./documents";
import type { ResolvedTemplateField } from "./templates";
import { USE_REAL_BACKEND } from "../services/backend-flag";

// Re-export for consumers who only import from prepare.ts
export type { RoutingMode };
export type { DocumentFolder, DocumentTag };

// ── Preparation draft identity ────────────────────────────────────────────────

export type PrepDraftId = string;
export type PrepFileId  = string;
export type PrepPaxId   = string; // participant draft ID
export type PrepGroupId = string; // routing group ID

// ── Preparation draft status (state machine) ──────────────────────────────────

export type PreparationDraftStatus =
  | "not-started"
  | "initializing"
  | "draft-created"
  | "files-required"
  | "files-configured"
  | "participants-required"
  | "participants-configured"
  | "routing-required"
  | "routing-configured"
  | "authentication-required"
  | "authentication-configured"
  | "settings-required"
  | "settings-configured"
  | "review-required"
  | "ready-for-field-placement"
  | "discarded"
  | "error";

// ── Preparation step IDs ──────────────────────────────────────────────────────

export type PreparationStepId =
  | "upload"
  | "participants"
  | "routing"
  | "authentication"
  | "settings"
  | "review"
  | "fields"
  | "authorization";

/**
 * The order of preparation, and the order the stepper renders.
 *
 * Authentication is LAST by design. It asks how a signer proves who they are,
 * which is a decision about people — so it belongs after the people, their
 * order, the document and its fields are all settled. Asked fourth, as it was,
 * it interrupted the document work to ask a question whose answer depends on
 * the very participants the sender was still adding.
 *
 * `resolveStepStates` in PrepareContext derives the unlock chain from this
 * intent. The two must be read together: changing this array without changing
 * that function leaves a step reachable before its prerequisites exist.
 */
export const PREPARATION_STEPS: {
  id: PreparationStepId; label: string; shortLabel: string; route: string;
  /** Lucide icon name. The stepper renders cards, and a card needs a face. */
  icon: string;
  /** One line, shown on the card. Says what the step is FOR, not what it is called. */
  blurb: string;
}[] = [
  { id: "upload",         label: "Documents",      shortLabel: "Docs",     route: "/app/prepare/upload",         icon: "FileText",   blurb: "The file everyone will sign" },
  { id: "participants",   label: "Participants",   shortLabel: "People",  route: "/app/prepare/participants",   icon: "Users",      blurb: "Who needs to take part" },
  { id: "routing",        label: "Order",          shortLabel: "Order",    route: "/app/prepare/routing",        icon: "ListOrdered", blurb: "When each person takes part" },
  { id: "settings",       label: "Settings",       shortLabel: "Settings", route: "/app/prepare/settings",       icon: "SlidersHorizontal", blurb: "Reminders and expiration" },
  { id: "fields",         label: "Place Fields",   shortLabel: "Fields",   route: "/app/prepare/fields",         icon: "PenLine",    blurb: "Where each signature goes" },
  { id: "authentication", label: "Authentication", shortLabel: "Auth",     route: "/app/prepare/authentication", icon: "ShieldCheck", blurb: "How participants verify access" },
  { id: "review",         label: "Review",         shortLabel: "Review",   route: "/app/prepare/review",         icon: "ClipboardCheck", blurb: "Check everything before sending" },
  { id: "authorization",  label: "Authorization",  shortLabel: "Authorize", route: "/app/prepare/authorization", icon: "BadgeCheck", blurb: "Confirm you are authorised to send" },
];

// ── Preparation step state ────────────────────────────────────────────────────

export type PreparationStepState =
  | "unavailable"          // prerequisites not met — cannot be accessed
  | "available"            // prerequisites met, not yet visited or saved
  | "current"              // the active step
  | "incomplete"           // visited but has missing required data
  | "complete"             // all required data present and valid
  | "complete-with-warning"// complete but has non-blocking warnings
  | "invalid"              // visited and has blocking errors
  | "blocked";             // explicitly blocked until a prior gate passes

// ── File models ───────────────────────────────────────────────────────────────

export type PrepFileState =
  | "ready"
  | "unsupported-type"
  | "empty-file"
  | "demonstration-size-limit"
  | "duplicate"
  | "unavailable"
  | "removed";

export const PREP_FILE_STATE_LABELS: Record<PrepFileState, string> = {
  "ready":                     "Ready",
  "unsupported-type":          "Unsupported File Type",
  "empty-file":                "Empty File",
  "demonstration-size-limit":  "File Too Large (Demonstration Limit)",
  "duplicate":                 "Duplicate File",
  "unavailable":               "File Unavailable",
  "removed":                   "Removed",
};

// A real backend upload's truthful lifecycle — see UploadStep.tsx's
// uploadFile(). Absent/undefined means "not yet attempted", not "failed".
export type RealUploadStatus = "uploading" | "processing" | "uploaded" | "failed" | "needs-reselection";

export interface PrepFile {
  id:            PrepFileId;
  fileName:      string;
  fileSizeBytes: number;
  mimeType:      string;
  fileState:     PrepFileState;
  order:         number;
  demoPageCount?: number; // an ESTIMATE from the file's size; never derived by parsing
  /** The real number of pages, as the server counted them when the file was
   *  uploaded. Absent until then, and always in the demo build. */
  pageCount?: number;

  // ── Real backend artifact (P1 document/upload integration) ──────────────
  // Everything below is a REAL backend fact once set, never fabricated —
  // see file-intake's file-registry.ts and UploadStep.tsx. The rest of this
  // draft (participants, routing, settings, etc.) stays local/demo-only
  // (PreparationDraft.demonstrationOnly) until its own integration phase —
  // this is the one part of a PrepFile that can be real ahead of that.
  backendDocumentId?: string;
  backendArtifactId?: string;
  backendDigest?: string;
  uploadStatus?: RealUploadStatus;
  uploadError?: string;
}

// ── Transaction details draft ─────────────────────────────────────────────────

export interface TransactionDetailsDraft {
  title:       string;
  description: string;   // optional internal note; never exposed to participants
  folderId:    string | null;
  tagIds:      string[];
  /**
   * The title the server holds for this draft's document, and which document
   * that is. Set when the document is created, renamed or reopened; absent
   * until then and always in the demo build. It is what stops a title being
   * sent again when nothing about it changed.
   */
  savedTitle?: { documentId: string; title: string };
}

export const DEFAULT_TRANSACTION_DETAILS: TransactionDetailsDraft = {
  title:       "",
  description: "",
  folderId:    null,
  tagIds:      [],
};

// ── Participant roles (extended for preparation) ───────────────────────────────
// Adds reviewer and acknowledgment-recipient beyond the 4 base sent-transaction roles.
// These preparation roles map to base ParticipantRole when a transaction is finalized.

export type PrepParticipantRole =
  | "signer"
  | "approver"
  | "reviewer"
  | "acknowledgment-recipient"
  | "viewer"
  | "carbon-copy";

export const PREP_PARTICIPANT_ROLE_LABELS: Record<PrepParticipantRole, string> = {
  "signer":                    "Signer",
  "approver":                  "Approver",
  "reviewer":                  "Reviewer",
  "acknowledgment-recipient":  "Acknowledgment Recipient",
  "viewer":                    "Viewer",
  "carbon-copy":               "Copy Recipient",
};

export const PREP_PARTICIPANT_ROLE_DESCRIPTIONS: Record<PrepParticipantRole, string> = {
  "signer":                    "Must complete all required signature fields. Blocks completion until done.",
  "approver":                  "Must approve or reject before later participants in the workflow may proceed.",
  "reviewer":                  "Reviews the document before later signing or approval steps proceed.",
  "acknowledgment-recipient":  "Must acknowledge receipt or understanding where configured.",
  "viewer":                    "May view the document. Does not block completion.",
  "carbon-copy":               "Receives a copy of the completed document. Does not block completion.",
};

// Whether a role is a required blocking action (affects routing + review validation)
export const PREP_ROLE_IS_BLOCKING: Record<PrepParticipantRole, boolean> = {
  "signer":                    true,
  "approver":                  true,
  "reviewer":                  true,
  "acknowledgment-recipient":  true,
  "viewer":                    false,
  "carbon-copy":               false,
};

export const VALID_PREP_PARTICIPANT_ROLES: readonly PrepParticipantRole[] = [
  "signer", "approver", "reviewer", "acknowledgment-recipient", "viewer", "carbon-copy",
];

// ── Authentication method (preparation context) ───────────────────────────────
// Extends the base AuthMethod from models/index.ts with availability metadata.

export type PrepAuthMethodId =
  | "none"
  | "email-otp"
  | "sms-otp"
  | "knowledge-based"
  | "id-verification"
  | "account-signin";

export type PrepAuthAvailability =
  | "active"           // supported and available
  | "plan-dependent"   // may require a higher plan
  | "enterprise"       // enterprise only
  | "planned"          // not yet available
  | "unavailable";     // not supported in current config

export interface PrepAuthMethodConfig {
  id:           PrepAuthMethodId;
  label:        string;
  description:  string;
  availability: PrepAuthAvailability;
  requiresEmail: boolean;
  requiresPhone: boolean;
  privacyNote:  string;
  planNote?:    string;
}

export const PREP_AUTH_METHODS: PrepAuthMethodConfig[] = [
  {
    id:           "none",
    label:        "Secure Invitation Link",
    description:  "Each participant receives a unique invitation link. No additional authentication step is required.",
    availability: "active",
    requiresEmail: true,
    requiresPhone: false,
    privacyNote:  "Access is controlled by a unique link sent to the participant's email address.",
  },
  {
    id:           "email-otp",
    label:        "Email Code",
    description:  "After opening the invitation link, the participant must enter a one-time code sent to their email.",
    availability: "active",
    requiresEmail: true,
    requiresPhone: false,
    privacyNote:  "A temporary code is sent to the participant's email. No email content is stored in this demonstration.",
    planNote:     "Available on eligible LAGDA plans.",
  },
  {
    id:           "sms-otp",
    label:        "SMS Code",
    description:  "The participant must enter a one-time code sent by SMS. Requires a verified mobile number.",
    availability: "plan-dependent",
    requiresEmail: true,
    requiresPhone: true,
    privacyNote:  "A verified mobile number must be provided separately. SMS delivery is not available in this frontend demonstration.",
    planNote:     "Requires a mobile number collection step not yet available in this demonstration.",
  },
  {
    id:           "knowledge-based",
    label:        "Knowledge-Based Authentication",
    description:  "The participant answers knowledge-based questions to confirm their identity before proceeding.",
    availability: "enterprise",
    requiresEmail: true,
    requiresPhone: false,
    privacyNote:  "Knowledge-based questions are supplied by the issuing workspace. Not available in this frontend demonstration.",
    planNote:     "Enterprise feature — contact Sales for information.",
  },
  {
    id:           "id-verification",
    label:        "Identity Verification",
    description:  "The participant completes an identity verification process. This is separate from signature placement.",
    availability: "planned",
    requiresEmail: true,
    requiresPhone: false,
    privacyNote:  "Identity verification is a separate process and does not automatically establish the legal validity of the document.",
    planNote:     "Planned feature — not yet available in this demonstration.",
  },
  {
    id:           "account-signin",
    label:        "Account Sign-In",
    description:  "The participant must sign in to a LAGDA account matching their invitation email.",
    availability: "plan-dependent",
    requiresEmail: true,
    requiresPhone: false,
    privacyNote:  "Signing in does not automatically verify identity or establish legal capacity. Account creation is a separate flow.",
    planNote:     "Available on eligible LAGDA plans.",
  },
];

// ── Participant draft ─────────────────────────────────────────────────────────

export interface PrepParticipant {
  id:                  PrepPaxId;
  name:                string;
  email:               string;
  role:                PrepParticipantRole;
  organization:        string;
  isRequired:          boolean;
  routingGroupId:      PrepGroupId | null;
  authMethodOverride:  PrepAuthMethodId | null; // null = use default
}

export const EMPTY_PARTICIPANT: Omit<PrepParticipant, "id"> = {
  name:               "",
  email:              "",
  role:               "signer",
  organization:       "",
  isRequired:         true,
  routingGroupId:     null,
  authMethodOverride: null,
};

// ── Routing configuration ─────────────────────────────────────────────────────

export const ROUTING_MODE_DESCRIPTIONS: Record<RoutingMode, string> = {
  parallel:          "All participants in each routing group may act simultaneously, without waiting for one another.",
  sequential:        "Each routing step begins only after all required participants in the previous step complete their actions.",
  mixed:             "Multiple participants may act in parallel within ordered routing steps.",
  "approval-based":  "An Approver or Reviewer step must complete before later signing or acknowledgment steps begin.",
};

export type RoutingCompletionRule = "all" | "any";

export interface PrepRoutingGroup {
  id:                    PrepGroupId;
  stepNumber:            number;
  label:                 string;
  participantIds:        PrepPaxId[];
  requiredCompletionRule: RoutingCompletionRule;
}

export interface PrepRoutingConfig {
  mode:   RoutingMode;
  groups: PrepRoutingGroup[];
}

export const DEFAULT_ROUTING_CONFIG: PrepRoutingConfig = {
  mode:   "sequential",
  groups: [],
};

// ── Routing group numbering — canonical invariant ─────────────────────────────
// `stepNumber === array position + 1` must hold for every group, always. This
// is the single place that enforces it — every mutation site (add/remove/
// reorder/mode-change/default-generation/localStorage restore/participant
// reconciliation) must funnel its result through this before it reaches
// state, rather than each site renumbering by hand.
export function normalizeRoutingGroups(groups: PrepRoutingGroup[]): PrepRoutingGroup[] {
  return groups.map((g, i) => (g.stepNumber === i + 1 ? g : { ...g, stepNumber: i + 1 }));
}

function generateRoutingGroupId(): string {
  return `grp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * The order a mode starts with. Sequential: one step per person who acts, in
 * the order they were added. Parallel: everyone in one step. Mixed: everyone
 * in one group. Approval-based is derived from roles instead — see
 * deriveApprovalBasedGroups.
 */
export function buildDefaultRoutingGroups(
  mode: Exclude<RoutingMode, "approval-based">,
  participants: readonly { id: PrepPaxId; role: PrepParticipantRole }[],
): PrepRoutingGroup[] {
  const blocking = participants.filter(p => PREP_ROLE_IS_BLOCKING[p.role]);

  if (mode === "parallel") {
    return normalizeRoutingGroups([
      {
        id:                     generateRoutingGroupId(),
        stepNumber:             0,
        label:                  "All participants",
        participantIds:         blocking.map(p => p.id),
        requiredCompletionRule: "all",
      },
    ]);
  }

  if (mode === "sequential") {
    return normalizeRoutingGroups(blocking.map((p, i) => ({
      id:                     generateRoutingGroupId(),
      stepNumber:             0,
      label:                  `Step ${i + 1}`,
      participantIds:         [p.id],
      requiredCompletionRule: "all",
    })));
  }

  // mixed
  if (blocking.length === 0) return [];
  return normalizeRoutingGroups([
    {
      id:                     generateRoutingGroupId(),
      stepNumber:             0,
      label:                  "Group 1",
      participantIds:         blocking.map(p => p.id),
      requiredCompletionRule: "all",
    },
  ]);
}

/**
 * Brings a Sequential or Mixed order up to date with the people on the
 * document, keeping whatever the sender arranged.
 *
 * - Someone who left, or no longer acts, is taken out of their step.
 * - Nobody placed in any step yet: the mode's starting order is built. Every
 *   new document starts as Sequential with no steps, and only a mode CHANGE
 *   used to build them — so the radio already showing Sequential could not
 *   build them at all, and Continue stayed blocked until the sender clicked
 *   another mode and back.
 * - Someone who acts but is in no step: added at the end. Sequential gives
 *   each a step of their own; Mixed puts them together in one new group.
 */
export function reconcileArrangedRouting(
  mode: "sequential" | "mixed",
  groups: readonly PrepRoutingGroup[],
  participants: readonly { id: PrepPaxId; role: PrepParticipantRole }[],
): PrepRoutingGroup[] {
  const blocking = participants.filter(p => PREP_ROLE_IS_BLOCKING[p.role]);
  const blockingIds = new Set(blocking.map(p => p.id));
  const kept = groups.map(g => ({ ...g, participantIds: g.participantIds.filter(id => blockingIds.has(id)) }));
  const placed = new Set(kept.flatMap(g => g.participantIds));
  if (placed.size === 0) return buildDefaultRoutingGroups(mode, blocking);

  const missing = blocking.filter(p => !placed.has(p.id));
  if (missing.length === 0) return normalizeRoutingGroups(kept);
  const added: PrepRoutingGroup[] = mode === "sequential"
    ? missing.map((p, i) => ({
        id:                     generateRoutingGroupId(),
        stepNumber:             0,
        label:                  `Step ${kept.length + i + 1}`,
        participantIds:         [p.id],
        requiredCompletionRule: "all",
      }))
    : [{
        id:                     generateRoutingGroupId(),
        stepNumber:             0,
        label:                  `Group ${kept.length + 1}`,
        participantIds:         missing.map(p => p.id),
        requiredCompletionRule: "all",
      }];
  return normalizeRoutingGroups([...kept, ...added]);
}

// ── Approval-based routing — system-derived, not user-customizable ───────────
// The "approval-based" mode description ("An Approver or Reviewer step must
// complete before later signing... steps begin") and validateDraftState's
// APPROVAL_STEP_MISSING check (which hard-assumes step 1 IS the approval
// step) both establish this as a fixed two-phase structure derived entirely
// from participant roles — not a freely reorderable/addable list of steps
// like Sequential or Mixed. This function is the single source of truth for
// that derivation, called both at mode-selection and whenever the
// participant list changes, so the structure self-heals instead of drifting
// out of sync with who's actually on the transaction.
export function deriveApprovalBasedGroups(
  participants: { id: PrepPaxId; role: PrepParticipantRole }[],
  // Reused by id when re-deriving after a participant change, so React keys
  // (and each group's completion-rule choice) stay stable instead of the
  // group silently resetting every time someone edits a participant.
  existingGroups: PrepRoutingGroup[] = [],
): PrepRoutingGroup[] {
  const blocking = participants.filter(p => PREP_ROLE_IS_BLOCKING[p.role]);
  const approvers = blocking.filter(p => p.role === "approver" || p.role === "reviewer");
  const signers = blocking.filter(p => p.role === "signer" || p.role === "acknowledgment-recipient");

  const existingByLabel = new Map(existingGroups.map(g => [g.label, g]));

  const groups: PrepRoutingGroup[] = [];
  if (approvers.length > 0) {
    const prior = existingByLabel.get("Approval");
    groups.push({
      id: prior?.id ?? `grp_${Date.now()}_appr`,
      stepNumber: 0,
      label: "Approval",
      participantIds: approvers.map(p => p.id),
      requiredCompletionRule: prior?.requiredCompletionRule ?? "all",
    });
  }
  if (signers.length > 0) {
    const prior = existingByLabel.get("Signing");
    groups.push({
      id: prior?.id ?? `grp_${Date.now()}_sign`,
      stepNumber: 0,
      label: "Signing",
      participantIds: signers.map(p => p.id),
      requiredCompletionRule: prior?.requiredCompletionRule ?? "all",
    });
  }
  return normalizeRoutingGroups(groups);
}

// ── Authentication configuration ──────────────────────────────────────────────

export interface PrepAuthConfig {
  defaultMethod:   PrepAuthMethodId;
  perParticipant:  Record<PrepPaxId, PrepAuthMethodId>;
}

export const DEFAULT_AUTH_CONFIG: PrepAuthConfig = {
  defaultMethod:  "none",
  perParticipant: {},
};

// ── Settings ──────────────────────────────────────────────────────────────────

// There are no invitation settings. The invitation email is LAGDA's own
// wording, sent under the sender's profile name; a subject, a note and a
// per-document sender name were once offered here and never reached the server.

export interface PrepReminderSettings {
  enabled:            boolean;
  firstReminderDays:  number;
  repeatIntervalDays: number;
  maxReminders:       number | null;
}

export interface PrepExpirationSettings {
  enabled:   boolean;
  expiresAt: string | null;  // ISO date string or null
}

export interface PrepCompletionSettings {
  /**
   * Email each participant a link to the completed document when everyone has
   * finished. This is the server's `shareFinalCopy`, and the only completion
   * choice a sender has: the sender's own completion email and the
   * verification record are always produced.
   */
  emailFinalCopy: boolean;
}

export interface PrepSettings {
  reminders:   PrepReminderSettings;
  expiration:  PrepExpirationSettings;
  completion:  PrepCompletionSettings;
}

export const DEFAULT_PREP_SETTINGS: PrepSettings = {
  reminders: {
    enabled:            true,
    firstReminderDays:  3,
    repeatIntervalDays: 3,
    maxReminders:       null,
  },
  expiration: {
    enabled:   false,
    expiresAt: null,
  },
  completion: {
    emailFinalCopy: true,
  },
};

/**
 * Whether participants are emailed the completed document. Anything but an
 * explicit "off" is ON, which is the server's own default: a draft saved in
 * this browser before the setting existed has no value for it, and must send
 * the way it always did.
 */
export function emailsFinalCopy(settings: { completion?: Partial<PrepCompletionSettings> }): boolean {
  return settings.completion?.emailFinalCopy !== false;
}

/** The server's reminder defaults (111): on, first after 3 days, then every 3. */
export const REMINDER_DEFAULT_DAYS = 3;

/**
 * A draft's reminders, as the server names them. Read the same tolerant way
 * as the copy above: a draft with no reminder settings, or a missing or
 * out-of-range day, reads as the default, and only an explicit "off" is off.
 */
export function draftReminders(settings: { reminders?: Partial<PrepReminderSettings> }): {
  enabled: boolean; firstAfterDays: number; everyDays: number;
} {
  const day = (n: unknown) => (typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 30 ? n : REMINDER_DEFAULT_DAYS);
  return {
    enabled: settings.reminders?.enabled !== false,
    firstAfterDays: day(settings.reminders?.firstReminderDays),
    everyDays: day(settings.reminders?.repeatIntervalDays),
  };
}

/**
 * What Send passes as `reminders`: nothing when the draft keeps every
 * default, so a default send stays the empty body it always was (and keeps
 * its idempotency fingerprint), and the whole setting when anything differs.
 */
export function remindersForSend(settings: { reminders?: Partial<PrepReminderSettings> }): {
  enabled: boolean; firstAfterDays: number; everyDays: number;
} | undefined {
  const chosen = draftReminders(settings);
  return chosen.enabled && chosen.firstAfterDays === REMINDER_DEFAULT_DAYS && chosen.everyDays === REMINDER_DEFAULT_DAYS
    ? undefined : chosen;
}

/** "First after 3 days, then every 3 days" / "Off". */
export function describeDraftReminders(settings: { reminders?: Partial<PrepReminderSettings> }): string {
  const { enabled, firstAfterDays, everyDays } = draftReminders(settings);
  if (!enabled) return "Off";
  const days = (n: number) => `${String(n)} day${n === 1 ? "" : "s"}`;
  return `First after ${days(firstAfterDays)}, then every ${days(everyDays)}`;
}

// ── Source context ────────────────────────────────────────────────────────────

export type PrepSource =
  | "new"
  | "template"
  | "dashboard"
  | "documents"
  | "transaction-draft"
  | "direct"
  | "public-upload";

export interface PrepSourceContext {
  source:        PrepSource;
  templateId?:   string;
  transactionId?: string;
}

// ── Preparation draft (complete state object) ─────────────────────────────────

export interface PreparationDraft {
  id:            PrepDraftId;
  status:        PreparationDraftStatus;
  workspaceId:   string;
  createdAt:     string;
  updatedAt:     string;
  sourceContext: PrepSourceContext;
  files:         PrepFile[];
  details:       TransactionDetailsDraft;
  participants:  PrepParticipant[];
  routing:       PrepRoutingConfig;
  auth:          PrepAuthConfig;
  settings:      PrepSettings;
  demonstrationOnly: true;
  /**
   * A template's field geometry, resolved to this draft's participants at
   * apply time (see services/prepare/template-apply.ts). Consumed exactly
   * once — by FieldsPage's template-seeding effect, the first time the
   * Fields step opens for this draft — and never round-tripped anywhere
   * else. Absent for every draft that did not begin from a template with a
   * field layout.
   */
  templateFields?: ResolvedTemplateField[];
}

// ── Validation ────────────────────────────────────────────────────────────────

export type PrepValidationSeverity = "error" | "warning";

export interface PrepValidationIssue {
  id:             string;
  stepId:         PreparationStepId;
  severity:       PrepValidationSeverity;
  code:           string;
  message:        string;
  field?:         string;
  participantId?: PrepPaxId;
  groupId?:       PrepGroupId;
}

export interface PrepValidationResult {
  isValid:                boolean;  // no blocking errors
  issues:                 PrepValidationIssue[];
  errors:                 PrepValidationIssue[];
  warnings:               PrepValidationIssue[];
  readyForFieldPlacement: boolean;
  stepValidity:           Record<PreparationStepId, boolean>;
}

// ── Resumable draft summary (for entry screen) ────────────────────────────────

export interface ResumableDraftSummary {
  id:            PrepDraftId;
  title:         string;          // transaction title or "Untitled Document"
  updatedAt:     string;
  status:        PreparationDraftStatus;
  fileCount:     number;
  participantCount: number;
  nextStep:      PreparationStepId;
  workspaceId:   string;
  demonstrationOnly: true;
}

// ── Preparation scenarios (for fixture selection) ─────────────────────────────

export type PreparationScenario =
  | "blank"
  | "single-signer"
  | "sequential-psa"
  | "parallel-acknowledgment"
  | "approval-then-signing"
  | "multi-file"
  | "template-based"
  | "invalid-draft"
  | "plan-restricted"
  | "permission-denied"
  | "partial-failure";

// ── Auth method availability helpers ─────────────────────────────────────────

export function getAuthMethodConfig(id: PrepAuthMethodId): PrepAuthMethodConfig {
  return PREP_AUTH_METHODS.find(m => m.id === id) ?? PREP_AUTH_METHODS[0]!;
}

export function isAuthMethodAvailableForParticipant(
  methodId: PrepAuthMethodId,
  participant: PrepParticipant,
): { available: boolean; reason?: string } {
  const method = getAuthMethodConfig(methodId);
  // PRODUCTION V1 BOUNDARY (P2 §7): the backend only enforces "none" (secure
  // invitation link) today — see the P1.5 capability matrix. In real-backend
  // mode every other method must look genuinely unavailable, not merely a
  // plan/enterprise upsell, or a real Send could imply a security promise
  // (OTP, KBA, ID verification) nothing server-side actually checks.
  if (USE_REAL_BACKEND && methodId !== "none") {
    return { available: false, reason: "Not yet supported for real sending — only the secure invitation link is enforced by the server today." };
  }
  if (method.availability === "planned") {
    return { available: false, reason: "This authentication method is not yet available." };
  }
  if (method.availability === "enterprise") {
    return { available: false, reason: "This method requires an Enterprise plan." };
  }
  if (method.requiresPhone && !participant.email) {
    return { available: false, reason: "A mobile number collection step is not yet available in this demonstration." };
  }
  if (PREP_ROLE_IS_BLOCKING[participant.role] === false && methodId !== "none") {
    // Viewers and CCs don't need strong auth
    return { available: true };
  }
  return { available: true };
}

/** Banner eyebrow for a step, e.g. "Step 4 of 8", read from PREPARATION_STEPS
 *  so it cannot drift when the order changes. */
export function stepEyebrow(id: PreparationStepId): string {
  return `Step ${PREPARATION_STEPS.findIndex(s => s.id === id) + 1} of ${PREPARATION_STEPS.length}`;
}

/** Current worker delivery: completed copies are opened from the app, not new bearer-link emails. */
export const COMPLETED_DOCUMENT_ACCESS_NOTE = "When everyone has finished, eligible participants can open the completed document in LAGDA under Records. No separate download-link email is sent.";
