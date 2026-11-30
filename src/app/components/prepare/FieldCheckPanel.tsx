// The Place Fields "Check fields" panel.
//
// Lists what stands between the document and sending, in short sentences,
// grouped by the person or the page each problem is about, with one clear
// button per line. A line ticks off where it is as soon as it is fixed. What
// it lists, and the wording, come from services/prepare/field-check (pure and
// unit-tested); this file only renders that and wires each button to the
// editor.

import { useId, type CSSProperties } from "react";
import { useNavigate } from "react-router";
import { Check, CircleAlert, FileText, Info, UserRound } from "lucide-react";
import { useFieldEditor } from "../../context/FieldEditorContext";
import { useRevealCheckItem } from "../../hooks/useFieldCheck";
import type { FieldDefinition } from "../../models/field-editor";
import { PREP_PARTICIPANT_ROLE_LABELS } from "../../models/prepare";
import { clampRectOntoPage, pushInsideSafeMargin } from "../../services/prepare/field-autofix";
import type {
  CheckDisplay, CheckItem, DisplayGroup, FieldCheck,
} from "../../services/prepare/field-check";
import { T, TONE, GF, TAP, useViewport } from "../system/design-system";

const SECTION_LABEL: CSSProperties = {
  ...GF, fontSize: 11, fontWeight: 700, color: T.silver,
  textTransform: "uppercase", letterSpacing: "0.05em",
};

export interface FieldCheckPanelProps {
  /** The live check: the counts and whether anything is unsaved. */
  readonly check: FieldCheck;
  /** What to list: the check plus the lines fixed since the panel opened. */
  readonly display: CheckDisplay;
  /** The same save Continue runs. */
  readonly onSaveNow: () => Promise<boolean>;
  readonly saving: boolean;
}

export function FieldCheckPanel({ check, display, onSaveNow, saving }: FieldCheckPanelProps) {
  const ready = check.mustFixCount === 0;
  const tone = ready ? TONE.success : TONE.danger;
  const nothingListed = display.groups.length === 0 && display.optional.length === 0;

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 12 }}>
      <div
        role="status"
        aria-live="polite"
        style={{ padding: "10px 12px", borderRadius: 8, background: tone.wash, border: `1px solid ${tone.edge}` }}
      >
        <div style={{ ...GF, display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 700, color: tone.fg }}>
          {ready ? <Check size={15} aria-hidden="true" /> : <CircleAlert size={15} aria-hidden="true" />}
          {ready
            ? "Fields are ready"
            : `${check.mustFixCount} ${check.mustFixCount === 1 ? "thing" : "things"} to fix before sending`}
        </div>
        <div style={{ ...GF, fontSize: 12, color: T.inkSoft, marginTop: 3, lineHeight: 1.45 }}>
          {ready && check.optionalCount === 0 && "Nothing here stops the document from being sent."}
          {ready && check.optionalCount > 0 && "Nothing here stops the document from being sent. A few things are worth a look."}
          {!ready && "Fix each line below; it ticks off as you go."}
        </div>
      </div>

      {check.unsaved && <UnsavedLine onSaveNow={onSaveNow} saving={saving} />}

      {display.groups.map(group => <GroupBlock key={group.key} group={group} quiet={false} />)}

      {display.optional.length > 0 && (
        <section aria-label="Optional" style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
          <div>
            <div style={SECTION_LABEL}>Optional · {check.optionalCount}</div>
            <div style={{ ...GF, fontSize: 11.5, color: T.silver, marginTop: 2, lineHeight: 1.45 }}>
              Worth a look. These never stop the document from being sent.
            </div>
          </div>
          {display.optional.map(group => <GroupBlock key={group.key} group={group} quiet />)}
        </section>
      )}

      {nothingListed && (
        <p style={{ ...GF, fontSize: 12, color: T.silver, margin: 0, lineHeight: 1.5 }}>
          Every field has someone to fill it in, sits on its page, and everyone has what they need.
        </p>
      )}
    </div>
  );
}

