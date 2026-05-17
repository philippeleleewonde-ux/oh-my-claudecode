---
name: tdd
description: Test-driven development with strict red-green-refactor vertical slicing. Use when user says "tdd", "test-driven", "test first", "tracer bullet", "écris les tests d'abord", or wants to build features using red-green-refactor.
---

<Purpose>
TDD implements the red-green-refactor loop with one hard constraint: **one test, one implementation, repeat**. Tests are written for observable behavior through public interfaces, never for implementation details. The loop advances vertically — one behavior end-to-end — never horizontally (all tests, then all code).

This skill drives the TDD strategy. For broader test strategy (integration architecture, e2e coverage, test infrastructure), escalate to the `oh-my-claudecode:test-engineer` agent.
</Purpose>

<Use_When>
- User says "tdd", "test-driven", "test first", "red-green-refactor", "tracer bullet"
- User says "écris les tests d'abord", "tests en premier"
- User wants to build a new feature with correctness guaranteed from the first line
- User wants to fix a bug and lock it down permanently with a regression test
- User wants to verify that refactoring does not change behavior
</Use_When>

<Do_Not_Use_When>
- Tests already exist and user wants to refactor — run the suite first, then refactor under green
- User wants an audit of existing test coverage — use `oh-my-claudecode:test-engineer` agent
- User wants a broad integration or e2e test strategy — use `oh-my-claudecode:test-engineer` agent
- User wants a quick fix without TDD ceremony — delegate directly to `oh-my-claudecode:debug` agent
</Do_Not_Use_When>

<Why_This_Exists>
AI can write code fast. The failure mode is writing a lot of code fast that tests the wrong thing. Horizontal slicing — all tests first, then all implementation — produces tests that verify imagined behavior, not actual behavior. They test shapes (data structures, function signatures) rather than outcomes. They survive real breakage and fail on safe refactors. TDD's value comes from the tight feedback cycle: each test is written with the implementation still hot in working memory, so it tests what actually matters.

Adapted from Matt Pocock's TDD methodology, integrated with OMC's vertical-slice execution model.
</Why_This_Exists>

<Steps>

## Anti-Pattern: Horizontal Slicing

**Never write all tests first, then all implementation.** This is "horizontal slicing" — treating RED as "write all tests" and GREEN as "write all code."

```
WRONG (horizontal):
  RED:   test1, test2, test3, test4, test5
  GREEN: impl1, impl2, impl3, impl4, impl5

RIGHT (vertical tracer bullets):
  RED → GREEN: test1 → impl1
  RED → GREEN: test2 → impl2
  RED → GREEN: test3 → impl3
```

Horizontal slicing produces tests written against imagined behavior before the implementation exists. They outrun your headlights. Vertical slicing writes each test with the previous implementation cycle as context — the tests know what behavior actually matters.

---

## Phase 1 — Plan

Before writing any code:

- [ ] Confirm with the user what interface changes are needed
- [ ] Confirm which behaviors to test (prioritize — you cannot test everything)
- [ ] List behaviors as user-facing outcomes, not implementation steps
- [ ] Design the public interface for testability before designing the internals
- [ ] Get user approval on the behavior list and interface shape

Ask: "What should the public interface look like? Which behaviors matter most?"

Use the project's domain vocabulary in test names — tests are specifications, they should read like them.

> **Do not write any test until the behavior list is approved.**

---

## Phase 2 — Tracer Bullet (first vertical slice)

Write **ONE test** that confirms ONE behavior end-to-end through the public interface:

```
RED:   Write test for first behavior → run → confirm it fails for the right reason
GREEN: Write minimal code to pass → run → confirm it passes
```

The tracer bullet proves the path works: the test harness is wired up, the interface exists, the feedback loop is live. Every subsequent cycle builds on this foundation.

> **Do not add a second test until the tracer bullet is GREEN.**

---

## Phase 3 — Incremental Loop

For each remaining behavior in the approved list:

```
RED:   Write next test → run → confirm it fails for the right reason
GREEN: Write minimal code to pass → run → confirm it passes
```

Rules:
- One test at a time — finish the cycle before starting the next
- Only enough code to pass the current test — no anticipatory implementation
- Do not guess at future test needs and pre-implement them
- Tests use the public interface only — no access to private methods or internal state
- Test describes behavior ("user can checkout with valid cart"), not implementation ("CartService.processPayment returns true")

> **Never refactor while RED. Get to GREEN first, always.**

---

## Phase 4 — Refactor

After all behaviors have GREEN tests:

- [ ] Extract duplicated setup or assertion logic
- [ ] Deepen modules: move complexity behind simpler interfaces where natural
- [ ] Apply SOLID principles where the structure calls for it — not speculatively
- [ ] Consider what the new code reveals about the existing code
- [ ] Run the full suite after each refactor step — stay GREEN throughout

Refactoring is safe here because the tests describe behavior, not implementation. You can change every internal detail without touching the tests.

> **Run the test suite after every refactor step. Do not batch refactors between runs.**

</Steps>

<Checklist_Per_Cycle>
```
[ ] Test describes behavior, not implementation
[ ] Test uses public interface only
[ ] Test would survive a complete internal refactor
[ ] Test fails for the right reason before implementation (RED confirmed)
[ ] Code written is the minimum needed to pass this one test
[ ] No speculative features added to pass a future test
[ ] Suite is GREEN before moving to the next cycle
```
</Checklist_Per_Cycle>

<Examples>
<Good>
Feature: "User can add an item to the cart."
Tracer: write `test("user can add item to cart")` → RED → implement `cart.add(item)` → GREEN.
Next: write `test("cart total reflects added item price")` → RED → implement total calculation → GREEN.
Refactor: extract `buildTestCart()` helper shared by both tests. Run suite — GREEN.
</Good>

<Bad>
Feature: "User can add an item to the cart."
Agent writes: test1 (add item), test2 (remove item), test3 (apply coupon), test4 (checkout), test5 (empty cart error).
Then implements CartService with all methods.
— These tests were written against imagined CartService behavior. When implementation differs from imagination, tests either fail for wrong reasons or pass through wrong paths.
</Bad>
</Examples>

<Final_Checklist>
- [ ] Behavior list approved by user before first test
- [ ] Tracer bullet GREEN before incremental loop started
- [ ] Each cycle: RED confirmed before writing implementation
- [ ] Each cycle: only minimal code written to pass current test
- [ ] Never refactored while RED
- [ ] All tests use public interface only
- [ ] Full suite GREEN after refactor phase
- [ ] Test names read as behavior specifications, not implementation descriptions
</Final_Checklist>
