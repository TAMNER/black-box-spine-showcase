(function () {
  const model = window.CalendarDemoModel;
  const elements = {
    normalJourney: document.getElementById("normal-journey"),
    recoveryJourney: document.getElementById("recovery-journey"),
    journeyNote: document.getElementById("journey-note"),
    reset: document.getElementById("reset"),
    slots: document.getElementById("slots"),
    approvalTag: document.getElementById("approval-tag"),
    actionSummary: document.getElementById("action-summary"),
    actionDetails: document.getElementById("action-details"),
    actionJson: document.getElementById("action-json"),
    approve: document.getElementById("approve"),
    approvalNote: document.getElementById("approval-note"),
    resultTag: document.getElementById("result-tag"),
    resultCopy: document.getElementById("result-copy"),
    submit: document.getElementById("submit"),
    receipt: document.getElementById("receipt"),
    recovery: document.getElementById("recovery"),
    retry: document.getElementById("retry"),
    reconcile: document.getElementById("reconcile"),
    resultNote: document.getElementById("result-note"),
    evidenceTag: document.getElementById("evidence-tag"),
    evidence: document.getElementById("evidence"),
  };

  let journey = "normal";
  let state = model.chooseSlot(model.createState(), model.SLOTS[0].id);

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  const detailRows = (rows) => rows.map(([label, value]) =>
    `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("");

  function setJourney(nextJourney) {
    journey = nextJourney;
    state = model.chooseSlot(model.createState(), model.SLOTS[0].id);
    render();
  }

  function renderSlots() {
    const locked = ["receipt_missing", "booked", "reconciled", "needs_review"].includes(state.phase);
    elements.slots.innerHTML = model.SLOTS.map((slot) => {
      const selected = state.action?.slotId === slot.id;
      return `<button class="slot" type="button" data-slot="${escapeHtml(slot.id)}" aria-pressed="${selected}" ${locked ? "disabled" : ""}>
        <span><strong>${escapeHtml(slot.day)}</strong><span>${slot.duration} minutes · Demo calendar</span></span>
        <strong>${escapeHtml(slot.time)}</strong>
      </button>`;
    }).join("");
    elements.slots.querySelectorAll("[data-slot]").forEach((button) => {
      button.addEventListener("click", () => {
        state = model.chooseSlot(state, button.dataset.slot);
        render();
      });
    });
  }

  function renderAction() {
    const action = state.action;
    if (!action) {
      elements.actionSummary.innerHTML = `<div><dt>Action</dt><dd>No time selected</dd></div>`;
      elements.actionDetails.hidden = true;
      elements.approvalTag.className = "tag";
      elements.approvalTag.textContent = "Choose a time";
      elements.approve.disabled = true;
      elements.approvalNote.textContent = state.notice;
      return;
    }

    elements.actionDetails.hidden = false;
    elements.actionSummary.innerHTML = detailRows([
      ["Action", action.id],
      ["Event", action.title],
      ["Time", `${action.day}, ${action.time}`],
      ["Length", `${action.duration} minutes`],
      ["Calendar", action.calendar],
    ]);
    elements.actionJson.textContent = JSON.stringify(action, null, 2);
    const approved = state.approval?.actionId === action.id;
    elements.approvalTag.className = `tag ${approved ? "tag--ready" : "tag--running"}`;
    elements.approvalTag.textContent = approved ? `Approved · ${action.id}` : "Approval needed";
    elements.approve.disabled = state.phase !== "approval_needed";
    elements.approve.textContent = approved ? "Action approved" : "Approve this action";
    elements.approvalNote.textContent = state.notice;
  }

  function renderResult() {
    const hasReceipt = Boolean(state.receipt);
    const waiting = state.phase === "receipt_missing";
    const reconciled = state.phase === "reconciled";
    const needsReview = state.phase === "needs_review";
    const booked = state.phase === "booked";

    elements.submit.disabled = state.phase !== "approved";
    document.getElementById("submit-controls").hidden = state.writeAttempts > 0;
    elements.submit.textContent = journey === "recovery"
      ? "Book and lose the reply"
      : "Create booking in demo calendar";
    elements.resultTag.className = `tag ${booked || reconciled ? "tag--ready" : waiting || needsReview ? "tag--blocked" : ""}`;
    elements.resultTag.textContent = booked
      ? "Receipt received"
      : reconciled
        ? "Confirmed on calendar"
        : waiting
          ? "Receipt missing"
          : needsReview
            ? "Needs review"
            : state.phase === "approved"
              ? "Ready to book"
              : "Not sent";
    elements.resultCopy.textContent = waiting
      ? "The connection dropped before the calendar replied."
      : reconciled
        ? "The calendar has exactly one event matching the approved booking."
        : booked
          ? "The calendar returned a receipt for the approved event."
          : needsReview
            ? "Check the calendar entries by hand before proceeding."
            : state.phase === "approved" ? "You can now book the time you approved." : "Approve a time to enable booking.";

    elements.receipt.hidden = !hasReceipt;
    if (hasReceipt) {
      elements.receipt.innerHTML = `<strong>${reconciled ? "Recovered receipt" : "Provider receipt"}</strong><br>
        Booking ${escapeHtml(state.receipt.bookingId)} matches action ${escapeHtml(state.receipt.actionId)}.
        ${reconciled ? "Confirmed by checking the calendar." : "Confirmed by the calendar reply."}`;
    }
    elements.recovery.hidden = !waiting;
    elements.retry.disabled = !waiting;
    elements.reconcile.disabled = !waiting;
    elements.resultNote.textContent = state.notice;
  }

  function renderEvidence() {
    const rows = [
      ["Write attempts", String(state.writeAttempts)],
      ["Simulated entries", String(state.providerBookings.length)],
    ];
    if (state.action) rows.push(["Approved action", state.approval?.actionId ?? "None"]);
    if (state.evidence) {
      rows.push(["Matching events", String(state.evidence.matchCount)]);
      rows.push(["Matched booking IDs", state.evidence.bookingIds.join(", ") || "None"]);
    }
    elements.evidence.innerHTML = detailRows(rows);
    elements.evidenceTag.className = `tag ${state.writeAttempts ? "tag--running" : ""}`;
    elements.evidenceTag.textContent = state.evidence
      ? `${state.evidence.matchCount} match${state.evidence.matchCount === 1 ? "" : "es"} found`
      : state.writeAttempts
        ? `${state.writeAttempts} write attempt${state.writeAttempts === 1 ? "" : "s"}`
        : "No write yet";
  }

  function render() {
    elements.normalJourney.setAttribute("aria-pressed", String(journey === "normal"));
    elements.recoveryJourney.setAttribute("aria-pressed", String(journey === "recovery"));
    elements.journeyNote.textContent = journey === "normal"
      ? "The calendar returns an event ID."
      : "The calendar saves the event, but the reply never arrives.";
    renderSlots();
    renderAction();
    renderResult();
    renderEvidence();
  }

  elements.normalJourney.addEventListener("click", () => setJourney("normal"));
  elements.recoveryJourney.addEventListener("click", () => setJourney("recovery"));
  elements.reset.addEventListener("click", () => {
    state = model.resetState();
    render();
  });
  elements.approve.addEventListener("click", () => {
    if (state.phase !== "approval_needed") return;
    state = model.approveAction(state);
    render();
  });
  elements.submit.addEventListener("click", () => {
    if (state.phase !== "approved") return;
    state = model.submitAction(state, { loseReceipt: journey === "recovery" });
    render();
  });
  elements.retry.addEventListener("click", () => {
    state = model.retryAction(state);
    render();
  });
  elements.reconcile.addEventListener("click", () => {
    state = model.reconcileProviderRead(state);
    render();
  });

  render();
})();
