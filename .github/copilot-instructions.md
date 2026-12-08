# Copilot instructions for IT4SE

IT4SE is a governed catalog of reusable Solution Engineering assets. Assets are delivered on the MicroHack console at netherlands.microhack.cloud.

## Layout

- `catalog/assets/<slug>.yaml`: one manifest per asset, validated against `catalog/schema/asset.schema.json`. The file name must match `slug`.
- `config/hub.yaml`: roles, lifecycle states, admission gates, retirement triggers and the hub domain. The site and docs read from it, so change rules here first.
- `scripts/`: Node ES modules. `build-catalog.mjs` validates and writes `site/catalog.json`. `intake.mjs` turns submission issues into manifests. `freshness.mjs` is the weekly drift scan.
- `site/`: static catalog with no build step. Plain HTML, CSS and ES modules, with no frameworks.
- `plugins/it4se/`: Copilot CLI plugin with the `microhack-packager` agent and the `microhack-packaging` skill, which includes `Test-ContentPack.ps1`.
- `dns/zone.bicep`: Azure DNS zone for asset subdomains. Records come from `dns/records.generated.json`.

## Commands

- `npm run check` validates every manifest. `npm run build` also writes the site data.
- `npm run intake:dry-run` parses `tests/fixtures/submission-issue.md`.
- `pwsh tests/Test-Checker.ps1` tests the content-pack checker.

## Rules

- Never add customer names, customer data, speaker names or secrets, even in examples. Use fictional companies such as Contoso, Zava or Woodgrove.
- Participants get Reader plus data-plane roles. Do not grant Owner or Contributor without a written justification.
- MicroHack content packs follow the console contract in `plugins/it4se/skills/microhack-packaging/references/console-contract.md`.
- Show session times as ranges in CET, for example 09:00–12:00 CET.
- Keep copy plain and specific. Never state AI credit amounts.
