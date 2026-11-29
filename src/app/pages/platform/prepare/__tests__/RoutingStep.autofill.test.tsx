// The Order step on a new document: Sequential is already chosen, so its
// steps must already be there. It used to open with Sequential selected and
// no steps at all — choosing Sequential again did nothing (a selected radio
// fires no change), so the sender had to pick another order and come back
// before Continue would let them through.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { PrepRoutingConfig } from "../../../../models/prepare";

const state = vi.hoisted(() => ({
  draft: {
    id: "new-doc",
    participants: [] as { id: string; name: string; role: string; isRequired: boolean }[],
    routing: { mode: "sequential", groups: [] } as PrepRoutingConfig,
  },
  updateRouting: vi.fn(),
  setStep: vi.fn(),
  validate: () => ({ errors: [], warnings: [] }),
}));
vi.mock("../../../../services/backend-flag", () => ({ USE_REAL_BACKEND: true }));
vi.mock("../../../../context/PrepareContext", () => ({ usePrepare: () => state }));

import { RoutingStep } from "../RoutingStep";

const signer = (id: string, name: string) => ({ id, name, role: "signer", isRequired: true });

beforeEach(() => {
  state.updateRouting.mockClear();
});

function lastRouting(): PrepRoutingConfig | undefined {
  return state.updateRouting.mock.lastCall?.[0] as PrepRoutingConfig | undefined;
}

describe("Order step — Sequential on a new document", () => {
  it("opens with one step per person, in the order they were added", () => {
    state.draft.participants = [signer("rosa", "Rosa"), signer("mario", "Mario"), { id: "vic", name: "Vic", role: "viewer", isRequired: false }];
    state.draft.routing = { mode: "sequential", groups: [] };
    render(<MemoryRouter><RoutingStep /></MemoryRouter>);

    const routing = lastRouting();
    expect(routing?.mode).toBe("sequential");
    expect(routing?.groups.map(g => g.participantIds)).toEqual([["rosa"], ["mario"]]);
  });

  it("adds someone added later as the last step, and keeps the order arranged by hand", () => {
    state.draft.participants = [signer("rosa", "Rosa"), signer("mario", "Mario"), signer("ana", "Ana")];
    state.draft.routing = {
      mode: "sequential",
      groups: [
        { id: "g1", label: "Step 1", stepNumber: 1, participantIds: ["mario"], requiredCompletionRule: "all" },
        { id: "g2", label: "Step 2", stepNumber: 2, participantIds: ["rosa"], requiredCompletionRule: "all" },
      ],
    };
    render(<MemoryRouter><RoutingStep /></MemoryRouter>);

    expect(lastRouting()?.groups.map(g => g.participantIds)).toEqual([["mario"], ["rosa"], ["ana"]]);
  });

  it("changes nothing when everyone already has a step", () => {
    state.draft.participants = [signer("rosa", "Rosa"), signer("mario", "Mario")];
    state.draft.routing = {
      mode: "sequential",
      groups: [
        { id: "g1", label: "Step 1", stepNumber: 1, participantIds: ["mario"], requiredCompletionRule: "all" },
        { id: "g2", label: "Step 2", stepNumber: 2, participantIds: ["rosa"], requiredCompletionRule: "all" },
      ],
    };
    render(<MemoryRouter><RoutingStep /></MemoryRouter>);

    expect(state.updateRouting).not.toHaveBeenCalled();
  });
});