function UnsavedLine({ onSaveNow, saving }: { onSaveNow: () => Promise<boolean>; saving: boolean }) {
  const { isCompact } = useViewport();
  return (
    <div style={{
      ...GF, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap",
      padding: "9px 12px", borderRadius: 8, background: TONE.info.wash, border: `1px solid ${TONE.info.edge}`,
    }}>
      <Info size={15} color={TONE.info.fg} aria-hidden="true" style={{ flexShrink: 0 }} />
      <span style={{ flex: "1 1 140px", fontSize: 12, color: TONE.info.fg, lineHeight: 1.45 }}>
        Your latest changes are only in this browser. Continue saves them too.
      </span>
      <button
        type="button"
        onClick={() => { void onSaveNow(); }}
        disabled={saving}
        style={{ ...secondaryButton(isCompact), opacity: saving ? 0.6 : 1, cursor: saving ? "default" : "pointer" }}
      >
        {saving ? "Saving…" : "Save now"}
      </button>
    </div>
  );
}

function GroupBlock({ group, quiet }: { group: DisplayGroup; quiet: boolean }) {
  const Icon = group.kind === "person" ? UserRound : FileText;
  return (
    <section aria-label={group.title} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <h3 style={{ ...GF, display: "flex", alignItems: "center", gap: 6, margin: 0, fontSize: 12, fontWeight: 700, color: quiet ? T.inkSoft : T.ink }}>
        <Icon size={13} color={T.silver} aria-hidden="true" style={{ flexShrink: 0 }} />
        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{group.title}</span>
      </h3>
      {group.items.map(line => line.fixed
        ? <FixedLine key={line.item.key} item={line.item} />
        : <CheckLine key={line.item.key} item={line.item} quiet={quiet} />)}
    </section>
  );
}

function FixedLine({ item }: { item: CheckItem }) {
  return (
    <div style={{ ...GF, display: "flex", alignItems: "flex-start", gap: 7, padding: "6px 12px", fontSize: 12.5, lineHeight: 1.45 }}>
      <Check size={14} color={T.success} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
      <span style={{ color: T.silver, textDecoration: "line-through" }}>
        <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>Fixed: </span>
        {item.text}
      </span>
    </div>
  );
}

