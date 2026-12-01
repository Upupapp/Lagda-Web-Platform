import { useFlowViewport } from "../../../hooks/useFlowViewport";
// /app/templates/:templateId/fields — Template field editor.
// Self-contained local-state field editor (does not use PrepDraft-specific FieldEditorContext).
// Reuses field type labels/icons/constants from field-editor.ts.
// Saves to the real backend when a workspace and a stored template are in
// scope (060); falls back to the in-session mock save otherwise.
// Inline styles only. No Burgundy.

import React, { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useParams, Link, Navigate, useLocation } from "react-router";
import { buildSignInUrl } from "../../../utils/authReturnPath";
import { ChevronLeft, AlertCircle, Info, Save, CheckCircle2 } from "lucide-react";
import { TemplateProvider, useTemplates, useActiveTemplateLoader } from "../../../context/TemplateContext";
import { usePlatform } from "../../../context/PlatformContext";
import { SkeletonBlock, SKELETON_STYLE } from "../../../components/platform";
import { useProcessing } from "../../../services/processing.service";
import { saveTemplateFields as mockSaveTemplateFields } from "../../../services/mock/templates.service";
import {
  saveTemplateFields as realSaveTemplateFields, realTemplatesAvailable,
} from "../../../services/templates-source";
import type {
  DocumentTemplate, TemplateField, TemplateRolePlaceholder, TemplateVariable,
} from "../../../models/templates";
import type { FieldRotation, FieldType, ResizeHandle, NormalizedRect } from "../../../models/field-editor";
import {
  FIELD_TYPE_LABELS, FIELD_TYPE_ICONS, FIELD_TYPE_GROUPS, isNameBlockType,
  FIELD_SIZE_CONSTRAINTS, RESIZE_HANDLES, defaultFieldRect,
  PARTICIPANT_ACCENT_COLORS, clampRect as clampFieldRect, clampMoveRect,
  A4_ASPECT_RATIO, mayRotateFieldType, quarterTurnRect, rotationOf,
} from "../../../models/field-editor";
import {
  applyPageCoverage, copyGroupMembers, describeCoverage, dissolveLoneGroups, propagateToCopies, unlinkAllCopies,
  MAX_FIELDS_PER_DOCUMENT,
} from "../../../services/prepare/field-copies";
import {
  OrientationControl, PlaceOnPagesPicker,
  type PickerPage, type PlaceOnPagesOutcome,
} from "../../../components/prepare/FieldPlacementControls";
import { Files, Link2, Unlink } from "lucide-react";
import {
  useRealDocument, DocumentPageSurface,
} from "../../../components/pdf/DocumentPageSurface";
import { realSigningRequestService } from "../../../services/real/signing-request.service";
import { usePageMeta } from "../../../hooks/usePageMeta";
import { useViewport } from "../../../hooks/useViewport";
import type * as pdfjsLib from "pdfjs-dist";

// ── Design tokens ─────────────────────────────────────────────────────────────
const GF           = { fontFamily: "'Geist', sans-serif" };
const AZURE        = "#0078D4";
const NAVY         = "#07111F";
const SILVER       = "#64748B";
const BGCANVAS     = "#DFE3E8";
const BASE_PAGE_W  = 595;
const PAGE_RATIO   = 842 / 595;

// ── Local field state ─────────────────────────────────────────────────────────

interface LocalField extends TemplateField {
  _localId:      string;
  isSenderText?: boolean;   // true = sender-prefill field (mirrors the recipient-side flag)
}

interface EditorState {
  fields:    LocalField[];
  selected:  string | null;   // _localId
  dragging:  null | { startX: number; startY: number; curX: number; curY: number; docId: string; pageId: string };
  resizing:  null | { fieldId: string; handle: ResizeHandle; origRect: NormalizedRect };
  changed:   boolean;
}

type EditorAction =
  | { type: "LOAD"; fields: LocalField[] }
  | { type: "ADD_FIELD"; field: LocalField }
  | { type: "SELECT"; id: string | null }
  /** Also carried onto the field's linked copies on other pages (135). */
  | { type: "UPDATE"; id: string; patch: Partial<LocalField> }
  /** `withCopies` also deletes the field's linked copies on other pages. */
  | { type: "DELETE"; id: string; withCopies?: boolean }
  /** A whole new field list, computed outside — placing copies, unlinking. */
  | { type: "REPLACE_FIELDS"; fields: LocalField[] }
  | { type: "START_DRAG"; sx: number; sy: number; docId: string; pageId: string }
  | { type: "UPDATE_DRAG"; x: number; y: number }
  | { type: "COMMIT_DRAG"; fieldType: FieldType; placeholderId: string | null; docId: string; pageId: string }
  | { type: "CANCEL_DRAG" }
  | { type: "MARK_SAVED" };

let _fid = 0;
function mkId() { return `tpl-f-${Date.now()}-${++_fid}`; }

function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

function clampRect(r: NormalizedRect, type: FieldType): NormalizedRect {
  const c = FIELD_SIZE_CONSTRAINTS[type] ?? { minWidth: 0.04, minHeight: 0.02, maxWidth: 0.9, maxHeight: 0.5 };
  return {
    x:      clamp(r.x, 0, 1 - c.minWidth),
    y:      clamp(r.y, 0, 1 - c.minHeight),
    width:  clamp(r.width,  c.minWidth, c.maxWidth),
    height: clamp(r.height, c.minHeight, c.maxHeight),
  };
}

const INITIAL_STATE: EditorState = { fields: [], selected: null, dragging: null, resizing: null, changed: false };

/**
 * What a template field's linked copies share (135): where it sits, which
 * way it reads, who fills it and what it says. Never the page, the id or the
 * z-order — those are each copy's own.
 */
const TEMPLATE_SHARED_COPY_KEYS: readonly (keyof LocalField)[] = [
  "rect", "rotation", "placeholderId", "variableRef", "isSenderText", "label", "required",
];

