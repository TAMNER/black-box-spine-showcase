(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.CalendarDemoModel = api;
})(globalThis, function () {
const SLOTS = Object.freeze([
  Object.freeze({ id: "slot-a", day: "Tue 12 Jan", time: "10:00", duration: 30 }),
  Object.freeze({ id: "slot-b", day: "Tue 12 Jan", time: "10:30", duration: 30 }),
  Object.freeze({ id: "slot-c", day: "Wed 13 Jan", time: "14:00", duration: 30 }),
]);

const actionFor = (slot, sequence) => Object.freeze({
  id: `action-${String(sequence).padStart(2, "0")}`,
  slotId: slot.id,
  day: slot.day,
  time: slot.time,
  duration: slot.duration,
  title: "Design review",
  calendar: "Demo calendar",
});
const ACTION_FIELDS = Object.freeze(["id", "slotId", "day", "time", "duration", "title", "calendar"]);
const sameAction = (left, right) => Boolean(left && right)
  && ACTION_FIELDS.every((field) => left[field] === right[field]);

function createState() {
  return {
    phase: "choose_slot",
    action: null,
    approval: null,
    providerBookings: [],
    writeAttempts: 0,
    nextAction: 1,
    receipt: null,
    evidence: null,
    notice: "Choose a time to prepare a booking.",
  };
}

function chooseSlot(state, slotId) {
  if (["receipt_missing", "booked", "reconciled", "needs_review"].includes(state.phase)) {
    throw new Error("Resolve the current booking or reset before choosing another time.");
  }
  const slot = SLOTS.find((candidate) => candidate.id === slotId);
  if (!slot) throw new Error(`Unknown demo slot: ${slotId}`);

  if (state.action?.slotId === slot.id) return state;
  const changedAfterApproval = Boolean(state.approval);
  return {
    ...state,
    phase: "approval_needed",
    action: actionFor(slot, state.nextAction),
    approval: null,
    nextAction: state.nextAction + 1,
    receipt: null,
    evidence: null,
    notice: changedAfterApproval
      ? "The time changed. Approve the new time before booking."
      : "Review the exact action, then approve it.",
  };
}

function approveAction(state) {
  if (!state.action || state.phase !== "approval_needed") {
    throw new Error("Choose a time before approving the booking.");
  }
  return {
    ...state,
    phase: "approved",
    approval: Object.freeze({
      actionId: state.action.id,
      snapshot: Object.freeze({ ...state.action }),
    }),
    notice: `Approved ${state.action.id}. This approval covers the displayed time only.`,
  };
}

function submitAction(state, { loseReceipt = false } = {}) {
  if (state.phase !== "approved"
    || state.approval?.actionId !== state.action?.id
    || !sameAction(state.approval?.snapshot, state.action)) {
    throw new Error("A current approval for the exact approved snapshot is required.");
  }

  const providerBooking = Object.freeze({
    id: `demo-booking-${state.writeAttempts + 1}`,
    actionId: state.action.id,
    action: Object.freeze({ ...state.action }),
  });
  return {
    ...state,
    phase: loseReceipt ? "receipt_missing" : "booked",
    providerBookings: [...state.providerBookings, providerBooking],
    writeAttempts: state.writeAttempts + 1,
    receipt: loseReceipt ? null : Object.freeze({ bookingId: providerBooking.id, actionId: state.action.id }),
    evidence: null,
    notice: loseReceipt
      ? "No receipt yet. A second request could duplicate the meeting."
      : "The simulated provider returned a receipt for this booking.",
  };
}

function retryAction(state) {
  if (state.phase !== "receipt_missing") {
    return { ...state, notice: "No retry was sent. This action is not awaiting reconciliation." };
  }
  return {
    ...state,
    notice: "Retry blocked. Check the calendar before booking again.",
  };
}

function reconcileProviderRead(state) {
  if (state.phase !== "receipt_missing") {
    return { ...state, notice: "No reconciliation was needed for this state." };
  }

  const candidates = state.providerBookings.filter(booking => booking.actionId === state.approval?.actionId);
  const matches = candidates.filter(booking =>
    sameAction(booking.action, state.approval?.snapshot)
      && sameAction(state.approval?.snapshot, state.action));
  const evidence = Object.freeze({ actionId: state.action.id, matchCount: matches.length, bookingIds: matches.map((booking) => booking.id) });
  if (candidates.length === 1 && matches.length === 1) {
    return {
      ...state,
      phase: "reconciled",
      receipt: Object.freeze({ bookingId: matches[0].id, actionId: state.action.id, source: "synthetic provider read" }),
      evidence,
      notice: "One booking confirmed. No second request was needed.",
    };
  }

  return {
    ...state,
    phase: "needs_review",
    receipt: null,
    evidence,
    notice: "The calendar entries are missing or conflict. Check them by hand before retrying.",
  };
}

function resetState() {
  return createState();
}

return { SLOTS, createState, chooseSlot, approveAction, submitAction, retryAction, reconcileProviderRead, resetState };
});
