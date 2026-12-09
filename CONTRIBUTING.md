# Contributing to IT4SE

Thanks for sharing something that worked. There are five ways to contribute, and most of them start with an issue form rather than code.

| You want to | Do this |
| --- | --- |
| Add an asset you have delivered | Open a [Submit an asset](https://github.com/Natethebuilder/it4se/issues/new?template=submit-asset.yml) issue. Intake generates the manifest and a moderator triages it within five working days. |
| Run an asset for an audience | Open a [Request a session](https://github.com/Natethebuilder/it4se/issues/new?template=request-session.yml) issue. A runtime owner schedules it on the MicroHack console. |
| Flag something that no longer works | Open a [Report drift](https://github.com/Natethebuilder/it4se/issues/new?template=report-drift.yml) issue. The asset owner answers within five working days. |
| Update, remix or replace an asset | Open a pull request that edits its manifest, as described below. |
| Improve the hub itself | Open a pull request against the site, schema, scripts, workflows or plugin. |

## Ground rules

These apply to manifests, docs, examples and the asset repositories behind them. They match the [admission gates](docs/governance.md#admission-gates).

- **Public-safe.** Use fictional companies such as Contoso, Zava or Woodgrove. Never include customer names, customer data, speaker names or secrets.
- **Least privilege.** Participants get Reader plus the data-plane roles each lab needs. Owner or Contributor needs a written justification in the manifest.
- **Scripted.** Everything an asset deploys is created and removed by script, with no portal click-paths.
- **Licensed.** The source repository needs a licence that lets others run and adapt it.
- **Plain copy.** Show session times as ranges in CET, for example 09:00–12:00 CET, and never state AI credit amounts.

## Updating an asset

Each asset is one file, `catalog/assets/<slug>.yaml`, and the file name must match its `slug`. The schema in `catalog/schema/asset.schema.json` documents every field, and editors with the YAML extension pick it up through `.vscode/settings.json`.

| Change | What to edit |
| --- | --- |
| Refresh in place | Keep the slug. Update `dependencies`, then set `lastVerified` after a smoke test. |
| Remix | Add a new manifest with `derivedFrom: <original-slug>`. |
| Supersede | Set `supersededBy: <new-slug>` on the old asset and deprecate it. |
| Lifecycle change | Follow [governance](docs/governance.md#lifecycle). Promotions need two moderator approvals and linked evidence. |
| Add or replace a cover | Save a 1600×1000 WebP as `site/media/<slug>.webp`, then set `media.cover` and a `media.alt` that describes the image. |

## Changing the rules

Lifecycle states, gates, retirement triggers, roles and the RACI live in `config/hub.yaml`. Change them there and update the matching page in `docs/` in the same pull request. Rule changes need the portfolio lead's approval.

## Before you open a pull request

```bash
npm ci
npm run check
```

Run `pwsh tests/Test-Checker.ps1` too if you changed the packager or checker, and preview site changes with `npm run build` followed by `python3 -m http.server 8000 --directory site`.

The Validate workflow runs the same checks on every pull request, and [code owners](.github/CODEOWNERS) request a moderator review automatically. Fill in the pull request template so reviewers know what kind of change it is.

## Conduct

Be kind and specific in reviews. Moderators explain every rejection with the gate or trigger it relates to, and the portfolio lead breaks ties when moderators disagree.
