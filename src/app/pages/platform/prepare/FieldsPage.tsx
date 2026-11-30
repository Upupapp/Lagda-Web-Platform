import { useModalFocus } from "../../../hooks/useModalFocus";
import { ON_LIGHT } from "../../../utils/on-light";
// Place Fields — interactive field-placement editor.
// Command 19: replaces FieldsHandoff.tsx placeholder.
//
// PRIVACY: No file content is read or stored. No participant PII is persisted.
// No PDF parsing occurs. No documents are uploaded. All fields are in-memory only.
// Burgundy (#67023B) is NEVER used here — eNotary-only color.
// No notarial, seal, OTP, password, or biometric field types exist here.
// Document pages: the REAL uploaded file is rendered with pdf.js when this
// is running against the real backend (see RealDocumentPage). The fictional
// preview below is the DEMO-MODE fallback only — in demo mode there is no
// uploaded file to show.

import React, {
  useEffect,
  useRef,
  useCallback,
  useMemo,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { usePrepare } from "../../../context/PrepareContext";
import { usePlatform } from "../../../context/PlatformContext";
import { FieldEditorProvider, useFieldEditor } from "../../../context/FieldEditorContext";
import { USE_REAL_BACKEND } from "../../../services/backend-flag";
import { ApiError } from "../../../services/api-client";
import { realPreparationService } from "../../../services/real/preparation.service";
import { isBackendFieldType, placeableFieldTypeGroups, toBackendFieldInput, fromBackendField, pageIdsForSavedFields } from "../../../services/prepare/field-sync";
import { preferredAssignee } from "../../../services/prepare/field-autofix";
import { useFieldCheck, useCheckDisplay, useRevealCheckItem } from "../../../hooks/useFieldCheck";
import { FieldCheckPanel } from "../../../components/prepare/FieldCheckPanel";
import type { FieldCheck } from "../../../services/prepare/field-check";
import { isDocumentSynced, markDocumentSynced } from "../../../services/prepare/sync-markers";
import {
  useFieldEditorShortcuts, CANVAS_NUDGE_STEP, CANVAS_NUDGE_STEP_LARGE,
} from "../../../hooks/useFieldEditorShortcuts";
import {
  planRequests, planPlacement, toFieldPartials, placementTargetDocument,
} from "../../../services/prepare/auto-placement";
import { hasAutoPlaced, markAutoPlaced } from "../../../services/prepare/auto-placement-marker";
import { filesSignature } from "../../../services/mock/field-editor.service";
import { FieldStatusBadge, fieldBadgeStatus, autoOpenBubbleFor } from "../../../components/prepare/FieldStatusBadge";
import { FieldsHelpPanel, FIELDS_HELP_SIDE_MIN_WIDTH } from "../../../components/prepare/FieldsHelpPanel";
import { ToolbarOverflow, type ToolbarItem } from "../../../components/prepare/ToolbarOverflow";
import { EditorDrawer, EditorSheet } from "../../../components/prepare/EditorMobileChrome";
import { useViewport } from "../../../components/system/design-system";
import {
  useRealDocument, DocumentPageSurface,
} from "../../../components/pdf/DocumentPageSurface";
import { realSigningRequestService } from "../../../services/real/signing-request.service";
import type {
  FieldId,
  FieldDefinition,
  FieldType,
  ResizeHandle,
  NormalizedRect,
  ParticipantEditorIdentity,
} from "../../../models/field-editor";
import {
  FIELD_TYPE_LABELS,
  FIELD_TYPE_ICONS,
  FIELD_TYPE_DESCRIPTIONS,
  FIELD_TYPE_GROUPS,
  FIELD_SIZE_CONSTRAINTS,
  FIELD_PLAN_TIER,
  FIELD_ELIGIBLE_ROLES,
  RESIZE_HANDLES,
  defaultFieldRect,
  applyResizeDelta,
  defaultRequiredFor,
  fieldRequiredPolicy,
  isNameBlockType,
  mayRotateFieldType,
  nextRotation,
  rotationOf,
  ROTATION_LABELS,
} from "../../../models/field-editor";
import type { PrepParticipant, PrepParticipantRole } from "../../../models/prepare";
import { PREP_PARTICIPANT_ROLE_LABELS } from "../../../models/prepare";
import { Check, Files, Link2, ListChecks, RotateCcw, Unlink } from "lucide-react";
import { copyGroupMembers, describeCoverage, newCopyGroupId } from "../../../services/prepare/field-copies";
import {
  OrientationControl, PlaceOnPagesPicker,
} from "../../../components/prepare/FieldPlacementControls";
import { Z } from "../../../utils/z-index";
import { useProcessing } from "../../../services/processing.service";

// Stacking INSIDE the field-placement canvas. Deliberately not part of the
// global `Z` ladder: these order a field's own furniture against each other
// within the editor surface, so they are relative to the field, not the page.
const CANVAS_Z = {
  /** The small red dot marking a required field. */
  requiredMarker: 10,
  /** Resize handles must sit above the field body they resize. */
  resizeHandle:   200,
  /** The dashed selection outline sits above handles so it is never clipped. */
  selectionOutline: 500,
  /** The "?" status badges sit above every field, handle and outline. */
  statusBadge: 600,
  /** An open badge note sits above the badges. */
  statusBubble: 700,
} as const;
// None of these can escape the canvas: its scroll container is an isolated
// stacking context at Z.editorCanvas, below the editor's floating controls
// and the properties sheet (Z.drawer). See PageCanvas.

/** Said when R is pressed on fields that cannot turn (135). */
const TURN_REFUSED_MESSAGE =
  "Only signatures, initials, names, emails, dates and stamps can be turned. Fields people type into stay upright.";

// ── Design tokens ─────────────────────────────────────────────────────────────
const GF     = { fontFamily: "'Geist', sans-serif" };
const NAVY   = "#07111F";
const AZURE  = "#0078D4";
const SILVER = ON_LIGHT.muted;
const GOLD   = "#C9960C";
const BGCANVAS = "#DFE3E8";
const WHITE  = "#FFFFFF";

// A4 portrait base dimensions at 100% editor zoom
const BASE_PAGE_WIDTH  = 595;

/**
 * The zoom at which a page fits the width available to it.
 *
 * "Fit" used to mean `setZoom(100)`, which is not a fit — it is a reset, and
 * on a phone it reset to the very width that did not fit. 595px of page in a
 * 375px viewport is what made the editor unusable there.
 *
 * Clamped to the reducer's own 50-200 range so the button can never request
 * a zoom the state will silently refuse.
 */
function fitWidthZoom(availableWidth: number): number {
  // The canvas pads 16px each side; the page needs to fit what is left.
  const usable = Math.max(0, availableWidth - 32);
  const raw = Math.round((usable / BASE_PAGE_WIDTH) * 100);
  return Math.max(50, Math.min(200, raw));
}
const PAGE_RATIO       = 842 / 595; // height / width ≈ 1.415

// ── Fictional page preview ────────────────────────────────────────────────────
// Shows placeholder content; does not display any selected file content.
function FictionPagePreview({ pageNumber }: { pageNumber: number }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute", inset: 0,
        padding: "9% 11% 8%",
        display: "flex", flexDirection: "column", gap: 0,
        pointerEvents: "none",
      }}
    >
      {/* Letterhead / header block */}
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "5%" }}>
        <div style={{ width: "28%",  height: 18, background: "#E3E8EF", borderRadius: 3 }} />
        <div style={{ width: "18%",  height: 18, background: "#EAECF0", borderRadius: 3 }} />
      </div>
      {/* Title line */}
      <div style={{ width: "55%", height: 14, background: "#D4D8DF", borderRadius: 2, marginBottom: "3%" }} />
      {/* Sub-title line */}
      <div style={{ width: "38%", height: 10, background: "#EAECF0", borderRadius: 2, marginBottom: "4%" }} />
      {/* Body text */}
      {Array.from({ length: pageNumber === 1 ? 9 : 11 }, (_, i) => (
        <div key={i} style={{
          width:        i % 5 === 4 ? `${52 + (i % 3) * 7}%` : "100%",
          height:       9,
          background:   "#EDEEF2",
          borderRadius: 1,
          marginBottom: "1.3%",
        }} />
      ))}
      <div style={{ height: "4%" }} />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={`b${i}`} style={{
          width:        i % 4 === 3 ? "60%" : "100%",
          height:       9,
          background:   "#EDEEF2",
          borderRadius: 1,
          marginBottom: "1.3%",
        }} />
      ))}
    </div>
  );
}

// ── Resize handle positions ────────────────────────────────────────────────────
const HANDLE_POSITIONS: Record<ResizeHandle, React.CSSProperties> = {
  nw: { top: -5,  left: -5  },
  n:  { top: -5,  left: "calc(50% - 4px)" },
  ne: { top: -5,  right: -5 },
  w:  { top: "calc(50% - 4px)", left: -5  },
  e:  { top: "calc(50% - 4px)", right: -5 },
  sw: { bottom: -5, left: -5  },
  s:  { bottom: -5, left: "calc(50% - 4px)" },
  se: { bottom: -5, right: -5 },
};
const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  nw: "nwse-resize", n: "ns-resize",   ne: "nesw-resize",
  w:  "ew-resize",                     e: "ew-resize",
  sw: "nesw-resize", s: "ns-resize",   se: "nwse-resize",
};

// ── Signature over name ───────────────────────────────────────────────────────
// The rule and the printed name, positioned as the sealed page will draw them.
function SignatureBlockPreview({ name, color, stamp, fallbackName }: {
  name: string; color: string;
  /** Review/approval blocks: what the server stamps above the rule. */
  stamp?: string;
  fallbackName: string;
}) {
  return (
    <>
      {stamp !== undefined && (
        <span aria-hidden="true" style={{
          position: "absolute", left: "4%", right: "4%", top: "38%",
          textAlign: "center", ...GF, fontSize: "min(10px, 1.6vw)", fontWeight: 700,
          letterSpacing: "0.08em", textTransform: "uppercase", color: SILVER,
          whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none",
        }}>
          {stamp}
        </span>
      )}
      <span aria-hidden="true" style={{
        position: "absolute", left: "6%", right: "6%", top: "66%",
        borderTop: `1px solid ${color}`, pointerEvents: "none",
      }} />
      <span aria-hidden="true" style={{
        position: "absolute", left: "4%", right: "4%", top: "calc(66% + 2px)",
        textAlign: "center", fontFamily: "Tinos, 'Times New Roman', Times, serif",
        fontSize: "min(11px, 1.8vw)", lineHeight: 1.15, color: "#0F172A",
        whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none",
      }}>
        {name || fallbackName}
      </span>
    </>
  );
}

// ── FieldElement ──────────────────────────────────────────────────────────────
interface FieldElementProps {
  field:       FieldDefinition;
  isSelected:  boolean;
  identity:    ParticipantEditorIdentity | null;
  isSender:    boolean;
  onPointerDown: (fieldId: FieldId, e: React.PointerEvent<HTMLDivElement>) => void;
  onResizeDown:  (fieldId: FieldId, handle: ResizeHandle, e: React.PointerEvent<HTMLDivElement>) => void;
  overrideRect?: NormalizedRect;
  /** The box's rendered height in CSS px — decides whether a stamp preview fits. */
  heightPx: number;
  /** The box's rendered width in CSS px — the face of a turned field is laid out in it. */
  widthPx: number;
  /** How many pages this field's linked copies cover, itself included (135). */
  copyPages: number;
}

