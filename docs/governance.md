# Governance

The rules for what gets into the catalog, how assets move through their lifecycle and what gets taken out. The machine-readable source is [`config/hub.yaml`](../config/hub.yaml); the catalog site renders the same data. Change the rules there first, then update this page in the same pull request.

## Admission gates

Every asset is checked against nine gates. Intake checks what it can automatically, and moderators check the rest during triage.

| Gate | Rule | Checked by |
| --- | --- | --- |
| Named owner | A primary owner who answers within five working days, and a backup owner before Preview. | Intake (owner is the submitter), moderators |
| Clear outcome | States what participants can do afterwards, who it is for and how long it takes. | Schema (summary, audience, duration), moderators |
| Scripted deploy and teardown | Everything it deploys is created and removed by script. No portal click-paths. | Moderators, packager |
| Passes the console contract | Console-delivered assets pass `Test-ContentPack.ps1` and state cost estimates in `lab-defaults.json`. | Checker |
| Least privilege | Participants get Reader plus data-plane roles. Contributor or Owner needs a written justification in the manifest. | Checker (`access.*` rules), moderators |
| Public-safe | Fictional companies only. No customer names, customer data or secrets anywhere in the repository. | Checker (`secret` rule), moderators |
| Licensed for reuse | The source repository carries a licence that allows others to run and adapt it. | Intake and freshness scan (GitHub licence detection) |
| Current | Uses no retired services, SKUs or models, and none that retire within 90 days. | Freshness scan (`dependencies[].retires`), moderators |
| Not a duplicate | Extends, remixes or supersedes an existing asset instead of copying it. | Intake (slug and subdomain uniqueness), moderators |

An asset that misses a gate can still be listed as Incubating when the gap is written down under `knownGaps` with a plan to close it. It cannot be promoted to Preview until every gate passes.

## How an asset gets in

1. **Submit.** The owner opens a [Submit an asset](https://github.com/Natethebuilder/it4se/issues/new?template=submit-asset.yml) issue.
2. **Intake checks.** The Intake workflow validates the form, generates the manifest and comments with the result. Problems add the `needs-info` label, and editing the issue re-runs the checks.
3. **Triage.** A moderator reviews the submission within five working days and either asks for changes, rejects it with a reason, or adds the `intake` label.
4. **Catalog pull request.** The `intake` label opens a pull request that adds `catalog/assets/<slug>.yaml`. GitHub holds Validate on pull requests opened by automation, so the moderator selects **Approve workflows to run** in the merge box to start it. Edits to the issue update the branch.
5. **Listing.** Merging lists the asset as Incubating with `admission.status: nominated`. Once every gate passes, a moderator sets `admission.status: admitted`, adds their handle to `decidedBy` and records the date.

Decision rules:

- Listing as Incubating needs one moderator approval. Every promotion needs two.
- Owners never approve their own asset. Moderators who own an asset step aside for it.
- Rejected submissions stay closed with the reason in the issue, so the same question is not reopened.
- The portfolio lead breaks ties.

## Lifecycle

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Incubating: listed
    Incubating --> Preview: promote
    Preview --> Verified: promote
    Incubating --> Deprecated
    Preview --> Deprecated
    Verified --> Deprecated
    Deprecated --> Retired: after notice
    Retired --> [*]
```

| State | MicroHack console | Meaning | Limit |
| --- | --- | --- | --- |
| Incubating | Quality `Testing` | Listed and being hardened. Expect rough edges and run it with the owner. | 90 days, then promote or deprecate |
| Preview | Quality `Preview` | Delivered successfully with an owner and a backup. Fine for friendly audiences. | Re-verify every 60 days |
| Verified | Quality `GA` | Repeatable and smoke-tested. Anyone can run it without the author. | Re-verify every 120 days |
| Deprecated | Unlisted for new events | Still listed with a removal date. No new sessions are scheduled. | At least 30 days' notice |
| Retired | Removed | Removed from the console. Kept in the catalog for lineage. | |

| Promotion | Needs |
| --- | --- |
| Incubating to Preview | All admission gates pass, a backup owner, one successful delivery or console smoke test, two moderator approvals. |
| Preview to Verified | Three successful deliveries including one led by someone other than the author, a complete coach walkthrough, a smoke test inside the freshness window, two moderator approvals. |

Re-verifying means running the console smoke test or a real delivery, then setting `lastVerified` in the manifest. Runtime owners keep the console's `Quality` setting in step with the catalog state.

## What gets taken out

Moderators apply these triggers. The weekly [freshness scan](../.github/workflows/freshness.yml) flags most of them in the open **Freshness report** issue.

| Trigger | Rule | Action |
| --- | --- | --- |
| Stale | Past its freshness window without being re-verified. | Deprecate |
| Failing | Smoke test failing for more than 14 days, or two failed deliveries in a row. | Deprecate |
| Dependency retiring | A service, SKU or model it needs retires within 90 days and no refresh is planned. | Deprecate |
| Orphaned | No owner for 30 days. | Deprecate |
| Unused | No sessions for 6 months (Preview) or 12 months (Verified). | Deprecate |
| Superseded | A newer asset covers the same outcome. | Deprecate |
| Security issue | Exposed secret, customer data or an exploitable deployment. | Unlist now |
| Cost overrun | Real cost above twice the estimate across two deliveries. | Unlist until fixed |

**Deprecating.** Open a pull request that sets `lifecycle: deprecated` and adds a `deprecation` block with `announced`, `reason` and a `removeAfter` date at least 30 days out. Tell the owner and any session lead with a booked session. Runtime owners unlist it for new events.

**Retiring.** After `removeAfter`, set `lifecycle: retired`, ask runtime owners to remove it from the console, and remove `hosting` or set it to `planned` so its DNS record is deleted. The manifest stays so remixes keep their lineage.

**Emergency unlisting.** For a security issue or cost overrun, any moderator unlists it on the console straight away, then opens the pull request and tells the owner and the portfolio lead within 24 hours. Exposed secrets are rotated first and removed from history second. Report security issues privately through [SECURITY.md](../SECURITY.md).

## Refresh, remix or supersede

Old assets are updated for new products in one of three ways. Each is a normal pull request.

| Path | When | In the manifest |
| --- | --- | --- |
| Refresh in place | Same outcome, updated steps, SKUs or models. | Same slug. Update `dependencies` and set `lastVerified` after the smoke test. |
| Remix | A new outcome or audience built from an existing asset. | New slug with `derivedFrom: <original>`. The original lists the remix automatically. |
| Supersede | A new asset replaces an old one. | The old asset gets `supersededBy: <new>` and is deprecated. |

Examples in the catalog: `devai-day-planner` is a remix of `ai-adoption-planner`, and `microhack-fabric-helpers` was extracted from `agentic-data-bootcamp` as a building block.

Record every service, SKU and model an asset needs under `dependencies`, with a `retires` date when one is announced. The freshness scan raises it 90 days ahead, which is the signal to refresh.

## Exceptions

An exception is a known gap with an owner and a date. Write it under `knownGaps` in the manifest, for example "Participants are Owner on their resource group until the deployment is refactored", and add the justification required by the least-privilege gate. Exceptions block promotion to Verified.

## Quarterly portfolio review

The portfolio lead, moderators and runtime owners meet once a quarter to review deliveries and cost per asset, open drift, assets nearing their limits, and gaps that field requests show the catalog does not cover. The outcome is a short list of assets to commission, refresh or retire, recorded as issues.