function editorReducer(s: EditorState, a: EditorAction): EditorState {
  switch (a.type) {
    case "LOAD":   return { ...INITIAL_STATE, fields: a.fields };
    case "ADD_FIELD": return { ...s, fields: [...s.fields, a.field], selected: a.field._localId, changed: true };
    case "SELECT": return { ...s, selected: a.id };
    case "UPDATE": {
      const current = s.fields.find(f => f._localId === a.id);
      if (current === undefined) return s;
      const updated: LocalField = { ...current, ...a.patch };
      const fields = s.fields.map(f => (f._localId === a.id ? updated : f));
      return { ...s, changed: true, fields: propagateToCopies(fields, [updated], TEMPLATE_SHARED_COPY_KEYS) };
    }
    case "DELETE": {
      const target = s.fields.find(f => f._localId === a.id);
      if (target === undefined) return s;
      const doomed = new Set(a.withCopies
        ? copyGroupMembers(s.fields, target).map(f => f._localId)
        : [a.id]);
      return {
        ...s, changed: true, selected: null,
        fields: dissolveLoneGroups(s.fields.filter(f => !doomed.has(f._localId))),
      };
    }
    case "REPLACE_FIELDS":
      return { ...s, changed: true, fields: a.fields };
    case "START_DRAG":
      return { ...s, dragging: { startX: a.sx, startY: a.sy, curX: a.sx, curY: a.sy, docId: a.docId, pageId: a.pageId } };
    case "UPDATE_DRAG":
      return s.dragging ? { ...s, dragging: { ...s.dragging, curX: a.x, curY: a.y } } : s;
    case "COMMIT_DRAG": {
      if (!s.dragging) return s;
      const x0 = Math.min(s.dragging.startX, s.dragging.curX);
      const y0 = Math.min(s.dragging.startY, s.dragging.curY);
      const w  = Math.abs(s.dragging.curX - s.dragging.startX);
      const h  = Math.abs(s.dragging.curY - s.dragging.startY);
      const def = defaultFieldRect(a.fieldType);
      const rect = w < 0.04 || h < 0.01
        ? clampRect({ x: s.dragging.startX, y: s.dragging.startY, width: def.width, height: def.height }, a.fieldType)
        : clampRect({ x: x0, y: y0, width: w, height: h }, a.fieldType);
      const field: LocalField = {
        _localId:      mkId(),
        id:            mkId(),
        type:          a.fieldType,
        label:         FIELD_TYPE_LABELS[a.fieldType] ?? a.fieldType,
        required:      true,
        layer:         s.fields.length + 1,
        pageId:        a.pageId,
        documentId:    a.docId,
        rect,
        isSenderText:  a.placeholderId === null,
        placeholderId: a.placeholderId,
        demonstrationOnly: true,
      };
      return { ...s, dragging: null, fields: [...s.fields, field], selected: field._localId, changed: true };
    }
    case "CANCEL_DRAG": return { ...s, dragging: null };
    case "MARK_SAVED": return { ...s, changed: false };
    default: return s;
  }
}

// ── Color for placeholder ─────────────────────────────────────────────────────
function phColor(ph: TemplateRolePlaceholder[], placeholderId: string | null): string {
  if (!placeholderId) return "#5B6776";
  const idx = ph.findIndex(p => p.id === placeholderId);
  return PARTICIPANT_ACCENT_COLORS[idx >= 0 ? idx % PARTICIPANT_ACCENT_COLORS.length : 0] ?? AZURE;
}

// ── Fictional page background ─────────────────────────────────────────────────
function FictionalPage({ pageNumber }: { pageNumber: number }) {
  return (
    <div aria-hidden="true" style={{ position: "absolute", inset: 0, padding: "9% 11% 8%", pointerEvents: "none" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "5%" }}>
        <div style={{ width: "28%", height: 13, background: "#E3E8EF", borderRadius: 3 }} />
        <div style={{ width: "18%", height: 13, background: "#EAECF0", borderRadius: 3 }} />
      </div>
      <div style={{ height: 1, background: "#DEE3EA", marginBottom: "5%" }} />
      {[0.6, 0.45, 0.7, 0.55, 0.5, 0.65, 0.4, 0.58].map((w, i) => (
        <div key={i} style={{ height: 8, width: `${w * 100}%`, background: "#EAECF0", borderRadius: 3, marginBottom: 7 }} />
      ))}
      <div style={{ height: 1, background: "#DEE3EA", margin: "5% 0" }} />
      {[0.7, 0.6, 0.5].map((w, i) => (
        <div key={i} style={{ height: 8, width: `${w * 100}%`, background: "#EAECF0", borderRadius: 3, marginBottom: 7 }} />
      ))}
      <div style={{ position: "absolute", bottom: "2.5%", left: "11%", ...GF, fontSize: 8, color: "#B0BAC6" }}>
        Page {pageNumber} — Fictional Preview
      </div>
    </div>
  );
}

// ── Resize handle dot ─────────────────────────────────────────────────────────
const HANDLE_POS: Record<ResizeHandle, React.CSSProperties> = {
  n:  { top: -4, left: "50%", transform: "translateX(-50%)", cursor: "n-resize"  },
  s:  { bottom: -4, left: "50%", transform: "translateX(-50%)", cursor: "s-resize" },
  e:  { right: -4, top: "50%", transform: "translateY(-50%)", cursor: "e-resize"  },
  w:  { left: -4, top: "50%", transform: "translateY(-50%)", cursor: "w-resize"   },
  ne: { top: -4, right: -4, cursor: "ne-resize"  },
  nw: { top: -4, left: -4,  cursor: "nw-resize"  },
  se: { bottom: -4, right: -4, cursor: "se-resize" },
  sw: { bottom: -4, left: -4,  cursor: "sw-resize" },
};

/**
 * Applies one resize-handle drag to a rect. `dx`/`dy` are normalized deltas.
 * A handle moves the edges it names and leaves the others alone; the caller
 * clamps the result against the field type's own size constraints.
 */
function resizeByHandle(
  orig: NormalizedRect, handle: ResizeHandle, dx: number, dy: number,
): NormalizedRect {
  let { x, y, width, height } = orig;
  if (handle.includes("n")) { y = orig.y + dy; height = orig.height - dy; }
  if (handle.includes("s")) { height = orig.height + dy; }
  if (handle.includes("w")) { x = orig.x + dx; width = orig.width - dx; }
  if (handle.includes("e")) { width = orig.width + dx; }
  return { x, y, width, height };
}

/** An in-progress move or resize of an EXISTING field, held locally so the
 *  reducer sees finished rects rather than one action per pointer event. */
interface Interaction {
  readonly kind: "move" | "resize";
  readonly handle?: ResizeHandle;
  readonly localId: string;
  readonly type: FieldType;
  /** A turned field's size limits are its upright ones on the other axes. */
  readonly rotation: FieldRotation;
  readonly startX: number;
  readonly startY: number;
  readonly origRect: NormalizedRect;
}

