// Field-placement editor context for /app/prepare/fields.
// Holds all editor state: documents, fields, selection, mode, zoom, undo/redo.
// PRIVACY: no field data, File objects, or participant PII persisted externally.
// Undo/redo history lives in memory only; cleared on draft discard.

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useMemo,
} from "react";
import type {
  FieldId,
  FieldDefinition,
  FieldRotation,
  EditorDocument,
  EditorDocumentId,
  EditorPageId,
  FieldType,
  EditorMode,
  EditorSaveState,
  EditorLoadState,
  NormalizedRect,
  FieldPlacementValidation,
  ResizeHandle,
  ParticipantEditorIdentity,
} from "../models/field-editor";
import {
  A4_ASPECT_RATIO,
  EDITOR_HISTORY_LIMIT,
  buildParticipantIdentity,
  clampRect,
  clampMoveRect,
  applyResizeDelta,
  makeFieldId,
  mayRotateFieldType,
  nextRotation,
  quarterTurnRect,
  rotationOf,
} from "../models/field-editor";
import type { PreparationDraft, PrepParticipantRole } from "../models/prepare";
import { editorPageId } from "../data/mock/field-editor";
import { fieldEditorService } from "../services/mock/field-editor.service";
import {
  applyPageCoverage, dissolveLoneGroups, fieldCountsByDocument, idsWithCopies,
  propagateToCopies, unlinkAllCopies, MAX_FIELDS_PER_DOCUMENT,
} from "../services/prepare/field-copies";
import { preferredAssignee } from "../services/prepare/field-autofix";
// fieldEditorService is used only for initialization and validation (stateless).

/** Who may be given a field: each participant's id and role. */
type AssignablePeople = readonly { id: string; role: PrepParticipantRole }[];

/**
 * A new field that nobody fills in goes to the one person who can fill it
 * (preferredAssignee) — with a single participant, always them. Several who
 * could: it stays unassigned for the sender to choose. A sender's note and a
 * field carrying a value from a template variable belong to nobody and are
 * left alone — even an empty value, which is sent as a value and never to a
 * person (field-sync), so giving it someone here would only hide that it is
 * empty.
 *
 * Applied wherever a field comes into being — a click on the page, the Add
 * Field window, paste, duplicate, a template — because an unassigned field
 * can never be sent, and leaving it unassigned when the answer is obvious
 * only manufactures an error for the sender to clear.
 */
function withDefaultAssignee<T extends Pick<FieldDefinition, "type" | "participantId" | "staticValue">>(
  field: T, people: AssignablePeople,
): T {
  if ((field.participantId !== null && field.participantId !== undefined) || field.type === "sender-text") return field;
  if (field.staticValue !== undefined && field.staticValue !== null) return field;
  const assignee = preferredAssignee(field.type, people);
  return assignee === null ? field : { ...field, participantId: assignee };
}

/**
 * What linked copies share in this editor (135): where the box sits and how
 * big it is, which way it reads, who fills it and what it says. Never the
 * id, the page or the z-order — those are each copy's own.
 */
const SHARED_COPY_KEYS: readonly (keyof FieldDefinition)[] = [
  "rect", "rotation", "participantId", "staticValue", "senderText",
  "label", "required", "placeholder", "multiline", "requiredChecked",
];

/** A page's WIDTH / HEIGHT, or A4's when the page is not known. */
function pageAspect(
  documents: readonly EditorDocument[], documentId: EditorDocumentId, pageId: EditorPageId,
): number {
  return documents.find(d => d.id === documentId)?.pages.find(p => p.id === pageId)?.aspectRatio
    ?? A4_ASPECT_RATIO;
}

/** A field with a given orientation; upright drops the key, as a loaded field has none. */
function withRotation(field: FieldDefinition, rotation: FieldRotation): FieldDefinition {
  if (rotation !== 0) return { ...field, rotation };
  const { rotation: _dropped, ...upright } = field;
  return upright;
}

/** What placing copies did, for the dialog and the live region. */
export interface PlaceOnPagesResult {
  readonly added: number;
  readonly removed: number;
  /** Set when nothing was changed because the result would break a limit. */
  readonly error?: string;
}

// ── State ─────────────────────────────────────────────────────────────────────

interface FieldEditorState {
  loadState:         EditorLoadState;
  errorMessage:      string | null;
  documents:         EditorDocument[];
  currentDocumentId: EditorDocumentId | null;
  currentPageId:     EditorPageId | null;
  fields:            FieldDefinition[];
  selectedFieldIds:  FieldId[];
  mode:              EditorMode;
  pendingFieldType:  FieldType | null;
  /**
   * Placing a field FOR one participant (a "Place a signature" fix): the
   * palette offers what they can fill, and the next field placed is theirs.
   */
  placingFor:        string | null;
  zoom:              number;                   // 50–200
  showFieldList:     boolean;
  showValidation:    boolean;
  saveState:         EditorSaveState;
  validation:        FieldPlacementValidation | null;
  clipboard:         FieldDefinition[];        // internal clipboard, never system clipboard
  participantFilter: string | null;            // filter by participantId
  past:              FieldDefinition[][];      // undo stack
  future:            FieldDefinition[][];      // redo stack
  /**
   * Documents whose page list has been checked against the REAL file (see
   * SYNC_REAL_PAGES). Until then a document's pages are a placeholder guess,
   * and anything positioned on "the last page" could land on a page the file
   * does not have — and be dropped the moment the real count arrives.
   */
  verifiedDocumentIds: EditorDocumentId[];
}

