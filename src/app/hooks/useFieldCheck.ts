// The live "Check fields" result for the Place Fields editor.
//
// Recomputed whenever a field, a page or the draft changes, so the toolbar's
// count, the Check fields panel and the Continue gate always give the same
// answer and none of them can show a stale one. The editor's own
// `validation` state is cleared on every edit and only refilled on request,
// which is why the old panel flashed "Run validation to see results." after
// each fix.

import { useCallback, useMemo, useState } from "react";
import { useFieldEditor } from "../context/FieldEditorContext";
import { usePrepare } from "../context/PrepareContext";
import type { FieldDefinition, FieldId } from "../models/field-editor";
import { USE_REAL_BACKEND } from "../services/backend-flag";
import { fieldEditorService } from "../services/mock/field-editor.service";
import { computeBackendFieldIssues } from "../services/prepare/field-autofix";
import {
  buildFieldCheck, mergeCheckDisplay, EMPTY_CHECK_DISPLAY,
  type CheckDisplay, type CheckItem, type FieldCheck,
} from "../services/prepare/field-check";

const NOTHING_TO_CHECK: FieldCheck = {
  groups: [], optional: [], mustFixCount: 0, optionalCount: 0, unsaved: false, firstProblem: null,
};

export function useFieldCheck(): FieldCheck {
  const { fields, documents } = useFieldEditor();
  const { draft } = usePrepare();
  return useMemo(() => {
    if (!draft) return NOTHING_TO_CHECK;
    const validation = fieldEditorService.validateFieldPlacement(draft.id, draft, fields);
    const backendIssues = USE_REAL_BACKEND ? computeBackendFieldIssues(fields) : [];
    return buildFieldCheck({ validation, backendIssues, fields, participants: draft.participants, documents });
  }, [draft, fields, documents]);
}

/**
 * What the open panel lists: the live check, with every line fixed since the
 * panel opened kept in its place and ticked. Starts afresh each time the panel
 * opens. Held by the page rather than the panel, so the ticks survive the
 * panel making way for the field palette while a field is placed for someone.
 */
export function useCheckDisplay(check: FieldCheck, open: boolean): CheckDisplay {
  const [shown, setShown] = useState<{ check: FieldCheck; display: CheckDisplay } | null>(null);
  // Adjusting state while rendering, React's own pattern for "remember what
  // the previous render saw": no effect, so no frame shows a stale list.
  if (!open) {
    if (shown !== null) setShown(null);
    return EMPTY_CHECK_DISPLAY;
  }
  if (shown === null || shown.check !== check) {
    const display = mergeCheckDisplay(shown?.display ?? EMPTY_CHECK_DISPLAY, check);
    setShown({ check, display });
    return display;
  }
  return shown.display;
}

/** Scrolls a field on the open page into view, once it has rendered there. */
function scrollFieldIntoView(fieldId: FieldId): void {
  if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") return;
  // Two frames: the page switch renders first, then the field is there.
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      const element = Array.from(document.querySelectorAll("[data-field-id]"))
        .find(el => el.getAttribute("data-field-id") === fieldId);
      if (element instanceof HTMLElement && typeof element.scrollIntoView === "function") {
        element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
      }
    });
  });
}

/**
 * Shows the sender what a Check fields line is about: opens its page and
 * selects its field, so it is highlighted on the canvas. A field with copies
 * shows the copy on the page already open, so the view doesn't jump; an
 * overlap selects both fields. A line about a document opens that document.
 */
export function useRevealCheckItem(): (item: CheckItem) => void {
  const { fields, currentPageId, setDocument, setPage, selectFields } = useFieldEditor();
  return useCallback((item: CheckItem) => {
    const targets = item.fieldIds
      .map(id => fields.find(f => f.id === id))
      .filter((f): f is FieldDefinition => f !== undefined);
    const first = targets[0];
    if (!first) {
      if (item.documentId) setDocument(item.documentId);
      return;
    }
    if (item.action === "show-both") {
      setDocument(first.documentId);
      setPage(first.pageId);
      selectFields(targets.filter(f => f.pageId === first.pageId).map(f => f.id));
      scrollFieldIntoView(first.id);
      return;
    }
    const target = targets.find(f => f.pageId === currentPageId) ?? first;
    setDocument(target.documentId);
    setPage(target.pageId);
    selectFields([target.id]);
    scrollFieldIntoView(target.id);
  }, [fields, currentPageId, setDocument, setPage, selectFields]);
}