function FieldElement({ field, isSelected, identity, isSender, onPointerDown, onResizeDown, overrideRect, heightPx, widthPx, copyPages }: FieldElementProps) {
  const rect     = overrideRect ?? field.rect;
  const canResize = FIELD_SIZE_CONSTRAINTS[field.type].resizable;
  const isBlock  = isNameBlockType(field.type);
  const rotation = rotationOf(field);
  const turned   = rotation !== 0;
  // The field's own height, which is the box's width when it lies on its side.
  const faceHeightPx = turned ? widthPx : heightPx;

  const bg = isSender
    ? "#FFF9EC"
    : identity
      ? `${identity.colorHex}18`
      : "#F5F7FA";
  const borderColor = isSelected
    ? AZURE
    : isSender
      ? GOLD
      : identity
        ? identity.colorHex
        : SILVER;

  const face = (
    <>
      {/* Icon + label */}
      <span style={{
        ...GF,
        fontSize:     "min(11px, 1.8vw)",
        fontWeight:   600,
        color:        isSender ? ON_LIGHT.gold : "#334155",
        whiteSpace:   "nowrap",
        overflow:     "hidden",
        textOverflow: "ellipsis",
        flexShrink:   1,
        minWidth:     0,
      }}>
        <span style={{ marginRight: 3 }} aria-hidden="true">{FIELD_TYPE_ICONS[field.type]}</span>
        {field.label}
      </span>

      {isBlock && (
        <SignatureBlockPreview
          name={identity?.displayName ?? ""}
          color={identity?.colorHex ?? "#4B5E70"}
          // Only where there is room between the label row and the rule; at
          // phone zoom the box is ~50px and the preview would collide.
          stamp={faceHeightPx < 70 ? undefined
            : field.type === "review-block" ? "Reviewed · date"
              : field.type === "approval-block" ? "Approved · date" : undefined}
          fallbackName={field.type === "review-block" ? "Reviewer's full name" : field.type === "approval-block" ? "Approver's full name" : "Signer's full name"}
        />
      )}

      {/* Participant badge */}
      {identity && !isSender && (
        <span style={{
          ...GF,
          fontSize:     "min(10px, 1.5vw)",
          fontWeight:   700,
          background:   identity.colorHex,
          color:        WHITE,
          padding:      "1px 5px",
          borderRadius: 10,
          flexShrink:   0,
          marginLeft:   4,
          lineHeight:   1.5,
        }} aria-hidden="true">
          {identity.label}
        </span>
      )}
      {isSender && (
        <span style={{
          ...GF,
          fontSize:   "min(9px, 1.4vw)",
          color:      GOLD,
          fontWeight: 600,
          flexShrink: 0,
          marginLeft: 4,
        }} aria-hidden="true">SENDER</span>
      )}
    </>
  );

  const ariaLabel =
    `${FIELD_TYPE_LABELS[field.type]} field${identity ? ` assigned to ${identity.displayName}` : ""}`
    + (field.required ? ", required" : ", optional")
    + (turned ? `, turned: ${ROTATION_LABELS[rotation].toLowerCase()}` : "")
    + (copyPages > 1 ? `, on ${String(copyPages)} pages, linked` : "");

  return (
    <div
      role="button"
      data-field-id={field.id}
      data-rotation={turned ? rotation : undefined}
      aria-label={ariaLabel}
      tabIndex={0}
      style={{
        position:    "absolute",
        left:        `${rect.x * 100}%`,
        top:         `${rect.y * 100}%`,
        width:       `${rect.width * 100}%`,
        height:      `${rect.height * 100}%`,
        background:  bg,
        border:      `${isSelected ? 2 : 1}px solid ${borderColor}`,
        borderRadius: 3,
        // `grab`, not `pointer`: this is a thing you pick up and move, and the
        // cursor is the only hint that says so before you try. `grabbing`
        // while it is actually moving — `overrideRect` is set only for the
        // field currently under the pointer, so it is the honest signal.
        cursor:      overrideRect ? "grabbing" : "grab",
        zIndex:      field.layer + (isSelected ? 100 : 0),
        // Upright, the box lays out its own face. Turned, the face is an inner
        // box on its side (below) and this one only frames it.
        display:     turned ? "block" : "flex",
        // A signature block keeps its label in the signing area, above the rule.
        alignItems:  isBlock ? "flex-start" : "center",
        justifyContent: "space-between",
        padding:     turned ? 0 : isBlock ? "3% 6% 0" : "0 6%",
        boxSizing:   "border-box",
        overflow:    "hidden",
        userSelect:  "none",
        // Why a finger could not move a field.
        //
        // The drag is built on pointer events, which DO cover touch — but
        // without this the browser claims a one-finger drag as a pan, fires
        // `pointercancel`, and the drag dies mid-gesture. The field simply
        // refused to move, which read as "you cannot grab this".
        //
        // `none` says this element handles its own gestures. The cost is that
        // a swipe STARTING on a field no longer scrolls the canvas — correct,
        // because touching a field is how you say you mean to move it.
        touchAction: "none",
        // The cursor half of the same idea, for a mouse.
        outline:     isSelected ? `2px solid ${AZURE}` : "none",
        outlineOffset: isSelected ? "1px" : "0",
        transition:  "border-color 0.1s",
      }}
      onPointerDown={e => onPointerDown(field.id, e)}
    >
      {turned ? (
        <div
          data-testid="field-turned-face"
          style={{
            // The field as it reads, laid on its side: its width runs along
            // the box's height. 90 reads bottom to top (turned
            // counter-clockwise), 270 top to bottom — the sealed page draws
            // the mark the same way.
            position:  "absolute",
            left:      "50%",
            top:       "50%",
            width:     heightPx,
            height:    widthPx,
            transform: `translate(-50%, -50%) rotate(${rotation === 90 ? -90 : 90}deg)`,
            display:   "flex",
            alignItems: isBlock ? "flex-start" : "center",
            justifyContent: "space-between",
            padding:   isBlock ? "3px 8px 0" : "0 8px",
            boxSizing: "border-box",
            pointerEvents: "none",
          }}
        >
          {face}
        </div>
      ) : face}

      {/* Linked copies on other pages */}
      {copyPages > 1 && (
        <span
          aria-hidden="true"
          title={`On ${String(copyPages)} pages, linked`}
          style={{
            position: "absolute", left: 2, bottom: 2,
            display: "flex", alignItems: "center", justifyContent: "center",
            width: 13, height: 13, borderRadius: 3,
            background: WHITE, color: AZURE,
            boxShadow: "0 0 0 1px rgba(0,120,212,0.35)",
            pointerEvents: "none",
          }}
        >
          <Link2 size={9} strokeWidth={2.4} />
        </span>
      )}

      {/* Resize handles */}
      {isSelected && canResize && RESIZE_HANDLES.map(handle => (
        <div
          key={handle}
          role="presentation"
          aria-hidden="true"
          style={{
            position:  "absolute",
            // 9px is a mouse target. A fingertip is around 40px, so the hit
            // area is widened with a transparent inset border rather than by
            // growing the visible dot, which would swamp a small field.
            width:     9,
            height:    9,
            background: AZURE,
            border:    "1px solid #fff",
            borderRadius: 2,
            cursor:    HANDLE_CURSORS[handle],
            // Same reason as the field itself: without it a touch-resize is
            // claimed by the browser as a pan and cancelled.
            touchAction: "none",
            zIndex:    CANVAS_Z.resizeHandle,
            ...HANDLE_POSITIONS[handle],
          }}
          onPointerDown={e => { e.stopPropagation(); onResizeDown(field.id, handle, e); }}
        />
      ))}

      {/* Required indicator */}
      {field.required && (
        <span
          style={{
            position: "absolute", top: -5, left: "50%",
            transform: "translateX(-50%)",
            width: 5, height: 5,
            background: "#C0392B",
            borderRadius: "50%",
            zIndex: CANVAS_Z.requiredMarker,
          }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

// ── Document load failure ───────────────────────────────────────────────────
// Shown in place of the page when the file (or its pages) could not be read.
// A placeholder page here would invite the sender to place fields on a
// document they cannot see, so the page is replaced by a clear statement and
// one way forward: a reload of this same route.
export function DocumentLoadFailure({ detail }: { detail?: string }) {
  return (
    <div
      role="alert"
      style={{
        position: "absolute", inset: 0, display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center", gap: 10,
        padding: 24, textAlign: "center", background: "#FBFCFD",
      }}
    >
      <div style={{ ...GF, fontSize: 15, fontWeight: 800, color: NAVY }}>
        The document could not be loaded
      </div>
      <p style={{ ...GF, margin: 0, maxWidth: 360, fontSize: 12.5, lineHeight: 1.55, color: "#4B5E70" }}>
        Its pages could not be displayed, so fields cannot be placed on it yet.
        Your field placement is unaffected. Reload the document to try again.
      </p>
      {detail !== undefined && detail !== "" && (
        <p style={{ ...GF, margin: 0, maxWidth: 360, fontSize: 11.5, color: SILVER }}>{detail}</p>
      )}
      <button
        type="button"
        // A reload of the page itself, which keeps the route (and its query)
        // exactly as it is — the sender lands back here, not at the start.
        onClick={() => { window.location.reload(); }}
        style={{
          ...GF, marginTop: 4, minHeight: 40, padding: "0 18px", borderRadius: 8,
          border: "none", background: AZURE, color: WHITE,
          fontSize: 13, fontWeight: 700, cursor: "pointer",
        }}
      >
        Reload document
      </button>
    </div>
  );
}

// ── Page canvas ────────────────────────────────────────────────────────────────
interface PageCanvasProps {
  participants: PrepParticipant[];
  /**
   * The workspace and real document behind the current editor document, when
   * there is one. Absent in demo mode, where no file was ever uploaded.
   */
  workspaceId: string | null;
  realDocumentIdByEditorDocId: Map<string, string>;
  /**
   * Per editor document, what identifies the BYTES currently behind it —
   * the backend document id plus the uploaded artifact id. A replaced file
   * keeps its document id and gets a new artifact, and the page must refetch
   * when that happens; keying the loader on the document id alone is what let
   * a stale page survive a file change.
   */
  realDocumentKeyByEditorDocId: Map<string, string>;
  /** The scroll container, so the page can measure it to fit and to pinch. */
  scrollRef: React.RefObject<HTMLDivElement>;
}

function PageCanvas({
  participants, workspaceId, realDocumentIdByEditorDocId, realDocumentKeyByEditorDocId, scrollRef,
}: PageCanvasProps) {
  const {
    currentDocumentId, currentPageId, currentPageFields, documents, fields,
    selectedFieldIds, mode, pendingFieldType, zoom, setZoom,
    addField, moveField, updateField, selectFields, clearSelection,
    participantIdentities, syncRealPages, placingFor, stopPlacingFor,
  } = useFieldEditor();

  // ── Status badges ─────────────────────────────────────────────────────
  // One bubble at most. `openBubbleId` is what the sender explicitly
  // toggled; otherwise the rule in autoOpenBubbleFor picks the selected
  // field if it is red, else the first red field — and a bubble the sender
  // closed stays closed for that field.
  const [openBubbleId, setOpenBubbleId] = useState<FieldId | null>(null);
  const [dismissedBubbles, setDismissedBubbles] = useState<ReadonlySet<string>>(() => new Set());
  const [layoutTick, setLayoutTick] = useState(0);

  const canvasRef  = useRef<HTMLDivElement>(null);

  // ── Pinch to zoom ───────────────────────────────────────────────────────
  //
  // The gesture anyone reaches for on a document, and the reason the toolbar
  // buttons are not enough on their own: placing a field means looking
  // closely at one spot, and stepping there 10% at a time through a button is
  // not the same interaction.
  //
  // Only two-finger gestures are touched. A single finger still pans and
  // still drags a field, so this adds a gesture rather than replacing any.
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null);

  const touchDistance = (touches: React.TouchList): number => {
    const a = touches[0];
    const b = touches[1];
    if (a === undefined || b === undefined) return 0;
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };

  const onPinchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 2) return;
    pinchStart.current = { distance: touchDistance(e.touches), zoom };
  };

  const onPinchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = pinchStart.current;
    if (start === null || e.touches.length !== 2) return;
    const distance = touchDistance(e.touches);
    if (distance === 0 || start.distance === 0) return;
    // Proportional to how far the fingers have moved apart, which is what
    // makes it feel attached to the gesture rather than stepped.
    const next = Math.round(start.zoom * (distance / start.distance));
    const clamped = Math.max(50, Math.min(200, next));
    if (clamped !== zoom) setZoom(clamped);
  };

  const onPinchEnd = () => { pinchStart.current = null; };
  const dragRef    = useRef<{
    type:         "move" | "resize";
    fieldId:      FieldId;
    handle?:      ResizeHandle;
    startX:       number;
    startY:       number;
    origRect:     NormalizedRect;
    isDragging:   boolean;
  } | null>(null);

  const [dragging, setDragging] = useState<{ fieldId: FieldId; rect: NormalizedRect } | null>(null);

  const currentDoc  = documents.find(d => d.id === currentDocumentId);
  const currentPage = currentDoc?.pages.find(p => p.id === currentPageId);

  // ── The real document ─────────────────────────────────────────────────────
  //
  // Loaded per editor document. `useRealDocument` returns `idle` when either
  // id is absent, which is demo mode and the pre-upload state.
  const realDocumentId = currentDocumentId === null
    ? null
    : realDocumentIdByEditorDocId.get(currentDocumentId) ?? null;

  // Memoised on the two ids: `useRealDocument` re-runs when the loader's
  // identity changes, so an inline closure would refetch the document on
  // every render.
  const realDocumentKey = currentDocumentId === null
    ? null
    : realDocumentKeyByEditorDocId.get(currentDocumentId) ?? null;
  // Keyed on `realDocumentKey` ("<documentId>:<artifactId>"), not the id
  // alone, so the loader's identity — and therefore the fetch — changes when
  // a new upload lands behind the same document.
  const loadDocument = useMemo(() => {
    if (workspaceId === null || realDocumentKey === null) return null;
    const documentId = realDocumentKey.split(":")[0] ?? "";
    if (documentId === "") return null;
    return () => realSigningRequestService.documentContentBlob(workspaceId, documentId);
  }, [workspaceId, realDocumentKey]);
  const realDocument = useRealDocument(loadDocument);

  // The page list the editor was initialised with is a placeholder: the count
  // comes from `derivePageCount` and every page is assumed A4. Correct it as
  // soon as the real file has been read.
  useEffect(() => {
    if (realDocument.status !== "ready" || currentDocumentId === null) return;
    syncRealPages(
      currentDocumentId,
      realDocument.pageCount,
      // WIDTH / HEIGHT, matching `EditorPage.aspectRatio` (A4 = 595/842).
      realDocument.pageSizes.map(size => size.width / size.height),
    );
  }, [realDocument, currentDocumentId, syncRealPages]);

  const pageWidth  = (BASE_PAGE_WIDTH * zoom) / 100;
  // The page's OWN shape, not a fixed A4 assumption. Fields are normalised
  // against this box, so a wrong ratio puts every field at the wrong height —
  // silently, since nothing errors.
  //
  // DIVIDED, because `EditorPage.aspectRatio` is WIDTH/HEIGHT (A4 = 595/842 =
  // 0.707) while `PAGE_RATIO` is its reciprocal. Multiplying by one where the
  // other is meant renders every page inside-out.
  const pageHeight = currentPage === undefined
    ? pageWidth * PAGE_RATIO
    : pageWidth / currentPage.aspectRatio;

  const getIdentity = useCallback((participantId: string | null): ParticipantEditorIdentity | null =>
    participantId
      ? (participantIdentities.find(i => i.participantId === participantId) ?? null)
      : null,
    [participantIdentities],
  );

  // Convert client coords to normalized page coords
  // Canvas click: place new field or clear selection
  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (mode === "place-field" && pendingFieldType && currentDocumentId && currentPageId) {
      const b  = canvasRef.current?.getBoundingClientRect();
      if (!b) return;
      const nx = (e.clientX - b.left) / b.width;
      const ny = (e.clientY - b.top)  / b.height;

      // Placing for someone (Check fields → "Place a signature"): the field
      // is theirs. Otherwise the one obvious person, if there is one (see
      // preferredAssignee).
      const forThem = placingFor !== null
        && participants.some(p => p.id === placingFor && FIELD_ELIGIBLE_ROLES[pendingFieldType].includes(p.role));
      const assignee = forThem ? placingFor : preferredAssignee(pendingFieldType, participants);

      addField({
        type:          pendingFieldType,
        documentId:    currentDocumentId,
        pageId:        currentPageId,
        rect:          defaultFieldRect(pendingFieldType, nx, ny),
        participantId: pendingFieldType === "sender-text" ? null : assignee,
        label:         FIELD_TYPE_LABELS[pendingFieldType],
        required:      defaultRequiredFor(pendingFieldType),
        placeholder:   undefined,
        demonstrationOnly: true,
      });
      // One field for them, then back to Check fields.
      if (placingFor !== null) stopPlacingFor();
    }
  }, [mode, pendingFieldType, currentDocumentId, currentPageId, participants, addField, placingFor, stopPlacingFor]);

  // Field pointer-down: start move drag
  const handleFieldPointerDown = useCallback((fieldId: FieldId, e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== "select") return;
    e.preventDefault();
    e.stopPropagation();

    const field = currentPageFields.find(f => f.id === fieldId);
    if (!field) return;

    selectFields([fieldId]);
    canvasRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      type: "move", fieldId,
      startX: e.clientX, startY: e.clientY,
      origRect: field.rect,
      isDragging: false,
    };
  }, [mode, currentPageFields, selectFields]);

  // Resize handle pointer-down
  const handleResizePointerDown = useCallback((fieldId: FieldId, handle: ResizeHandle, e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const field = currentPageFields.find(f => f.id === fieldId);
    if (!field) return;

    canvasRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      type: "resize", fieldId, handle,
      startX: e.clientX, startY: e.clientY,
      origRect: field.rect,
      isDragging: false,
    };
  }, [currentPageFields]);

  const handleCanvasPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const b  = canvas.getBoundingClientRect();
    const dx = (e.clientX - d.startX) / b.width;
    const dy = (e.clientY - d.startY) / b.height;

    if (!d.isDragging && Math.abs(dx) + Math.abs(dy) > 0.003) {
      dragRef.current = { ...d, isDragging: true };
    }
    if (!d.isDragging) return;

    if (d.type === "move") {
      const newRect = {
        ...d.origRect,
        x: Math.max(0, Math.min(1 - d.origRect.width,  d.origRect.x + dx)),
        y: Math.max(0, Math.min(1 - d.origRect.height, d.origRect.y + dy)),
      };
      setDragging({ fieldId: d.fieldId, rect: newRect });
    } else if (d.type === "resize" && d.handle) {
      const field = currentPageFields.find(f => f.id === d.fieldId);
      if (!field) return;
      // A turned field's limits are its upright ones on the other axes.
      const newRect = applyResizeDelta(d.origRect, d.handle, dx, dy, field.type,
        rotationOf(field), currentPage?.aspectRatio);
      setDragging({ fieldId: d.fieldId, rect: newRect });
    }
  }, [currentPageFields, currentPage?.aspectRatio]);

  const handleCanvasPointerUp = useCallback(() => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;

    if (!dragging) { setDragging(null); return; }
    const { fieldId, rect } = dragging;
    setDragging(null);

    // Both move and resize land here with the final absolute rect already computed.
    // moveField clamps within bounds before committing.
    moveField(fieldId, rect);
  }, [dragging, moveField, currentPageFields]);

  // Canvas keyboard events
  const handleCanvasKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (selectedFieldIds.length === 0) return;
    if (!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) return;
    e.preventDefault();

    // The same step sizes the Help panel's shortcut list is generated from.
    const step  = e.shiftKey ? CANVAS_NUDGE_STEP_LARGE : CANVAS_NUDGE_STEP;
    const dxMap: Record<string, number> = { ArrowLeft: -step, ArrowRight: step, ArrowUp: 0, ArrowDown: 0 };
    const dyMap: Record<string, number> = { ArrowLeft: 0,     ArrowRight: 0,    ArrowUp: -step, ArrowDown: step };
    const dx = dxMap[e.key] ?? 0;
    const dy = dyMap[e.key] ?? 0;

    selectedFieldIds.forEach(fid => {
      const field = currentPageFields.find(f => f.id === fid);
      if (!field) return;
      moveField(fid, {
        ...field.rect,
        x: Math.max(0, Math.min(1 - field.rect.width,  field.rect.x + dx)),
        y: Math.max(0, Math.min(1 - field.rect.height, field.rect.y + dy)),
      });
    });
  }, [selectedFieldIds, currentPageFields, moveField]);

  // Which single bubble is showing, if any. Hidden entirely while a field is
  // being dragged or resized — a note pinned to a moving box is noise.
  const bubbleFieldId = dragging !== null
    ? null
    : openBubbleId !== null && currentPageFields.some(f => f.id === openBubbleId)
      ? openBubbleId
      : autoOpenBubbleFor(
          currentPageFields,
          selectedFieldIds.length === 1 ? selectedFieldIds[0]! : null,
          participants,
          dismissedBubbles,
        );

  const closeBubble = useCallback((fieldId: FieldId) => {
    setOpenBubbleId(null);
    setDismissedBubbles(prev => new Set([...prev, fieldId]));
  }, []);

  // An open bubble is `position: fixed`; it re-measures its badge when the
  // page scrolls or zooms underneath it.
  useEffect(() => { setLayoutTick(t => t + 1); }, [zoom, currentPageId]);

  if (!currentPage) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", background: BGCANVAS }}>
        <div style={{ ...GF, textAlign: "center", color: SILVER }}>
          <div style={{ fontSize: 32, marginBottom: 8 }} aria-hidden="true">📄</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#4B5E70" }}>No page selected</div>
          <div style={{ fontSize: 12, marginTop: 4 }}>Select a document and page from the panel.</div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      data-testid="fields-canvas-scroller"
      onTouchStart={onPinchStart}
      onTouchMove={onPinchMove}
      onTouchEnd={onPinchEnd}
      onScroll={() => { if (bubbleFieldId !== null) setLayoutTick(t => t + 1); }}
      style={{
        flex: 1,
        // THE STACKING FIX for "the field shows through the properties
        // panel" on phones. A selected field is `layer + 100`, its handles
        // 200 and its outline 500 — numbers that, with no stacking context
        // around them, were compared directly against the bottom sheet's
        // Z.drawer (50) inside the editor root, and won. `isolation` plus a
        // positioned z-index from the ladder makes this scroller its own
        // context at Z.editorCanvas: everything in here is ordered among
        // itself only, and the sheet, drawer, controls and dialogs above it
        // always cover every field and all of its furniture.
        position: "relative",
        zIndex: Z.editorCanvas,
        isolation: "isolate",
        overflow: "auto",
        background: BGCANVAS,
        display: "flex",
        alignItems: "flex-start",
        // NOT `justifyContent: center`, and this cost the left edge of every
        // page on a phone.
        //
        // A centred flex child that is WIDER than its scroll container gets
        // pushed to a negative offset, and a scroll container cannot scroll
        // past its own origin — so the overflowing left side is not merely
        // off-screen, it is unreachable. The document read "OYMENT AGREEMENT"
        // and no amount of swiping recovered the rest.
        //
        // `margin: auto` on the child centres it while it fits and collapses
        // to zero once it does not, which keeps the whole page reachable.
        justifyContent: "flex-start",
        padding: "24px 16px",
      }}
    >
      {/* Page container */}
      <div style={{ position: "relative", margin: "auto" }}>
        {/* Shown only when the page really IS a placeholder.
            *
            * This notice used to render unconditionally, including while
            * `DocumentPageSurface` was displaying the signer's actual PDF
            * directly beneath it. Someone placing a signature on a real
            * signature line was being told their file was not parsed or
            * rendered — false, and alarming in the one place where being sure
            * the document is real matters most. */}
        {realDocumentId === null && (
          <div style={{
            ...GF,
            fontSize: 10,
            color: SILVER,
            textAlign: "center",
            marginBottom: 6,
            lineHeight: 1.4,
          }}>
            No file was uploaded for this document, so the page below is a
            placeholder. Field positions are still saved.
          </div>
        )}

        {/* Page */}
        <div
          ref={canvasRef}
          role="application"
          aria-label={`Field placement canvas — ${currentPage.label}. ${mode === "place-field" ? `Click to place ${pendingFieldType} field.` : "Select fields or use the palette to add."}`}
          tabIndex={0}
          style={{
            position:  "relative",
            width:     pageWidth,
            height:    pageHeight,
            background: WHITE,
            boxShadow: "0 2px 16px rgba(0,0,0,0.18)",
            cursor:    mode === "place-field" ? "crosshair" : "default",
            userSelect: "none",
          }}
          onClick={handleCanvasClick}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerLeave={handleCanvasPointerUp}
          onKeyDown={handleCanvasKeyDown}
          onPointerDown={e => {
            // Click on empty canvas clears selection
            if (e.target === canvasRef.current && mode === "select") {
              clearSelection();
            }
          }}
        >
          {/* The page itself. The real file when there is one — a signature
              is placed on a signature LINE, and a placeholder has none. */}
          {realDocument.status === "ready"
            ? (
              <DocumentPageSurface
                doc={realDocument.doc}
                pageNumber={currentPage.pageNumber}
                width={pageWidth}
                height={pageHeight}
              />
            )
            : realDocumentId === null
              ? <FictionPagePreview pageNumber={currentPage.pageNumber} />
              : realDocument.status === "error"
                ? <DocumentLoadFailure detail={realDocument.message} />
                : (
                  <div
                    aria-live="polite"
                    style={{
                      position: "absolute", inset: 0, display: "flex",
                      alignItems: "center", justifyContent: "center",
                      padding: 24, textAlign: "center", pointerEvents: "none",
                      fontSize: 13, color: ON_LIGHT.muted,
                    }}
                  >
                    Loading your document…
                  </div>
                )}

          {/* Fields */}
          {currentPageFields.map(field => {
            const isSelected  = selectedFieldIds.includes(field.id);
            const identity    = getIdentity(field.participantId);
            const isSender    = field.type === "sender-text" || field.participantId === null;
            const overrideRect = dragging?.fieldId === field.id ? dragging.rect : undefined;

            return (
              <FieldElement
                key={field.id}
                field={field}
                isSelected={isSelected}
                identity={identity}
                isSender={isSender}
                onPointerDown={handleFieldPointerDown}
                onResizeDown={handleResizePointerDown}
                overrideRect={overrideRect}
                heightPx={(overrideRect ?? field.rect).height * pageHeight}
                widthPx={(overrideRect ?? field.rect).width * pageWidth}
                copyPages={field.copyGroup ? copyGroupMembers(fields, field).length : 1}
              />
            );
          })}

          {/* "?" status badges, one per field, and at most one open note. */}
          {currentPageFields.map(field => {
            if (dragging?.fieldId === field.id) return null;
            const status = fieldBadgeStatus(field, participants);
            return (
                  <FieldStatusBadge
                    key={`badge_${field.id}`}
                    zBadge={CANVAS_Z.statusBadge}
                    zBubble={CANVAS_Z.statusBubble}
                    field={field}
                    status={status}
                    identity={getIdentity(field.participantId)}
                    participants={participants}
                    fieldPx={{ width: field.rect.width * pageWidth, height: field.rect.height * pageHeight }}
                    open={bubbleFieldId === field.id}
                    layoutTick={layoutTick}
                    onToggle={() => {
                      if (bubbleFieldId === field.id) closeBubble(field.id);
                      else setOpenBubbleId(field.id);
                    }}
                    onClose={() => { closeBubble(field.id); }}
                    onAssign={pid => {
                      updateField(field.id, { participantId: pid });
                      setOpenBubbleId(null);
                    }}
                  />
            );
          })}

          {/* Placement mode cursor overlay */}
          {mode === "place-field" && (
            <div style={{
              position: "absolute", inset: 0,
              border: `2px dashed ${AZURE}`,
              pointerEvents: "none",
              zIndex: CANVAS_Z.selectionOutline,
            }} />
          )}
        </div>

        {/* Page indicator */}
        <div style={{ ...GF, fontSize: 11, color: "#475569", textAlign: "center", marginTop: 8 }}>
          Page {currentPage.pageNumber} of {currentDoc?.pageCount ?? 1} — {currentPageFields.length} field{currentPageFields.length !== 1 ? "s" : ""}
        </div>
      </div>
    </div>
  );
}