// ── Actions ───────────────────────────────────────────────────────────────────

type FieldEditorAction =
  | { type: "INIT_OK";        documents: EditorDocument[]; fields: FieldDefinition[] }
  | { type: "INIT_ERROR";     message: string }
  | { type: "INIT_NO_DRAFT" }
  | { type: "SET_DOCUMENT";   documentId: EditorDocumentId }
  | { type: "SET_PAGE";       pageId: EditorPageId }
  | { type: "SET_MODE";       mode: EditorMode }
  | { type: "SET_PENDING";    fieldType: FieldType | null }
  | { type: "START_PLACING_FOR"; participantId: string }
  | { type: "STOP_PLACING_FOR" }
  | { type: "SET_ZOOM";       zoom: number }
  | { type: "SELECT";         fieldIds: FieldId[] }
  | { type: "CLEAR_SELECT" }
  | { type: "COMMIT_FIELDS";  fields: FieldDefinition[]; historyDesc: string }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "COPY" }
  | { type: "PASTE";          documentId: EditorDocumentId; pageId: EditorPageId; people: AssignablePeople }
  | { type: "SET_VALIDATION"; validation: FieldPlacementValidation }
  | { type: "SET_FILTER";     participantId: string | null }
  | { type: "TOGGLE_LIST" }
  | { type: "TOGGLE_VALIDATION" }
  | { type: "SET_SAVE_STATE"; saveState: EditorSaveState }
  | { type: "DISCARD" }
  /**
   * The draft's file set changed while (or before) this editor was open —
   * a file replaced, removed or added on the Documents step. Swaps in the
   * rebuilt document list while KEEPING the editor's own fields (and undo
   * history) for every document and page that still exists. INIT_OK would
   * reset the field set to the service's snapshot and lose local edits.
   */
  | { type: "SYNC_DOCUMENTS"; documents: EditorDocument[] }
  /**
   * Several fields in ONE history entry, layered against the CURRENT state.
   *
   * Calling `addField` in a loop does not work: each call closes over the
   * same `state.fields`, so every commit replaced the previous one and only
   * the last field survived. The reducer sees the true current list.
   */
  | { type: "ADD_FIELDS"; fields: FieldDefinition[]; select: boolean }
  /**
   * Replaces a document's fabricated page list with the real one.
   *
   * The editor is initialised from `buildEditorDocuments`, whose page count
   * comes from `derivePageCount` — an index into a hardcoded array — and whose
   * every page is assumed A4. Both are placeholders for a document nobody has
   * read yet. Once the real PDF is loaded, this corrects them.
   *
   * It is a correction rather than part of INIT because reading the PDF is
   * async and the editor must be usable before it finishes.
   */
  | {
      type: "SYNC_REAL_PAGES";
      documentId: EditorDocumentId;
      pageCount: number;
      /**
       * WIDTH / HEIGHT per page, matching `EditorPage.aspectRatio`.
       *
       * That direction is a trap worth naming: the model's `A4` is `595/842`
       * (0.707), while `PAGE_RATIO` in the editor is `842/595` (1.415). They
       * are reciprocals, and passing the wrong one shapes every page
       * inside-out without failing anything.
       *
       * EMPTY means the count alone is known (the server states it with the
       * saved fields, before the file has been read): pages keep the shapes
       * they have, and the document is not marked verified.
       */
      aspectRatios: readonly number[];
    };

// ── Reducer ───────────────────────────────────────────────────────────────────

const INITIAL: FieldEditorState = {
  loadState:         "initializing",
  errorMessage:      null,
  documents:         [],
  currentDocumentId: null,
  currentPageId:     null,
  fields:            [],
  selectedFieldIds:  [],
  mode:              "select",
  pendingFieldType:  null,
  placingFor:        null,
  zoom:              100,
  showFieldList:     false,
  showValidation:    false,
  saveState:         "idle",
  validation:        null,
  clipboard:         [],
  participantFilter: null,
  past:              [],
  future:            [],
  verifiedDocumentIds: [],
};

function pushHistory(state: FieldEditorState, _fields: FieldDefinition[]): Pick<FieldEditorState, "past" | "future"> {
  const past = [...state.past, state.fields].slice(-EDITOR_HISTORY_LIMIT);
  return { past, future: [] };
}

