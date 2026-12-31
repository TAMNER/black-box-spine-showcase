import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const {
  approveAction,
  chooseSlot,
  createState,
  reconcileProviderRead,
  retryAction,
  resetState,
  submitAction,
} = require("../demo/state-machine.js");

test("a normal booking writes only the exact action Thomas approved", () => {
  const draft = chooseSlot(createState(), "slot-a");
  const approved = approveAction(draft);
  const booked = submitAction(approved);

  assert.equal(booked.phase, "booked");
  assert.equal(booked.writeAttempts, 1);
  assert.equal(booked.providerBookings.length, 1);
  assert.equal(booked.providerBookings[0].actionId, draft.action.id);
  assert.equal(booked.receipt.actionId, draft.action.id);
});

test("changing the time clears approval for the earlier immutable action", () => {
  const first = chooseSlot(createState(), "slot-a");
  const approved = approveAction(first);
  const changed = chooseSlot(approved, "slot-b");

  assert.notEqual(changed.action.id, first.action.id);
  assert.equal(changed.action.time, "10:30");
  assert.equal(changed.approval, null);
  assert.equal(changed.phase, "approval_needed");
  assert.throws(() => submitAction(changed), /current approval/);
  assert.equal(changed.writeAttempts, 0);
});

test("a missing receipt blocks retry until a synthetic read finds exactly one booking", () => {
  const approved = approveAction(chooseSlot(createState(), "slot-c"));
  const uncertain = submitAction(approved, { loseReceipt: true });
  assert.equal(uncertain.phase, "receipt_missing");
  assert.equal(uncertain.receipt, null);
  assert.equal(uncertain.writeAttempts, 1);
  assert.equal(uncertain.providerBookings.length, 1);

  const blockedRetry = retryAction(uncertain);
  assert.equal(blockedRetry.phase, "receipt_missing");
  assert.equal(blockedRetry.writeAttempts, 1);
  assert.equal(blockedRetry.providerBookings.length, 1);
  assert.match(blockedRetry.notice, /Retry blocked/);

  const reconciled = reconcileProviderRead(blockedRetry);
  assert.equal(reconciled.phase, "reconciled");
  assert.equal(reconciled.evidence.matchCount, 1);
  assert.deepEqual(reconciled.evidence.bookingIds, ["demo-booking-1"]);
  assert.equal(reconciled.receipt.source, "synthetic provider read");
  assert.equal(reconciled.writeAttempts, 1);
  assert.equal(reconciled.providerBookings.length, 1);
});

test("editing any concrete action field cannot use the earlier approval", () => {
  const approved = approveAction(chooseSlot(createState(), "slot-a"));
  const edits = {
    id: "action-other",
    slotId: "slot-b",
    day: "Thu 14 Jan",
    time: "11:30",
    duration: 45,
    title: "Different event",
    calendar: "Other calendar",
  };

  for (const [field, value] of Object.entries(edits)) {
    const altered = { ...approved, action: { ...approved.action, [field]: value } };
    assert.throws(() => submitAction(altered), /exact approved snapshot/, `${field} must match approval`);
    assert.equal(altered.writeAttempts, 0);
    assert.equal(altered.providerBookings.length, 0);
  }
});

test("reconciliation checks every approved action field and freezes changes for review", () => {
  const approved = approveAction(chooseSlot(createState(), "slot-a"));
  const uncertain = submitAction(approved, { loseReceipt: true });
  const edits = {
    id: "action-other",
    slotId: "slot-b",
    day: "Thu 14 Jan",
    time: "11:30",
    duration: 45,
    title: "Different event",
    calendar: "Other calendar",
  };

  for (const [field, value] of Object.entries(edits)) {
    const altered = { ...uncertain, action: { ...uncertain.action, [field]: value } };
    const review = reconcileProviderRead(altered);
    assert.equal(review.phase, "needs_review", `${field} mismatch needs review`);
    assert.equal(review.evidence.matchCount, 0);
    assert.equal(review.writeAttempts, 1);
    assert.throws(() => chooseSlot(review, "slot-b"), /reset before choosing another time/);
  }

  const reset = resetState();
  const freshAction = chooseSlot(reset, "slot-b");
  assert.equal(freshAction.phase, "approval_needed");
  assert.equal(freshAction.writeAttempts, 0);
});

test("a missing or conflicting event requires review even if one entry looks right", () => {
  const approved = approveAction(chooseSlot(createState(), "slot-b"));
  const uncertain = submitAction(approved, { loseReceipt: true });
  const [event] = uncertain.providerBookings;
  const changed = { ...event, id: "booking-2", action: { ...event.action, time: "18:00" } };
  for (const results of [[], [event, event], [event, changed]]) {
    const next = reconcileProviderRead({ ...uncertain, providerBookings: results });
    assert.equal(next.phase, "needs_review");
    assert.equal(next.receipt, null);
    assert.equal(retryAction(next).writeAttempts, 1);
  }
});

test("selecting the approved time again keeps the original action and approval", () => {
  const approved = approveAction(chooseSlot(createState(), "slot-b"));
  const repeated = chooseSlot(approved, "slot-b");
  assert.equal(repeated.action.id, approved.action.id);
  assert.equal(repeated.phase, "approved");
  assert.equal(submitAction(repeated).providerBookings.length, 1);
});
