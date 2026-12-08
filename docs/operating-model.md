# Operating model

IT4SE (IT for Solution Engineering) adapts the value-stream idea from IT4IT to Solution Engineering. Instead of managing IT services, it manages reusable SE assets such as labs, workshops, demos, tools, building blocks and agent skills, and delivers them on demand on the MicroHack console.

IT4IT is a trademark of The Open Group. IT4SE is an independent adaptation and is not affiliated with or endorsed by The Open Group.

## Value streams

```mermaid
flowchart LR
    S2P["Scout to Portfolio"]
    S2Pub["Submit to Publish"]
    R2D["Request to Deliver"]
    D2R["Drift to Refresh"]
    S2P --> S2Pub --> R2D --> D2R
    D2R -- "refresh or remix" --> S2Pub
    D2R -- "gaps and retirements" --> S2P
```

| Value stream | Inspired by | Steps | Where it happens |
| --- | --- | --- | --- |
| Scout to Portfolio | Strategy to Portfolio | Spot demand in field requests, map gaps against the catalog, nominate or commission assets, review the portfolio each quarter. | Quarterly review, catalog site |
| Submit to Publish | Requirement to Deploy | Submit through the issue form, automated intake checks, moderator triage and listing, package with the Copilot agent, smoke-test on the console, two moderator approvals. | Issues, Intake workflow, packager plugin |
| Request to Deliver | Request to Fulfill | Request a session, schedule with a runtime owner, deploy ahead and pause costs, resume on the day with Copilot and the az CLI, deliver, tear down and reconcile cost. | Session request issues, MicroHack console |
| Drift to Refresh | Detect to Correct | Weekly freshness scan, drift detected or reported, owner triages, then refresh, remix, deprecate or retire. | Freshness workflow, drift issues |

## Building blocks

| IT4SE piece | Plays the role of | Lives in |
| --- | --- | --- |
| Asset manifest | Service model: one record per asset with owners, lifecycle, dependencies and delivery details | `catalog/assets/<slug>.yaml`, validated by `catalog/schema/asset.schema.json` |
| Catalog site | Offer catalog: searchable and filterable, with request links | `site/`, published to GitHub Pages |
| Submission and drift issues | Demand and incident records | Issue forms in `.github/ISSUE_TEMPLATE/` |
| Intake workflow | Requirement checks and the release gate into the catalog | `.github/workflows/intake.yml` |
| MicroHack packager | Build and package: turns an asset's code into a console content pack | `plugins/it4se/` (Copilot CLI plugin) |
| Content-pack checker | Test against the release contract | `Test-ContentPack.ps1`, run in Validate |
| MicroHack console | Fulfilment: provisions per-participant labs and tears them down | [netherlands.microhack.cloud](https://netherlands.microhack.cloud) |
| Cost estimates and reconciliation | Usage and chargeback | `lab-defaults.json` and the runtime owners' post-event check |
| Freshness scan | Monitoring: licences, archived repositories, retiring dependencies, overdue verification, DNS | `.github/workflows/freshness.yml` |
| Hub domain | Stable addresses for hosted assets | `dns/zone.bicep`, see [domains](domains.md) |

The rules that connect them, namely admission gates, lifecycle and retirement triggers, are in [governance](governance.md), and the people are in [roles](roles.md).

## Why GitHub-native

The hub uses what GitHub already provides: issue forms for intake, Actions for checks, pull requests and CODEOWNERS for decisions, and Pages for the catalog. It needs no servers, database or sign-in, and every decision leaves a record in the repository.

Options considered:

| Option | Strength | Limit |
| --- | --- | --- |
| Backstage software catalog | Rich plugins and an established catalog model | Needs hosting, a database and someone to run it. Heavy for a few dozen assets. |
| GitHub topics, Projects and template repositories | Free, and already where the assets live | No admission rules, lifecycle or console metadata. Discovery is limited to GitHub search. |
| The MicroHack console's own lab list | Already where sessions run | Lists only console-ready labs, with no tools, building blocks or skills, and no governance trail. |

If the catalog outgrows this, the manifests map closely onto Backstage `Component` entities, so a later move does not lose data.