function reducer(state: FieldEditorState, action: FieldEditorAction): FieldEditorState {
  switch (action.type) {

    case "INIT_OK": {
      const doc = action.documents[0] ?? null;
      const page = doc?.pages[0] ?? null;
      return {
        ...INITIAL,
        loadState:         "ready",
        documents:         action.documents,
        fields:            action.fields,
        currentDocumentId: doc?.id ?? null,
        currentPageId:     page?.id ?? null,
        saveState:         action.fields.length > 0 ? "saved-in-session" : "idle",
      };
    }

    case "INIT_ERROR":
      return { ...state, loadState: "error", errorMessage: action.message };

    case "INIT_NO_DRAFT":
      return { ...state, loadState: "draft-unavailable" };

    case "SET_DOCUMENT": {
      const doc  = state.documents.find(d => d.id === action.documentId);
      const page = doc?.pages[0] ?? null;
      return {
        ...state,
        currentDocumentId: action.documentId,
        currentPageId:     page?.id ?? null,
        selectedFieldIds:  [],
      };
    }

    case "SET_PAGE":
      return {
        ...state,
        currentPageId:    action.pageId,
        selectedFieldIds: [],
      };

    case "SET_MODE":
      return {
        ...state,
        mode:            action.mode,
        pendingFieldType: action.mode !== "place-field" ? null : state.pendingFieldType,
      };

    case "SET_PENDING":
      return {
        ...state,
        pendingFieldType: action.fieldType,
        mode:             action.fieldType ? "place-field" : "select",
      };

    case "START_PLACING_FOR":
      // No type is armed yet: the sender picks the field they want first.
      return { ...state, placingFor: action.participantId, pendingFieldType: null, mode: "select", selectedFieldIds: [] };

    case "STOP_PLACING_FOR":
      return { ...state, placingFor: null, pendingFieldType: null, mode: "select" };

    case "SET_ZOOM":
      return { ...state, zoom: Math.max(50, Math.min(200, action.zoom)) };

    case "SELECT":
      return { ...state, selectedFieldIds: action.fieldIds };

    case "CLEAR_SELECT":
      return { ...state, selectedFieldIds: [] };

    case "COMMIT_FIELDS": {
      const histEntry = pushHistory(state, action.fields);
      return {
        ...state,
        ...histEntry,
        fields:    action.fields,
        saveState: "unsaved-changes",
        validation: null,  // clear stale validation
      };
    }

    case "UNDO": {
      if (state.past.length === 0) return state;
      const past    = [...state.past];
      const prev    = past.pop()!;
      const future  = [state.fields, ...state.future].slice(0, EDITOR_HISTORY_LIMIT);
      return { ...state, past, future, fields: prev, saveState: "unsaved-changes", validation: null };
    }

    case "REDO": {
      if (state.future.length === 0) return state;
      const future  = [...state.future];
      const next    = future.shift()!;
      const past    = [...state.past, state.fields].slice(-EDITOR_HISTORY_LIMIT);
      return { ...state, past, future, fields: next, saveState: "unsaved-changes", validation: null };
    }

    case "COPY":
      return {
        ...state,
        clipboard: state.fields.filter(f => state.selectedFieldIds.includes(f.id)),
      };

    case "PASTE": {
      if (state.clipboard.length === 0) return state;
      const offset = 0.04;
      const newFields = state.clipboard.map(f => withDefaultAssignee({
        ...f,
        id:         makeFieldId(),
        documentId: action.documentId,
        pageId:     action.pageId,
        rect:       clampRect(clampMoveRect({
          ...f.rect,
          x: Math.min(1 - f.rect.width,  f.rect.x + offset),
          y: Math.min(1 - f.rect.height, f.rect.y + offset),
        }), f.type, rotationOf(f), pageAspect(state.documents, action.documentId, action.pageId)),
        // A pasted field is a new field, not one more linked copy: moving it
        // must not move the field it was copied from.
        copyGroup:  null,
        demonstrationOnly: true as const,
      }, action.people));
      const hist = pushHistory(state, [...state.fields, ...newFields]);
      return {
        ...state, ...hist,
        fields:          [...state.fields, ...newFields],
        selectedFieldIds: newFields.map(f => f.id),
        saveState:       "unsaved-changes",
        validation:      null,
      };
    }

    case "SET_VALIDATION":
      return { ...state, validation: action.validation, saveState: "saved-in-session" };

    case "SET_FILTER":
      return { ...state, participantFilter: action.participantId };

    case "TOGGLE_LIST":
      return { ...state, showFieldList: !state.showFieldList, showValidation: false };

    case "TOGGLE_VALIDATION":
      return { ...state, showValidation: !state.showValidation, showFieldList: false };

    case "SET_SAVE_STATE":
      return { ...state, saveState: action.saveState };

    case "SYNC_REAL_PAGES": {
      const target = state.documents.find(doc => doc.id === action.documentId);
      if (target === undefined) return state;

      const countOnly = action.aspectRatios.length === 0;
      const sameCount = target.pageCount === action.pageCount;
      const sameShape = countOnly || target.pages.every(
        (page, index) => page.aspectRatio === action.aspectRatios[index]);
      // Verified means the page SHAPES came from the file too; a count alone
      // leaves them a guess, and auto-placement waits for the real ones.
      const alreadyVerified = state.verifiedDocumentIds.includes(action.documentId);
      const verifiedDocumentIds = alreadyVerified || countOnly
        ? state.verifiedDocumentIds
        : [...state.verifiedDocumentIds, action.documentId];
      // Identical is the COMMON case — every re-render of a loaded document
      // reaches here. Returning the same state keeps React from looping.
      if (sameCount && sameShape) {
        return verifiedDocumentIds === state.verifiedDocumentIds ? state : { ...state, verifiedDocumentIds };
      }

      // Ids are rebuilt with the same deterministic scheme the initial pages
      // used, so a page that survives the correction keeps its id — and with
      // it, every field already placed on that page and the current page
      // selection. Only pages that genuinely no longer exist are lost.
      const pages = Array.from({ length: action.pageCount }, (_, index) => ({
        id: editorPageId(action.documentId, index + 1),
        documentId: action.documentId,
        pageNumber: index + 1,
        aspectRatio: action.aspectRatios[index] ?? target.pages[index]?.aspectRatio ?? 595 / 842,
        label: `Page ${String(index + 1)}`,
      }));

      const documents = state.documents.map(doc =>
        doc.id === action.documentId
          ? { ...doc, pageCount: action.pageCount, pages }
          : doc);

      // A field on a page the document does not have could never be saved —
      // the backend validates `pageNumber` against the artifact's real page
      // count and refuses it. Dropping it here is what turns an unexplainable
      // save failure into a page that simply is not offered.
      const livePageIds = new Set(pages.map(page => page.id));
      const fields = state.fields.filter(
        field => field.documentId !== action.documentId || livePageIds.has(field.pageId));

      const currentPageStillExists =
        state.currentPageId !== null && livePageIds.has(state.currentPageId);
      const belongsToTarget = state.currentDocumentId === action.documentId;

      return {
        ...state,
        documents,
        fields,
        verifiedDocumentIds,
        selectedFieldIds: state.selectedFieldIds.filter(
          id => fields.some(field => field.id === id)),
        currentPageId: belongsToTarget && !currentPageStillExists
          ? (pages[0]?.id ?? null)
          : state.currentPageId,
      };
    }

    case "ADD_FIELDS": {
      if (action.fields.length === 0) return state;
      const next = [...state.fields];
      for (const f of action.fields) {
        const maxLayer = next
          .filter(o => o.documentId === f.documentId && o.pageId === f.pageId)
          .reduce((m, o) => Math.max(m, o.layer), 0);
        next.push({ ...f, layer: maxLayer + 1 });
      }
      return {
        ...state,
        ...pushHistory(state, next),
        fields: next,
        saveState: "unsaved-changes",
        validation: null,
        selectedFieldIds: action.select ? action.fields.map(f => f.id) : state.selectedFieldIds,
      };
    }

    case "SYNC_DOCUMENTS": {
      const documents = action.documents;
      const livePages = new Set(documents.flatMap(d => d.pages.map(p => `${d.id}__${p.id}`)));
      const fields = state.fields.filter(f => livePages.has(`${f.documentId}__${f.pageId}`));
      const docStillThere = documents.find(d => d.id === state.currentDocumentId);
      const currentDoc = docStillThere ?? documents[0] ?? null;
      const pageStillThere = docStillThere?.pages.some(p => p.id === state.currentPageId) ?? false;
      return {
        ...state,
        documents,
        fields,
        // A replaced file must be re-read before its page list is trusted.
        verifiedDocumentIds: [],
        currentDocumentId: currentDoc?.id ?? null,
        currentPageId: pageStillThere ? state.currentPageId : (currentDoc?.pages[0]?.id ?? null),
        selectedFieldIds: state.selectedFieldIds.filter(id => fields.some(f => f.id === id)),
        validation: null,
      };
    }

    case "DISCARD":
      return { ...INITIAL, loadState: "ready" };

    default:
      return state;
  }
}

