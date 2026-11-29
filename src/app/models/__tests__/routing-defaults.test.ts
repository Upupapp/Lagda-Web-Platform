// The Order step's starting order and how it keeps up with the people on the
// document: a new document gets one step per person, someone added later
// joins at the end, and an order the sender arranged is kept.

import { describe, it, expect } from "vitest";
import {
  buildDefaultRoutingGroups, reconcileArrangedRouting,
  type PrepRoutingGroup, type PrepParticipantRole,
} from "../prepare";

const person = (id: string, role: PrepParticipantRole = "signer") => ({ id, role });
const ids = (groups: readonly PrepRoutingGroup[]) => groups.map(g => g.participantIds);

describe("buildDefaultRoutingGroups", () => {
  it("Sequential: one step per person who acts, in the order they were added", () => {
    const groups = buildDefaultRoutingGroups("sequential", [person("a"), person("v", "viewer"), person("b", "approver")]);
    expect(ids(groups)).toEqual([["a"], ["b"]]);
    expect(groups.map(g => [g.label, g.stepNumber, g.requiredCompletionRule])).toEqual([
      ["Step 1", 1, "all"], ["Step 2", 2, "all"],
    ]);
  });

  it("Parallel and Mixed: everyone together", () => {
    expect(ids(buildDefaultRoutingGroups("parallel", [person("a"), person("b")]))).toEqual([["a", "b"]]);
    expect(ids(buildDefaultRoutingGroups("mixed", [person("a"), person("b")]))).toEqual([["a", "b"]]);
    expect(buildDefaultRoutingGroups("mixed", [person("v", "viewer")])).toEqual([]);
  });
});

describe("reconcileArrangedRouting", () => {
  const step = (id: string, label: string, participantIds: string[], stepNumber: number): PrepRoutingGroup =>
    ({ id, label, participantIds, stepNumber, requiredCompletionRule: "all" });

  it("builds the starting steps when there are none — the default Sequential a new document opens with", () => {
    expect(ids(reconcileArrangedRouting("sequential", [], [person("a"), person("b")]))).toEqual([["a"], ["b"]]);
    expect(ids(reconcileArrangedRouting("mixed", [], [person("a"), person("b")]))).toEqual([["a", "b"]]);
  });

  it("rebuilds the steps when everyone in them has left", () => {
    const groups = [step("g1", "Step 1", ["gone"], 1)];
    expect(ids(reconcileArrangedRouting("sequential", groups, [person("a")]))).toEqual([["a"]]);
  });

  it("keeps an order the sender arranged exactly as it is", () => {
    const arranged = [step("g1", "Lawyer first", ["b"], 1), step("g2", "Then client", ["a"], 2)];
    expect(reconcileArrangedRouting("sequential", arranged, [person("a"), person("b")])).toEqual(arranged);
  });

  it("adds someone added later as the last step, and keeps the rest", () => {
    const arranged = [step("g1", "Lawyer first", ["b"], 1), step("g2", "Then client", ["a"], 2)];
    const next = reconcileArrangedRouting("sequential", arranged, [person("a"), person("b"), person("c")]);
    expect(next.slice(0, 2)).toEqual(arranged);
    expect(next[2]).toMatchObject({ label: "Step 3", stepNumber: 3, participantIds: ["c"], requiredCompletionRule: "all" });
  });

  it("Mixed: everyone added later joins one new group at the end", () => {
    const arranged = [step("g1", "Group 1", ["a"], 1)];
    const next = reconcileArrangedRouting("mixed", arranged, [person("a"), person("b"), person("c")]);
    expect(ids(next)).toEqual([["a"], ["b", "c"]]);
    expect(next[1]!.label).toBe("Group 2");
  });

  it("takes out someone who left, and leaves their step for the sender to remove", () => {
    const arranged = [step("g1", "Step 1", ["a"], 1), step("g2", "Step 2", ["gone"], 2)];
    expect(ids(reconcileArrangedRouting("sequential", arranged, [person("a")]))).toEqual([["a"], []]);
  });
});
