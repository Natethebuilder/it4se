# IT4SE · IT for Solution Engineering

A governed catalog of reusable Solution Engineering assets: labs, workshops, bootcamps, demos, tools, building blocks and skills. Each one worked in the field once. IT4SE makes sure anyone can run it again, delivered on demand through the [MicroHack console](https://netherlands.microhack.cloud).

**[Browse the catalog](https://natethebuilder.github.io/it4se/)** · [Submit an asset](https://github.com/Natethebuilder/it4se/issues/new?template=submit-asset.yml) · [Request a session](https://github.com/Natethebuilder/it4se/issues/new?template=request-session.yml) · [Report drift](https://github.com/Natethebuilder/it4se/issues/new?template=report-drift.yml)

Submissions and requests are GitHub issues. Enterprise Managed User accounts (handles ending in `_microsoft`) get a 404 on these forms because they can't open issues on public repositories outside their enterprise, so use a personal GitHub account.

## How it works

IT4SE takes its shape from IT4IT: four value streams move an asset from an idea to a session people can book, and back again when products change.

| Value stream | Purpose | Where it happens |
| --- | --- | --- |
| Scout to Portfolio | Decide what the portfolio needs before anyone builds. | Quarterly review by the portfolio lead and moderators |
| Submit to Publish | Turn something that worked once into an asset anyone can run. | Submit issue, Intake workflow, moderator triage, catalog pull request |
| Request to Deliver | Run a session on the MicroHack console whenever it is needed. | Request issue, runtime owners, MicroHack console |
| Drift to Refresh | Keep assets current as products, models and SKUs change. | Weekly freshness scan, drift reports, refresh and remix pull requests |

Every asset has a manifest in [`catalog/assets/`](catalog/assets) that is validated against [`asset.schema.json`](catalog/schema/asset.schema.json). The rules themselves live in [`config/hub.yaml`](config/hub.yaml). The site, docs and workflows all read from these files.

## Lifecycle

| State | Console label | Meaning |
| --- | --- | --- |
| Incubating | Testing | Listed and being hardened. Expect rough edges and run it with the owner. |
| Preview | Preview | Delivered successfully with an owner and a backup. Fine for friendly audiences. |
| Verified | GA | Repeatable and smoke-tested. Anyone can run it without the author. |
| Deprecated | Unlisted for new events | Still listed with a removal date. No new sessions are scheduled. |
| Retired | Removed | Removed from the console. Kept in the catalog for lineage. |

Assets get in through nine [admission gates](docs/governance.md#admission-gates) and go out through eight [retirement triggers](docs/governance.md#what-gets-taken-out). Refreshes, remixes (`derivedFrom`) and replacements (`supersededBy`) are described in [governance](docs/governance.md#refresh-remix-or-supersede).

## Roles

| Role | Responsibility |
| --- | --- |
| Portfolio lead | Owns the portfolio and the rules, breaks ties and runs the quarterly review. |
| Catalog moderators | Decide what comes in and what goes out. Two approvals per promotion. |
| Runtime owners | Run the MicroHack environment: schedule events, watch quota and cost, fix provisioning mishaps and confirm teardown. |
| Hub maintainer | Keeps the site, schema, workflows and packager working. |
| Asset owner and backup | Keep one asset working and current. |
| Contributor, session lead, coach | Submit and refresh assets, run sessions, support participants. |

Moderators and runtime owners are open roles that need at least two people each. See [joining a role](docs/roles.md#joining-or-leaving-a-role) to volunteer.

## Package an asset for the MicroHack console

The `it4se` plugin for GitHub Copilot CLI adds the `microhack-packager` agent. It reads an asset's repository and writes a console content pack (lab automation hooks, `lab-defaults.json` and a walkthrough), then checks the pack against the console contract.

```bash
copilot plugin install Natethebuilder/it4se:plugins/it4se
copilot --agent microhack-packager
```

You can also run the checker on its own:

```powershell
pwsh plugins/it4se/skills/microhack-packaging/scripts/Test-ContentPack.ps1 -Path <content-pack-folder>
```

See [MicroHack packaging](docs/microhack-packaging.md) for the contract and review steps.

## Domain

Hosted assets get a stable address under one hub domain, such as `woodgrove.it4se.io` or `adoption.it4se.io`, reserved in each manifest's `hosting` block. `it4se.io` is a proposal until it is registered through the corporate domain process. See [domains](docs/domains.md).

## Develop locally

Requires Node.js 20 or later. PowerShell 7 is needed only for the checker tests.

```bash
npm ci
npm run check            # validate every manifest
npm run build            # validate and write site/catalog.json
npm run intake:dry-run   # parse the sample submission issue
pwsh tests/Test-Checker.ps1
python3 -m http.server 8000 --directory site
```

| Path | Contents |
| --- | --- |
| `catalog/` | Asset manifests and their JSON Schema |
| `config/hub.yaml` | Lifecycle, gates, triggers, value streams, roles, RACI and domain |
| `site/` | Static catalog site with no build step and no frameworks |
| `scripts/` | Catalog build, issue intake and freshness scan |
| `plugins/it4se/` | Copilot CLI plugin with the packager agent, skill, templates and checker |
| `dns/zone.bicep` | Azure DNS zone for asset subdomains |
| `docs/` | Governance, roles, operating model, packaging and domains |
| `.github/` | Issue forms, workflows, pull request template and code owners |

Each card shows a cover from `site/media/<slug>.webp` (1600×1000), set by `media.cover` and `media.alt` in the manifest. The checker fails when the file is missing, and assets without a cover show their type icon instead.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Report vulnerabilities and exposed secrets privately as described in [SECURITY.md](SECURITY.md).

## Licence

The hub is available under the [MIT licence](LICENSE). Each asset keeps the licence of its own source repository. The self-hosted fonts in [`site/fonts/`](site/fonts) are under the SIL Open Font License 1.1.

IT4IT is a trademark of The Open Group. IT4SE is an independent project and is not affiliated with or endorsed by The Open Group.
