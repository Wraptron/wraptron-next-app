import assert from "node:assert/strict";
import test from "node:test";
import {
  formatWonProjectMessage,
  needsScopeForWonTransition,
} from "../src/lib/deal-stage.ts";

test("needsScopeForWonTransition requires scope only when moving non-won -> won with no project_id and no scope", () => {
  // Non-won -> won with empty/missing scope and no project_id => true
  assert.equal(
    needsScopeForWonTransition({
      previousStage: "Qualification",
      previousStatus: "open",
      nextStage: "Closed - Won",
      scopeOfWork: [],
      projectId: null,
    }),
    true,
  );
  assert.equal(
    needsScopeForWonTransition({
      previousStage: "Proposal Accepted",
      previousStatus: "open",
      nextStage: "Won",
      scopeOfWork: undefined,
      projectId: undefined,
    }),
    true,
  );
  assert.equal(
    needsScopeForWonTransition({
      previousStage: null,
      nextStage: "Closed Won",
      scopeOfWork: ["   "],
      projectId: null,
    }),
    true,
  );

  // Has scope => false
  assert.equal(
    needsScopeForWonTransition({
      previousStage: "Qualification",
      previousStatus: "open",
      nextStage: "Closed - Won",
      scopeOfWork: ["Web App"],
      projectId: null,
    }),
    false,
  );

  // Already has linked project (reopen -> re-win) => false
  assert.equal(
    needsScopeForWonTransition({
      previousStage: "Qualification",
      previousStatus: "open",
      nextStage: "Closed - Won",
      scopeOfWork: [],
      projectId: 42,
    }),
    false,
  );

  // Already won => false
  assert.equal(
    needsScopeForWonTransition({
      previousStage: "Closed - Won",
      previousStatus: "won",
      nextStage: "Won",
      scopeOfWork: [],
      projectId: null,
    }),
    false,
  );

  // Non-won target => false
  assert.equal(
    needsScopeForWonTransition({
      previousStage: "Qualification",
      previousStatus: "open",
      nextStage: "Closed - Lost",
      scopeOfWork: [],
      projectId: null,
    }),
    false,
  );
});

test("formatWonProjectMessage distinguishes created vs existing project", () => {
  assert.equal(
    formatWonProjectMessage({
      project_name: "Acme Website",
      status: "Draft",
      created: true,
    }),
    'Created project "Acme Website" (Draft).',
  );
  assert.equal(
    formatWonProjectMessage({
      project_name: "Acme Support",
      status: "Priority Support",
      created: false,
    }),
    'Linked to existing project "Acme Support" (Priority Support).',
  );
});
