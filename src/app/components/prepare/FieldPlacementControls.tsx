// Placement controls both field editors share (135): which way a field reads,
// and which pages carry a linked copy of it.
//
// The preparation editor (FieldsPage) and the template editor
// (TemplateFieldsPage) keep their fields in different shapes, so these take
// plain values and callbacks and know nothing about either.
//
// The page picker sits INSIDE the properties panel rather than in a dialog:
// choosing pages is easier with the field still selected on the page beside
// it, and nothing about it needs to block the rest of the editor.

import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Type } from "lucide-react";
import type { FieldRotation } from "../../models/field-editor";
import { FIELD_ROTATIONS, ROTATION_LABELS } from "../../models/field-editor";
import { coverageChange, type FieldPageCoverage } from "../../services/prepare/field-copies";
import { T, GF } from "../system/design-system";

const SECTION_LABEL: CSSProperties = {
  ...GF, fontSize: 11, fontWeight: 700, color: T.silver,
  textTransform: "uppercase", letterSpacing: "0.05em",
};

const SHORT_LABEL: Record<FieldRotation, string> = {
  0: "Upright",
  90: "Bottom to top",
  270: "Top to bottom",
};

/** The glyph turned the way the text will read. */
const GLYPH_TURN: Record<FieldRotation, string> = {
  0: "none",
  90: "rotate(-90deg)",
  270: "rotate(90deg)",
};

// ── Orientation ─────────────────────────────────────────────────────────────

export interface OrientationControlProps {
  /** The current orientation; "mixed" when several selected fields differ. */
  readonly value: FieldRotation | "mixed";
  readonly onChange: (rotation: FieldRotation) => void;
  /** A line under the choices, e.g. that typed fields stay upright. */
  readonly hint?: string;
}

/**
 * Three choices, one checked, as a radio group: arrow keys move between
 * them, as they would in any radio group.
 */
export function OrientationControl({ value, onChange, hint }: OrientationControlProps) {
  const labelId = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const checkedIndex = value === "mixed" ? 0 : Math.max(0, FIELD_ROTATIONS.indexOf(value));

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = (index + step + FIELD_ROTATIONS.length) % FIELD_ROTATIONS.length;
    const rotation = FIELD_ROTATIONS[next];
    if (rotation === undefined) return;
    onChange(rotation);
    refs.current[next]?.focus();
  };

  return (
    <div style={{ marginBottom: 12 }}>
      <div id={labelId} style={{ ...SECTION_LABEL, marginBottom: 5 }}>Orientation</div>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}
      >
        {FIELD_ROTATIONS.map((rotation, index) => {
          const checked = value === rotation;
          return (
            <button
              key={rotation}
              ref={el => { refs.current[index] = el; }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={ROTATION_LABELS[rotation]}
              data-rotation={rotation}
              tabIndex={index === checkedIndex ? 0 : -1}
              onClick={() => { onChange(rotation); }}
              onKeyDown={event => { onKeyDown(event, index); }}
              style={{
                ...GF,
                display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                gap: 3, minHeight: 44, padding: "5px 2px",
                borderRadius: 6,
                border: `1px solid ${checked ? T.azure : T.borderStrong}`,
                background: checked ? T.azureWash : T.surface,
                color: checked ? T.azureDeep : T.ink,
                fontSize: 10.5, fontWeight: checked ? 700 : 500, lineHeight: 1.2,
                cursor: "pointer",
              }}
            >
              <Type size={14} strokeWidth={2} aria-hidden="true" style={{ transform: GLYPH_TURN[rotation] }} />
              <span>{SHORT_LABEL[rotation]}</span>
            </button>
          );
        })}
      </div>
      {hint !== undefined && (
        <div style={{ ...GF, fontSize: 10.5, lineHeight: 1.4, color: T.silver, marginTop: 5 }}>{hint}</div>
      )}
    </div>
  );
}

// ── Pages ───────────────────────────────────────────────────────────────────

export interface PickerPage {
  readonly id: string;
  readonly pageNumber: number;
}

export interface PlaceOnPagesOutcome {
  readonly added: number;
  readonly removed: number;
  /** Set when nothing changed, e.g. the field limit would be passed. */
  readonly error?: string;
}

type Preset = "all" | "all-but-last" | "choose";

function samePages(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}

export interface PlaceOnPagesPickerProps {
  /** The document's pages, in order. */
  readonly pages: readonly PickerPage[];
  /** One entry per selected field. */
  readonly coverage: readonly FieldPageCoverage[];
  /** Applies the chosen pages; the caller closes the picker on success. */
  readonly onApply: (pageIds: string[]) => PlaceOnPagesOutcome;
  readonly onCancel: () => void;
}