// ── Context interface ─────────────────────────────────────────────────────────

interface FieldEditorContextValue {
  // State
  loadState:            EditorLoadState;
  errorMessage:         string | null;
  documents:            EditorDocument[];
  currentDocumentId:    EditorDocumentId | null;
  currentPageId:        EditorPageId | null;
  fields:               FieldDefinition[];
  selectedFieldIds:     FieldId[];
  selectedField:        FieldDefinition | null;
  currentPageFields:    FieldDefinition[];
  mode:                 EditorMode;
  pendingFieldType:     FieldType | null;
  /** The participant the next placed field is for, while placing for one. */
  placingFor:           string | null;
  zoom:                 number;
  showFieldList:        boolean;
  showValidation:       boolean;
  saveState:            EditorSaveState;
  validation:           FieldPlacementValidation | null;
  clipboard:            FieldDefinition[];
  participantFilter:    string | null;
  canUndo:              boolean;
  canRedo:              boolean;
  participantIdentities: ParticipantEditorIdentity[];

  // Document navigation
  setDocument: (id: EditorDocumentId) => void;
  setPage:     (id: EditorPageId) => void;

  // Mode
  setMode:           (mode: EditorMode)              => void;
  setPendingField:   (type: FieldType | null)         => void;
  /**
   * Starts placing a field for one participant: the palette shows what they
   * can fill, the sender picks a type and clicks the page, and that field is
   * assigned to them. Ends after one placement, or on stopPlacingFor.
   */
  startPlacingFor:   (participantId: string)          => void;
  stopPlacingFor:    ()                               => void;
  setZoom:           (zoom: number)                   => void;

  // Selection
  selectFields:    (ids: FieldId[])  => void;
  clearSelection:  ()                => void;

  // Field operations (all create undo entries)
  addField:       (partial: Omit<FieldDefinition, "id" | "layer">) => FieldDefinition;
  /** Adds several fields as one undoable change. Safe to call with many. */
  addFields:      (partials: Omit<FieldDefinition, "id" | "layer">[], opts?: { select?: boolean }) => FieldDefinition[];
  /** Documents whose page list has been read from the real file. */
  verifiedDocumentIds: EditorDocumentId[];
  /** Re-derives the document list after the draft's files changed. */
  syncDocuments: (draftId: string, draft: PreparationDraft) => void;
  // Moving, resizing, updating and aligning a field carries the change onto
  // its linked copies on other pages (135), in the same undo step.
  moveField:      (fieldId: FieldId, rect: NormalizedRect)         => void;
  resizeField:    (fieldId: FieldId, handle: ResizeHandle, dx: number, dy: number) => void;
  updateField:    (fieldId: FieldId, patch: Partial<FieldDefinition>) => void;
  /**
   * Deletes the fields. `withCopies` also deletes their linked copies on
   * other pages; without it only the given fields go, and the copies stay.
   */
  deleteFields:   (ids: FieldId[], opts?: { withCopies?: boolean }) => void;
  duplicateField: (fieldId: FieldId) => FieldDefinition | null;
  reorderLayer:   (fieldId: FieldId, action: "bring-forward" | "send-backward" | "bring-to-front" | "send-to-back") => void;
  alignFields:    (ids: FieldId[], alignment: "left" | "center-h" | "right" | "top" | "center-v" | "bottom") => void;
  /**
   * 135. Turns each field to `target`, or without one a quarter turn on:
   * upright → reads bottom to top → reads top to bottom → upright. Fields
   * somebody types into stay upright. Linked copies turn with their field.
   */
  rotateFields:   (ids: FieldId[], target?: FieldRotation) => void;
  /**
   * 135. Makes each field appear on exactly these pages of its document, at
   * the same position, as linked copies: adds a copy on each chosen page that
   * has none and removes copies from pages left out. A field's own page keeps
   * it whether chosen or not. Nothing changes when the result would break the
   * field limit — `error` then says why.
   */
  placeOnPages:   (ids: FieldId[], pageIds: readonly EditorPageId[]) => PlaceOnPagesResult;
  /** 135. Frees fields from their copy groups; the other copies stay linked. */
  unlinkCopies:   (ids: FieldId[]) => void;
  /**
   * Unlinks every copy of these fields: all the members of their copy groups
   * become independent fields, each where it is. One undo step.
   */
  unlinkAllCopies: (ids: FieldId[]) => void;

