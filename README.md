# Black Box Spine

I use [OpenClaw](https://github.com/openclaw/openclaw) to run a personal
assistant. One of the harder questions was what the assistant should do
when it books a meeting and the calendar never replies. A second attempt
might put the same meeting in the diary twice.

This case study explains the design and includes a [calendar simulation](demo/index.html).
The simulation uses fictional appointments and a separate implementation
of the approval rules. It runs without OpenClaw, credentials or a calendar
account.

## Try a lost receipt

[Download the project](https://github.com/TAMNER/black-box-spine-showcase/archive/refs/heads/main.zip),
unzip it and open `demo/index.html` in a browser.

1. Choose **Receipt goes missing** and approve a time.
2. Change the time. The first approval no longer applies.
3. Approve the new time and create the booking. Try to book it again.
4. Check the calendar. The record should show one attempt and one event.

Open **Booking details** to see the fields that the approval covers. The
[tests](test/state-machine.test.mjs) include a changed time that keeps the
same action ID. Run them with Node.js 22 and `node --test test/*.test.mjs`.

## What runs where

![The app exchanges messages with OpenClaw. Tools check approved actions against a register before calling services.](architecture.svg)

The model decides which tool to request. The tool checks the proposed
change against a shared register. Looking up a free half-hour only reads
the calendar. Creating the meeting requires approval for that particular
event and time.

A scheduled job can use the same services independently. A morning brief,
for instance, can read the day’s appointments without an open conversation.
Health checks flag missed jobs and repeated failures. A trace records
which tools the assistant used in a turn.

## The order matters

![A successful booking starts with a lookup, then records the proposal, approval and attempt before saving the event and its ID.](calendar-turn.svg)

The tool records an attempt **before** calling the calendar. Until the
outcome comes back the register says `unknown`. A timeout leaves that
record in place. Assuming the request failed would make a second write
look safe.

The example checks the calendar for the exact booking. One matching event
recovers the receipt. With zero or multiple matches, a person has to
investigate. The [state machine](demo/state-machine.js) shows the checks
at submission and on the return path.

## Scope

The browser keeps the example in memory. Reloading clears it. This makes
it easy to exercise a lost reply, but does not test process restarts,
service outages or the live calendar integration. The production register,
personal records, deployment settings and their Git history remain private.

I developed the system and this example with AI coding assistants. The
[fonts](demo/fonts/OFL.txt) are distributed under the SIL Open Font License.
