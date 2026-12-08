---
name: microhack-packaging
description: Console contract, templates and checker for packaging assets as MicroHack console content packs (netherlands.microhack.cloud). Use when creating or reviewing labautomation hooks, lab-defaults.json, challenge and walkthrough pages, or when Test-ContentPack.ps1 reports findings.
---

# MicroHack packaging

Paths below are relative to this skill's folder.

| Need | Use |
| --- | --- |
| What the console expects | `references/console-contract.md` |
| Least privilege, pause-ahead, shared data, subscription mode | `references/patterns.md` |
| A pack that already passes the checker | `templates/content-pack/` |
| Resources shared by every lab in an event | `templates/optional-hooks/` |
| Check a pack | `pwsh -NoProfile -File scripts/Test-ContentPack.ps1 <pack> -Strict` |

## Pack layout

```text
<pack>/
  Readme.md                     students and coaches
  challenges/                   students only; challenge-NN.md and finish.md
  walkthrough/                  coaches only; challenge-NN/solution-NN.md
  img/                          both
  labautomation/                never downloaded
    lab-defaults.json           sizing, regions, cost, quality, groups
    deploy-lab.ps1              once per lab, in parallel
    shared-deploy-lab.ps1       once per subscription, before the labs
    global-event-deploy.ps1     once per event; needs global cost above 5
    main.bicep                  what deploy-lab.ps1 deploys
```

## Checker

`Test-ContentPack.ps1 <pack> [-Strict] [-Json]` exits 0 when clean, 1 on errors (or on warnings
with `-Strict`) and 2 when the path is not a folder. Rules:

| Rule | Severity | Fix |
| --- | --- | --- |
| `pack.readme`, `pack.challenges` | error | Add `Readme.md` and at least one challenge page. |
| `pack.walkthrough` | warning | Add solution pages, or coaches get only the Readme. |
| `pack.case` | warning | Use the exact folder and hook names; selection is case-sensitive. |
| `defaults.*` | error or warning | Match the lab-defaults schema; give at least two regions and every cost. |
| `hook.params` | error | Copy the parameter block from the template exactly. |
| `hook.forbidden` | error | Remove sign-in and context changes; run OpenTofu through `Invoke-MhhTofuCommand`. |
| `hook.global-cost` | error | Set `estimatedGlobalDeploymentDailyCostsUsd` above 5, or remove the global hook. |
| `hook.parse` | error | Fix the PowerShell syntax error. |
| `hook.location` | warning | Put hooks and `lab-defaults.json` directly in `labautomation/`. |
| `hook.credential` | warning | Emit `@{ HackboxCredential = @{ name = ...; value = ... } }`. |
| `hook.new-rg` | warning | Deploy into `$ResourceGroupName`; the console creates it. |
| `hook.internet` | warning | Ship content in the pack or a template instead of downloading. |
| `hook.dotsource` | warning | Dot-source with `(Join-Path $PSScriptRoot '<file>')`. |
| `access.rg-owner`, `access.grant`, `access.downgrade`, `access.scope` | warning | Narrow participant roles, or justify them in the manifest. |
| `bicep.location` | warning | Default `location` to `resourceGroup().location`. |
| `link.broken`, `link.spoiler` | warning | Keep links inside what each audience downloads. |
| `secret` | error | Remove the secret, rotate it and pass values through outputs. |