  // Clipboard
  copySelected: () => void;
  paste:        () => void;

  // Undo/redo
  undo: () => void;
  redo: () => void;

  // Validation
  runValidation: (draft: PreparationDraft) => FieldPlacementValidation;

  // Filters
  setParticipantFilter: (id: string | null) => void;
  toggleFieldList:      () => void;
  toggleValidation:     () => void;

  // Lifecycle
  initialize:  (draftId: string, draft: PreparationDraft) => void;
  loadRealFields: (fields: FieldDefinition[]) => void;
  /**
   * Corrects a document's page list once the real PDF has been read.
   *
   * Safe to call on every render: identical input returns the same state, so
   * it does not loop.
   */
  syncRealPages: (
    documentId: EditorDocumentId,
    pageCount: number,
    /** WIDTH / HEIGHT per page — the same direction as `EditorPage.aspectRatio`. */
    aspectRatios: readonly number[],
  ) => void;
  discard:     (draftId: string) => void;
}

// ── Provider ──────────────────────────────────────────────────────────────────

const FieldEditorContext = createContext<FieldEditorContextValue | null>(null);

export function useFieldEditor(): FieldEditorContextValue {
  const ctx = useContext(FieldEditorContext);
  if (!ctx) throw new Error("useFieldEditor must be used inside FieldEditorProvider");
  return ctx;
}

interface ProviderProps {
  children:     React.ReactNode;
  participants: { id: string; name: string; role: string }[];
}