export function PlaceOnPagesPicker({ pages, coverage, onApply, onCancel }: PlaceOnPagesPickerProps) {
  const groupName = useId();
  const ownPages = useMemo(() => new Set(coverage.map(c => c.ownPageId)), [coverage]);
  const allPages = useMemo(() => new Set(pages.map(p => p.id)), [pages]);
  const allButLast = useMemo(() => {
    const set = new Set(pages.slice(0, Math.max(0, pages.length - 1)).map(p => p.id));
    for (const id of ownPages) set.add(id);
    return set;
  }, [pages, ownPages]);

  // A field with no copies yet is most often headed for every page; one that
  // already has copies opens on where they are, so Apply changes nothing
  // until the sender does.
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => {
    const linked = coverage.some(c => c.coveredPageIds.size > 1);
    if (!linked) return new Set(allPages);
    const union = new Set<string>(ownPages);
    for (const c of coverage) for (const id of c.coveredPageIds) union.add(id);
    return union;
  });
  const [preset, setPreset] = useState<Preset>(() =>
    samePages(chosen, allPages) ? "all" : pages.length >= 3 && samePages(chosen, allButLast) ? "all-but-last" : "choose");
  const [error, setError] = useState<string | null>(null);

  const { added, removed } = coverageChange(coverage, chosen);
  const unchanged = added === 0 && removed === 0;
  const onlyOwn = [...chosen].every(id => ownPages.has(id));

  const choosePreset = (next: Preset) => {
    setPreset(next);
    setError(null);
    if (next === "all") setChosen(new Set(allPages));
    if (next === "all-but-last") setChosen(new Set(allButLast));
  };

  const togglePage = (id: string) => {
    if (ownPages.has(id)) return;
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id); else next.add(id);
    setChosen(next);
    setPreset("choose");
    setError(null);
  };

  const apply = () => {
    const result = onApply(pages.map(p => p.id).filter(id => chosen.has(id)));
    if (result.error !== undefined) setError(result.error);
  };

  const summary = unchanged
    ? "No change yet."
    : added > 0 && removed > 0
      ? `Adds ${String(added)}, removes ${String(removed)}.`
      : added > 0
        ? `Adds ${String(added)} ${added === 1 ? "copy" : "copies"}.`
        : `Removes ${String(removed)} ${removed === 1 ? "copy" : "copies"}.`;

  const presets: { value: Preset; label: string }[] = [
    { value: "all", label: `Every page (${String(pages.length)})` },
    ...(pages.length >= 3
      ? [{ value: "all-but-last" as const, label: `Every page except the last (${String(pages.length - 1)})` }]
      : []),
    { value: "choose", label: "Choose pages" },
  ];

  return (
    <div
      data-testid="place-on-pages-picker"
      style={{ padding: "10px", border: `1px solid ${T.border}`, borderRadius: 8, background: T.canvas }}
    >
      <fieldset style={{ border: 0, padding: 0, margin: "0 0 8px", minWidth: 0 }}>
        <legend style={{ ...SECTION_LABEL, padding: 0, marginBottom: 4 }}>Place on</legend>
        {presets.map(option => (
          <label
            key={option.value}
            style={{ ...GF, display: "flex", alignItems: "center", gap: 8, minHeight: 30, fontSize: 12, color: T.ink, cursor: "pointer" }}
          >
            <input
              type="radio"
              name={groupName}
              checked={preset === option.value}
              onChange={() => { choosePreset(option.value); }}
            />
            {option.label}
          </label>
        ))}
      </fieldset>

      <div
        role="group"
        aria-label="Pages"
        style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(34px, 1fr))", gap: 4, marginBottom: 8 }}
      >
        {pages.map(page => {
          const own = ownPages.has(page.id);
          const on = chosen.has(page.id);
          return (
            <button
              key={page.id}
              type="button"
              aria-pressed={on}
              aria-disabled={own || undefined}
              aria-label={own ? `Page ${String(page.pageNumber)}, this field's own page` : `Page ${String(page.pageNumber)}`}
              title={own ? "This field's own page keeps it" : undefined}
              data-page-id={page.id}
              onClick={() => { togglePage(page.id); }}
              style={{
                ...GF,
                height: 32, borderRadius: 6, padding: 0,
                border: `1px solid ${on ? T.azure : T.borderStrong}`,
                background: own ? T.azure : on ? T.azureWash : T.surface,
                color: own ? T.surface : on ? T.azureDeep : T.inkSoft,
                fontSize: 12, fontWeight: on ? 700 : 500,
                fontVariantNumeric: "tabular-nums",
                cursor: own ? "default" : "pointer",
              }}
            >
              {page.pageNumber}
            </button>
          );
        })}
      </div>

      <div aria-live="polite" style={{ ...GF, fontSize: 11.5, color: T.ink, marginBottom: 4 }}>{summary}</div>
      <div style={{ ...GF, fontSize: 10.5, lineHeight: 1.45, color: T.silver, marginBottom: 8 }}>
        Copies stay linked: move, resize, turn or reassign one and the others follow. Unlink all fields makes them independent.
      </div>

      {error !== null && (
        <div role="alert" style={{ ...GF, fontSize: 11.5, lineHeight: 1.45, color: T.danger, marginBottom: 8 }}>{error}</div>
      )}

      <div style={{ display: "flex", gap: 6 }}>
        <button
          type="button"
          onClick={apply}
          disabled={unchanged}
          style={{
            ...GF, flex: 1, minHeight: 34, padding: "6px 10px", borderRadius: 6, border: "none",
            background: unchanged ? T.borderStrong : T.azure, color: unchanged ? T.inkSoft : T.surface,
            fontSize: 12, fontWeight: 700, cursor: unchanged ? "not-allowed" : "pointer",
          }}
        >
          {onlyOwn ? "Keep on this page only" : `Place on ${String(chosen.size)} pages`}
        </button>
        <button
          type="button"
          onClick={onCancel}
          style={{
            ...GF, minHeight: 34, padding: "6px 12px", borderRadius: 6,
            border: `1px solid ${T.borderStrong}`, background: T.surface, color: T.ink,
            fontSize: 12, cursor: "pointer",
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