// ── Document panel (left) ─────────────────────────────────────────────────────
function DocumentPanel() {
  const {
    documents, currentDocumentId, currentPageId, fields,
    setDocument, setPage,
  } = useFieldEditor();

  if (documents.length === 0) {
    return (
      <div style={{ width: 200, background: WHITE, borderRight: "1px solid #E3E8EF", padding: 16 }}>
        <p style={{ ...GF, fontSize: 12, color: SILVER }}>No documents available.</p>
      </div>
    );
  }

  return (
    <div style={{
      width: 200,
      background: WHITE,
      borderRight: "1px solid #E3E8EF",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
    }}>
      <div style={{ ...GF, fontSize: 11, fontWeight: 700, color: SILVER, padding: "10px 12px 6px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
        Documents
      </div>
      <div style={{ flex: 1, overflow: "auto" }}>
        {documents.map(doc => {
          const isCurDoc    = doc.id === currentDocumentId;
          const docFields   = fields.filter(f => f.documentId === doc.id).length;
          return (
            <div key={doc.id}>
              {/* Doc header */}
              <button
                onClick={() => setDocument(doc.id)}
                aria-pressed={isCurDoc}
                style={{
                  ...GF,
                  width: "100%",
                  textAlign: "left",
                  padding: "8px 12px",
                  background: isCurDoc ? "#EBF4FC" : "transparent",
                  border: "none",
                  borderLeft: `3px solid ${isCurDoc ? AZURE : "transparent"}`,
                  cursor: "pointer",
                  fontSize: 12,
                  fontWeight: isCurDoc ? 700 : 500,
                  color: isCurDoc ? ON_LIGHT.azure : NAVY,
                }}
              >
                <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {doc.displayName}
                </div>
                <div style={{ fontSize: 10, color: SILVER, fontWeight: 400, marginTop: 2 }}>
                  {doc.pageCount} page{doc.pageCount !== 1 ? "s" : ""} · {docFields} field{docFields !== 1 ? "s" : ""}
                </div>
              </button>

              {/* Page thumbnails */}
              {isCurDoc && doc.pages.map(page => {
                const isCurPage   = page.id === currentPageId;
                const pageFields  = fields.filter(f => f.pageId === page.id).length;
                return (
                  <button
                    key={page.id}
                    onClick={() => setPage(page.id)}
                    aria-label={`${page.label}, ${pageFields} field${pageFields !== 1 ? "s" : ""}${isCurPage ? ", current page" : ""}`}
                    aria-current={isCurPage ? "true" : undefined}
                    style={{
                      ...GF,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      width: "100%",
                      padding: "5px 12px 5px 22px",
                      background: isCurPage ? "#F0F7FF" : "transparent",
                      border: "none",
                      cursor: "pointer",
                      fontSize: 11,
                      color: isCurPage ? ON_LIGHT.azure : "#4B5E70",
                      fontWeight: isCurPage ? 600 : 400,
                    }}
                  >
                    {/* Mini page preview */}
                    <div style={{
                      width: 28, height: 36,
                      background: isCurPage ? "#EBF4FC" : "#F5F7FA",
                      border: `1px solid ${isCurPage ? AZURE : "#DDE1E7"}`,
                      borderRadius: 2,
                      flexShrink: 0,
                      display: "flex",
                      flexDirection: "column",
                      gap: 2,
                      padding: "4px 3px",
                    }} aria-hidden="true">
                      {[3,4,4,3,2].map((w, i) => (
                        <div key={i} style={{ height: 2, background: "#DDE1E7", borderRadius: 1, width: `${w * 20}%` }} />
                      ))}
                    </div>
                    <span>
                      <div>{page.label}</div>
                      {pageFields > 0 && <div style={{ fontSize: 9, color: SILVER }}>{pageFields} field{pageFields !== 1 ? "s" : ""}</div>}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Field Palette ─────────────────────────────────────────────────────────────
// On the live system, only the types the server can store are offered. A type
// it can't store (multiline-text, radio-group, acknowledgment) could be placed
// but never sent, and no fix could resolve it — so it isn't offered at all.
const PLACEABLE_TYPE_GROUPS = placeableFieldTypeGroups(FIELD_TYPE_GROUPS, USE_REAL_BACKEND);

/**
 * What each role is placed for first — marked "Suggested" while placing a
 * field for someone. A signer's signature, a reviewer's review stamp, an
 * approver's approval stamp, and something an acknowledgment recipient ticks.
 */
const SUGGESTED_FOR_ROLE: Partial<Record<PrepParticipantRole, readonly FieldType[]>> = {
  signer: ["signature-block", "signature"],
  reviewer: ["review-block"],
  approver: ["approval-block"],
  "acknowledgment-recipient": ["checkbox", "acknowledgment"],
};

function FieldPalettePanel({ participants }: { participants: PrepParticipant[] }) {
  const { mode, pendingFieldType, setPendingField, placingFor, stopPlacingFor } = useFieldEditor();
  // Placing for someone (Check fields → "Place a signature"): the field the
  // sender places next is theirs, so only what they can fill is offered.
  const placingPerson = placingFor === null ? null : participants.find(p => p.id === placingFor) ?? null;
  const suggested = placingPerson ? SUGGESTED_FOR_ROLE[placingPerson.role] ?? [] : [];

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
    {placingPerson && (
      <div
        role="status"
        style={{ ...GF, flexShrink: 0, padding: "12px 14px", background: "#EBF4FC", borderBottom: "1px solid #C8E1F5" }}
      >
        <div style={{ fontSize: 13, fontWeight: 700, color: NAVY, overflowWrap: "anywhere" }}>
          Placing for {placingPerson.name} ({PREP_PARTICIPANT_ROLE_LABELS[placingPerson.role]})
        </div>
        <div style={{ fontSize: 12, color: "#33414F", marginTop: 3, lineHeight: 1.45 }}>
          Pick a field, then click where it goes on the page.
        </div>
        <button
          type="button"
          onClick={stopPlacingFor}
          style={{ ...GF, marginTop: 9, minHeight: 32, padding: "0 14px", fontSize: 12.5, fontWeight: 600, color: NAVY, background: WHITE, border: "1px solid #D1D9E0", borderRadius: 6, cursor: "pointer" }}
        >
          Done
        </button>
      </div>
    )}
    <div style={{ display: "flex", flexDirection: "column", gap: 0, overflowY: "auto", flex: 1 }}>
      <div style={{ ...GF, fontSize: 12, fontWeight: 700, color: SILVER, padding: "10px 14px 6px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
        Field Types
      </div>
      {PLACEABLE_TYPE_GROUPS.map(group => (
        <div key={group.label} style={{ marginBottom: 12 }}>
          <div style={{ ...GF, fontSize: 10, fontWeight: 700, color: SILVER, padding: "4px 14px", textTransform: "uppercase", letterSpacing: "0.06em" }}>
            {group.label}
          </div>
          {group.types.map(type => {
            const tier      = FIELD_PLAN_TIER[type];
            const isActive  = mode === "place-field" && pendingFieldType === type;
            // While placing for someone, a type they can't fill isn't offered.
            const notTheirs = placingPerson !== null && !FIELD_ELIGIBLE_ROLES[type].includes(placingPerson.role);
            const limited   = tier === "enterprise" || tier === "planned" || notTheirs;
            const isSuggested = suggested.includes(type) && !notTheirs;
            // TRUTHFUL PERSISTENCE (P1.5 §3): a field type the backend
            // can't represent (multiline-text, radio-group, acknowledgment,
            // sender-text) is still placeable — it's real, useful work for
            // whoever is drafting — but must never look like it will be
            // saved server-side when it can't be. Badge, not disable: the
            // field editor's existing UX is preserved, the claim is just
            // made honest.
            const notPersisted = USE_REAL_BACKEND && !isBackendFieldType(type);
            return (
              <button
                key={type}
                onClick={() => setPendingField(isActive ? null : type)}
                aria-pressed={isActive}
                disabled={limited}
                title={notPersisted
                  ? `${FIELD_TYPE_DESCRIPTIONS[type]} — not saved to the server yet; local to this session only.`
                  : FIELD_TYPE_DESCRIPTIONS[type]}
                style={{
                  ...GF,
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 8,
                  width: "100%",
                  padding: "7px 14px",
                  background: isActive ? "#EBF4FC" : "transparent",
                  border: "none",
                  borderLeft: `3px solid ${isActive ? AZURE : "transparent"}`,
                  cursor: limited ? "not-allowed" : "pointer",
                  textAlign: "left",
                  opacity: limited ? 0.5 : 1,
                }}
              >
                <span style={{ fontSize: 16, lineHeight: 1, flexShrink: 0, width: 20, textAlign: "center" }} aria-hidden="true">
                  {FIELD_TYPE_ICONS[type]}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: isActive ? ON_LIGHT.azure : NAVY }}>
                    {FIELD_TYPE_LABELS[type]}
                    {tier === "standard"   && <span style={{ fontSize: 9, marginLeft: 5, color: ON_LIGHT.azure, fontWeight: 700 }}>PLAN</span>}
                    {tier === "enterprise" && <span style={{ fontSize: 9, marginLeft: 5, color: SILVER, fontWeight: 700 }}>ENTERPRISE</span>}
                    {tier === "planned"    && <span style={{ fontSize: 9, marginLeft: 5, color: SILVER, fontWeight: 700 }}>COMING SOON</span>}
                    {notPersisted          && <span style={{ fontSize: 9, marginLeft: 5, color: "#B8720A", fontWeight: 700 }}>NOT SAVED</span>}
                    {isSuggested           && <span style={{ fontSize: 9, marginLeft: 5, color: "#1E7F4F", fontWeight: 700 }}>SUGGESTED</span>}
                  </div>
                  <div style={{ fontSize: 10, color: SILVER, lineHeight: 1.4, marginTop: 1 }}>
                    {FIELD_TYPE_DESCRIPTIONS[type]}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ))}
      {mode === "place-field" && pendingFieldType && (
        <div style={{ ...GF, padding: "10px 14px 14px", fontSize: 12, color: ON_LIGHT.azure, background: "#EBF4FC", borderTop: "1px solid #C8E1F5" }}>
          {placingPerson
            ? <>Click where the <strong>{FIELD_TYPE_LABELS[pendingFieldType]}</strong> goes on the page. It will be {placingPerson.name}&rsquo;s.</>
            : <>Click anywhere on the page to place a <strong>{FIELD_TYPE_LABELS[pendingFieldType]}</strong> field.</>}
          <button
            onClick={() => setPendingField(null)}
            style={{ ...GF, display: "block", marginTop: 8, fontSize: 12, color: SILVER, background: "none", border: "1px solid #D1D9E0", borderRadius: 6, padding: "4px 10px", cursor: "pointer" }}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
    </div>
  );
}

// ── Field properties panel ────────────────────────────────────────────────────
interface FieldPropertiesProps {
  field:        FieldDefinition;
  participants: PrepParticipant[];
}

/**
 * Nudge a field a precise amount, for fingers.
 *
 * At a fit-to-width zoom of about 55%, one screen pixel is nearly two
 * document pixels, and a fingertip covers roughly forty of them. Dragging is
 * fine for getting a field roughly where it belongs and hopeless for landing
 * it ON a signature line — which is the only placement that matters.
 *
 * The step is expressed in NORMALIZED units because that is what the rect
 * stores, so a nudge means the same distance at every zoom rather than
 * getting coarser as you zoom out to see more of the page.
 */
function NudgePad({ field }: { field: FieldDefinition }) {
  const { moveField } = useFieldEditor();
  // 0.002 of the page: sub-millimetre on A4, and small enough that holding a
  // direction walks the field rather than throwing it.
  const STEP = 0.002;

  const nudge = (dx: number, dy: number) => {
    moveField(field.id, {
      ...field.rect,
      // Clamped so a field cannot be walked off the page and lost.
      x: Math.max(0, Math.min(1 - field.rect.width, field.rect.x + dx)),
      y: Math.max(0, Math.min(1 - field.rect.height, field.rect.y + dy)),
    });
  };

  const key = {
    ...GF, width: 40, height: 36, borderRadius: 8,
    border: "1px solid #D1D9E0", background: "#FFFFFF",
    color: NAVY, fontSize: 15, cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center",
  } as const;

  return (
    <div style={{ padding: "10px 14px", borderBottom: "1px solid #F0F2F5" }}>
      <div style={{ ...GF, fontSize: 10, fontWeight: 700, color: SILVER, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
        Nudge
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 40px)", gap: 6, justifyContent: "center" }}>
        <span />
        <button type="button" style={key} aria-label="Nudge field up" onClick={() => { nudge(0, -STEP); }}>↑</button>
        <span />
        <button type="button" style={key} aria-label="Nudge field left" onClick={() => { nudge(-STEP, 0); }}>←</button>
        <span />
        <button type="button" style={key} aria-label="Nudge field right" onClick={() => { nudge(STEP, 0); }}>→</button>
        <span />
        <button type="button" style={key} aria-label="Nudge field down" onClick={() => { nudge(0, STEP); }}>↓</button>
        <span />
      </div>
    </div>
  );
}

function FieldPropertiesPanel({ field, participants }: FieldPropertiesProps) {
  const {
    updateField, deleteFields, duplicateField, reorderLayer, participantIdentities,
    fields, documents, rotateFields, placeOnPages, unlinkCopies, unlinkAllCopies,
  } = useFieldEditor();
  const { isCompact } = useViewport();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pickingPages, setPickingPages] = useState(false);
  const [pagesStatus, setPagesStatus] = useState<string | null>(null);

  // 135: where this field's linked copies are.
  const docPages = documents.find(d => d.id === field.documentId)?.pages ?? [];
  const groupPageIds = copyGroupMembers(fields, field).map(m => m.pageId);
  const copyCount = groupPageIds.length;
  const linked = copyCount > 1;

  const eligible = participants.filter(p => FIELD_ELIGIBLE_ROLES[field.type].includes(p.role));
  const isSender = field.type === "sender-text";
  // An approver approves or skips; their fields are never required, and one
  // left empty is drawn on the final document as APPROVED / SKIPPED (069).
  const assigneeRole = participants.find(p => p.id === field.participantId)?.role;
  const forApprover = assigneeRole === "approver";
  const roleNote = assigneeRole === "reviewer"
    ? "Completed by a reviewer, who finishes by choosing Mark as reviewed."
    : assigneeRole === "acknowledgment-recipient"
      ? "Completed by an acknowledgment recipient, who finishes by choosing Acknowledge. A checkbox is the usual way to confirm receipt."
      : null;

  const identity = field.participantId
    ? participantIdentities.find(i => i.participantId === field.participantId)
    : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", overflow: "hidden", flex: 1 }}>
      {/* Header */}
      <div style={{ padding: "10px 14px 8px", borderBottom: "1px solid #F0F2F5" }}>
        <div style={{ ...GF, fontSize: 12, fontWeight: 700, color: NAVY }}>
          {FIELD_TYPE_ICONS[field.type]} {FIELD_TYPE_LABELS[field.type]}
        </div>
        <div style={{ ...GF, fontSize: 10, color: SILVER, marginTop: 2 }}>
          {identity ? `Assigned: ${identity.displayName} (${identity.role})` : isSender ? "Sender field" : "Unassigned"}
        </div>
      </div>

      {/* Touch only. A mouse already has pixel precision, and the arrow keys
          already nudge — this is the same capability for a finger. */}
      {isCompact && <NudgePad field={field} />}

      <div style={{ flex: 1, overflowY: "auto", padding: "10px 14px" }}>

        {/* Participant assignment */}
        {!isSender && (
          <div style={{ marginBottom: 14 }}>
            <label style={{ ...GF, fontSize: 11, fontWeight: 700, color: SILVER, textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: 5 }}>
              Participant
            </label>
            <select
              value={field.participantId ?? ""}
              onChange={e => updateField(field.id, { participantId: e.target.value || null })}
              aria-label="Assign participant"
              style={{ ...GF, width: "100%", padding: "6px 8px", fontSize: 12, border: "1px solid #D1D9E0", borderRadius: 6, color: NAVY, background: WHITE }}
            >
              <option value="">— Unassigned —</option>
              {eligible.map(p => {
                const id_ = participantIdentities.find(i => i.participantId === p.id);
                return (
                  <option key={p.id} value={p.id}>
                    {id_?.label ?? ""} {p.name} ({p.role})
                  </option>
                );
              })}
              {eligible.length === 0 && (
                <option disabled>No eligible participants for this field type</option>
              )}
            </select>
            {eligible.length === 0 && (
              <p style={{ ...GF, fontSize: 11, color: "#C0392B", marginTop: 4 }}>
                No participants have a role compatible with this field type.
              </p>
            )}
          </div>
        )}

        {/* Label */}
        <div style={{ marginBottom: 12 }}>
          <label style={{ ...GF, fontSize: 11, fontWeight: 700, color: SILVER, textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: 4 }}>
            Label
          </label>
          <input
            type="text"
            value={field.label}
            maxLength={80}
            onChange={e => updateField(field.id, { label: e.target.value })}
            aria-label="Field label"
            style={{ ...GF, width: "100%", padding: "6px 8px", fontSize: 12, border: "1px solid #D1D9E0", borderRadius: 6, color: NAVY, boxSizing: "border-box" }}
          />
        </div>

        {/* Sender text content */}
        {isSender && (
          <div style={{ marginBottom: 12 }}>
            <label style={{ ...GF, fontSize: 11, fontWeight: 700, color: SILVER, textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: 4 }}>
              Text Content
            </label>
            <textarea
              value={field.senderText ?? ""}
              maxLength={500}
              rows={3}
              onChange={e => updateField(field.id, { senderText: e.target.value })}
              aria-label="Sender text content"
              style={{ ...GF, width: "100%", padding: "6px 8px", fontSize: 12, border: "1px solid #D1D9E0", borderRadius: 6, color: NAVY, resize: "vertical", boxSizing: "border-box" }}
            />
          </div>
        )}

        {/* Approver fields: optional, with the outcome label */}
        {forApprover && (
          <div role="note" style={{ ...GF, marginBottom: 12, padding: "8px 10px", fontSize: 12, lineHeight: 1.45, color: NAVY, background: "#EAF6FF", border: "1px solid #B8DDF7", borderRadius: 7 }}>
            Optional for approvers. The approver chooses <strong>Approve</strong> or <strong>Skip</strong>;
            if this field is left empty, the signed document shows <strong>APPROVED</strong> or <strong>SKIPPED</strong> with the date here.
          </div>
        )}

        {roleNote !== null && (
          <div role="note" style={{ ...GF, marginBottom: 12, padding: "8px 10px", fontSize: 12, lineHeight: 1.45, color: NAVY, background: "#F1F5F9", border: "1px solid #E2E8F0", borderRadius: 7 }}>
            {roleNote}
          </div>
        )}

        {/* Fixed by the field type itself: a review stamp is how the review is
            recorded, an approval stamp is optional by nature. */}
        {fieldRequiredPolicy(field.type) !== "choice" && !isSender && (
          <div role="note" style={{ ...GF, marginBottom: 12, padding: "8px 10px", fontSize: 12, lineHeight: 1.45, color: NAVY, background: "#F1F5F9", border: "1px solid #E2E8F0", borderRadius: 7 }}>
            {fieldRequiredPolicy(field.type) === "always"
              ? "Always required. Filled in by LAGDA when the reviewer completes — the reviewer never types into it."
              : "Always optional. Stamped by LAGDA with the approval outcome and date — the approver never types into it."}
          </div>
        )}

        {/* Required toggle */}
        {!isSender && !forApprover && fieldRequiredPolicy(field.type) === "choice" && (
          <div style={{ marginBottom: 12 }}>
            <label style={{ ...GF, fontSize: 11, fontWeight: 700, color: SILVER, textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: 5 }}>
              Required
            </label>
            <label style={{ ...GF, display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 12, color: NAVY }}>
              <input
                type="checkbox"
                checked={field.required}
                onChange={e => updateField(field.id, { required: e.target.checked })}
                aria-label="Field is required"
              />
              Participant must complete this field
            </label>
          </div>
        )}

        {/* Multiline for text */}
        {(field.type === "text" || field.type === "multiline-text") && (
          <div style={{ marginBottom: 12 }}>
            <label style={{ ...GF, display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 12, color: NAVY }}>
              <input
                type="checkbox"
                checked={field.multiline ?? false}
                onChange={e => updateField(field.id, { multiline: e.target.checked })}
                aria-label="Allow multiline text"
              />
              Allow multiline text entry
            </label>
          </div>
        )}

        {/* Orientation (135): only for fields nobody types into. */}
        {mayRotateFieldType(field.type) && (
          <OrientationControl
            value={rotationOf(field)}
            onChange={rotation => { rotateFields([field.id], rotation); }}
            hint={linked ? "Shortcut: R. Its copies on other pages turn too." : "Shortcut: R."}
          />
        )}

        {/* Pages (135): the same field, linked, on other pages. */}
        {docPages.length > 1 && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ ...GF, fontSize: 11, fontWeight: 700, color: SILVER, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
              Pages
            </div>
            <div data-testid="field-coverage" style={{ ...GF, fontSize: 12, color: NAVY, marginBottom: 6, display: "flex", alignItems: "center", gap: 5 }}>
              {linked && <Link2 size={12} strokeWidth={2.2} aria-hidden="true" color={AZURE} />}
              {describeCoverage(copyCount, docPages.length)}
            </div>
            {pickingPages ? (
              <PlaceOnPagesPicker
                pages={docPages}
                coverage={[{ ownPageId: field.pageId, coveredPageIds: new Set(groupPageIds) }]}
                onCancel={() => { setPickingPages(false); }}
                onApply={pageIds => {
                  const result = placeOnPages([field.id], pageIds);
                  if (result.error === undefined) {
                    setPickingPages(false);
                    setPagesStatus(pageIds.length <= 1
                      ? "Copies removed. It is on this page only."
                      : result.removed === 0
                        ? `Placed on ${String(pageIds.length)} pages.`
                        : `Now on ${String(pageIds.length)} pages.`);
                  }
                  return result;
                }}
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <button
                  type="button"
                  onClick={() => { setPickingPages(true); setPagesStatus(null); }}
                  style={{ ...GF, display: "flex", alignItems: "center", gap: 7, fontSize: 12, padding: "7px 10px", borderRadius: 6, border: "1px solid #D1D9E0", background: WHITE, cursor: "pointer", color: NAVY, textAlign: "left" }}
                >
                  <Files size={14} strokeWidth={2} aria-hidden="true" />
                  {linked ? "Change pages…" : "Place on other pages…"}
                </button>
                {linked && (
                  <button
                    type="button"
                    onClick={() => {
                      unlinkCopies([field.id]);
                      setPagesStatus("Unlinked. This one now moves on its own.");
                    }}
                    style={{ ...GF, display: "flex", alignItems: "center", gap: 7, fontSize: 12, padding: "7px 10px", borderRadius: 6, border: "1px solid #D1D9E0", background: WHITE, cursor: "pointer", color: NAVY, textAlign: "left" }}
                  >
                    <Unlink size={14} strokeWidth={2} aria-hidden="true" />
                    Unlink this copy
                  </button>
                )}
                {linked && (
                  <button
                    type="button"
                    onClick={() => {
                      unlinkAllCopies([field.id]);
                      setPagesStatus(`Unlinked. The ${String(copyCount)} fields are now independent.`);
                    }}
                    style={{ ...GF, display: "flex", alignItems: "center", gap: 7, fontSize: 12, padding: "7px 10px", borderRadius: 6, border: "1px solid #D1D9E0", background: WHITE, cursor: "pointer", color: NAVY, textAlign: "left" }}
                  >
                    <Unlink size={14} strokeWidth={2} aria-hidden="true" />
                    Unlink all fields
                  </button>
                )}
              </div>
            )}
            <div aria-live="polite" style={{ ...GF, fontSize: 11, color: "#1E7F4F", marginTop: pagesStatus ? 6 : 0 }}>
              {pagesStatus}
            </div>
          </div>
        )}

        {/* Position & size */}
        <div style={{ marginBottom: 12 }}>
          <div style={{ ...GF, fontSize: 11, fontWeight: 700, color: SILVER, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>
            Position
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {(["x","y","width","height"] as const).map(prop => (
              <label key={prop} style={{ ...GF, display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 10, color: SILVER, textTransform: "uppercase" }}>{prop}</span>
                <input
                  type="number"
                  value={Math.round(field.rect[prop] * 1000) / 10}
                  step={0.1}
                  min={0}
                  max={100}
                  aria-label={`Field ${prop} (percentage)`}
                  onChange={e => {
                    const val = parseFloat(e.target.value) / 100;
                    if (isNaN(val)) return;
                    updateField(field.id, { rect: { ...field.rect, [prop]: Math.max(0, Math.min(1, val)) } });
                  }}
                  style={{ ...GF, padding: "4px 6px", fontSize: 11, border: "1px solid #D1D9E0", borderRadius: 4, color: NAVY }}
                />
              </label>
            ))}
          </div>
          <div style={{ ...GF, fontSize: 10, color: SILVER, marginTop: 4 }}>
            Values are percentages of page dimensions (0–100%).
          </div>
        </div>

        {/* Layer management */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ ...GF, fontSize: 11, fontWeight: 700, color: SILVER, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>
            Layer (z-order)
          </div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {(["bring-to-front","bring-forward","send-backward","send-to-back"] as const).map(action => (
              <button
                key={action}
                onClick={() => reorderLayer(field.id, action)}
                style={{ ...GF, fontSize: 10, padding: "4px 7px", borderRadius: 4, border: "1px solid #D1D9E0", background: WHITE, cursor: "pointer", color: NAVY }}
              >
                {action === "bring-to-front" ? "Front" : action === "bring-forward" ? "↑ Fwd" : action === "send-backward" ? "↓ Back" : "To Back"}
              </button>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid #F0F2F5", paddingTop: 12 }}>
          <button
            onClick={() => duplicateField(field.id)}
            style={{ ...GF, fontSize: 12, padding: "7px 10px", borderRadius: 6, border: "1px solid #D1D9E0", background: WHITE, cursor: "pointer", color: NAVY, textAlign: "left" }}
          >
            Duplicate field
          </button>
          {!confirmDelete ? (
            <button
              onClick={() => setConfirmDelete(true)}
              style={{ ...GF, fontSize: 12, padding: "7px 10px", borderRadius: 6, border: "1px solid #F5C6CB", background: "#FFF5F5", cursor: "pointer", color: "#C0392B", textAlign: "left" }}
            >
              Delete field
            </button>
          ) : (
            <div style={{ padding: "8px", background: "#FFF5F5", borderRadius: 6, border: "1px solid #F5C6CB" }}>
              <p style={{ ...GF, fontSize: 12, color: "#C0392B", margin: "0 0 8px", lineHeight: 1.45 }}>
                {linked
                  ? `This field is on ${String(copyCount)} pages. Delete it from this page only, or from all of them? This can be undone.`
                  : "Delete this field? This can be undone."}
              </p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  onClick={() => { deleteFields([field.id]); setConfirmDelete(false); }}
                  style={{ ...GF, fontSize: 12, padding: "5px 10px", borderRadius: 5, border: "none", background: "#C0392B", color: WHITE, cursor: "pointer" }}
                >{linked ? "This page only" : "Delete"}</button>
                {linked && (
                  <button
                    onClick={() => { deleteFields([field.id], { withCopies: true }); setConfirmDelete(false); }}
                    style={{ ...GF, fontSize: 12, padding: "5px 10px", borderRadius: 5, border: "none", background: "#A93226", color: WHITE, cursor: "pointer" }}
                  >{`All ${String(copyCount)} pages`}</button>
                )}
                <button
                  onClick={() => setConfirmDelete(false)}
                  style={{ ...GF, fontSize: 12, padding: "5px 10px", borderRadius: 5, border: "1px solid #D1D9E0", background: WHITE, color: NAVY, cursor: "pointer" }}
                >Cancel</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Several fields selected (135) ─────────────────────────────────────────────
// Ctrl+A, then turn them all or put them all on other pages at once — the
// usual way to give every page the same margin signature AND initials.
function MultiSelectionPanel({ fieldIds }: { fieldIds: readonly FieldId[] }) {
  const { fields, documents, rotateFields, placeOnPages, deleteFields, unlinkAllCopies } = useFieldEditor();
  const [pickingPages, setPickingPages] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selected = fields.filter(f => fieldIds.includes(f.id));
  const turnable = selected.filter(f => mayRotateFieldType(f.type));
  const rotations = new Set(turnable.map(f => rotationOf(f)));
  const firstRotation = [...rotations][0];
  const first = selected[0];
  const sameDocument = first !== undefined && selected.every(f => f.documentId === first.documentId);
  const docPages = sameDocument ? (documents.find(d => d.id === first.documentId)?.pages ?? []) : [];
  const groupPages = (field: FieldDefinition) => copyGroupMembers(fields, field).map(m => m.pageId);
  const anyLinked = selected.some(f => groupPages(f).length > 1);
  // Every field "Unlink all fields" frees: the selected linked fields and all their copies.
  const linkedCount = new Set(
    selected.flatMap(f => {
      const members = copyGroupMembers(fields, f);
      return members.length > 1 ? members.map(m => m.id) : [];
    }),
  ).size;

  const sectionLabel = { ...GF, fontSize: 11, fontWeight: 700, color: SILVER, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 } as const;
  const actionButton = { ...GF, display: "flex", alignItems: "center", gap: 7, fontSize: 12, padding: "7px 10px", borderRadius: 6, border: "1px solid #D1D9E0", background: WHITE, cursor: "pointer", color: NAVY, textAlign: "left" } as const;

  return (
    <div data-testid="multi-selection-panel" style={{ display: "flex", flexDirection: "column", overflow: "hidden", flex: 1 }}>
      <div style={{ padding: "10px 14px 8px", borderBottom: "1px solid #F0F2F5" }}>
        <div style={{ ...GF, fontSize: 12, fontWeight: 700, color: NAVY }}>
          {selected.length} fields selected
        </div>
        <div style={{ ...GF, fontSize: 10, color: SILVER, marginTop: 2 }}>
          Changes here apply to every selected field.
        </div>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "10px 14px" }}>
        {turnable.length > 0 ? (
          <OrientationControl
            value={rotations.size === 1 && firstRotation !== undefined ? firstRotation : "mixed"}
            onChange={rotation => { rotateFields(turnable.map(f => f.id), rotation); }}
            hint={turnable.length < selected.length
              ? `Turns the ${String(turnable.length)} that can turn. Fields people type into stay upright.`
              : "Shortcut: R."}
          />
        ) : (
          <p style={{ ...GF, fontSize: 11.5, lineHeight: 1.45, color: SILVER, margin: "0 0 12px" }}>
            {TURN_REFUSED_MESSAGE}
          </p>
        )}

        {docPages.length > 1 && (
          <div style={{ marginBottom: 14 }}>
            <div style={sectionLabel}>Pages</div>
            {pickingPages ? (
              <PlaceOnPagesPicker
                pages={docPages}
                coverage={selected.map(f => ({ ownPageId: f.pageId, coveredPageIds: new Set(groupPages(f)) }))}
                onCancel={() => { setPickingPages(false); }}
                onApply={pageIds => {
                  const result = placeOnPages(selected.map(f => f.id), pageIds);
                  if (result.error === undefined) {
                    setPickingPages(false);
                    setStatus(pageIds.length <= 1
                      ? "Copies removed. They are on this page only."
                      : `${String(selected.length)} fields, on ${String(pageIds.length)} pages each.`);
                  }
                  return result;
                }}
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <button type="button" style={actionButton} onClick={() => { setPickingPages(true); setStatus(null); }}>
                  <Files size={14} strokeWidth={2} aria-hidden="true" />
                  {anyLinked ? "Change pages…" : "Place on other pages…"}
                </button>
                {anyLinked && (
                  <button
                    type="button"
                    style={actionButton}
                    onClick={() => {
                      unlinkAllCopies(selected.map(f => f.id));
                      setStatus(`Unlinked. The ${String(linkedCount)} fields are now independent.`);
                    }}
                  >
                    <Unlink size={14} strokeWidth={2} aria-hidden="true" />
                    Unlink all fields
                  </button>
                )}
              </div>
            )}
            <div aria-live="polite" style={{ ...GF, fontSize: 11, color: "#1E7F4F", marginTop: status ? 6 : 0 }}>
              {status}
            </div>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid #F0F2F5", paddingTop: 12 }}>
          {turnable.length > 0 && (
            <button type="button" style={actionButton} onClick={() => { rotateFields(turnable.map(f => f.id)); }}>
              <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
              Turn a quarter turn
            </button>
          )}
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => { setConfirmDelete(true); }}
              style={{ ...GF, fontSize: 12, padding: "7px 10px", borderRadius: 6, border: "1px solid #F5C6CB", background: "#FFF5F5", cursor: "pointer", color: "#C0392B", textAlign: "left" }}
            >
              Delete {selected.length} fields
            </button>
          ) : (
            <div style={{ padding: "8px", background: "#FFF5F5", borderRadius: 6, border: "1px solid #F5C6CB" }}>
              <p style={{ ...GF, fontSize: 12, color: "#C0392B", margin: "0 0 8px", lineHeight: 1.45 }}>
                {anyLinked
                  ? "Some of these are also on other pages. Delete them from this page only, or with their copies? This can be undone."
                  : `Delete ${String(selected.length)} fields? This can be undone.`}
              </p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => { deleteFields(selected.map(f => f.id)); setConfirmDelete(false); }}
                  style={{ ...GF, fontSize: 12, padding: "5px 10px", borderRadius: 5, border: "none", background: "#C0392B", color: WHITE, cursor: "pointer" }}
                >{anyLinked ? "This page only" : "Delete"}</button>
                {anyLinked && (
                  <button
                    type="button"
                    onClick={() => { deleteFields(selected.map(f => f.id), { withCopies: true }); setConfirmDelete(false); }}
                    style={{ ...GF, fontSize: 12, padding: "5px 10px", borderRadius: 5, border: "none", background: "#A93226", color: WHITE, cursor: "pointer" }}
                  >With their copies</button>
                )}
                <button
                  type="button"
                  onClick={() => { setConfirmDelete(false); }}
                  style={{ ...GF, fontSize: 12, padding: "5px 10px", borderRadius: 5, border: "1px solid #D1D9E0", background: WHITE, color: NAVY, cursor: "pointer" }}
                >Cancel</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Field list (accessible non-canvas alternative) ────────────────────────────
interface FieldListProps { participants: PrepParticipant[] }

function FieldListView({ participants }: FieldListProps) {
  const {
    fields, selectedFieldIds, selectFields, deleteFields, setDocument, setPage,
    participantFilter, setParticipantFilter, participantIdentities,
  } = useFieldEditor();

  const [typeFilter, setTypeFilter] = useState<FieldType | "">("");
  const [errFilter,  setErrFilter]  = useState(false);

  const filtered = fields.filter(f => {
    if (participantFilter && f.participantId !== participantFilter) return false;
    if (typeFilter         && f.type          !== typeFilter)         return false;
    if (errFilter          && f.participantId !== null)               return false;
    return true;
  });

  const getIdentity = (id: string | null) =>
    id ? participantIdentities.find(i => i.participantId === id) ?? null : null;

  return (
    <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
      {/* Filters */}
      <div style={{ padding: "10px 16px", borderBottom: "1px solid #E3E8EF", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ ...GF, fontSize: 11, fontWeight: 700, color: SILVER }}>Filter:</span>

        <select
          value={participantFilter ?? ""}
          onChange={e => setParticipantFilter(e.target.value || null)}
          aria-label="Filter by participant"
          style={{ ...GF, fontSize: 11, padding: "3px 7px", border: "1px solid #D1D9E0", borderRadius: 5, color: NAVY }}
        >
          <option value="">All participants</option>
          <option value="__unassigned__" onClick={() => setParticipantFilter("__unassigned__")}>Unassigned</option>
          {participants.map(p => {
            const id = participantIdentities.find(i => i.participantId === p.id);
            return <option key={p.id} value={p.id}>{id?.label} {p.name}</option>;
          })}
        </select>

        <select
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value as FieldType | "")}
          aria-label="Filter by field type"
          style={{ ...GF, fontSize: 11, padding: "3px 7px", border: "1px solid #D1D9E0", borderRadius: 5, color: NAVY }}
        >
          <option value="">All types</option>
          {Object.entries(FIELD_TYPE_LABELS).map(([type, label]) => (
            <option key={type} value={type}>{label}</option>
          ))}
        </select>

        <label style={{ ...GF, fontSize: 11, display: "flex", alignItems: "center", gap: 4, cursor: "pointer", color: NAVY }}>
          <input type="checkbox" checked={errFilter} onChange={e => setErrFilter(e.target.checked)} />
          Unassigned only
        </label>

        <span style={{ ...GF, fontSize: 11, color: SILVER, marginLeft: "auto" }}>
          {filtered.length} field{filtered.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Table */}
      <div style={{ flex: 1, overflowY: "auto" }}>
        {filtered.length === 0 ? (
          <div style={{ ...GF, padding: 24, textAlign: "center", color: SILVER, fontSize: 13 }}>
            No fields match the current filters.
          </div>
        ) : (
          <table
            role="table"
            aria-label="Field list"
            style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, ...GF }}
          >
            <thead>
              <tr>
                {["Type","Label","Participant","Page","Required","Actions"].map(h => (
                  <th key={h} scope="col" style={{ textAlign: "left", padding: "6px 10px", background: "#F5F7FA", borderBottom: "1px solid #E3E8EF", fontSize: 11, fontWeight: 700, color: SILVER, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(field => {
                const identity   = getIdentity(field.participantId);
                const isSelected = selectedFieldIds.includes(field.id);
                return (
                  <tr
                    key={field.id}
                    style={{ background: isSelected ? "#EBF4FC" : "transparent", borderBottom: "1px solid #F0F2F5" }}
                  >
                    <td style={{ padding: "6px 10px" }}>
                      <span aria-hidden="true">{FIELD_TYPE_ICONS[field.type]}</span>{" "}
                      {FIELD_TYPE_LABELS[field.type]}
                    </td>
                    <td style={{ padding: "6px 10px", maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {field.label}
                    </td>
                    <td style={{ padding: "6px 10px" }}>
                      {identity ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <span style={{ background: identity.colorHex, color: WHITE, borderRadius: 10, padding: "0 5px", fontSize: 10, fontWeight: 700 }} aria-hidden="true">
                            {identity.label}
                          </span>
                          <span>{identity.displayName}</span>
                        </span>
                      ) : field.type === "sender-text" ? (
                        <span style={{ color: ON_LIGHT.gold, fontWeight: 600 }}>Sender</span>
                      ) : (
                        <span style={{ color: "#C0392B", fontWeight: 600 }}>Unassigned</span>
                      )}
                    </td>
                    <td style={{ padding: "6px 10px" }}>
                      <button
                        onClick={() => { setDocument(field.documentId); setPage(field.pageId); }}
                        style={{ ...GF, background: "none", border: "none", cursor: "pointer", color: ON_LIGHT.azure, fontSize: 12, padding: 0, textDecoration: "underline" }}
                      >
                        Go to page
                      </button>
                    </td>
                    <td style={{ padding: "6px 10px" }}>
                      {field.required ? (
                        <span style={{ color: "#C0392B", fontWeight: 600 }}>Required</span>
                      ) : (
                        <span style={{ color: SILVER }}>Optional</span>
                      )}
                    </td>
                    <td style={{ padding: "6px 10px" }}>
                      <button
                        onClick={() => { selectFields([field.id]); setDocument(field.documentId); setPage(field.pageId); }}
                        style={{ ...GF, fontSize: 11, padding: "3px 7px", border: "1px solid #D1D9E0", borderRadius: 4, background: WHITE, cursor: "pointer", color: NAVY, marginRight: 4 }}
                      >
                        Select
                      </button>
                      <button
                        onClick={() => deleteFields([field.id])}
                        style={{ ...GF, fontSize: 11, padding: "3px 7px", border: "1px solid #F5C6CB", borderRadius: 4, background: "#FFF5F5", cursor: "pointer", color: "#C0392B" }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ── Automatic placement ───────────────────────────────────────────────────────

// The Check fields panel lives in components/prepare/FieldCheckPanel.
/**
 * Places each listed participant's missing completion block — the one
 * implementation behind first-arrival auto-placement and "Place fields for
 * everyone". See auto-placement.ts.
 */
export function useAutoPlacer() {
  const { documents, fields, addFields } = useFieldEditor();
  const { draft } = usePrepare();
  return useCallback((opts: { includeApprovers: boolean; onlyParticipantIds?: readonly string[] }): FieldDefinition[] => {
    const target = placementTargetDocument(documents);
    if (!target || !draft) return [];
    const requests = planRequests(draft.participants, draft.routing, fields, opts);
    if (requests.length === 0) return [];
    const plan = planPlacement(requests, target, fields);
    return addFields(toFieldPartials(plan, target.id));
  }, [documents, fields, addFields, draft]);
}

// ── Keyboard placement dialog ─────────────────────────────────────────────────
interface KeyboardPlaceDialogProps {
  participants: PrepParticipant[];
  onClose:      () => void;
}

const PLACEMENT_REGIONS = [
  { id: "tl", label: "Top Left",     x: 0.10, y: 0.10 },
  { id: "tc", label: "Top Center",   x: 0.38, y: 0.10 },
  { id: "tr", label: "Top Right",    x: 0.62, y: 0.10 },
  { id: "ml", label: "Middle Left",  x: 0.10, y: 0.43 },
  { id: "mc", label: "Middle Center",x: 0.38, y: 0.43 },
  { id: "mr", label: "Middle Right", x: 0.62, y: 0.43 },
  { id: "bl", label: "Bottom Left",  x: 0.10, y: 0.72 },
  { id: "bc", label: "Bottom Center",x: 0.38, y: 0.72 },
  { id: "br", label: "Bottom Right", x: 0.62, y: 0.72 },
];

function KeyboardPlaceDialog({ participants, onClose }: KeyboardPlaceDialogProps) {
  const { currentDocumentId, currentPageId, addField, selectFields } = useFieldEditor();
  const [fieldType,     setFieldType]     = useState<FieldType>("signature");
  // The one person who can fill it is chosen already — with a single
  // participant, always them. With several the sender chooses: a field nobody
  // fills in can't be sent, so "leave unassigned" is no longer offered.
  const [participantId, setParticipantId] = useState<string>(() => preferredAssignee("signature", participants) ?? "");
  const [region,        setRegion]        = useState("ml");

  const keyboardRef = useRef<HTMLDivElement>(null);
  useModalFocus(keyboardRef, onClose);
  const isSender  = fieldType === "sender-text";
  const eligible  = participants.filter(p => FIELD_ELIGIBLE_ROLES[fieldType].includes(p.role));
  const chosen    = eligible.some(p => p.id === participantId) ? participantId : "";
  const canPlace  = currentDocumentId !== null && currentPageId !== null && (isSender || chosen !== "");
  const selRegion = PLACEMENT_REGIONS.find(r => r.id === region)!;

  const changeType = (next: FieldType) => {
    setFieldType(next);
    // Keep the person if they can fill the new type too; otherwise the one
    // person who can, if there is exactly one.
    const stillTheirs = participants.some(p => p.id === participantId && FIELD_ELIGIBLE_ROLES[next].includes(p.role));
    if (!stillTheirs) setParticipantId(preferredAssignee(next, participants) ?? "");
  };

  const handlePlace = () => {
    if (!canPlace || !currentDocumentId || !currentPageId) return;
    const field = addField({
      type:          fieldType,
      documentId:    currentDocumentId,
      pageId:        currentPageId,
      rect:          defaultFieldRect(fieldType, selRegion.x, selRegion.y),
      participantId: isSender ? null : chosen,
      label:         FIELD_TYPE_LABELS[fieldType],
      required:      defaultRequiredFor(fieldType),
      demonstrationOnly: true,
    });
    selectFields([field.id]);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      ref={keyboardRef} tabIndex={-1}
      aria-label="Add field — keyboard placement"
      style={{
        position: "fixed", inset: 0, zIndex: Z.modal,
        background: "rgba(7,17,31,0.5)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: 16,
      }}
    >
      <div style={{
        ...GF,
        background: WHITE,
        borderRadius: 12,
        width: "100%", maxWidth: 480,
        maxHeight: "80vh",
        overflowY: "auto",
        boxShadow: "0 8px 32px rgba(0,0,0,0.25)",
      }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #E3E8EF", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ ...GF, fontSize: 16, fontWeight: 800, color: NAVY, margin: 0 }}>Add Field</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{ ...GF, background: "none", border: "none", cursor: "pointer", fontSize: 20, color: SILVER, lineHeight: 1 }}
          >×</button>
        </div>

        <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Field type */}
          <div>
            <label htmlFor="kp-type" style={{ ...GF, fontSize: 12, fontWeight: 700, color: NAVY, display: "block", marginBottom: 5 }}>
              Field type
            </label>
            <select
              id="kp-type"
              value={fieldType}
              onChange={e => { changeType(e.target.value as FieldType); }}
              style={{ ...GF, width: "100%", padding: "7px 10px", fontSize: 13, border: "1px solid #D1D9E0", borderRadius: 7, color: NAVY }}
            >
              {PLACEABLE_TYPE_GROUPS.flatMap(g => g.types).map(t => (
                <option key={t} value={t}>
                  {FIELD_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          {/* Participant */}
          {!isSender && (
            <div>
              <label htmlFor="kp-pax" style={{ ...GF, fontSize: 12, fontWeight: 700, color: NAVY, display: "block", marginBottom: 5 }}>
                Assign to participant
              </label>
              <select
                id="kp-pax"
                value={chosen}
                onChange={e => setParticipantId(e.target.value)}
                disabled={eligible.length === 0}
                style={{ ...GF, width: "100%", padding: "7px 10px", fontSize: 13, border: "1px solid #D1D9E0", borderRadius: 7, color: NAVY }}
              >
                {chosen === "" && <option value="" disabled>Choose who fills it in…</option>}
                {eligible.map(p => <option key={p.id} value={p.id}>{p.name} ({PREP_PARTICIPANT_ROLE_LABELS[p.role]})</option>)}
              </select>
              {eligible.length === 0 && (
                <p style={{ ...GF, fontSize: 12, color: "#C0392B", marginTop: 4 }}>
                  Nobody on this document can fill this field type. Choose another type, or add someone who can.
                </p>
              )}
            </div>
          )}

          {/* Placement region */}
          <div>
            <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
              <legend style={{ ...GF, fontSize: 12, fontWeight: 700, color: NAVY, marginBottom: 8 }}>
                Placement region
              </legend>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                {PLACEMENT_REGIONS.map(r => (
                  <label
                    key={r.id}
                    style={{
                      ...GF,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      padding: "8px 4px",
                      border: `2px solid ${region === r.id ? AZURE : "#D1D9E0"}`,
                      borderRadius: 7,
                      cursor: "pointer",
                      fontSize: 11,
                      fontWeight: region === r.id ? 700 : 400,
                      color: region === r.id ? AZURE : "#4B5E70",
                      background: region === r.id ? "#EBF4FC" : WHITE,
                    }}
                  >
                    <input
                      type="radio"
                      name="region"
                      value={r.id}
                      checked={region === r.id}
                      onChange={() => setRegion(r.id)}
                      style={{ position: "absolute", opacity: 0, width: 0, height: 0 }}
                    />
                    {r.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </div>

        <div style={{ padding: "12px 20px 16px", borderTop: "1px solid #E3E8EF", display: "flex", gap: 8 }}>
          <button
            onClick={handlePlace}
            disabled={!canPlace}
            style={{ ...GF, flex: 1, padding: "9px 16px", borderRadius: 7, border: "none", background: canPlace ? AZURE : "#9FB3C8", color: WHITE, fontSize: 14, fontWeight: 700, cursor: canPlace ? "pointer" : "not-allowed" }}
          >
            Place Field
          </button>
          <button
            onClick={onClose}
            style={{ ...GF, padding: "9px 16px", borderRadius: 7, border: "1px solid #D1D9E0", background: WHITE, color: NAVY, fontSize: 14, cursor: "pointer" }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── "Place fields for everyone" confirmation ─────────────────────────────────
export function PlaceForEveryoneDialog({
  participants, routing, fields, includeApprovers, onIncludeApproversChange, onConfirm, onClose,
}: {
  participants: PrepParticipant[];
  routing: import("../../../models/prepare").PrepRoutingConfig;
  fields: FieldDefinition[];
  includeApprovers: boolean;
  onIncludeApproversChange: (v: boolean) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const requests = planRequests(participants, routing, fields, { includeApprovers });
  const hasApprovers = participants.some(p => p.role === "approver");
  const confirmRef = useRef<HTMLButtonElement>(null);
  const placementRef = useRef<HTMLDivElement>(null);
  useModalFocus(placementRef, onClose);
  useEffect(() => { confirmRef.current?.focus(); }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      ref={placementRef} tabIndex={-1}
      aria-labelledby="place-everyone-title"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      style={{
        position: "fixed", inset: 0, zIndex: Z.modal,
        background: "rgba(7,17,31,0.5)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: 16,
      }}
    >
      <div style={{ ...GF, background: WHITE, borderRadius: 12, width: "100%", maxWidth: 440, maxHeight: "85vh", overflowY: "auto", boxShadow: "0 8px 32px rgba(0,0,0,0.25)" }}>
        <div style={{ padding: "16px 20px 12px", borderBottom: "1px solid #E3E8EF" }}>
          <h2 id="place-everyone-title" style={{ ...GF, fontSize: 16, fontWeight: 800, color: NAVY, margin: 0 }}>
            Place fields for everyone
          </h2>
        </div>
        <div style={{ padding: "14px 20px", display: "flex", flexDirection: "column", gap: 12, fontSize: 13, color: "#33414F", lineHeight: 1.5 }}>
          <p style={{ margin: 0 }}>
            Adds a <strong>Signature over Name</strong> for each signer and a <strong>Reviewed over Name</strong> for
            each reviewer who does not have one yet, side by side at the bottom of the last page. An acknowledgment
            recipient with no field gets their printed name. Existing fields are never moved or covered.
          </p>
          {hasApprovers && (
            <label style={{ display: "flex", alignItems: "flex-start", gap: 9, cursor: "pointer", padding: "9px 11px", borderRadius: 8, border: "1px solid #E3E8EF", background: "#F8FAFC" }}>
              <input
                type="checkbox"
                checked={includeApprovers}
                onChange={e => { onIncludeApproversChange(e.target.checked); }}
                style={{ marginTop: 3 }}
              />
              <span>
                Also add an <strong>Approved over Name</strong> for approvers
                <span style={{ display: "block", fontSize: 12, color: SILVER }}>Optional for the approver; stamped Approved (or Skipped) with the date.</span>
              </span>
            </label>
          )}
          <p role="status" style={{ margin: 0, fontWeight: 600, color: requests.length > 0 ? NAVY : "#2E7D32" }}>
            {requests.length > 0
              ? `${requests.length} field${requests.length !== 1 ? "s" : ""} will be placed.`
              : "Everyone already has their field."}
          </p>
        </div>
        <div style={{ padding: "12px 20px 16px", borderTop: "1px solid #E3E8EF", display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            disabled={requests.length === 0}
            style={{ ...GF, flex: 1, minWidth: 140, minHeight: 40, padding: "0 16px", borderRadius: 7, border: "none", background: requests.length > 0 ? AZURE : "#9FB3C8", color: WHITE, fontSize: 14, fontWeight: 700, cursor: requests.length > 0 ? "pointer" : "not-allowed" }}
          >
            Place fields
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{ ...GF, minHeight: 40, padding: "0 16px", borderRadius: 7, border: "1px solid #D1D9E0", background: WHITE, color: NAVY, fontSize: 14, cursor: "pointer" }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Save state label ──────────────────────────────────────────────────────────
function SaveStateLabel({ state }: { state: string }) {
  if (state === "idle")               return null;
  if (state === "unsaved-changes")    return <span style={{ ...GF, fontSize: 11, color: ON_LIGHT.gold }}>Unsaved changes</span>;
  if (state === "saved-in-session")   return <span style={{ ...GF, fontSize: 11, color: "#4CAF7D" }}>Saved in this session</span>;
  if (state === "error")              return <span style={{ ...GF, fontSize: 11, color: "#C0392B" }}>Save error — changes retained locally</span>;
  return null;
}

// ── Editor toolbar ─────────────────────────────────────────────────────────────
interface ToolbarProps {
  draftTitle:    string;
  participants:  PrepParticipant[];
  draft:         import("../../../models/prepare").PreparationDraft;
  showKbDialog:  boolean;
  setShowKbDialog: (v: boolean) => void;
  onContinue:    () => void;
  /** Compact only: opens the document/page rail, which is a drawer there. */
  onOpenDocuments?: () => void;
  /** Validated internal path to return to (Command 37 workflow round-trip). */
  returnTo:      string | null;
  returnLabel:   string;
  /** Sets zoom so a page fits the canvas width. Measured, not assumed. */
  onFitWidth:    () => void;
  /** Reopens the properties/palette sheet. Compact only — see onOpenPanel. */
  onOpenPanel:   () => void;
  /** Whether a field is selected, so the menu can name what it will show. */
  hasSelection:  boolean;
  /** Opens the "Place fields for everyone" confirmation. */
  onPlaceForEveryone: () => void;
  /** The live Check fields result, for the button's count. */
  check:         FieldCheck;
}

function EditorToolbar({ draftTitle, participants: _participants, draft, showKbDialog: _showKbDialog, setShowKbDialog, onContinue, returnTo, returnLabel, onOpenDocuments, onFitWidth, onOpenPanel, hasSelection, onPlaceForEveryone, check }: ToolbarProps) {
  const { isCompact, isMobileS } = useViewport();
  const {
    undo, redo, canUndo, canRedo,
    zoom, setZoom,
    showFieldList, toggleFieldList,
    showValidation, toggleValidation,
    saveState,
    runValidation,
    pendingFieldType,
    copySelected, paste, clipboard,
    fields,
  } = useFieldEditor();

  const navigate = useNavigate();

  // Opens and closes the Check fields panel. The count on it is live, so it
  // is right before the panel is ever opened.
  const handleCheckFields = () => {
    if (!showValidation) runValidation(draft);
    toggleValidation();
  };
  const toFix = check.mustFixCount;

  // The validation gate now lives on the PAGE, because the floating Continue
  // on a phone needs the identical check. Two copies of "may this document
  // proceed" would drift, and the copy that drifted would be the one letting
  // an invalid document through.
  const handleContinue = onContinue;

  const btnBase: React.CSSProperties = {
    ...GF,
    height:       34,
    padding:      "0 10px",
    borderRadius: 6,
    border:       "1px solid #D1D9E0",
    background:   WHITE,
    color:        NAVY,
    fontSize:     12,
    fontWeight:   600,
    cursor:       "pointer",
    display:      "inline-flex",
    alignItems:   "center",
    gap:          5,
    whiteSpace:   "nowrap",
  };

  // ── What stays visible when the screen is narrow ──────────────────────────
  //
  // Fourteen buttons, six separators and two labels in one non-wrapping row
  // has an intrinsic width over 900px. The container once set `overflowX:
  // auto`, but every child is shrinkable by default and the `flex: 1` spacer
  // collapses first, so the children squeezed instead of the row scrolling —
  // and at 320px Copy, Paste, "+ Add Field" and List sat past the right edge
  // of a clipping ancestor: unreachable, not merely off-screen.
  //
  // That `overflowX` is gone now, and its removal is itself a fix: see the
  // toolbar's own style below for what it was doing to the overflow menu.
  //
  // So on a narrow screen the row carries only what the task needs — go back,
  // place a field, see whether it is valid, continue — and the rest moves
  // into one menu. The secondary controls are declared ONCE below and
  // rendered either inline or inside that menu, so the two cannot drift.
  const secondary: ToolbarItem[] = [
    { id: "undo", label: "Undo", glyph: "↩", title: "Undo (Ctrl+Z)", onClick: undo, disabled: !canUndo },
    { id: "redo", label: "Redo", glyph: "↪", title: "Redo (Ctrl+Y or Ctrl+Shift+Z)", onClick: redo, disabled: !canRedo },
    { id: "copy", label: "Copy", title: "Copy (Ctrl+C)", onClick: copySelected, disabled: false },
    { id: "paste", label: "Paste", title: "Paste (Ctrl+V)", onClick: paste, disabled: clipboard.length === 0 },
    { id: "view", label: showFieldList ? "Canvas view" : "Field list", title: "Switch view", onClick: toggleFieldList, disabled: false },
    { id: "zoom-out", label: "Zoom out", title: "Zoom out", onClick: () => { setZoom(zoom - 10); }, disabled: zoom <= 50 },
    { id: "zoom-in", label: "Zoom in", title: "Zoom in", onClick: () => { setZoom(zoom + 10); }, disabled: zoom >= 200 },
    { id: "fit", label: "Fit width", title: "Fit the page to the width of the screen", onClick: onFitWidth, disabled: false },
    { id: "place-everyone", label: "Place fields for everyone", title: "Add the missing Signature over Name / Reviewed over Name fields", onClick: onPlaceForEveryone, disabled: false },
    // The way back to the sheet.
    //
    // On a phone the panel IS the sheet, and closing it necessarily clears
    // the selection that summoned it — so once dismissed, the only way back
    // was to find and tap the field again, and for the field palette there
    // was no way back at all. This is that route, and it names what it will
    // show rather than saying "Panel" and leaving you to find out.
    ...(isCompact
      ? [{
          id: "panel",
          label: hasSelection ? "Field properties" : "Field types",
          title: hasSelection
            ? "Show properties for the selected field"
            : "Show the field types you can place",
          onClick: onOpenPanel,
          disabled: false,
        }]
      : []),
  ];

  const separator = (key: string) => (
    <div key={key} style={{ width: 1, height: 24, background: "#E2E8F0", flexShrink: 0 }} role="separator" />
  );

  return (
    <div
      role="toolbar"
      aria-label="Field editor toolbar"
      style={{
        display:     "flex",
        alignItems:  "center",
        gap:         6,
        padding:     isCompact ? "6px 8px" : "6px 12px",
        background:  WHITE,
        borderBottom: "1px solid #E2E8F0",
        flexShrink:  0,
        // NOT `overflowX: auto`, and this is why the "…" button did nothing.
        //
        // `overflow-x: auto` makes the element a scroll container, and a
        // scroll container clips on BOTH axes — `overflow-y` can no longer be
        // visible. The overflow menu is positioned below the toolbar with
        // `top: calc(100% + 6px)`, which is outside that box, so it opened
        // correctly and was clipped to nothing. Every tap toggled state that
        // could never be seen.
        //
        // It was a backstop from when this row scrolled, left in place after
        // the menu removed the need for it — where it then broke the very
        // control that replaced it. The row no longer overflows: everything
        // that is not the task itself lives in the menu.
        minHeight:   50,
        // Guards the wrap instead. If a future control does not fit, the row
        // grows rather than hiding it behind a gesture with no affordance.
        flexWrap:    "wrap",
      }}
    >
      {/* Back — returns to the caller when a validated internal returnTo was supplied */}
      <button
        onClick={() => navigate(returnTo ?? "/app/prepare/review")}
        aria-label={returnTo ? `Back to ${returnLabel}` : "Back to Review step"}
        style={{ ...btnBase, flexShrink: 0, border: "1px solid #D1D9E0", background: "transparent", color: "#334155" }}
      >
        {isCompact ? "←" : `← ${returnLabel}`}
      </button>

      {isCompact && onOpenDocuments && (
        <button
          onClick={onOpenDocuments}
          aria-label="Show documents and pages"
          title="Documents and pages"
          style={{ ...btnBase, flexShrink: 0, padding: isMobileS ? "0 8px" : "0 10px" }}
        >
          {isMobileS ? "☰" : "Pages"}
        </button>
      )}

      {!isCompact && separator("s1")}

      {/* The document's name and where you are. Dropped when narrow: the
          breadcrumb above already names it, and this is the row that has to
          fit. */}
      {!isCompact && (
        <>
          <span style={{ ...GF, fontSize: 12, color: "#334155", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {draftTitle}
          </span>
          <span style={{ ...GF, fontSize: 10, color: SILVER }}>— Place Fields</span>
        </>
      )}

      <div style={{ flex: 1, minWidth: 8 }} />

      {!isCompact && (
        <>
          <div style={{ display: "flex", alignItems: "center" }}>
            <SaveStateLabel state={saveState} />
          </div>
          {separator("s2")}
        </>
      )}

      {isCompact
        ? <ToolbarOverflow items={secondary} zoom={zoom} />
        : (
          <>
            {secondary.slice(0, 2).map(item => (
              <button
                key={item.id} onClick={item.onClick} disabled={item.disabled}
                aria-label={item.label} title={item.title}
                style={{ ...btnBase, flexShrink: 0, opacity: item.disabled ? 0.4 : 1 }}
              >
                {item.glyph} {item.label}
              </button>
            ))}
            {separator("s3")}
            {secondary.slice(2, 4).map(item => (
              <button
                key={item.id} onClick={item.onClick} disabled={item.disabled}
                aria-label={item.id === "copy" ? "Copy selected fields" : "Paste copied fields"}
                title={item.title}
                style={{ ...btnBase, flexShrink: 0, opacity: item.disabled ? 0.4 : 1 }}
              >
                {item.label}
              </button>
            ))}
            {separator("s4")}
          </>
        )}

      {/* The primary task. Visible at every width. */}
      <button
        onClick={() => setShowKbDialog(true)}
        aria-label="Add field using keyboard placement"
        style={{ ...btnBase, flexShrink: 0, background: pendingFieldType ? "#EBF4FC" : WHITE, color: ON_LIGHT.azure, border: `1px solid ${AZURE}` }}
      >
        {isCompact ? "+ Add" : "+ Add Field"}
      </button>

      {/* On a phone it lives in the overflow menu (see `secondary`). */}
      {!isCompact && (
        <button
          onClick={onPlaceForEveryone}
          aria-label="Place fields for everyone"
          title="Add the missing Signature over Name / Reviewed over Name fields at the bottom of the last page"
          style={{ ...btnBase, flexShrink: 0 }}
        >
          Place for everyone
        </button>
      )}

      {!isCompact && (
        <>
          <button
            onClick={toggleFieldList}
            aria-pressed={showFieldList}
            aria-label={showFieldList ? "Show canvas view" : "Show field list"}
            style={{ ...btnBase, flexShrink: 0, background: showFieldList ? "#EBF4FC" : WHITE, color: showFieldList ? AZURE : NAVY }}
          >
            {showFieldList ? "Canvas" : "List"}
          </button>
          {separator("s5")}
        </>
      )}

      {/* Zoom, on every viewport.
          *
          * This block used to be inside the `!isCompact` guard above, so the
          * one viewport that cannot read a 595px page at 100% was the only
          * one with no way to change it. */}
      <button onClick={() => { setZoom(zoom - 10); }} disabled={zoom <= 50} aria-label="Zoom out" style={{ ...btnBase, flexShrink: 0, padding: "0 10px", opacity: zoom > 50 ? 1 : 0.4 }}>−</button>
      {!isMobileS && (
        <span style={{ ...GF, fontSize: 11, color: "#334155", minWidth: 40, textAlign: "center", flexShrink: 0 }} aria-live="polite" aria-label={`Zoom ${zoom}%`}>{zoom}%</span>
      )}
      <button onClick={() => { setZoom(zoom + 10); }} disabled={zoom >= 200} aria-label="Zoom in" style={{ ...btnBase, flexShrink: 0, padding: "0 10px", opacity: zoom < 200 ? 1 : 0.4 }}>+</button>
      <button
        onClick={onFitWidth}
        aria-label="Fit the page to the width of the screen"
        style={{ ...btnBase, flexShrink: 0 }}
      >
        Fit
      </button>
      {separator("s6")}

      <button
        onClick={handleCheckFields}
        aria-pressed={showValidation}
        aria-label={toFix > 0 ? `Check fields: ${toFix} to fix` : "Check fields: ready"}
        title={toFix > 0 ? `${toFix} to fix before sending` : "Fields are ready"}
        style={{
          ...btnBase,
          flexShrink: 0,
          background: showValidation ? "#EBF4FC" : WHITE,
          borderColor: showValidation ? AZURE : "#D1D9E0",
        }}
      >
        <ListChecks size={15} aria-hidden="true" />
        {!isCompact && "Check fields"}
        {toFix > 0 ? (
          <span
            aria-hidden="true"
            style={{
              minWidth: 18, height: 18, padding: "0 5px", boxSizing: "border-box", borderRadius: 9,
              background: "#C0392B", color: WHITE, fontSize: 11, fontWeight: 700, lineHeight: 1,
              display: "inline-flex", alignItems: "center", justifyContent: "center",
            }}
          >
            {toFix}
          </span>
        ) : (
          <Check size={15} color="#1E7F4F" strokeWidth={2.5} aria-hidden="true" />
        )}
      </button>

      {/* Desktop only. On a phone this is a floating control at the bottom
          right of the canvas — see the editor main — because the toolbar is
          at the top of the screen and Continue is a thumb action. */}
      {!isCompact && (
      <button
        onClick={handleContinue}
        aria-label="Continue to final review"
        style={{
          ...GF,
          height:       34,
          padding:      "0 18px",
          borderRadius: 6,
          border:       "none",
          background:   fields.length > 0 ? AZURE : "#5A7A9A",
          color:        WHITE,
          fontSize:     13,
          fontWeight:   700,
          cursor:       "pointer",
          whiteSpace:   "nowrap",
          flexShrink:   0,
        }}
      >
        Continue &rarr;
      </button>
      )}
    </div>
  );
}

// ── Main FieldsPage ────────────────────────────────────────────────────────────
function FieldsPageInner() {
  const navigate = useNavigate();
  const { draft, setStep, setFieldsSnapshot } = usePrepare();

  // Command 37: the Signing Workflow can send the sender here to assign a
  // participant's own fields. Only an internal /app/... path is ever accepted, and
  // no participant name, email, requirement, or field value is carried in the URL.
  const returnTo = useMemo(() => {
    const raw = new URLSearchParams(window.location.search).get("returnTo");
    if (!raw) return null;
    if (!raw.startsWith("/app/documents/")) return null;
    if (raw.includes("//") || raw.includes("..") || /[<>"']/.test(raw)) return null;
    return raw.slice(0, 200);
  }, []);
  const returnLabel = returnTo ? "Signing Workflow" : "Review";
  const { isCompact } = useViewport();
  // The document rail is a drawer on a phone, so it needs an open state that
  // the desktop column never had.
  const [showDocuments, setShowDocuments] = useState(false);
  // The sheet used to be purely derived: it existed because something was
  // selected. That made it impossible to reopen — dismissing it cleared the
  // selection, and with nothing selected there was no state left to imply it.
  //
  // `panelOpen` is the explicit half: the overflow menu can ask for the sheet
  // without a selection to justify it.
  //
  // Declared here with the other state, above every early return. Hooks after
  // `if (!draft) return` run on some renders and not others, which changes
  // hook ORDER — the second time that trap caught me in this file.
  const [panelOpen, setPanelOpen] = useState(false);
  // The scroll container the page sits in. Fit measures it rather than
  // assuming a width, so it is correct with the rail open, closed, on a
  // phone, and on a monitor.
  const canvasScrollRef = useRef<HTMLDivElement>(null);
  const {
    loadState, errorMessage,
    initialize, loadRealFields,
    documents, fields,
    selectedField, showFieldList, showValidation, toggleValidation, runValidation,
    setDocument, setPage, selectFields, addFields, syncDocuments, syncRealPages,
    verifiedDocumentIds, currentDocumentId, currentPageId, toggleFieldList,
    // Keyboard shortcuts. Every one of these already existed — see
    // useFieldEditorShortcuts for what was and was not wired up before.
    selectedFieldIds, currentPageFields, clipboard, mode,
    copySelected, paste, undo, redo, duplicateField, deleteFields,
    clearSelection, setPendingField, rotateFields,
    // `setZoom` only: the page SETS zoom (fit, auto-fit) but never reads it.
    // The toolbar and the canvas read it where they need it.
    setZoom,
    pendingFieldType, placingFor, stopPlacingFor,
  } = useFieldEditor();

  // Check fields: one live result for the toolbar count, the panel and the
  // Continue gate, so all three always agree. Above every early return.
  const check = useFieldCheck();
  const checkDisplay = useCheckDisplay(check, showValidation);
  const revealCheckItem = useRevealCheckItem();

  const fitToWidth = useCallback(() => {
    const width = canvasScrollRef.current?.clientWidth;
    if (width === undefined || width === 0) return;
    setZoom(fitWidthZoom(width));
  }, [setZoom]);

  // Open at a zoom that fits, on the viewports where 100% does not.
  //
  // Only once, and only on a phone or tablet: re-fitting on every resize
  // would fight a user who has deliberately zoomed in to place a field, and
  // on a desktop 100% already fits, so imposing a fit there would override a
  // sensible default with a computed one.
  const didAutoFit = useRef(false);
  useEffect(() => {
    if (didAutoFit.current || !isCompact) return;
    const width = canvasScrollRef.current?.clientWidth;
    if (width === undefined || width === 0) return;
    didAutoFit.current = true;
    setZoom(fitWidthZoom(width));
  }, [isCompact, setZoom, loadState]);

  /**
   * The last thing a shortcut did, for the canvas's live region.
   *
   * Copy, cut, paste, undo and delete all change the document without moving
   * focus or showing a dialog, so without this they are silent: three fields
   * can disappear on Delete with nothing said about it.
   */
  const [shortcutMessage, setShortcutMessage] = useState("");

  // Review's "not ready to send" banner can deep-link straight here with the
  // exact offending field(s) via ?focusFieldIds=a,b — so the sender lands on
  // the right page/document with those fields already selected, instead of
  // having to re-find them. Runs once, after fields have actually loaded
  // (an empty/not-yet-loaded field list would silently select nothing).
  const focusFieldIds = useMemo(() => {
    const raw = new URLSearchParams(window.location.search).get("focusFieldIds");
    return raw ? raw.split(",").filter(Boolean) : [];
  }, []);
  // Keeps the cross-step Help panel's readiness calculation current while
  // this page is open — see PrepareContext's fieldsSnapshot doc comment.
  useEffect(() => { setFieldsSnapshot(fields); }, [fields, setFieldsSnapshot]);

  const focusedRef = useRef(false);
  useEffect(() => {
    if (focusedRef.current || focusFieldIds.length === 0 || loadState !== "ready") return;
    const matches = fields.filter((f) => focusFieldIds.includes(f.id));
    if (matches.length === 0) return;
    focusedRef.current = true;
    const first = matches[0]!;
    setDocument(first.documentId);
    setPage(first.pageId);
    selectFields(matches.map((f) => f.id));
  }, [focusFieldIds, fields, loadState, setDocument, setPage, selectFields]);

  // Review's banner (and the Help FAB) send the visitor here with
  // ?showValidation=1 whenever the blocker is something this page's
  // Check fields panel explains — see buildActionUrl(). Selecting a field
  // alone (above) opens Field Properties instead, which has no idea why
  // that field was flagged; this opens the panel that has the fix (or
  // "Save now") front and center, instead of requiring the visitor to
  // already know to click Check fields. Runs once fields have loaded.
  const openedValidationRef = useRef(false);
  useEffect(() => {
    if (openedValidationRef.current || loadState !== "ready" || !draft) return;
    if (new URLSearchParams(window.location.search).get("showValidation") !== "1") return;
    openedValidationRef.current = true;
    runValidation(draft);
    if (!showValidation) toggleValidation();
  }, [loadState, draft, runValidation, showValidation, toggleValidation]);
  const platform = usePlatform();

  const [showKbDialog, setShowKbDialog] = useState(false);
  const [fieldSyncError, setFieldSyncError] = useState<string | null>(null);
  const { run: runProcessing } = useProcessing();
  const [savingFields, setSavingFields] = useState(false);

  const participants = draft?.participants ?? [];

  useEffect(() => {
    setStep("fields");
    if (draft) {
      initialize(draft.id, draft);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.id]);

  // The file set can also change WHILE this page is mounted (an upload
  // finishing, a draft update from another step's effect). Re-derive the
  // documents without resetting the editor's own fields — see
  // SYNC_DOCUMENTS and filesSignature() for the stale-document bug this
  // closes.
  const filesKey = draft ? filesSignature(draft.files) : "";
  const syncedFilesKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!draft) return;
    if (syncedFilesKeyRef.current === null) { syncedFilesKeyRef.current = filesKey; return; }
    if (syncedFilesKeyRef.current === filesKey) return;
    syncedFilesKeyRef.current = filesKey;
    syncDocuments(draft.id, draft);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filesKey]);

  // Real backend document(s) this editor session covers — each EditorDocument
  // maps back to the PrepFile it was built from (prepFileId), which is where
  // upload already stashed the real backendDocumentId. A transaction with
  // several files therefore has several real preparations, one per document
  // — the backend has no single "preparation for the whole transaction"
  // resource; see PreparationField living under one /documents/{id}/preparation.
  const realDocumentIdByEditorDocId = useMemo(() => {
    const map = new Map<string, string>();
    for (const doc of documents) {
      const prepFile = draft?.files.find((f) => f.id === doc.prepFileId);
      if (prepFile?.backendDocumentId) map.set(doc.id, prepFile.backendDocumentId);
    }
    return map;
  }, [documents, draft?.files]);

  // "<backendDocumentId>:<backendArtifactId>" per editor document — what the
  // canvas keys its PDF load on, so new bytes behind the same document id
  // are fetched instead of the old page staying on screen.
  const realDocumentKeyByEditorDocId = useMemo(() => {
    const map = new Map<string, string>();
    for (const doc of documents) {
      const prepFile = draft?.files.find((f) => f.id === doc.prepFileId);
      if (prepFile?.backendDocumentId) {
        map.set(doc.id, `${prepFile.backendDocumentId}:${prepFile.backendArtifactId ?? ""}`);
      }
    }
    return map;
  }, [documents, draft?.files]);

  // Whether the saved-field load (real backend) has settled, and whether the
  // server already held fields — first-arrival auto-placement waits for the
  // first and stands down on the second.
  const [savedFieldsLoad, setSavedFieldsLoad] = useState<"pending" | "empty" | "had-fields">("pending");

  // Last-known revision per real document, needed for optimistic
  // concurrency on save() — populated by the load effect below and updated
  // after every successful save, never guessed.
  const revisionByDocumentIdRef = useRef(new Map<string, number>());

  // Load once per distinct real-document set (refresh/resume) — not on
  // every keystroke; field edits stay purely local (COMMIT_FIELDS) until
  // the visitor continues.
  //
  // Keyed on the draft AND its real document ids, not the draft id alone: a
  // document swapped in on the Documents step is a different preparation,
  // and its saved fields must be read rather than assumed empty.
  const loadedForKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!USE_REAL_BACKEND || !draft || !platform.currentWorkspace) return;
    if (realDocumentIdByEditorDocId.size === 0) return;
    const loadKey = `${draft.id}|${[...realDocumentIdByEditorDocId.values()].join(",")}`;
    if (loadedForKeyRef.current === loadKey) return;
    loadedForKeyRef.current = loadKey;

    const workspaceId = platform.currentWorkspace.id;
    void (async () => {
      const loaded: FieldDefinition[] = [];
      // EMPTY-STATE RECONCILIATION (same reasoning as PrepareContext's
      // participant load): a document with zero saved fields is only
      // authoritative once THIS document has completed a save before —
      // otherwise a brand-new real document's empty preparation would wipe
      // fields the visitor just placed locally but hasn't saved yet.
      let anyDocumentHadRealData = false;
      for (const [editorDocId, backendDocId] of realDocumentIdByEditorDocId) {
        try {
          const prep = await realPreparationService.get(workspaceId, backendDocId);
          revisionByDocumentIdRef.current.set(backendDocId, prep.revision);
          if (prep.fields.length > 0) {
            markDocumentSynced("fields", backendDocId);
            anyDocumentHadRealData = true;
          }
          const doc = documents.find((d) => d.id === editorDocId);
          // The PDF may not be read yet (its page list still the size guess):
          // the server's count comes with the fields, so a field on a later
          // page is never dropped here and then missing from the next save.
          if (prep.pageCount > 0) syncRealPages(editorDocId, prep.pageCount, []);
          const pageIdForNumber = pageIdsForSavedFields(editorDocId, doc?.pages ?? [], prep.pageCount);
          for (const f of prep.fields) {
            const translated = fromBackendField(f, editorDocId, pageIdForNumber);
            if (translated) loaded.push(translated);
          }
        } catch {
          setFieldSyncError("Could not load previously saved fields. Your local changes are unaffected.");
        }
      }
      const anyDocumentAlreadySynced = [...realDocumentIdByEditorDocId.values()]
        .some((id) => isDocumentSynced("fields", id));
      if (loaded.length > 0 || anyDocumentHadRealData || anyDocumentAlreadySynced) {
        // A previously-synced document with a genuinely empty backend list
        // must still clear whatever local fields are sitting in the editor
        // (e.g. restored from localStorage before a refresh) — loadRealFields
        // replaces the field set outright, same as a fresh load would.
        loadRealFields(loaded);
        setSavedFieldsLoad(loaded.length > 0 || anyDocumentHadRealData ? "had-fields" : "empty");
      } else if (draft.templateFields && draft.templateFields.length > 0) {
        // TEMPLATE FIELDS — the document has never had a real preparation
        // saved (this is the very first time it is being prepared), and the
        // draft carries the template's own field layout, already resolved to
        // this draft's participants by template-apply.ts. Seeded once, the
        // same way DEFAULT FIELDS below is — the visitor can then move,
        // resize or delete any of them like fields they placed themselves.
        //
        // Page numbers are the TEMPLATE's own document's, which is safe only
        // because `initialFilesFor` (UseTemplatePage.tsx) seeds this exact
        // draft's file from the template's own backendDocumentId/artifactId
        // — the same bytes, the same pages, the same numbering.
        const firstDoc = documents[0];
        if (firstDoc) {
          const pageIdForNumber = (n: number) =>
            firstDoc.pages.find((p) => p.pageNumber === n)?.id ?? null;
          // Ascending layer, so `addFields`' own auto-assigned z-order
          // (append-and-increment — it does not accept a caller-chosen
          // layer) reproduces the template's relative stacking order.
          //
          // ONE batch. `addField` in a loop closed over the same field list
          // on every call, so each commit replaced the last and only the
          // final template field survived.
          const inLayerOrder = [...draft.templateFields].sort((a, b) => a.layer - b.layer);
          const seeded: Omit<FieldDefinition, "id" | "layer">[] = [];
          // 135. The template's copy groups get fresh ids in this draft, so
          // a draft's links are its own and never the template's.
          const draftGroupFor = new Map<string, string>();
          const draftGroup = (templateGroup: string): string => {
            const known = draftGroupFor.get(templateGroup);
            if (known !== undefined) return known;
            const fresh = newCopyGroupId();
            draftGroupFor.set(templateGroup, fresh);
            return fresh;
          };
          for (const f of inLayerOrder) {
            const pageId = pageIdForNumber(f.pageNumber);
            if (!pageId) continue;
            seeded.push({
              type: f.type,
              documentId: firstDoc.id,
              pageId,
              rect: { ...f.rect },
              participantId: f.participantId,
              // 064. A field the template bound to a variable arrives with
              // the sender's typed value and NO participant. It renders as
              // already-filled and is excluded from every recipient's
              // obligations, which is exactly what `static_value` means.
              ...(f.staticValue === null ? {} : { staticValue: f.staticValue }),
              // 135. Turned and linked as the template has it.
              ...(f.rotation === 90 || f.rotation === 270 ? { rotation: f.rotation } : {}),
              ...(f.copyGroup ? { copyGroup: draftGroup(f.copyGroup) } : {}),
              label: f.label,
              required: f.required,
              demonstrationOnly: false,
            });
          }
          addFields(seeded);
        }
        setSavedFieldsLoad("empty");
      } else {
        // DEFAULT FIELDS — a document that has genuinely never had fields
        // saved starts from a blank canvas here; the first-arrival
        // AUTO-PLACEMENT below then gives every signer a Signature over Name
        // and every reviewer a Reviewed over Name, laid out at the bottom of
        // the last page. (This used to drop plain Signatures on page 1 one
        // `addField` at a time — which, closing over one field list, kept
        // only the last of them.)
        setSavedFieldsLoad("empty");
      }
    })();
  }, [draft, platform.currentWorkspace, realDocumentIdByEditorDocId, documents, loadRealFields, addFields, syncRealPages]);

  // ── First-arrival auto-placement ──────────────────────────────────────────
  //
  // Once per draft (persisted — see auto-placement-marker), the first time
  // Place Fields has everything it needs: every signer without a signature
  // gets a Signature over Name and every reviewer without one a Reviewed over
  // Name, in rows at the bottom of the last page. Never again after that, so
  // a block the sender deletes stays deleted. It stands down entirely when
  // the server already held fields for this document — that preparation was
  // done somewhere else, deliberately.
  //
  // "Everything it needs" in real mode is (a) the saved-field load settled,
  // and (b) the target document's REAL page list — placed against the
  // placeholder page count, a block on "page 3" of a one-page file would be
  // silently dropped the moment the true count arrived.
  const placeBlocks = useAutoPlacer();
  const [placementNotice, setPlacementNotice] = useState<{
    fieldIds: FieldId[]; participantCount: number; documentId: string; pageId: string;
  } | null>(null);
  const [showPlaceDialog, setShowPlaceDialog] = useState(false);
  const [placeIncludeApprovers, setPlaceIncludeApprovers] = useState(false);
  const placementTarget = placementTargetDocument(documents);
  const targetRealKey = placementTarget === null
    ? null
    : realDocumentKeyByEditorDocId.get(placementTarget.id) ?? null;
  const targetVerified = placementTarget !== null && verifiedDocumentIds.includes(placementTarget.id);
  const waitsForSavedFields = USE_REAL_BACKEND
    && realDocumentIdByEditorDocId.size > 0
    && !!platform.currentWorkspace;
  const autoPlacePending = !!draft && !hasAutoPlaced(draft.id);

  // The canvas reads (and verifies) only the document on screen. When the
  // target is another document — or the list view is showing — read its
  // pages here, once, just for placement.
  const workspaceIdForTarget = platform.currentWorkspace?.id ?? null;
  const needsOwnTargetLoad = autoPlacePending && targetRealKey !== null && !targetVerified
    && (showFieldList || placementTarget?.id !== currentDocumentId);
  const targetLoader = useMemo(() => {
    if (!needsOwnTargetLoad || workspaceIdForTarget === null || targetRealKey === null) return null;
    const documentId = targetRealKey.split(":")[0] ?? "";
    return documentId === "" ? null : () => realSigningRequestService.documentContentBlob(workspaceIdForTarget, documentId);
  }, [needsOwnTargetLoad, workspaceIdForTarget, targetRealKey]);
  const targetDocument = useRealDocument(targetLoader);
  const placementTargetId = placementTarget?.id ?? null;
  useEffect(() => {
    if (targetDocument.status !== "ready" || placementTargetId === null) return;
    syncRealPages(placementTargetId, targetDocument.pageCount, targetDocument.pageSizes.map(p => p.width / p.height));
  }, [targetDocument, placementTargetId, syncRealPages]);

  useEffect(() => {
    if (!draft || loadState !== "ready" || placementTarget === null) return;
    if (hasAutoPlaced(draft.id)) return;
    if (waitsForSavedFields && savedFieldsLoad === "pending") return;
    if (targetRealKey !== null && !targetVerified) return;
    markAutoPlaced(draft.id);
    if (savedFieldsLoad === "had-fields") return;
    const created = placeBlocks({ includeApprovers: false });
    if (created.length === 0) return;
    setPlacementNotice({
      fieldIds: created.map(f => f.id),
      participantCount: new Set(created.map(f => f.participantId)).size,
      documentId: created[0]!.documentId,
      pageId: created[0]!.pageId,
    });
  }, [draft, loadState, placementTarget, waitsForSavedFields, savedFieldsLoad, targetRealKey, targetVerified, placeBlocks]);

  // The notice goes once its fields do — an Undo that removes nothing
  // would be a lie.
  useEffect(() => {
    if (placementNotice === null) return;
    if (!placementNotice.fieldIds.some(id => fields.some(f => f.id === id))) setPlacementNotice(null);
  }, [fields, placementNotice]);

  const undoPlacement = () => {
    if (placementNotice === null) return;
    const live = placementNotice.fieldIds.filter(id => fields.some(f => f.id === id));
    if (live.length > 0) deleteFields(live);
    setPlacementNotice(null);
    setShortcutMessage("Removed the automatically placed fields.");
  };

  const placeForEveryone = () => {
    const created = placeBlocks({ includeApprovers: placeIncludeApprovers });
    setShowPlaceDialog(false);
    if (created.length === 0) return;
    setPlacementNotice({
      fieldIds: created.map(f => f.id),
      participantCount: new Set(created.map(f => f.participantId)).size,
      documentId: created[0]!.documentId,
      pageId: created[0]!.pageId,
    });
  };

  const [helpOpen, setHelpOpen] = useState(false);
  const { width: viewportWidth } = useViewport();

  // Persists the CURRENT field set to every real document this editor
  // covers, before continuing on. A field of a type the backend doesn't
  // support (multiline-text, radio-group, acknowledgment, sender-text —
  // see field-sync.ts) is skipped, not silently coerced into a type it
  // isn't; it stays local/in-session only, same as it always has.
  const [revisionConflict, setRevisionConflict] = useState(false);

  const saveFieldsToBackend = useCallback(async (): Promise<boolean> => {
    if (!USE_REAL_BACKEND || !platform.currentWorkspace || realDocumentIdByEditorDocId.size === 0) return true;
    const workspaceId = platform.currentWorkspace.id;
    setSavingFields(true);
    return runProcessing(
      {
        message: "Checking your fields",
        detail: "Saving every field and confirming it is placed correctly.",
      },
      async () => {
    let ok = true;
    let conflict = false;
    // Backend-confirmed fields, per document, translated back to editor
    // fields with their real `bf_` ids — see the merge after the loop.
    const savedByDocument = new Map<string, FieldDefinition[]>();
    for (const [editorDocId, backendDocId] of realDocumentIdByEditorDocId) {
      const doc = documents.find((d) => d.id === editorDocId);
      const pageNumberOf = (pageId: string) => doc?.pages.find((p) => p.id === pageId)?.pageNumber ?? null;
      const pageIdForNumber = (n: number) => doc?.pages.find((p) => p.pageNumber === n)?.id ?? null;
      const inputs = fields
        .filter((f) => f.documentId === editorDocId && isBackendFieldType(f.type))
        .map((f) => toBackendFieldInput(f, pageNumberOf))
        .filter((f): f is NonNullable<typeof f> => f !== null);
      const expectedRevision = revisionByDocumentIdRef.current.get(backendDocId) ?? 0;
      try {
        const saved = await realPreparationService.save(workspaceId, backendDocId, expectedRevision, inputs);
        revisionByDocumentIdRef.current.set(backendDocId, saved.revision);
        markDocumentSynced("fields", backendDocId);
        savedByDocument.set(
          editorDocId,
          saved.fields
            .map((f) => fromBackendField(f, editorDocId, pageIdForNumber))
            .filter((f): f is FieldDefinition => f !== null),
        );
      } catch (err) {
        ok = false;
        if (err instanceof ApiError && err.status === 409) {
          // REVISION CONFLICT: someone/something else saved this document's
          // fields since we last read it. Never silently overwrite that
          // newer state — refresh the revision number so a retry compares
          // against the truth, but leave the visitor's local edits and
          // navigation blocked until they explicitly choose to proceed.
          conflict = true;
          try {
            const latest = await realPreparationService.get(workspaceId, backendDocId);
            revisionByDocumentIdRef.current.set(backendDocId, latest.revision);
          } catch {
            // Revision refresh itself failed — surfaced via the generic
            // message below; the visitor can retry Continue again.
          }
        } else {
          setFieldSyncError(
            err instanceof ApiError
              ? err.message
              : "Could not save your field placement. Please try again.",
          );
        }
      }
    }
    setSavingFields(false);
    setRevisionConflict(conflict);
    if (conflict) {
      setFieldSyncError(
        "This document's fields were changed elsewhere since you loaded it. Your local placement is unchanged — review it, then press Continue again to save over the latest version.",
      );
    } else if (ok) {
      setFieldSyncError(null);
      // Adopt the backend's ids. A save used to leave the editor holding the
      // same locally-generated ids it had before, so "is this saved?" (the
      // `bf_` prefix check in send-readiness.ts and this page's own
      // Check fields panel) stayed false after a confirmed PUT 200 — "Save
      // now" visibly did nothing (reported live). Fields of a type the
      // backend can't store are kept as-is: they were never sent, so they
      // are still local, and still (correctly) flagged as such.
      if (savedByDocument.size > 0) {
        const merged = fields.filter((f) => !savedByDocument.has(f.documentId) || !isBackendFieldType(f.type));
        for (const savedFields of savedByDocument.values()) merged.push(...savedFields);
        loadRealFields(merged);
      }
    }
    return ok && !conflict;
      },
    );
  }, [platform.currentWorkspace, realDocumentIdByEditorDocId, documents, fields, loadRealFields, runProcessing]);

  // Keyboard shortcuts.
  //
  // This replaces a stub that matched Ctrl+Z, called preventDefault(), and
  // then did nothing — suppressing the browser's undo without running the
  // editor's, while the toolbar advertised the shortcut in its tooltip.
  useFieldEditorShortcuts({
    copy: copySelected,
    paste,
    undo,
    redo,
    duplicate: useCallback(() => {
      const first = selectedFieldIds[0];
      if (first !== undefined) duplicateField(first);
    }, [selectedFieldIds, duplicateField]),
    deleteSelected: useCallback(() => {
      deleteFields(selectedFieldIds);
    }, [selectedFieldIds, deleteFields]),
    selectAll: useCallback(() => {
      selectFields(currentPageFields.map(f => f.id));
    }, [currentPageFields, selectFields]),
    turn: useCallback(() => {
      const turnable = currentPageFields.filter(f => selectedFieldIds.includes(f.id) && mayRotateFieldType(f.type));
      const first = turnable[0];
      if (first === undefined) {
        setShortcutMessage(TURN_REFUSED_MESSAGE);
        return;
      }
      rotateFields(turnable.map(f => f.id));
      setShortcutMessage(turnable.length === 1
        ? `Turned: ${ROTATION_LABELS[nextRotation(rotationOf(first))].toLowerCase()}.`
        : `Turned ${String(turnable.length)} fields.`);
    }, [currentPageFields, selectedFieldIds, rotateFields]),
    escape: useCallback(() => {
      // Placing a field for someone ends altogether (back to Check fields).
      // Otherwise a pending placement is the more urgent thing to escape
      // from: the canvas is armed and the next click would drop a field.
      if (placingFor !== null) stopPlacingFor();
      else if (mode === "place-field") setPendingField(null);
      else clearSelection();
    }, [placingFor, stopPlacingFor, mode, setPendingField, clearSelection]),
    hasSelection: selectedFieldIds.length > 0,
    hasClipboard: clipboard.length > 0,
    announce: setShortcutMessage,
  });

  // Bring the selected field out from under the sheet.
  //
  // The properties sheet rises from the bottom and can take 70% of a short
  // screen, so selecting a field in the lower half opened an editor for
  // something the editor itself was covering. Changing a field's properties
  // while unable to see the field is not editing, it is guessing.
  //
  // Declared HERE, above every early return. Placed after `if (!draft)` it
  // ran on some renders and not others, which changes hook order — the one
  // thing React cannot tolerate. The sheet condition is recomputed inside
  // rather than read from a binding that does not exist yet.
  useEffect(() => {
    const open = isCompact && (showValidation || selectedField !== null);
    if (!open || selectedField === null) return;
    const scroller = canvasScrollRef.current;
    if (scroller === null) return;
    const element = scroller.querySelector(`[data-field-id="${selectedField.id}"]`);
    if (!(element instanceof HTMLElement)) return;

    const scrollerBox = scroller.getBoundingClientRect();
    const fieldBox = element.getBoundingClientRect();
    // A comfortable margin below the top of the canvas — the band the sheet
    // never reaches.
    const delta = fieldBox.top - (scrollerBox.top + 24);
    // Already in the safe band; moving would be motion for its own sake.
    if (Math.abs(delta) < 8) return;
    scroller.scrollBy({ top: delta, behavior: "smooth" });
  }, [isCompact, showValidation, selectedField]);

  if (!draft) {
    return (
      <div style={{ ...GF, display: "flex", alignItems: "center", justifyContent: "center", height: "100dvh", background: "#F5F7FA" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>📄</div>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: NAVY, margin: "0 0 8px" }}>No Preparation Draft</h1>
          <p style={{ fontSize: 13, color: SILVER, margin: "0 0 20px" }}>Start a new preparation workflow to place document fields.</p>
          <a href="/app/prepare" style={{ ...GF, color: ON_LIGHT.azure, fontSize: 13, fontWeight: 600 }}>← Go to Prepare</a>
        </div>
      </div>
    );
  }

  // The right-hand content, declared once and rendered either as the desktop
  // column or inside the phone's bottom sheet. Two copies of this would be
  // two things to keep in step.
  //
  // Placing a field for someone comes first: Check fields' "Place a
  // signature" opens the palette for that person, and the panel returns once
  // the field is placed (or on Done / Esc).
  const sidePanel = placingFor !== null ? (
    <FieldPalettePanel participants={participants} />
  ) : showValidation ? (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px 8px", borderBottom: "1px solid #F0F2F5" }}>
        <span style={{ ...GF, fontSize: 12, fontWeight: 700, color: NAVY }}>Check fields</span>
        <button onClick={toggleValidation} aria-label="Close check fields panel" style={{ ...GF, background: "none", border: "none", cursor: "pointer", color: SILVER, fontSize: 16, lineHeight: 1, minWidth: 28, minHeight: 28 }}>×</button>
      </div>
      <FieldCheckPanel check={check} display={checkDisplay} onSaveNow={saveFieldsToBackend} saving={savingFields} />
    </>
  ) : selectedField ? (
    // Keyed, so a half-finished delete confirmation or page choice belongs to
    // the field it was started on and is gone when another is selected.
    <FieldPropertiesPanel key={selectedField.id} field={selectedField} participants={participants} />
  ) : selectedFieldIds.length > 1 ? (
    <MultiSelectionPanel key={selectedFieldIds.join(",")} fieldIds={selectedFieldIds} />
  ) : (
    <FieldPalettePanel participants={participants} />
  );

  // The sheet is not a thing you open; it is what having a selection or an
  // open validation run LOOKS like on a phone. Closing it therefore has to
  // undo the state that summoned it, or it would reappear immediately.
  // Selecting a field deliberately does NOT open the sheet.
  //
  // It used to. But on a phone selecting IS how you grab a field to move it,
  // so every drag threw a 70%-tall sheet over the page you were working on,
  // and the field you had just picked up went under it. The panel became
  // something to dismiss rather than something to use.
  //
  // Opening it is now an explicit act: the Properties button over the canvas,
  // or the overflow menu. Check fields still summons it on its own, because
  // that IS a result you asked to see.
  //
  // Placing a field for someone shows the palette for them; once a type is
  // chosen the sheet steps aside so the page can be tapped, and comes back
  // with Check fields after the field is placed.
  const placingArmed = placingFor !== null && pendingFieldType !== null;
  const sheetOpen = isCompact && !placingArmed && (showValidation || panelOpen || placingFor !== null);


  const sheetTitle = placingFor !== null
    ? "Add a field"
    : showValidation
      ? "Check fields"
      : selectedField !== null ? "Field properties" : "Field types";
  // The one definition of "may this document proceed".
  //
  // Only what must be fixed stops it — never an optional suggestion, and
  // never unsaved changes, which Continue saves. Stopped, it opens Check
  // fields at the first problem, so the button never appears to do nothing.
  const guardedContinue = () => {
    if (savingFields) return; // already saving — ignore a double press
    const result = runValidation(draft);
    if (!result.isValid || check.mustFixCount > 0) {
      if (placingFor !== null) stopPlacingFor();
      if (!showValidation) toggleValidation();
      if (check.firstProblem !== null) revealCheckItem(check.firstProblem);
      return;
    }
    void (async () => {
      const ok = await saveFieldsToBackend();
      // Authentication, not confirmation. Fields now sit mid-sequence rather
      // than at the end, so continuing moves to the next STEP instead of
      // jumping past Authentication, Review and Authorization to the send.
      //
      // `returnTo` still wins when set: that is the Signing Workflow sending
      // the sender here to assign one participant's fields, and it owns where
      // they go back to.
      if (ok) void navigate(returnTo ?? "/app/prepare/authentication");
    })();
  };

  const closeSheet = () => {
    // Dismiss means dismiss: clear every reason the sheet is showing, or it
    // reappears on the next render from whichever one was left standing.
    setPanelOpen(false);
    if (placingFor !== null) stopPlacingFor();
    if (showValidation) toggleValidation();
    else clearSelection();
  };

  if (loadState === "initializing") {
    return (
      <div style={{ ...GF, display: "flex", alignItems: "center", justifyContent: "center", height: "100dvh", background: "#F5F7FA" }}>
        <div style={{ textAlign: "center", color: SILVER }}>
          <div style={{ width: 28, height: 28, border: `2px solid ${AZURE}22`, borderTopColor: AZURE, borderRadius: "50%", animation: "spin 0.8s linear infinite", margin: "0 auto 12px" }} />
          <p style={{ fontSize: 13 }}>Loading editor…</p>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } } @media (prefers-reduced-motion: reduce) { [style*="spin"] { animation: none; } }`}</style>
        </div>
      </div>
    );
  }

  if (loadState === "error") {
    return (
      <div style={{ ...GF, display: "flex", alignItems: "center", justifyContent: "center", height: "100dvh", background: "#F5F7FA" }}>
        <div style={{ textAlign: "center", maxWidth: 380 }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>⚠</div>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: "#C0392B", margin: "0 0 8px" }}>Editor Error</h1>
          <p style={{ fontSize: 13, color: SILVER, margin: "0 0 20px" }}>{errorMessage ?? "Unable to load the field editor."}</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
            <button onClick={() => draft && initialize(draft.id, draft)} style={{ ...GF, padding: "8px 16px", borderRadius: 7, border: "none", background: AZURE, color: WHITE, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
              Retry
            </button>
            <button onClick={() => navigate("/app/prepare/review")} style={{ ...GF, padding: "8px 16px", borderRadius: 7, border: "1px solid #D1D9E0", background: WHITE, color: NAVY, fontSize: 13, cursor: "pointer" }}>
              Back to Review
            </button>
          </div>
        </div>
      </div>
    );
  }

  const draftTitle = draft.details.title || "Untitled Document";

  return (
    <div
      style={{
        position:  "fixed",
        inset:     0,
        zIndex:    Z.drawer,
        display:   "flex",
        flexDirection: "column",
        background: "#F0F2F5",
        overflow:  "hidden",
      }}
      className="prep-field-editor"
      aria-label="Field placement editor"
    >
      {/* Heading for screen readers */}
      <h1 style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }}>
        Place Document Fields — {draftTitle}
      </h1>

      {/* What the last keyboard shortcut did.
          Copy, cut, paste, undo and delete change the document without
          moving focus or opening anything, so they are otherwise silent —
          fields can vanish on Delete with nothing said about it. */}
      <div
        aria-live="polite"
        style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }}
      >
        {shortcutMessage}
      </div>

      {fieldSyncError && (
        <div
          role="alert"
          style={{
            padding: "8px 16px", background: revisionConflict ? "#FFF4E5" : "#FDECEA",
            color: revisionConflict ? "#7A4A00" : "#611A15",
            fontSize: 13, borderBottom: `1px solid ${revisionConflict ? "#F5D9A8" : "#F5C6C0"}`, flexShrink: 0,
          }}
        >
          {fieldSyncError}
        </div>
      )}

      {/* Toolbar */}
      <EditorToolbar
        draftTitle={draftTitle}
        participants={participants}
        draft={draft}
        showKbDialog={showKbDialog}
        setShowKbDialog={setShowKbDialog}
        onContinue={guardedContinue}
        returnTo={returnTo}
        returnLabel={returnLabel}
        onOpenDocuments={() => { setShowDocuments(true); }}
        onFitWidth={fitToWidth}
        onOpenPanel={() => { setPanelOpen(true); }}
        hasSelection={selectedField !== null}
        onPlaceForEveryone={() => { setShowPlaceDialog(true); }}
        check={check}
      />

      {/* Body.
          On a phone the two side panels become a drawer and a sheet — see
          EditorMobileChrome for the arithmetic. 200px + 272px of fixed
          chrome is 152px more than a 320px viewport holds, so the canvas
          used to collapse to nothing and the right panel was pushed outside
          a clipping root entirely. */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        {!isCompact && <DocumentPanel />}

        {/* Center: canvas or field list. Full width when compact. */}
        <main
          id="editor-main"
          aria-label="Document editing area"
          style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0, position: "relative" }}
        >
          {/* The two thumb controls, phone only.
              *
              * Continue moved off the toolbar because the toolbar is at the
              * TOP of the screen and continuing is the last thing you do —
              * a reach across the whole device for the most-used action.
              *
              * Properties left, Continue right: the dominant thumb lands
              * bottom-right, and that belongs to the action that moves the
              * work forward. Properties is the occasional one.
              *
              * Both hide while the sheet is open, so neither can sit on top
              * of the panel it summoned. */}
          {isCompact && !sheetOpen && (
            <>
              {selectedField !== null && (
                <button
                  type="button"
                  onClick={() => { setPanelOpen(true); }}
                  aria-label="Show properties for the selected field"
                  style={{
                    ...GF,
                    position: "absolute",
                    left: 14,
                    bottom: "calc(14px + env(safe-area-inset-bottom, 0px))",
                    zIndex: Z.editorControls,
                    minHeight: 40, padding: "0 16px", borderRadius: 999,
                    border: "1px solid #D1D9E0", background: WHITE, color: ON_LIGHT.azure,
                    fontSize: 13, fontWeight: 700, cursor: "pointer",
                    boxShadow: "0 2px 10px rgba(7,17,31,0.16)",
                  }}
                >
                  Properties
                </button>
              )}

              <button
                type="button"
                onClick={guardedContinue}
                aria-label="Continue to final review"
                style={{
                  ...GF,
                  position: "absolute",
                  right: 14,
                  bottom: "calc(14px + env(safe-area-inset-bottom, 0px))",
                  zIndex: Z.editorControls,
                  minHeight: 44, padding: "0 20px", borderRadius: 999,
                  border: "none",
                  background: fields.length > 0 ? AZURE : "#5A7A9A",
                  color: WHITE, fontSize: 14, fontWeight: 700, cursor: "pointer",
                  boxShadow: "0 4px 14px rgba(0,120,212,0.32)",
                }}
              >
                Continue &rarr;
              </button>
            </>
          )}

          {/* Phone, placing a field for someone with a type chosen: the sheet
              has stepped aside so the page can be tapped, so this says what
              the tap will do and is the way out. */}
          {isCompact && placingArmed && pendingFieldType !== null && (
            <div
              role="status"
              style={{
                ...GF,
                position: "absolute", top: placementNotice !== null ? 64 : 10, left: "50%", transform: "translateX(-50%)",
                zIndex: Z.editorControls,
                width: "max-content", maxWidth: "calc(100% - 24px)", boxSizing: "border-box",
                display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 10px",
                padding: "8px 8px 8px 14px", borderRadius: 10,
                background: NAVY, color: WHITE, fontSize: 12.5, lineHeight: 1.4,
                boxShadow: "0 6px 20px rgba(7,17,31,0.28)",
              }}
            >
              <span style={{ minWidth: 0 }}>
                Tap where the {FIELD_TYPE_LABELS[pendingFieldType]} goes
                {(() => {
                  const person = participants.find(p => p.id === placingFor);
                  return person ? ` for ${person.name}` : "";
                })()}
              </span>
              <button
                type="button"
                onClick={stopPlacingFor}
                style={{ ...GF, minHeight: 36, padding: "0 12px", borderRadius: 7, border: "1px solid rgba(255,255,255,0.35)", background: "transparent", color: WHITE, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}
              >
                Cancel
              </button>
            </div>
          )}

          {/* Non-blocking: says what auto-placement did and offers to take
              exactly those fields back. */}
          {placementNotice !== null && (
            <div
              role="status"
              data-testid="placement-notice"
              style={{
                ...GF,
                position: "absolute", top: 10, left: "50%", transform: "translateX(-50%)",
                zIndex: Z.editorControls,
                width: "max-content", maxWidth: "calc(100% - 24px)", boxSizing: "border-box",
                display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 10px",
                padding: "8px 8px 8px 14px", borderRadius: 10,
                background: NAVY, color: WHITE, fontSize: 12.5, lineHeight: 1.4,
                boxShadow: "0 6px 20px rgba(7,17,31,0.28)",
              }}
            >
              <span style={{ minWidth: 0 }}>
                Placed {placementNotice.fieldIds.length} field{placementNotice.fieldIds.length !== 1 ? "s" : ""} for {placementNotice.participantCount} participant{placementNotice.participantCount !== 1 ? "s" : ""}
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
                {(placementNotice.pageId !== currentPageId || showFieldList) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (showFieldList) toggleFieldList();
                      setDocument(placementNotice.documentId);
                      setPage(placementNotice.pageId);
                    }}
                    style={{ ...GF, minHeight: 30, padding: "0 10px", borderRadius: 7, border: "none", background: "transparent", color: "#9CCBF2", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}
                  >
                    Show
                  </button>
                )}
                <button
                  type="button"
                  onClick={undoPlacement}
                  style={{ ...GF, minHeight: 30, padding: "0 10px", borderRadius: 7, border: "1px solid rgba(255,255,255,0.35)", background: "transparent", color: WHITE, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}
                >
                  Undo
                </button>
                <button
                  type="button"
                  aria-label="Dismiss"
                  onClick={() => { setPlacementNotice(null); }}
                  style={{ ...GF, width: 30, height: 30, border: "none", background: "transparent", color: "#C5D0DC", fontSize: 16, lineHeight: 1, cursor: "pointer" }}
                >×</button>
              </span>
            </div>
          )}

          {/* Help — bottom right of the working area. On a phone it rides
              above Continue, and it steps aside while the sheet is open so
              it can never sit on the panel. */}
          <FieldsHelpPanel
            open={helpOpen}
            onOpenChange={setHelpOpen}
            mode={viewportWidth >= FIELDS_HELP_SIDE_MIN_WIDTH ? "side" : "sheet"}
            fabHidden={sheetOpen}
            fabStyle={isCompact
              ? { right: 14, bottom: "calc(70px + env(safe-area-inset-bottom, 0px))" }
              : { right: 18, bottom: 18 }}
          />

          {showFieldList ? (
            <FieldListView participants={participants} />
          ) : (
            <PageCanvas
              participants={participants}
              workspaceId={platform.currentWorkspace?.id ?? null}
              realDocumentIdByEditorDocId={realDocumentIdByEditorDocId}
              realDocumentKeyByEditorDocId={realDocumentKeyByEditorDocId}
              scrollRef={canvasScrollRef}
            />
          )}
        </main>

        {!isCompact && (
          <div style={{
            width:        272,
            background:   WHITE,
            borderLeft:   "1px solid #E3E8EF",
            display:      "flex",
            flexDirection: "column",
            overflow:     "hidden",
            flexShrink:   0,
          }}>
            {sidePanel}
          </div>
        )}
      </div>

      {/* Compact: the same two panels, summoned rather than resident. */}
      {isCompact && (
        <>
          <EditorDrawer
            open={showDocuments}
            title="Documents and pages"
            onClose={() => { setShowDocuments(false); }}
          >
            <DocumentPanel />
          </EditorDrawer>

          <EditorSheet
            open={sheetOpen}
            title={sheetTitle}
            onClose={closeSheet}
          >
            {sidePanel}
          </EditorSheet>
        </>
      )}

      {showPlaceDialog && (
        <PlaceForEveryoneDialog
          participants={participants}
          routing={draft.routing}
          fields={fields}
          includeApprovers={placeIncludeApprovers}
          onIncludeApproversChange={setPlaceIncludeApprovers}
          onConfirm={placeForEveryone}
          onClose={() => { setShowPlaceDialog(false); }}
        />
      )}

      {/* Keyboard placement dialog */}
      {showKbDialog && (
        <KeyboardPlaceDialog
          participants={participants}
          onClose={() => setShowKbDialog(false)}
        />
      )}
    </div>
  );
}

// ── Public export: wraps FieldEditorProvider ───────────────────────────────────
export function FieldsPage() {
  const { draft } = usePrepare();
  const participants = draft?.participants ?? [];

  return (
    <FieldEditorProvider participants={participants.map(p => ({ id: p.id, name: p.name, role: p.role }))}>
      <FieldsPageInner />
    </FieldEditorProvider>
  );
}