export function FieldEditorProvider({ children, participants }: ProviderProps) {
  const [state, dispatch] = useReducer(reducer, INITIAL);

  // Derived: participant identities
  const participantIdentities = useMemo(() =>
    participants.map((p, i) => buildParticipantIdentity(p.id, i, p.name, p.role as import("../models/prepare").PrepParticipantRole)),
    [participants],
  );

  // Who a new field may go to — see withDefaultAssignee.
  const people: AssignablePeople = useMemo(() =>
    participants.map(p => ({ id: p.id, role: p.role as PrepParticipantRole })),
    [participants],
  );

  // Derived: selected field
  const selectedField = useMemo(() =>
    state.selectedFieldIds.length === 1
      ? (state.fields.find(f => f.id === state.selectedFieldIds[0]) ?? null)
      : null,
    [state.fields, state.selectedFieldIds],
  );

  // Derived: current page fields (sorted by layer)
  const currentPageFields = useMemo(() =>
    state.fields
      .filter(f => f.documentId === state.currentDocumentId && f.pageId === state.currentPageId)
      .sort((a, b) => a.layer - b.layer),
    [state.fields, state.currentDocumentId, state.currentPageId],
  );

  // ── Helpers ──────────────────────────────────────────────────────────────────

  const commitFields = useCallback((fields: FieldDefinition[], desc: string) => {
    dispatch({ type: "COMMIT_FIELDS", fields, historyDesc: desc });
  }, []);

  // ── Public API ────────────────────────────────────────────────────────────────

  const syncRealPages = useCallback((
    documentId: EditorDocumentId,
    pageCount: number,
    aspectRatios: readonly number[],
  ) => {
    dispatch({ type: "SYNC_REAL_PAGES", documentId, pageCount, aspectRatios });
  }, []);

  const initialize = useCallback((draftId: string, draft: PreparationDraft) => {
    if (!draft) { dispatch({ type: "INIT_NO_DRAFT" }); return; }
    try {
      const session = fieldEditorService.initializeEditor(draftId, draft);
      dispatch({ type: "INIT_OK", documents: session.documents, fields: session.fields });
    } catch {
      dispatch({ type: "INIT_ERROR", message: "Unable to initialize the field editor." });
    }
  }, []);

  // Real-backend only: replaces the current field set with what was loaded
  // from the backend (see FieldsPage.tsx). A full replace, like every other
  // field mutation (COMMIT_FIELDS), but immediately marked "saved-in-session"
  // rather than "unsaved-changes" — these fields did not just get edited,
  // they're exactly what the backend already has.
  const loadRealFields = useCallback((fields: FieldDefinition[]) => {
    dispatch({ type: "COMMIT_FIELDS", fields, historyDesc: "Loaded from server" });
    dispatch({ type: "SET_SAVE_STATE", saveState: fields.length > 0 ? "saved-in-session" : "idle" });
  }, []);

  const discard = useCallback((draftId: string) => {
    fieldEditorService.clearSession(draftId);
    dispatch({ type: "DISCARD" });
  }, []);

  const setDocument   = useCallback((id: EditorDocumentId)  => dispatch({ type: "SET_DOCUMENT", documentId: id }), []);
  const setPage       = useCallback((id: EditorPageId)       => dispatch({ type: "SET_PAGE",     pageId: id }), []);
  const setMode       = useCallback((mode: EditorMode)       => dispatch({ type: "SET_MODE",     mode }), []);
  const setPendingField = useCallback((ft: FieldType | null) => dispatch({ type: "SET_PENDING",  fieldType: ft }), []);
  const startPlacingFor = useCallback((participantId: string) => dispatch({ type: "START_PLACING_FOR", participantId }), []);
  const stopPlacingFor  = useCallback(() => dispatch({ type: "STOP_PLACING_FOR" }), []);
  const setZoom       = useCallback((zoom: number)           => dispatch({ type: "SET_ZOOM",     zoom }), []);
  const selectFields  = useCallback((ids: FieldId[])         => dispatch({ type: "SELECT",       fieldIds: ids }), []);
  const clearSelection = useCallback(()                      => dispatch({ type: "CLEAR_SELECT" }), []);
  const undo          = useCallback(()                       => dispatch({ type: "UNDO" }), []);
  const redo          = useCallback(()                       => dispatch({ type: "REDO" }), []);
  const copySelected  = useCallback(()                       => dispatch({ type: "COPY" }), []);
  const toggleFieldList   = useCallback(() => dispatch({ type: "TOGGLE_LIST" }), []);
  const toggleValidation  = useCallback(() => dispatch({ type: "TOGGLE_VALIDATION" }), []);
  const setParticipantFilter = useCallback((id: string | null) => dispatch({ type: "SET_FILTER", participantId: id }), []);

  const paste = useCallback(() => {
    if (!state.currentDocumentId || !state.currentPageId) return;
    dispatch({ type: "PASTE", documentId: state.currentDocumentId, pageId: state.currentPageId, people });
  }, [state.currentDocumentId, state.currentPageId, people]);

  /** A box clamped to its field's type, orientation and page shape. */
  const clampForField = useCallback((
    field: Pick<FieldDefinition, "type" | "documentId" | "pageId" | "rotation">,
    rect: NormalizedRect,
  ): NormalizedRect =>
    clampRect(rect, field.type, rotationOf(field), pageAspect(state.documents, field.documentId, field.pageId)),
  [state.documents]);

  const addField = useCallback((partial: Omit<FieldDefinition, "id" | "layer">): FieldDefinition => {
    const onPage   = state.fields.filter(f => f.documentId === partial.documentId && f.pageId === partial.pageId);
    const maxLayer = onPage.reduce((m, f) => Math.max(m, f.layer), 0);
    const field: FieldDefinition = withDefaultAssignee({
      ...partial,
      id:    makeFieldId(),
      layer: maxLayer + 1,
      rect:  clampForField(partial, partial.rect),
      demonstrationOnly: true,
    }, people);
    commitFields([...state.fields, field], `Add ${field.type} field`);
    dispatch({ type: "SELECT", fieldIds: [field.id] });
    return field;
  }, [state.fields, commitFields, clampForField, people]);

  const addFields = useCallback((
    partials: Omit<FieldDefinition, "id" | "layer">[],
    opts?: { select?: boolean },
  ): FieldDefinition[] => {
    const built: FieldDefinition[] = partials.map(p => withDefaultAssignee({
      ...p,
      id:    makeFieldId(),
      // Provisional; the reducer layers each one against the live state.
      layer: 0,
      rect:  clampForField(p, p.rect),
    }, people));
    dispatch({ type: "ADD_FIELDS", fields: built, select: opts?.select ?? false });
    return built;
  }, [clampForField, people]);

  const syncDocuments = useCallback((draftId: string, draft: PreparationDraft) => {
    try {
      const session = fieldEditorService.initializeEditor(draftId, draft);
      dispatch({ type: "SYNC_DOCUMENTS", documents: session.documents });
    } catch {
      dispatch({ type: "INIT_ERROR", message: "Unable to refresh the documents in the field editor." });
    }
  }, []);

  /**
   * The field list with `changed` swapped in, and each change carried onto
   * the changed field's linked copies — one list, so one undo step.
   */
  const withChanges = useCallback((changed: readonly FieldDefinition[]): FieldDefinition[] => {
    const byId = new Map(changed.map(f => [f.id, f]));
    const swapped = state.fields.map(f => byId.get(f.id) ?? f);
    return propagateToCopies(swapped, changed, SHARED_COPY_KEYS);
  }, [state.fields]);

  const moveField = useCallback((fieldId: FieldId, newRect: NormalizedRect) => {
    const field = state.fields.find(f => f.id === fieldId);
    if (!field) return;
    const updated = { ...field, rect: clampMoveRect(newRect) };
    commitFields(withChanges([updated]), "Move field");
  }, [state.fields, commitFields, withChanges]);

  const resizeField = useCallback((fieldId: FieldId, handle: ResizeHandle, dx: number, dy: number) => {
    const field = state.fields.find(f => f.id === fieldId);
    if (!field) return;
    const newRect = applyResizeDelta(field.rect, handle, dx, dy, field.type,
      rotationOf(field), pageAspect(state.documents, field.documentId, field.pageId));
    commitFields(withChanges([{ ...field, rect: newRect }]), "Resize field");
  }, [state.fields, state.documents, commitFields, withChanges]);

  const updateField = useCallback((fieldId: FieldId, patch: Partial<FieldDefinition>) => {
    const field = state.fields.find(f => f.id === fieldId);
    if (!field) return;
    let updated = { ...field, ...patch, id: fieldId, demonstrationOnly: true as const };
    if (patch.rect) updated = { ...updated, rect: clampForField(updated, patch.rect) };
    commitFields(withChanges([updated]), "Update field");
  }, [state.fields, commitFields, clampForField, withChanges]);

  const deleteFields = useCallback((ids: FieldId[], opts?: { withCopies?: boolean }) => {
    // Without `withCopies` a delete takes this page's copy only — the
    // keyboard's Delete never reaches pages the sender is not looking at.
    const doomed    = new Set(opts?.withCopies ? idsWithCopies(state.fields, ids) : ids);
    const newFields = dissolveLoneGroups(state.fields.filter(f => !doomed.has(f.id)));
    commitFields(newFields, `Delete ${doomed.size} field${doomed.size !== 1 ? "s" : ""}`);
    dispatch({ type: "CLEAR_SELECT" });
  }, [state.fields, commitFields]);

  const duplicateField = useCallback((fieldId: FieldId): FieldDefinition | null => {
    const orig = state.fields.find(f => f.id === fieldId);
    if (!orig) return null;
    const offset  = 0.03;
    const newRect = clampForField(orig, {
      ...orig.rect,
      x: Math.min(1 - orig.rect.width,  orig.rect.x + offset),
      y: Math.min(1 - orig.rect.height, orig.rect.y + offset),
    });
    // A duplicate is a new field on this page, not another linked copy.
    const dup: FieldDefinition = withDefaultAssignee(
      { ...orig, id: makeFieldId(), rect: newRect, layer: orig.layer + 1, copyGroup: null }, people);
    const newFields = [...state.fields, dup];
    commitFields(newFields, "Duplicate field");
    dispatch({ type: "SELECT", fieldIds: [dup.id] });
    return dup;
  }, [state.fields, commitFields, clampForField, people]);

  const rotateFields = useCallback((ids: FieldId[], target?: FieldRotation) => {
    const idSet = new Set(ids);
    // One member per copy group: the others follow it rather than turning
    // a second time.
    const groups = new Set<string>();
    const changed: FieldDefinition[] = [];
    for (const field of state.fields) {
      if (!idSet.has(field.id) || !mayRotateFieldType(field.type)) continue;
      if (field.copyGroup) {
        const key = `${field.documentId}\u0000${field.copyGroup}`;
        if (groups.has(key)) continue;
        groups.add(key);
      }
      const from = rotationOf(field);
      const to   = target ?? nextRotation(from);
      if (to === from) continue;
      const ar   = pageAspect(state.documents, field.documentId, field.pageId);
      // On or off its side, the box swaps width and height about its centre;
      // from reading up to reading down it stays where it is.
      const rect = (from === 0) !== (to === 0) ? quarterTurnRect(field.rect, ar) : field.rect;
      changed.push(withRotation({ ...field, rect: clampRect(rect, field.type, to, ar) }, to));
    }
    if (changed.length === 0) return;
    commitFields(withChanges(changed), changed.length === 1 ? "Turn field" : `Turn ${String(changed.length)} fields`);
  }, [state.fields, state.documents, commitFields, withChanges]);

  const placeOnPages = useCallback((ids: FieldId[], targetPageIds: readonly EditorPageId[]): PlaceOnPagesResult => {
    const wanted = new Set(targetPageIds);
    let list = state.fields;
    let added = 0;
    let removed = 0;
    // Page ids belong to one document; a source only ever gets copies on its own.
    for (const doc of state.documents) {
      const sources = ids.filter(id => list.some(f => f.id === id && f.documentId === doc.id));
      if (sources.length === 0) continue;
      const pages = new Set(doc.pages.map(p => p.id).filter(id => wanted.has(id)));
      const result = applyPageCoverage(list, sources, pages, (source, pageId, copyGroup) => ({
        ...source,
        id: makeFieldId(),
        pageId,
        copyGroup,
        demonstrationOnly: true,
      }));
      list = result.fields;
      added += result.added;
      removed += result.removed;
    }
    if (added === 0 && removed === 0) return { added: 0, removed: 0 };

    for (const [documentId, count] of fieldCountsByDocument(list)) {
      if (count <= MAX_FIELDS_PER_DOCUMENT) continue;
      const name = state.documents.find(d => d.id === documentId)?.displayName ?? "This document";
      return {
        added: 0, removed: 0,
        error: `${name} would have ${String(count)} fields. One document can hold up to ${String(MAX_FIELDS_PER_DOCUMENT)}.`,
      };
    }
    commitFields(list, added > 0 ? "Place on other pages" : "Remove copies from pages");
    return { added, removed };
  }, [state.fields, state.documents, commitFields]);

  const unlinkCopies = useCallback((ids: FieldId[]) => {
    const idSet = new Set(ids);
    if (!state.fields.some(f => idSet.has(f.id) && f.copyGroup)) return;
    const freed = state.fields.map(f => (idSet.has(f.id) && f.copyGroup ? { ...f, copyGroup: null } : f));
    commitFields(dissolveLoneGroups(freed), "Unlink copy");
  }, [state.fields, commitFields]);

  const unlinkAllCopiesOf = useCallback((ids: FieldId[]) => {
    const idSet = new Set(ids);
    const sources = state.fields.filter(f => idSet.has(f.id) && f.copyGroup);
    if (sources.length === 0) return;
    commitFields(unlinkAllCopies(state.fields, sources), "Unlink all fields");
  }, [state.fields, commitFields]);

  const reorderLayer = useCallback((
    fieldId: FieldId,
    action:  "bring-forward" | "send-backward" | "bring-to-front" | "send-to-back",
  ) => {
    const field = state.fields.find(f => f.id === fieldId);
    if (!field) return;
    const pageFields = state.fields.filter(
      f => f.documentId === field.documentId && f.pageId === field.pageId,
    );
    const sorted = [...pageFields].sort((a, b) => a.layer - b.layer);
    const myIdx  = sorted.findIndex(f => f.id === fieldId);
    const newMap = new Map(sorted.map((f, i) => [f.id, i + 1]));
    if (action === "bring-to-front") newMap.set(fieldId, sorted.length + 10);
    if (action === "send-to-back")   newMap.set(fieldId, 0);
    if (action === "bring-forward" && myIdx < sorted.length - 1) {
      const next = sorted[myIdx + 1]!;
      const la   = newMap.get(fieldId) ?? myIdx + 1;
      const lb   = newMap.get(next.id) ?? myIdx + 2;
      newMap.set(fieldId, lb);
      newMap.set(next.id, la);
    }
    if (action === "send-backward" && myIdx > 0) {
      const prev = sorted[myIdx - 1]!;
      const la   = newMap.get(fieldId) ?? myIdx + 1;
      const lb   = newMap.get(prev.id) ?? myIdx;
      newMap.set(fieldId, lb);
      newMap.set(prev.id, la);
    }
    const newFields = state.fields.map(f => {
      const nl = newMap.get(f.id);
      return nl !== undefined ? { ...f, layer: nl } : f;
    });
    commitFields(newFields, "Reorder field layer");
  }, [state.fields, commitFields]);

  const alignFields = useCallback((ids: FieldId[], alignment: "left" | "center-h" | "right" | "top" | "center-v" | "bottom") => {
    if (ids.length < 2) return;
    const targets = state.fields.filter(f => ids.includes(f.id));
    if (targets.length < 2) return;

    const refLeft   = Math.min(...targets.map(f => f.rect.x));
    const refRight  = Math.max(...targets.map(f => f.rect.x + f.rect.width));
    const refCenterH = (refLeft + refRight) / 2;
    const refTop    = Math.min(...targets.map(f => f.rect.y));
    const refBottom = Math.max(...targets.map(f => f.rect.y + f.rect.height));
    const refCenterV = (refTop + refBottom) / 2;

    const aligned = targets.map(f => {
      let x = f.rect.x, y = f.rect.y;
      if (alignment === "left")     x = refLeft;
      if (alignment === "center-h") x = refCenterH - f.rect.width / 2;
      if (alignment === "right")    x = refRight - f.rect.width;
      if (alignment === "top")      y = refTop;
      if (alignment === "center-v") y = refCenterV - f.rect.height / 2;
      if (alignment === "bottom")   y = refBottom - f.rect.height;
      return { ...f, rect: clampMoveRect({ ...f.rect, x, y }) };
    });
    commitFields(withChanges(aligned), `Align fields (${alignment})`);
  }, [state.fields, commitFields, withChanges]);

  const runValidation = useCallback((draft: PreparationDraft): FieldPlacementValidation => {
    // Pass in-memory fields directly so the service validates the live state
    const validation = fieldEditorService.validateFieldPlacement(draft.id, draft, state.fields);
    dispatch({ type: "SET_VALIDATION", validation });
    return validation;
  }, [state.fields]);

  const value: FieldEditorContextValue = {
    loadState:            state.loadState,
    errorMessage:         state.errorMessage,
    documents:            state.documents,
    currentDocumentId:    state.currentDocumentId,
    currentPageId:        state.currentPageId,
    fields:               state.fields,
    selectedFieldIds:     state.selectedFieldIds,
    selectedField,
    currentPageFields,
    mode:                 state.mode,
    pendingFieldType:     state.pendingFieldType,
    placingFor:           state.placingFor,
    zoom:                 state.zoom,
    showFieldList:        state.showFieldList,
    showValidation:       state.showValidation,
    saveState:            state.saveState,
    validation:           state.validation,
    clipboard:            state.clipboard,
    participantFilter:    state.participantFilter,
    canUndo:              state.past.length > 0,
    canRedo:              state.future.length > 0,
    participantIdentities,
    setDocument,
    setPage,
    setMode,
    setPendingField,
    startPlacingFor,
    stopPlacingFor,
    setZoom,
    selectFields,
    clearSelection,
    addField,
    addFields,
    verifiedDocumentIds:  state.verifiedDocumentIds,
    syncDocuments,
    moveField,
    resizeField,
    updateField,
    deleteFields,
    duplicateField,
    reorderLayer,
    alignFields,
    rotateFields,
    placeOnPages,
    unlinkCopies,
    unlinkAllCopies: unlinkAllCopiesOf,
    copySelected,
    paste,
    undo,
    redo,
    runValidation,
    setParticipantFilter,
    toggleFieldList,
    toggleValidation,
    initialize,
    syncRealPages,
    loadRealFields,
    discard,
  };

  return (
    <FieldEditorContext.Provider value={value}>
      {children}
    </FieldEditorContext.Provider>
  );
}
