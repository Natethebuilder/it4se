# Roles

Who decides what comes in, who runs the MicroHack environment and who keeps each asset working. Names live in [`config/hub.yaml`](../config/hub.yaml) under `roles`, and the catalog site lists them.

## The roles

| Role | Does | Minimum | GitHub access |
| --- | --- | --- | --- |
| Portfolio lead | Owns the portfolio and the rules. Breaks ties, runs the quarterly review and approves emergency unlisting. | 1 | Admin on this repository |
| Catalog moderators | Decide what comes in and what goes out. Triage within five working days, two approvals per promotion, and can unlist in an emergency. | 2 | Write role in a moderators team named in CODEOWNERS. Approvals only count from people with write access. |
| Runtime owners | Run the MicroHack environment. Schedule events, watch quota and cost, fix provisioning mishaps and make sure every lab is torn down. | 2 | Triage role. Console admin and Owner on the event subscriptions |
| Hub maintainer | Keeps the catalog site, schema, workflows and packager working. | 1 | Maintain role |
| Asset owner and backup | Keep one asset working and current, answer drift reports and sign off on deliveries. | 1 + 1 per asset | Write on their asset repository |
| Contributor | Submits, refreshes or remixes assets through issues and pull requests. | | Read (public repository) |
| Session lead | Requests a delivery for an audience, runs it and reports how it went. | | Read |
| Coach | Supports participants during a session using the walkthrough. | | Read |

Two moderators and two runtime owners are the minimum, so no single person blocks admissions or deliveries during holidays. Until they are named, the portfolio lead covers both roles and the catalog shows them as open.

## RACI

R: responsible, A: accountable, C: consulted, I: informed.

| Activity | Portfolio lead | Moderators | Runtime owners | Asset owner | Contributor | Session lead |
| --- | --- | --- | --- | --- | --- | --- |
| Set portfolio priorities | A/R | C | C | I | I | C |
| Submit an asset | | I | | A | R | |
| Admit or reject | I | A/R | C | C | I | |
| Package for the console | | I | C | A | R | |
| Promote a lifecycle state | I | A/R | C | C | | |
| Schedule and provision a session | | | A/R | I | | C |
| Deliver a session | | | C | C | | A/R |
| Fix provisioning mishaps | | | A/R | C | | I |
| Respond to drift | | I | I | A/R | C | |
| Deprecate or retire | I | A/R | I | C | | I |
| Emergency unlist | A | R | I | I | | |

## Moderators

- Triage new submissions within five working days: ask for changes, reject with a reason, or add the `intake` label.
- Review catalog pull requests against the [admission gates](governance.md#admission-gates). Two moderator approvals are needed for every promotion.
- Work the weekly Freshness report: confirm owners have seen findings and apply the retirement triggers when they do not respond.
- Unlist an asset straight away for a security issue or cost overrun, then follow up within 24 hours.
- Step aside for assets they own.

## Runtime owners

Runtime owners run [netherlands.microhack.cloud](https://netherlands.microhack.cloud) for the catalog. They make sure it is used for listed assets, within budget, and that nothing is left running.

**Before an event**

- Accept or decline session requests within five working days, and agree the date as a range in CET, for example 09:00–12:00 CET.
- Check subscription quota for the asset's regions and SKUs against the participant count. Ask for quota early for per-participant capacity such as Fabric F2.
- Create the event with the asset's content pack and the matching `Quality` (Testing, Preview or GA).
- Deploy ahead where the asset supports it, then confirm paused resources are paused so they cost nothing until the day.

**On the day**

- Resume paused resources with GitHub Copilot and the az CLI, following the asset's instructions.
- Fix provisioning mishaps: find the failing lab and its deployment error in the console, fix the cause (quota, region capacity, policy or a script bug) and redeploy it. Tell the asset owner about anything caused by the asset so it is fixed at the source.

**After the event**

- Tear every lab down the same day and confirm nothing is left in the event subscriptions.
- Compare real cost with `estimatedDailyCostsUsd`. Report anything above twice the estimate to the asset owner and moderators, because two overruns trigger unlisting.
- Record the delivery on the session request issue, which counts towards promotion and against the Unused trigger.

## Asset owners

- Answer drift reports and Freshness findings within five working days.
- Keep `dependencies` current and set `lastVerified` after every smoke test or delivery.
- Name a backup owner before Preview. If you step away, hand over or ask moderators to deprecate. An asset with no owner for 30 days is deprecated.

## Joining or leaving a role

Open a pull request that changes `roles` in `config/hub.yaml` and, for moderators, the CODEOWNERS team. The portfolio lead approves it. Roles are reviewed at the quarterly portfolio review.