function CheckLine({ item, quiet }: { item: CheckItem; quiet: boolean }) {
  const { isCompact } = useViewport();
  const navigate = useNavigate();
  const reveal = useRevealCheckItem();
  const {
    fields, startPlacingFor, updateField, moveField, deleteFields, setDocument,
  } = useFieldEditor();
  const selectId = useId();

  const firstField = (): FieldDefinition | undefined => {
    const id = item.fieldIds[0];
    return id === undefined ? undefined : fields.find(f => f.id === id);
  };
  const deleteLabel = item.fieldIds.length > 1 ? `Delete all ${item.fieldIds.length} copies` : "Delete field";

  const run = () => {
    const field = firstField();
    switch (item.action) {
      case "place-for":
        if (item.participantId) startPlacingFor(item.participantId);
        return;
      case "move-onto-page":
        if (!field) return;
        // A field moves with its linked copies (135), so one move fixes them all.
        moveField(field.id, clampRectOntoPage(field.rect));
        reveal(item);
        return;
      case "move-inside-margin":
        if (!field) return;
        moveField(field.id, pushInsideSafeMargin(field.rect));
        reveal(item);
        return;
      case "make-optional":
        if (!field) return;
        updateField(field.id, { required: false });
        reveal(item);
        return;
      case "show-both":
        reveal(item);
        return;
      case "remove-field":
        deleteFields([...item.fieldIds], { withCopies: true });
        return;
      case "go-to-document":
        if (item.documentId) setDocument(item.documentId);
        return;
      case "go-to-documents-step":
        void navigate("/app/prepare/upload");
        return;
      case "choose-person":
        // Answered by the picker below, not a button.
        return;
    }
  };

  const assign = (participantId: string) => {
    const field = firstField();
    if (!field || participantId === "") return;
    // The person is shared by every linked copy, so one change assigns them
    // all. A template value left empty is cleared as well: a field with a
    // value is sent as that value and never to a person (field-sync), so
    // without this the choice would not survive saving.
    const emptyValue = typeof field.staticValue === "string" && field.staticValue.trim() === "";
    updateField(field.id, emptyValue ? { participantId, staticValue: null } : { participantId });
    reveal(item);
  };

  const revealable = item.fieldIds.length > 0;
  const textStyle: CSSProperties = {
    ...GF, fontSize: quiet ? 12.5 : 13, color: quiet ? T.inkSoft : T.ink, lineHeight: 1.45,
  };

  return (
    <div style={{
      display: "flex", flexDirection: "column", gap: 8,
      padding: "10px 12px", borderRadius: 8,
      background: quiet ? T.canvas : T.surface,
      border: `1px solid ${quiet ? T.border : T.borderStrong}`,
    }}>
      {revealable ? (
        <button
          type="button"
          onClick={() => { reveal(item); }}
          title="Show it on the page"
          style={{ ...textStyle, padding: 0, margin: 0, border: "none", background: "none", textAlign: "left", cursor: "pointer" }}
        >
          {item.text}
        </button>
      ) : (
        <p style={{ ...textStyle, margin: 0 }}>{item.text}</p>
      )}

      {item.action === "choose-person" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {(item.candidates?.length ?? 0) > 0 ? (
            <>
              <label htmlFor={selectId} style={{ ...GF, fontSize: 12, fontWeight: 600, color: T.inkSoft }}>
                {item.actionLabel}
              </label>
              <select
                id={selectId}
                value=""
                onChange={e => { assign(e.target.value); }}
                style={{
                  ...GF, width: "100%", minHeight: isCompact ? TAP : 34, padding: "0 8px",
                  fontSize: 13, color: T.ink, background: T.surface,
                  border: `1px solid ${T.borderStrong}`, borderRadius: 6,
                }}
              >
                <option value="" disabled>Choose…</option>
                {item.candidates?.map(c => (
                  <option key={c.id} value={c.id}>{c.name} ({PREP_PARTICIPANT_ROLE_LABELS[c.role]})</option>
                ))}
              </select>
            </>
          ) : (
            <p style={{ ...GF, fontSize: 12, color: T.inkSoft, margin: 0 }}>Nobody on this document can fill it in.</p>
          )}
          <button type="button" onClick={() => { deleteFields([...item.fieldIds], { withCopies: true }); }} style={quietDangerButton(isCompact)}>
            {deleteLabel}
          </button>
        </div>
      ) : (
        <div>
          <button
            type="button"
            onClick={run}
            style={item.action === "remove-field"
              ? dangerButton(isCompact)
              : quiet ? secondaryButton(isCompact) : primaryButton(isCompact)}
          >
            {item.actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Buttons ─────────────────────────────────────────────────────────────────

function baseButton(isCompact: boolean): CSSProperties {
  return {
    ...GF, display: "inline-flex", alignItems: "center", justifyContent: "center",
    minHeight: isCompact ? TAP : 32, padding: "0 12px", borderRadius: 6,
    fontSize: 12.5, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap",
  };
}

function primaryButton(isCompact: boolean): CSSProperties {
  return { ...baseButton(isCompact), border: `1px solid ${T.azure}`, background: T.azure, color: T.surface };
}

function secondaryButton(isCompact: boolean): CSSProperties {
  return { ...baseButton(isCompact), border: `1px solid ${T.borderStrong}`, background: T.surface, color: T.ink };
}

function dangerButton(isCompact: boolean): CSSProperties {
  return { ...baseButton(isCompact), border: `1px solid ${TONE.danger.edge}`, background: T.surface, color: T.danger };
}

function quietDangerButton(isCompact: boolean): CSSProperties {
  return {
    ...baseButton(isCompact), alignSelf: "flex-start", padding: "0 2px",
    border: "none", background: "none", color: T.danger, fontWeight: 600,
  };
}
