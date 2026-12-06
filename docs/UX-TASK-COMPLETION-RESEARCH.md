# UX Research: Task Completion Over Feature Count

**Status:** Applied to the WhatsApp workspace, not yet validated with user testing.
**Date:** 2026-12-06
**Scope:** The WhatsApp automation surface and the shared consent/send flows.

## Why this exists

The product does not win because it has more tabs, more cards, or more AI. It wins
when a small-business owner can finish a real job without reading documentation:

1. Connect WhatsApp once.
2. Add a consented customer.
3. Send one approved template.
4. See whether Meta actually delivered it.
5. Reply to the customer.
6. See which campaign or automation produced a reply.

Every UI decision below is judged against that list, not against feature count.

## Research findings

### 1. Show one primary action, not the whole system

Nielsen Norman Group's guidance on progressive disclosure recommends showing the
few things most users need first and deferring advanced or rarely used controls.
The goal is to reduce cognitive load and prevent the interface from looking like a
configuration console.

**Applied:** The connected workspace now opens with a single **Next step** banner
computed from real readiness state. It shows exactly one action: sync status,
choose a template, add a customer, fix Meta billing, or send a test. The full
seven-item checklist is still available, but it collapses to "Setup complete"
once every item is true.

Source: <https://www.nngroup.com/articles/progressive-disclosure/>

### 2. Use a task list only when the work is genuinely multi-step

The GOV.UK Design System's "Complete multiple tasks" pattern says to show the
tasks, their order, and their status, and to simplify the transaction before using
a task list at all. It also recommends starting with the smallest useful set of
statuses, such as "Completed" and "Incomplete".

**Applied:** The setup checklist is a task list, not a dashboard. Each row maps to
a real Meta or database fact. Completed rows are quiet; incomplete rows remain
visible. We did not add extra statuses such as "In progress" because there is no
reliable server-side signal for them.

Source: <https://design-system.service.gov.uk/patterns/complete-multiple-tasks/>

### 3. Plain, task-oriented labels beat internal names

The same GOV.UK guidance recommends task names that describe what the user will
do and, where possible, start with a verb. Internal names such as "Message
Activity" or "Audience & Contacts" describe the database, not the job.

**Applied:** Tabs were renamed to:

| Before | After |
| --- | --- |
| Send & Broadcast | Send message |
| Live Chat | Replies |
| Audience & Contacts | Customers |
| Analytics | Results |
| Message Activity | Delivery log |

The tab IDs and routes are unchanged, so no links break.

### 4. Ask only for what the task needs, and make consent explicit

NN/g's form-design guidance recommends minimizing fields, grouping related
inputs, and making the consequence of each choice clear. GOV.UK's error guidance
recommends telling the user what went wrong and how to fix it, next to the field.

**Applied:** Contact creation now has two separate checkboxes:

- **WhatsApp consent** (required before saving).
- **Marketing consent** (optional, default off).

Bulk import has the same two checkboxes and explicitly warns against importing a
purchased list or marketplace data without WhatsApp consent. The manual send form
adds a separate marketing-consent checkbox when the selected template is
marketing. The previous build silently defaulted contacts to marketing-opted-in,
which was both a UX bug and a compliance risk.

Sources:
- <https://www.nngroup.com/articles/web-form-design/>
- <https://design-system.service.gov.uk/components/error-summary/>

### 5. Wizards are for long tasks; do not turn every task into a wizard

NN/g's guidance on wizards says they help with long or complex tasks by breaking
them into steps, but they add overhead for short tasks. The send composer already
has four real steps: recipient, template, variables, and review. We kept the
steps but did not add another setup wizard on top of them.

Source: <https://www.nngroup.com/articles/wizards/>

### 6. Errors must say what happened and what to do next

NN/g's error-message guidance and GOV.UK's error summary both stress specific,
actionable language over codes and blame. The user should not have to translate
`131042` into a next action.

**Applied:** The Meta payment failure is surfaced as:

- What happened: Meta rejected the send for a payment or eligibility reason.
- What to do: top up the business's own WABA in Meta Billing.
- What not to expect: BEYONDVYU cannot pay, bundle, or mark up the fee.
- How to verify: send one approved Utility template and wait for the DELIVERED or
  READ webhook.

Sources:
- <https://www.nngroup.com/articles/error-message-guidelines/>
- <https://design-system.service.gov.uk/components/error-summary/>

### 7. Do not claim completion the system cannot prove

The most damaging UX failure in this product is a false "sent" or "delivered"
message. The interface must distinguish:

- **Submitted** — the API accepted the request.
- **Sent** — Meta accepted the message.
- **Delivered** — Meta's status webhook reported `DELIVERED`.
- **Read** — Meta's status webhook reported `READ`.

**Applied:** The header shows a delivery-proof panel sourced only from Meta
status webhooks. The next-step logic does not advance to "Ready to send" until a
webhook-confirmed delivery exists. A `SENT` row is never styled as delivered.

## What changed in the product

- Added a one-action **Next step** banner driven by readiness.
- Renamed tabs to task language.
- Collapsed the setup checklist when everything is complete.
- Made WhatsApp consent and marketing consent explicit and separate.
- Added a marketing-consent gate for manual marketing sends.
- Added tag-based segments for already-consented customers.
- Added reply snippets in the inbox, inserted by a human.
- Added retry and terminal-state visibility for scheduled sends.
- Added per-campaign and per-automation results with honest definitions.
- Added a pre-send Meta cost estimate that says "up to" and disclaims settlement.

## What we deliberately did not do

- **No auto-send AI replies.** Agent-assist drafts and constrained replies are a
  separate policy decision and require human approval. Shipping an auto-send
  before delivery is proven would increase the blast radius of a bad send.
- **No direct booking/POS/e-commerce connectors.** CSV/Excel import and a signed
  event API are the approved substitutes. A connector that cannot be tested
  end-to-end is worse than an import.
- **No team roles or permissions UI.** The permission model does not exist yet;
  showing role controls would be a false capability claim.
- **No carousel sending.** Meta supports carousel templates, but each card needs
  its own media and the current send path does not collect it.
- **No public price change.** Packaging and costs are still being validated.

## Open questions for user testing

These are hypotheses, not validated findings:

1. Does the owner understand the difference between "submitted" and "delivered"
   after one test send?
2. Does the next-step banner reduce time-to-first-send compared with the checklist?
3. Is the marketing-consent checkbox understood as separate from WhatsApp consent?
4. Do owners expect the "Results" tab to include manual one-off sends? (Currently
   it groups only campaign batches and automation rules.)
5. Does the inbox snippet flow work without a training call?

## Sources

- Nielsen Norman Group, "Progressive Disclosure" —
  <https://www.nngroup.com/articles/progressive-disclosure/>
- Nielsen Norman Group, "Web Form Design: 13 Empirically Backed Best Practices" —
  <https://www.nngroup.com/articles/web-form-design/>
- Nielsen Norman Group, "Wizards" —
  <https://www.nngroup.com/articles/wizards/>
- Nielsen Norman Group, "Error-Message Guidelines" —
  <https://www.nngroup.com/articles/error-message-guidelines/>
- GOV.UK Design System, "Complete multiple tasks" —
  <https://design-system.service.gov.uk/patterns/complete-multiple-tasks/>
- GOV.UK Design System, "Error summary" —
  <https://design-system.service.gov.uk/components/error-summary/>
- W3C, "Understanding Success Criterion 3.3.1: Error Identification" —
  <https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html>
