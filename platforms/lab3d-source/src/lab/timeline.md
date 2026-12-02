# Independent virtual timelines (schema v1)

## Modules

- timeline.ts: deterministic engine; no DOM, timer, Date or performance access.
- timelineStore.ts: candidate-transaction integration for successful business operations.
- timelineScheduler.ts: injected monotonic now(), per-run baselines, no timer or DOM ownership.
- timelinePanel.ts: rendering and commands only.
- main.ts: performance.now(), 100ms timer and document visibility binding.

Existing scene equipment and route buttons are retained. Each run owns a clock;
view changes do not pause, reset or recreate any clock. Store snapshots now default
clocks=[], timelineEvents=[], timelineOperations=[] in addition to existing fields.
Every new run receives its own clock: elapsed=0, speed=120, idle,
pause_on_due, planVersion=run.planVersion, pauseReason="实验尚未启动",
backgroundPolicy=pause_when_hidden. Event delay and skip reason default to null.

## Engine API

createTimelineEngine(clock, events, successfulOperations?)
advanceBy(wallDeltaMs)
completeEvent(eventId, operationId)
skipEvent(eventId, reason)
beginEvent(eventId)
pause(reason?), resume(), setSpeed(multiplier), jumpToNextEvent()
getSnapshot()

All snapshots/results are detached. Invalid mutations return issues without
partial updates; invalid initial plans throw. completeEvent requires an existing
successful operation receipt. The optional third constructor argument supplies
trusted business receipts to the pure engine; calling completeEvent with a made-up
ID or an acknowledgement cannot complete anything.

Normal crossing is oldTime < dueAt <= candidate. Zero-time/restored scheduled
nodes at the current boundary are also reconciled explicitly. pause_on_due stops
exactly at the first crossed node, discarding excess wall time while waiting.
All same-time nodes become due, but actions must execute in unique sameTimeOrder.
Dependencies require successful completion; skipped/missed does not mean completed.
A dependent event can be explicitly skipped with a reason if recovery is impossible.

Continuous mode retains dueAtMs, actualExecutedAtMs and delayMs. There is no
implicit lateness deadline. Only an explicit actionSpecification.latestAtMs marks
an unresolved event missed after that time. Missed events cannot be completed later.
Endpoint business completion finishes the clock. Skipping an endpoint does not
invent an endpoint operation or automatically finish the experiment.

Action specifications require current planVersion; material events require
positive volumeUl, feed/enzyme_feed require lotId. Endpoint target is the run;
material targets are owned container IDs. Optional label is display text.
One operation must match run, target, type, plan version, material, volume and time,
and cannot satisfy multiple events.

## Store integration

Plans are installed at ready, before virtual time starts. Installing increments
run.planVersion. Later preparation changes invalidate the old timeline; re-register
it at ready before starting. Started plans cannot be replaced or reset.

timeline.plan: {events, pausePolicy}
timeline.control: {command: pause|resume|jump|speed, speed?, reason?}
timeline.begin / timeline.execute: {eventId, planVersion}
timeline.skip: {eventId, reason}

timeline.execute calculates the current ledger preview, validates stock/range/
capacity/budget, commits the candidate ledger and inventory, creates an operation
receipt, and completes exactly one event in the SAME transaction. Any failure
rejects all candidate changes. Enzyme feeding requires an activity-bearing lot and
cannot target a no-enzyme control. Sampling uses the existing conservative ledger:
when actual chemistry is unknown, no actual solute amounts are fabricated.
Unknown solvent balance can consequently prevent a later budget-constrained feed;
this is a business validation failure, not permission to fabricate composition.
Skip with a documented reason or use an explicitly supported observation/model
workflow in a future extension.

A simple completion-only Store action does not exist. Existing manual assembly
addition remains locked during running. Only a valid timeline transaction performs
runtime feeds/sampling. The endpoint transaction explicitly records the endpoint
and finishes its run; other runs continue independently.

advanceTimelines(deltaMs, runIds?) updates clock facts without increasing business
revision or retaining an unbounded receipt for every timer tick. User actions and
successful operations retain normal action-ID deduplication and run revisions.
subscribeBeforeDispatch lets the scheduler flush the outstanding monotonic interval
at the OLD speed/status before a pause, speed change or operation is applied.
This also timestamps continuous-mode operations at the last flushed virtual time.

## Scheduling and background policy

createTimelineScheduler(store, monotonicNow) observes each run's transition into
running and establishes an independent baseline at that instant. It owns no timer.
The host calls tick() and setBackgroundHidden(boolean).

Hidden pages pause every running/waiting experiment with an explicit reason.
No background catch-up is accumulated. Returning to the page does not automatically
resume: each run must be resumed explicitly. Manual pauses are preserved.
Dispose removes subscriptions and baselines; main also clears the timer and
visibility listener during pagehide/HMR.

## UI and provenance

Complete each group's assembly/mixing, check ready, register a timeline, then start.
A predefined TEACHER assignment is available only inside the teaching_fixture run:
60min sugar feed, 90min enzyme feed, 110min sample, 120min endpoint.
Use the complete group for this preset; no-enzyme controls reject enzyme feeds.
Custom tasks support type, time, same-time order, dependency and optional deadline.
"60min补糖" is explicitly teacher_task / teaching_fixture, not a Pei paper event.
The teaching sugar/enzyme numbers are mathematical fixtures, not confirmed recipes.

The panel shows virtual minutes:seconds, status/reason, speed, plan/actual/late times,
nodes, successful operation IDs, skip reasons and other experiments' clocks.
Due events highlight the corresponding existing route equipment. Viewing a plan
does not change status. Begin only enters in_progress; a separate confirmed Store
operation completes the event. Inputs are not rebuilt on every clock tick.
All panel listeners, styles and subscriptions are cleaned up on dispose.

## Remote verification

npm run build
node --experimental-strip-types --test tests/*.test.mjs

24 new timeline tests plus 39 regression tests: speed arithmetic; once-only
crossing; exact teaching pause; 59->120 jumps; strict simultaneous ordering;
receipt/type/target/run/plan validation; skip/missed/late times; atomic feed and
sampling; endpoint; independent runs; injected monotonic scheduling; background
pause; fractional-speed jump precision; flushing old-speed sub-tick intervals.

Browser connection was attempted for the existing in-app tab and timed out.
No browser interaction, visual highlighter, responsive-layout or actual
visibilitychange behavior has been verified through a live browser.