// ── Page canvas ───────────────────────────────────────────────────────────────
function PageCanvas({
  docId, pageId, pageNumber, fields, selected, dragging, pendingType, placeholders,
  realDoc, realPageSize,
  onDragStart, onDragMove, onDragEnd, onDragCancel,
  onSelect, onMoveField,
}: {
  docId: string; pageId: string; pageNumber: number;
  fields: LocalField[]; selected: string | null;
  dragging: EditorState["dragging"];
  pendingType: FieldType | null;
  placeholders: TemplateRolePlaceholder[];
  /** The real PDF, when one has loaded. Null keeps the fictional placeholder,
   *  which is all a fixture template has behind it. */
  realDoc: pdfjsLib.PDFDocumentProxy | null;
  realPageSize: { width: number; height: number } | null;
  onDragStart: (sx: number, sy: number) => void;
  onDragMove:  (x: number, y: number) => void;
  onDragEnd:   (x: number, y: number) => void;
  onDragCancel:() => void;
  onSelect: (id: string | null) => void;
  onMoveField: (id: string, rect: NormalizedRect) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [canvasW, setCanvasW] = useState(BASE_PAGE_W);
  const [interaction, setInteraction] = useState<Interaction | null>(null);

  useEffect(() => {
    const obs = new ResizeObserver(entries => {
      const w = entries[0]?.contentRect.width;
      if (w) setCanvasW(Math.min(w - 48, BASE_PAGE_W));
    });
    if (ref.current) obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);

  // The real page's own aspect ratio where it is known — an uploaded document
  // is not necessarily A4, and assuming it puts every field somewhere other
  // than where it was placed.
  const ratio = realPageSize !== null && realPageSize.width > 0
    ? realPageSize.height / realPageSize.width
    : PAGE_RATIO;
  const h = canvasW * ratio;
  const pageFields = fields.filter(f => f.documentId === docId && f.pageId === pageId);

  const pos = (e: React.PointerEvent): [number, number] => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return [(e.clientX - r.left) / canvasW, (e.clientY - r.top) / h];
  };

  const handleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !pendingType) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const [x, y] = pos(e);
    onDragStart(x, y);
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    // An in-progress move/resize of an existing field takes precedence over
    // the draw-a-new-one drag; they can never both be live.
    if (interaction !== null) {
      const [x, y] = pos(e);
      const dx = x - interaction.startX;
      const dy = y - interaction.startY;
      const next = interaction.kind === "move"
        ? clampMoveRect({
            ...interaction.origRect,
            x: interaction.origRect.x + dx,
            y: interaction.origRect.y + dy,
          })
        : clampFieldRect(
            resizeByHandle(interaction.origRect, interaction.handle!, dx, dy),
            interaction.type, interaction.rotation, 1 / ratio);
      onMoveField(interaction.localId, next);
      return;
    }
    if (!dragging) return;
    const [x, y] = pos(e);
    onDragMove(x, y);
  };

  const handleUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (interaction !== null) { setInteraction(null); return; }
    if (!dragging) return;
    const [x, y] = pos(e);
    onDragEnd(x, y);
  };

  /** Starts a move or resize. Stops propagation so the canvas's own
   *  draw-a-new-field handler does not also fire for the same press. */
  const beginInteraction = (
    e: React.PointerEvent, f: LocalField, kind: "move" | "resize", handle?: ResizeHandle,
  ) => {
    if (e.button !== 0 || pendingType) return;
    e.stopPropagation();
    onSelect(f._localId);
    const surface = ref.current?.querySelector(`[data-page-surface="${pageId}"]`);
    const r = (surface ?? e.currentTarget).getBoundingClientRect();
    setInteraction({
      kind, handle, localId: f._localId, type: f.type, rotation: rotationOf(f),
      startX: (e.clientX - r.left) / canvasW,
      startY: (e.clientY - r.top) / h,
      origRect: f.rect,
    });
  };

  return (
    // `alignSelf: stretch` + full width: the page is sized from THIS box's
    // width. Centred by its parent it shrank to fit its own content, the
    // content was sized from it, and on a phone the two settled on a
    // thumbnail about 20px wide.
    <div ref={ref} tabIndex={0} role="region" aria-label="Template document page" style={{ flex: 1, alignSelf: "stretch", width: "100%", boxSizing: "border-box", overflowY: "auto", background: BGCANVAS, padding: "24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 24 }}>
      <div
        data-page-surface={pageId}
        style={{
          position:   "relative",
          width:      canvasW,
          height:     h,
          background: "white",
          boxShadow:  "0 4px 24px rgba(0,0,0,0.18)",
          flexShrink: 0,
          cursor:     pendingType ? "crosshair" : "default",
          userSelect: "none",
        }}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={() => { setInteraction(null); onDragCancel(); }}
        onClick={e => { if (e.target === e.currentTarget) onSelect(null); }}
      >
        {/* The REAL document where there is one. The fictional placeholder is
            the fallback for a fixture template, which has no file behind it —
            it used to be shown unconditionally, so a template with a genuine
            document (uploaded or authored) still showed grey bars, and fields
            were placed against a page nobody could see. */}
        {realDoc !== null ? (
          <DocumentPageSurface doc={realDoc} pageNumber={pageNumber} width={canvasW} height={h} />
        ) : (
          <FictionalPage pageNumber={pageNumber} />
        )}

        {/* Drag preview */}
        {dragging && dragging.docId === docId && dragging.pageId === pageId && (() => {
          const x0 = Math.min(dragging.startX, dragging.curX);
          const y0 = Math.min(dragging.startY, dragging.curY);
          const dw = Math.abs(dragging.curX - dragging.startX);
          const dh = Math.abs(dragging.curY - dragging.startY);
          if (dw < 0.01 || dh < 0.005) return null;
          return (
            <div style={{
              position: "absolute",
              left: `${x0 * 100}%`, top: `${y0 * 100}%`,
              width: `${dw * 100}%`, height: `${dh * 100}%`,
              border: `2px dashed ${AZURE}`, background: `${AZURE}1A`,
              pointerEvents: "none", boxSizing: "border-box",
            }} />
          );
        })()}

        {/* Fields */}
        {pageFields.map(f => {
          const color = phColor(placeholders, f.placeholderId ?? null);
          const sel = selected === f._localId;
          const rotation = rotationOf(f);
          const isBlock = isNameBlockType(f.type);
          const copyPages = f.copyGroup ? copyGroupMembers(fields, f).length : 1;
          const face = (
            <>
              <span style={{ ...GF, fontSize: 10, fontWeight: 700, color: sel ? AZURE : color, paddingLeft: 4, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                {FIELD_TYPE_ICONS[f.type]} {f.label}
              </span>
              {isBlock && (
                <>
                  {/* The rule and the printed name, as the sealed page draws them. */}
                  <span aria-hidden="true" style={{ position: "absolute", left: "6%", right: "6%", top: "66%", borderTop: `1px solid ${color}`, pointerEvents: "none" }} />
                  <span aria-hidden="true" style={{
                    position: "absolute", left: "4%", right: "4%", top: "calc(66% + 2px)", textAlign: "center",
                    fontFamily: "Tinos, 'Times New Roman', Times, serif", fontSize: 11, lineHeight: 1.15, color: NAVY,
                    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none",
                  }}>
                    {placeholders.find(p => p.id === f.placeholderId)?.label ?? (f.type === "review-block" ? "Reviewer" : f.type === "approval-block" ? "Approver" : "Signer")}&apos;s full name
                  </span>
                </>
              )}
            </>
          );
          return (
            <div
              key={f._localId}
              data-template-field={f._localId}
              data-rotation={rotation !== 0 ? rotation : undefined}
              onClick={e => { e.stopPropagation(); onSelect(f._localId); }}
              onPointerDown={e => beginInteraction(e, f, "move")}
              style={{
                position:   "absolute",
                left:       `${f.rect.x * 100}%`,
                top:        `${f.rect.y * 100}%`,
                width:      `${f.rect.width * 100}%`,
                height:     `${f.rect.height * 100}%`,
                border:     `2px solid ${sel ? AZURE : color}`,
                background: sel ? `${AZURE}22` : `${color}18`,
                borderRadius: 4,
                boxSizing:  "border-box",
                cursor:     pendingType ? "crosshair" : "move",
                display:    rotation !== 0 ? "block" : "flex",
                alignItems: isBlock ? "flex-start" : "center",
                paddingTop: isBlock && rotation === 0 ? 3 : undefined,
                overflow:   "visible",
              }}
            >
              {rotation !== 0 ? (
                // On its side (135): laid out as the field reads, then turned
                // into the box — 90 reads bottom to top, 270 top to bottom.
                <div style={{
                  position: "absolute", left: "50%", top: "50%",
                  width: f.rect.height * h, height: f.rect.width * canvasW,
                  transform: `translate(-50%, -50%) rotate(${rotation === 90 ? -90 : 90}deg)`,
                  display: "flex", alignItems: isBlock ? "flex-start" : "center",
                  paddingTop: isBlock ? 3 : undefined, boxSizing: "border-box",
                  overflow: "hidden", pointerEvents: "none",
                }}>
                  {face}
                </div>
              ) : face}
              {copyPages > 1 && (
                <span
                  aria-hidden="true"
                  title={`On ${String(copyPages)} pages, linked`}
                  style={{
                    position: "absolute", left: 2, bottom: 2, width: 13, height: 13, borderRadius: 3,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    background: "#FFFFFF", color: AZURE, boxShadow: "0 0 0 1px rgba(0,120,212,0.35)",
                    pointerEvents: "none",
                  }}
                >
                  <Link2 size={9} strokeWidth={2.4} />
                </span>
              )}
              {sel && RESIZE_HANDLES.map(hdl => (
                <div
                  key={hdl}
                  onPointerDown={e => beginInteraction(e, f, "resize", hdl)}
                  style={{ position: "absolute", width: 10, height: 10, borderRadius: 2, background: AZURE, border: "1px solid #ffffff", ...HANDLE_POS[hdl] }}
                />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Orientation, pages and delete for the selected field (135) ───────────────
// Keyed by the field, so a page choice or delete confirmation that was
// started belongs to that field and goes when another is selected.
function TemplateFieldPlacement({ field, fields, pages, onTurn, onPlace, onUnlink, onUnlinkAll, onDelete }: {
  field: LocalField;
  fields: LocalField[];
  pages: readonly PickerPage[];
  onTurn: (rotation: FieldRotation) => void;
  onPlace: (pageIds: string[]) => PlaceOnPagesOutcome;
  onUnlink: () => void;
  /** Unlinks every copy of this field: each becomes independent. */
  onUnlinkAll: () => void;
  onDelete: (withCopies: boolean) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const groupPageIds = copyGroupMembers(fields, field).map(f => f.pageId);
  const linked = groupPageIds.length > 1;
  const sectionLabel = { color: "#5B6776", ...GF, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 4 } as const;
  const action = { ...GF, display: "flex", alignItems: "center", gap: 6, width: "100%", fontSize: 11, color: NAVY, background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: 6, padding: "6px 10px", cursor: "pointer", textAlign: "left", marginBottom: 6 } as const;

  return (
    <>
      {mayRotateFieldType(field.type) && (
        <OrientationControl
          value={rotationOf(field)}
          onChange={onTurn}
          hint={linked ? "Its copies on other pages turn too." : undefined}
        />
      )}

      {pages.length > 1 && (
        <div style={{ marginBottom: 12 }}>
          <div style={sectionLabel}>Pages</div>
          <div data-testid="template-field-coverage" style={{ ...GF, fontSize: 11.5, color: NAVY, marginBottom: 6, display: "flex", alignItems: "center", gap: 5 }}>
            {linked && <Link2 size={12} strokeWidth={2.2} aria-hidden="true" color={AZURE} />}
            {describeCoverage(groupPageIds.length, pages.length)}
          </div>
          {picking ? (
            <PlaceOnPagesPicker
              pages={pages}
              coverage={[{ ownPageId: field.pageId, coveredPageIds: new Set(groupPageIds) }]}
              onCancel={() => { setPicking(false); }}
              onApply={pageIds => {
                const result = onPlace(pageIds);
                if (result.error === undefined) {
                  setPicking(false);
                  setStatus(pageIds.length <= 1 ? "Copies removed. It is on this page only." : `On ${String(pageIds.length)} pages.`);
                }
                return result;
              }}
            />
          ) : (
            <>
              <button type="button" style={action} onClick={() => { setPicking(true); setStatus(null); }}>
                <Files size={13} strokeWidth={2} aria-hidden="true" />
                {linked ? "Change pages…" : "Place on other pages…"}
              </button>
              {linked && (
                <button type="button" style={action} onClick={() => { onUnlink(); setStatus("Unlinked. This one now moves on its own."); }}>
                  <Unlink size={13} strokeWidth={2} aria-hidden="true" />
                  Unlink this copy
                </button>
              )}
              {linked && (
                <button
                  type="button"
                  style={action}
                  onClick={() => {
                    onUnlinkAll();
                    setStatus(`Unlinked. The ${String(groupPageIds.length)} fields are now independent.`);
                  }}
                >
                  <Unlink size={13} strokeWidth={2} aria-hidden="true" />
                  Unlink all fields
                </button>
              )}
            </>
          )}
          <div aria-live="polite" style={{ ...GF, fontSize: 10.5, color: "#166534", marginTop: status ? 4 : 0 }}>{status}</div>
        </div>
      )}

      {!linked ? (
        <button
          onClick={() => { onDelete(false); }}
          style={{ ...GF, fontSize: 11, color: "#DC2626", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6, padding: "6px 12px", cursor: "pointer", width: "100%" }}
        >
          Delete Field
        </button>
      ) : !confirmDelete ? (
        <button
          onClick={() => { setConfirmDelete(true); }}
          style={{ ...GF, fontSize: 11, color: "#DC2626", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6, padding: "6px 12px", cursor: "pointer", width: "100%" }}
        >
          Delete Field…
        </button>
      ) : (
        <div style={{ padding: 8, background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6 }}>
          <p style={{ ...GF, fontSize: 11, color: "#B91C1C", margin: "0 0 6px", lineHeight: 1.45 }}>
            {`On ${String(groupPageIds.length)} pages. Delete it from this page only, or from all of them?`}
          </p>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <button onClick={() => { onDelete(false); }} style={{ ...GF, fontSize: 11, padding: "4px 8px", borderRadius: 5, border: "none", background: "#DC2626", color: "#FFFFFF", cursor: "pointer" }}>This page only</button>
            <button onClick={() => { onDelete(true); }} style={{ ...GF, fontSize: 11, padding: "4px 8px", borderRadius: 5, border: "none", background: "#B91C1C", color: "#FFFFFF", cursor: "pointer" }}>{`All ${String(groupPageIds.length)} pages`}</button>
            <button onClick={() => { setConfirmDelete(false); }} style={{ ...GF, fontSize: 11, padding: "4px 8px", borderRadius: 5, border: "1px solid #CBD5E1", background: "#FFFFFF", color: NAVY, cursor: "pointer" }}>Cancel</button>
          </div>
        </div>
      )}
    </>
  );
}

// ── Right panel ───────────────────────────────────────────────────────────────
function RightPanel({
  placeholders, variables, fields, selected, pendingType, pages,
  onSetPending, onUpdateField, onDeleteField, onDeselectAll, onTurnField, onPlaceOnPages, onUnlinkField,
  onUnlinkAllCopies,
}: {
  placeholders:   TemplateRolePlaceholder[];
  variables:      TemplateVariable[];
  fields:         LocalField[];
  selected:       string | null;
  pendingType:    FieldType | null;
  /** The active document's pages, for placing linked copies (135). */
  pages:          readonly PickerPage[];
  onSetPending:   (t: FieldType | null) => void;
  onUpdateField:  (id: string, patch: Partial<LocalField>) => void;
  onDeleteField:  (id: string, withCopies: boolean) => void;
  onDeselectAll:  () => void;
  onTurnField:    (id: string, rotation: FieldRotation) => void;
  onPlaceOnPages: (id: string, pageIds: string[]) => PlaceOnPagesOutcome;
  onUnlinkField:  (id: string) => void;
  onUnlinkAllCopies: (id: string) => void;
}) {
  const sel = selected ? fields.find(f => f._localId === selected) ?? null : null;
  const { isNarrow } = useViewport();

  return (
    // Beside the document on a wide screen. On a phone it sits UNDER it, at a
    // fixed share of the height: side by side, a 220px panel left the document
    // a strip about 100px wide and placing a field on it was not possible.
    <div className="template-field-palette" style={isNarrow
      ? { width: "100%", flexShrink: 0, height: "38dvh", borderTop: "1px solid rgba(0,0,0,0.12)", background: "#ffffff", overflowY: "auto" }
      : { width: 220, flexShrink: 0, borderLeft: "1px solid rgba(0,0,0,0.08)", background: "#ffffff", overflowY: "auto" }}>
      {sel ? (
        <div style={{ padding: 12 }}>
          <div style={{ display: "flex", alignItems: "center", marginBottom: 10 }}>
            <span style={{ color: SILVER, ...GF, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", flex: 1 }}>Properties</span>
            <button onClick={onDeselectAll} style={{ color: SILVER, background: "none", border: "none", cursor: "pointer", fontSize: 14, lineHeight: 1 }}>×</button>
          </div>
          <div style={{ color: "#5B6776", ...GF, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 4 }}>Type</div>
          <div style={{ color: NAVY, ...GF, fontSize: 12, marginBottom: 10 }}>{FIELD_TYPE_ICONS[sel.type]} {FIELD_TYPE_LABELS[sel.type]}</div>
          <div style={{ color: "#5B6776", ...GF, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 4 }}>Label</div>
          <input
            value={sel.label}
            onChange={e => onUpdateField(sel._localId, { label: e.target.value })}
            style={{ width: "100%", background: "#F8FAFC", border: "1px solid #CBD5E1", borderRadius: 6, color: NAVY, ...GF, fontSize: 12, padding: "5px 8px", boxSizing: "border-box", marginBottom: 10 }}
          />
          {/*
            ONE control for the field's target, not two.

            A field is signed by a role OR filled from a variable — the
            backend enforces exactly-one with a CHECK constraint, so offering
            two independent pickers would let the editor build a state the
            save can only reject. A single list makes the exclusivity obvious
            and unrepresentable-wrong.

            "Sender Prefill" with no variable chosen was the old meaning of
            `placeholderId: null`, and those fields were SILENTLY DROPPED on
            save. It is kept as an explicit option, and now warns.
          */}
          <div style={{ color: "#5B6776", ...GF, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 4 }}>Filled by</div>
          <select
            value={
              sel.variableRef !== undefined && sel.variableRef !== ""
                ? `var:${sel.variableRef}`
                : sel.placeholderId ?? ""
            }
            onChange={e => {
              const v = e.target.value;
              if (v.startsWith("var:")) {
                onUpdateField(sel._localId, {
                  placeholderId: null, isSenderText: true, variableRef: v.slice(4),
                });
                return;
              }
              onUpdateField(sel._localId, {
                placeholderId: v || null, isSenderText: !v, variableRef: undefined,
              });
            }}
            style={{ width: "100%", background: "#F8FAFC", border: "1px solid #CBD5E1", borderRadius: 6, color: NAVY, ...GF, fontSize: 12, padding: "5px 8px", marginBottom: 6 }}
          >
            <option value="">— Sender Prefill (not saved) —</option>
            {placeholders.length > 0 && (
              <optgroup label="Signed by a role">
                {placeholders.map(ph => <option key={ph.id} value={ph.id}>{ph.label}</option>)}
              </optgroup>
            )}
            {variables.length > 0 && (
              <optgroup label="Filled from a variable">
                {variables.map(v => (
                  <option key={v.internalKey} value={`var:${v.internalKey}`}>
                    {v.label} {`{{${v.internalKey}}}`}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          {sel.placeholderId === null && (sel.variableRef ?? "") === "" && (
            <p style={{ ...GF, fontSize: 10, color: "#B45309", margin: "0 0 10px", lineHeight: 1.45 }}>
              This field names no target, so it will not be saved. Pick a role
              or a variable.
            </p>
          )}
          {variables.length === 0 && (
            <p style={{ ...GF, fontSize: 10, color: "#64748B", margin: "0 0 10px", lineHeight: 1.45 }}>
              No variables declared yet — add them in the template's Variables
              tab to fill a field from one.
            </p>
          )}
          <label style={{ display: "flex", alignItems: "center", gap: 7, cursor: "pointer", marginBottom: 12 }}>
            <input type="checkbox" checked={sel.required} onChange={e => onUpdateField(sel._localId, { required: e.target.checked })} />
            <span style={{ ...GF, fontSize: 11, color: NAVY }}>Required</span>
          </label>
          <TemplateFieldPlacement
            key={sel._localId}
            field={sel}
            fields={fields}
            pages={pages}
            onTurn={rotation => { onTurnField(sel._localId, rotation); }}
            onPlace={pageIds => onPlaceOnPages(sel._localId, pageIds)}
            onUnlink={() => { onUnlinkField(sel._localId); }}
            onUnlinkAll={() => { onUnlinkAllCopies(sel._localId); }}
            onDelete={withCopies => { onDeleteField(sel._localId, withCopies); }}
          />
        </div>
      ) : (
        <div style={{ padding: 12 }}>
          <div style={{ color: SILVER, ...GF, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
            {pendingType ? `Placing: ${FIELD_TYPE_LABELS[pendingType]}` : "Add Field"}
          </div>
          {pendingType && (
            <button onClick={() => onSetPending(null)} style={{ ...GF, fontSize: 11, color: "#DC2626", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6, padding: "5px 10px", cursor: "pointer", width: "100%", marginBottom: 10 }}>
              Cancel
            </button>
          )}
          {FIELD_TYPE_GROUPS.map(group => (
            <div key={group.label} style={{ marginBottom: 10 }}>
              <div style={{ color: "#5B6776", ...GF, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 4 }}>{group.label}</div>
              {group.types.map(type => (
                <button
                  key={type}
                  onClick={() => onSetPending(pendingType === type ? null : type)}
                  style={{
                    display:     "flex",
                    alignItems:  "center",
                    gap:         7,
                    width:       "100%",
                    padding:     "6px 8px",
                    background:  pendingType === type ? `${AZURE}22` : "none",
                    border:      pendingType === type ? `1px solid ${AZURE}55` : "none",
                    borderRadius:6,
                    color:       pendingType === type ? AZURE : NAVY,
                    ...GF,
                    fontSize:    11,
                    cursor:      "pointer",
                    textAlign:   "left",
                  }}
                >
                  <span style={{ fontSize: 12 }}>{FIELD_TYPE_ICONS[type]}</span>
                  {FIELD_TYPE_LABELS[type]}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Fields editor inner ───────────────────────────────────────────────────────
function FieldsEditorInner({ template }: { template: DocumentTemplate }) {
  useFlowViewport();
  const { isNarrow } = useViewport();
  usePageMeta();
  const platform = usePlatform();
  const { run } = useProcessing();
  const workspaceId = platform.currentWorkspace?.id;
  const isReal = realTemplatesAvailable(workspaceId);

  const [edState, edDispatch] = useReducer(editorReducer, INITIAL_STATE);
  const [saved, setSaved]     = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingType, setPendingType] = useState<FieldType | null>(null);
  const [activePlaceholder, setActivePlaceholder] = useState<string | null>(
    template.placeholders[0]?.id ?? null
  );
  const [activeDocIdx, setActiveDocIdx] = useState(0);

  // A REAL template with nothing attached has no page to place a field
  // against — the fictional 3-page fallback below exists for the mock
  // catalogue, where every template is its own fiction and there is
  // nothing to save to. Placing is blocked on it in real mode instead of
  // letting someone draw a layout the next save can only refuse.
  const hasRealDocument = template.documents.some(d => !d.isPlaceholder);
  const canPlaceFields = !isReal || hasRealDocument;

  const docs = template.documents.length > 0
    ? template.documents
    : [{ id: "doc-1", displayName: "Document 1", pageCount: 3, order: 1, isPlaceholder: true as const }];
  const activeDoc = docs[activeDocIdx] ?? docs[0]!;

  // ── The real document ─────────────────────────────────────────────────────
  //
  // The same loader the preparation editor uses, for the same reason: fields
  // are placed against the page a person is looking at, so that page has to
  // be the real one. Memoised on the two ids — `useRealDocument` re-runs when
  // the loader's identity changes, so an inline closure would refetch on
  // every render.
  const realDocumentId = activeDoc.backendDocumentId ?? null;
  const loadDocument = useMemo(
    () => (workspaceId === undefined || realDocumentId === null
      ? null
      : () => realSigningRequestService.documentContentBlob(workspaceId, realDocumentId)),
    [workspaceId, realDocumentId],
  );
  const realDocument = useRealDocument(loadDocument);
  const realDoc = realDocument.status === "ready" ? realDocument.doc : null;

  // The real file is the authority on how many pages there are. The stored
  // page count is a cache of it and can lag (an authored document is
  // regenerated with a different page count, say), so prefer the file.
  const pageCount = realDocument.status === "ready"
    ? realDocument.pageCount
    : Math.max(activeDoc.pageCount, 1);

  // Load existing template fields on mount
  useEffect(() => {
    const converted: LocalField[] = template.fields.map(f => ({ ...f, _localId: mkId() }));
    edDispatch({ type: "LOAD", fields: converted });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template.id]);

  const handleSave = async () => {
    const tplFields: TemplateField[] = edState.fields.map(f => {
      const { _localId, ...rest } = f;
      return rest;
    });

    if (!isReal || !workspaceId) {
      mockSaveTemplateFields(template.id, tplFields);
      edDispatch({ type: "MARK_SAVED" });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      return;
    }

    setSaveError(null);
    setSaving(true);
    try {
      const result = await run(
        { message: "Saving field layout", detail: "Applying to the template." },
        () => realSaveTemplateFields(workspaceId, template.id, tplFields, template.placeholders),
      );
      edDispatch({ type: "LOAD", fields: result.fields.map(f => ({ ...f, _localId: mkId() })) });
      if (result.skipped > 0) {
        setSaveError(
          `${String(result.skipped)} field${result.skipped === 1 ? "" : "s"} could not be saved `
          + "— a Sender Prefill field has no role to attach to on a stored template.");
      } else {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    } catch (err) {
      setSaveError(err instanceof Error && err.message !== ""
        ? err.message
        : "The field layout could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const handleDragStart = (docId: string, pageId: string) => (sx: number, sy: number) => {
    if (!pendingType) return;
    edDispatch({ type: "START_DRAG", sx, sy, docId, pageId });
  };

  const handleDragEnd = (docId: string, pageId: string) => (_x: number, _y: number) => {
    if (!pendingType) { edDispatch({ type: "CANCEL_DRAG" }); return; }
    edDispatch({ type: "COMMIT_DRAG", fieldType: pendingType, placeholderId: activePlaceholder, docId, pageId });
    setPendingType(null);
  };

  // ── Turning and linked copies (135) ───────────────────────────────────────
  const activePages: PickerPage[] = Array.from({ length: pageCount }, (_, i) => ({ id: `page-${i + 1}`, pageNumber: i + 1 }));

  /** WIDTH / HEIGHT of a page of the active document; A4 until the file is read. */
  const aspectOfPage = (pageId: string): number => {
    const pageNumber = Number(/^page-(\d+)$/.exec(pageId)?.[1] ?? "1");
    const size = realDocument.status === "ready" ? realDocument.pageSizes[pageNumber - 1] : undefined;
    return size !== undefined && size.height > 0 ? size.width / size.height : A4_ASPECT_RATIO;
  };

  const turnField = (localId: string, to: FieldRotation) => {
    const field = edState.fields.find(f => f._localId === localId);
    if (field === undefined || !mayRotateFieldType(field.type)) return;
    const from = rotationOf(field);
    if (from === to) return;
    const ar = aspectOfPage(field.pageId);
    // On or off its side the box swaps width and height about its centre;
    // from reading up to reading down it stays put.
    const rect = (from === 0) !== (to === 0) ? quarterTurnRect(field.rect, ar) : field.rect;
    edDispatch({
      type: "UPDATE", id: localId,
      patch: { rect: clampFieldRect(rect, field.type, to, ar), rotation: to === 0 ? undefined : to },
    });
  };

  const placeOnPages = (localId: string, pageIds: string[]): PlaceOnPagesOutcome => {
    const source = edState.fields.find(f => f._localId === localId);
    if (source === undefined) return { added: 0, removed: 0 };
    const result = applyPageCoverage(edState.fields, [source.id], new Set(pageIds), (src, pageId, copyGroup) => ({
      ...src, _localId: mkId(), id: mkId(), pageId, copyGroup, demonstrationOnly: true,
    }));
    if (result.added === 0 && result.removed === 0) return { added: 0, removed: 0 };
    // The server takes at most this many fields in one template save.
    if (result.fields.length > MAX_FIELDS_PER_DOCUMENT) {
      return {
        added: 0, removed: 0,
        error: `This template would have ${String(result.fields.length)} fields. A template can hold up to ${String(MAX_FIELDS_PER_DOCUMENT)}.`,
      };
    }
    edDispatch({ type: "REPLACE_FIELDS", fields: result.fields });
    return { added: result.added, removed: result.removed };
  };

  const unlinkField = (localId: string) => {
    edDispatch({
      type: "REPLACE_FIELDS",
      fields: dissolveLoneGroups(edState.fields.map(f => (f._localId === localId ? { ...f, copyGroup: null } : f))),
    });
  };

  const unlinkAllOf = (localId: string) => {
    const source = edState.fields.find(f => f._localId === localId);
    if (source === undefined || !source.copyGroup) return;
    edDispatch({ type: "REPLACE_FIELDS", fields: unlinkAllCopies(edState.fields, [source]) });
  };

  return (
    <div className="template-task" style={{ display: "flex", flexDirection: "column", height: "100dvh", background: "#ffffff", ...GF }}>
      {/* Top bar */}
      <div className="template-fields-header" style={{ minHeight: 52, background: "#ffffff", borderBottom: "1px solid rgba(0,0,0,0.08)", display: "flex", flexWrap: "wrap", alignItems: "center", padding: "8px 16px", gap: 8, flexShrink: 0 }}>
        <Link to={`/app/templates/${template.id}`} title={template.name} style={{ display: "inline-flex", flex: "1 1 120px", minWidth: 0, alignItems: "center", gap: 5, color: SILVER, ...GF, fontSize: 12, textDecoration: "none" }}>
          <ChevronLeft size={13} style={{ flexShrink: 0 }} />
          <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere", lineHeight: 1.5 }}>{template.name}</span>
        </Link>
        <span style={{ color: "#CBD5E1" }}>/</span>
        <span style={{ color: NAVY, ...GF, fontSize: 12 }}>Fields</span>
        {edState.changed && (
          <span style={{ ...GF, fontSize: 11, color: SILVER, background: "#F1F5F9", padding: "2px 7px", borderRadius: 99 }}>Unsaved changes</span>
        )}
        <div style={{ flex: 1 }} />
        {saveError !== null && (
          <span style={{ ...GF, fontSize: 11.5, color: "#B91C1C", maxWidth: 340 }}>{saveError}</span>
        )}
        {saved && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#166534", ...GF, fontSize: 12 }}>
            <CheckCircle2 size={12} />
            {isReal ? "Saved" : "Saved (in-session)"}
          </div>
        )}
        <button
          onClick={() => { void handleSave(); }}
          disabled={saving}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0, whiteSpace: "nowrap", padding: "7px 14px", background: saving ? "#93C5FD" : AZURE, color: "white", border: "none", borderRadius: 7, ...GF, fontSize: 12, fontWeight: 700, cursor: saving ? "default" : "pointer" }}
        >
          <Save size={13} />
          {saving ? "Saving…" : "Save Fields"}
        </button>
      </div>

      {isReal && !canPlaceFields && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 16px", background: "#FDF8EC", borderBottom: "1px solid #EBD79A", flexShrink: 0 }}>
          <Info size={13} color="#B45309" />
          <span style={{ ...GF, fontSize: 12, color: "#78350F" }}>
            Attach a document to this template before placing fields —
            {" "}<Link to={`/app/templates/${template.id}/edit`} style={{ color: "#B45309" }}>go to Documents</Link>.
          </span>
        </div>
      )}

      {/* The document's own load state. Silence here was the defect: a page
          that failed to load looked identical to a blank one, and fields were
          placed against nothing. */}
      {realDocument.status === "loading" && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 16px", background: "#F8FAFC", borderBottom: "1px solid rgba(0,0,0,0.08)", flexShrink: 0 }}>
          <Info size={13} color={SILVER} />
          <span style={{ ...GF, fontSize: 12, color: SILVER }}>Loading the document…</span>
        </div>
      )}
      {realDocument.status === "error" && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 16px", background: "#FEF2F2", borderBottom: "1px solid #FECACA", flexShrink: 0 }}>
          <AlertCircle size={13} color="#B91C1C" />
          <span style={{ ...GF, fontSize: 12, color: "#B91C1C" }}>
            {realDocument.message} Field positions are still saved, but they are
            being placed against a blank page.
          </span>
        </div>
      )}

      {/* Assign-to role bar + doc tabs */}
      <div className="template-role-bar" style={{ background: "#f8fafb", borderBottom: "1px solid rgba(0,0,0,0.08)", padding: "8px 16px", display: "flex", alignItems: "center", gap: 16, flexShrink: 0, flexWrap: "wrap" }}>
        {template.placeholders.length > 0 && (
          /* Wrap on desktop; a bounded native-scrolling strip preserves phone canvas space. */
          <div className="template-role-chips" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", minWidth: 0 }}>
            <span style={{ color: SILVER, ...GF, fontSize: 11 }}>Assign to:</span>
            {template.placeholders.map((ph, idx) => {
              const color = PARTICIPANT_ACCENT_COLORS[idx % PARTICIPANT_ACCENT_COLORS.length] ?? AZURE;
              const active = activePlaceholder === ph.id;
              return (
                <button
                  key={ph.id}
                  onClick={() => setActivePlaceholder(ph.id)}
                  style={{ ...GF, fontSize: 11, padding: "4px 10px", border: `1px solid ${active ? color : "#CBD5E1"}`, borderRadius: 99, background: active ? `${color}18` : "none", color: active ? "#0063B1" : SILVER, cursor: "pointer" }}
                >
                  {ph.label}
                </button>
              );
            })}
            <button
              onClick={() => setActivePlaceholder(null)}
              style={{ ...GF, fontSize: 11, padding: "4px 10px", border: `1px solid ${activePlaceholder === null ? "#0078D4" : "#CBD5E1"}`, borderRadius: 99, background: activePlaceholder === null ? "#EEF4FB" : "none", color: activePlaceholder === null ? "#0078D4" : SILVER, cursor: "pointer" }}
            >
              Sender Prefill
            </button>
          </div>
        )}
        {docs.length > 1 && (
          <div style={{ display: "flex", gap: 2, marginLeft: "auto" }}>
            {docs.map((doc, idx) => (
              <button key={doc.id} onClick={() => setActiveDocIdx(idx)} style={{ ...GF, fontSize: 11, padding: "4px 10px", border: "none", borderBottom: `2px solid ${activeDocIdx === idx ? AZURE : "transparent"}`, background: "none", color: activeDocIdx === idx ? AZURE : SILVER, cursor: "pointer" }}>
                {doc.displayName}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main workspace */}
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: isNarrow ? "column" : "row", overflow: "hidden" }}>
        {/* Pages column */}
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, overflowY: "auto", background: BGCANVAS, display: "flex", flexDirection: "column", alignItems: "center", gap: 24, padding: isNarrow ? 12 : 24 }}>
          {Array.from({ length: pageCount }, (_, i) => {
            const pageId = `page-${i + 1}`;
            return (
              <PageCanvas
                key={`${activeDoc.id}-${pageId}`}
                docId={activeDoc.id}
                pageId={pageId}
                pageNumber={i + 1}
                fields={edState.fields}
                selected={edState.selected}
                dragging={edState.dragging}
                pendingType={pendingType}
                placeholders={template.placeholders}
                realDoc={realDoc}
                realPageSize={realDocument.status === "ready" ? realDocument.pageSizes[i] ?? null : null}
                onDragStart={handleDragStart(activeDoc.id, pageId)}
                onDragMove={(x, y) => edDispatch({ type: "UPDATE_DRAG", x, y })}
                onDragEnd={handleDragEnd(activeDoc.id, pageId)}
                onDragCancel={() => edDispatch({ type: "CANCEL_DRAG" })}
                onSelect={id => edDispatch({ type: "SELECT", id })}
                onMoveField={(id, rect) => edDispatch({ type: "UPDATE", id, patch: { rect } })}
              />
            );
          })}
        </div>

        {/* Right panel */}
        <RightPanel
          placeholders={template.placeholders}
          variables={template.variables}
          fields={edState.fields}
          selected={edState.selected}
          pendingType={pendingType}
          pages={activePages}
          onSetPending={canPlaceFields ? setPendingType : () => {}}
          onUpdateField={(id, patch) => edDispatch({ type: "UPDATE", id, patch })}
          onDeleteField={(id, withCopies) => edDispatch({ type: "DELETE", id, withCopies })}
          onDeselectAll={() => edDispatch({ type: "SELECT", id: null })}
          onTurnField={turnField}
          onPlaceOnPages={placeOnPages}
          onUnlinkField={unlinkField}
          onUnlinkAllCopies={unlinkAllOf}
        />
      </div>
    </div>
  );
}

// ── Root loader ───────────────────────────────────────────────────────────────
function TemplateFieldsInner() {
  const { templateId } = useParams<{ templateId: string }>();
  const { state } = useTemplates();

  // Waits for the session bootstrap, and re-reads on a workspace change.
  const scope = useActiveTemplateLoader(templateId);
  const location = useLocation();

  const t = state.activeTemplate;

  // Outside PlatformLayout, so its sign-in gate is this page's own.
  if (scope.status === "signed-out") {
    return <Navigate to={buildSignInUrl(location.pathname + location.search)} replace />;
  }

  if (state.activeLoading || (!t && !state.activeError)) {
    return <div style={{ padding: 24, background: "#ffffff", minHeight: "100vh" }}><style>{SKELETON_STYLE}</style><SkeletonBlock height={20} width={200} /></div>;
  }

  if (state.activeError || !t) {
    return (
      <div style={{ padding: 24 }}>
        <AlertCircle size={18} />
        <p style={{ ...GF, fontSize: 14 }}>{state.activeError ?? "Template not found"}</p>
        <Link to="/app/templates" style={{ color: AZURE }}>← Templates</Link>
      </div>
    );
  }

  return <FieldsEditorInner template={t} />;
}

export function TemplateFieldsPage() {
  return (
    <TemplateProvider>
      <TemplateFieldsInner />
    </TemplateProvider>
  );
}
