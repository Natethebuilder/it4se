# Packaging for the MicroHack console

The MicroHack console at [netherlands.microhack.cloud](https://netherlands.microhack.cloud) runs content packs: a Readme, challenge pages, coach walkthroughs and a `labautomation/` folder of PowerShell hooks that deploy one isolated lab per participant. The contract is defined by the [MicroHack lab automation README](https://github.com/microsoft/MicroHack/blob/main/99-MicroHack-Template/labautomation/README.md).

IT4SE ships a Copilot CLI plugin that reads an asset's codebase and produces that pack.

## Install the plugin

```bash
copilot plugin install Natethebuilder/it4se:plugins/it4se
```

It adds:

- the **microhack-packager** agent, which surveys the asset and writes the pack;
- the **microhack-packaging** skill, which holds the console contract, proven patterns, a template pack and `Test-ContentPack.ps1`.

## Package an asset

From a clone of the asset's repository:

```bash
copilot --agent microhack-packager
```

Or start `copilot` and pick **microhack-packager** with `/agent`. Then ask it to package the repository, or name a folder. The agent:

1. **Surveys** the asset: what it deploys, what participants do, which roles they need and what it costs.
2. **Proposes a mapping** from the asset to challenges, walkthroughs and hooks, then waits for your approval.
3. **Writes the content** in your words: `Readme.md`, `challenges/challenge-NN.md`, `challenges/finish.md` and `walkthrough/challenge-NN/solution-NN.md`.
4. **Writes the automation**: `lab-defaults.json`, `deploy-lab.ps1`, `main.bicep` and, when needed, `shared-deploy-lab.ps1` or `global-event-deploy.ps1`.
5. **Verifies** with `Test-ContentPack.ps1 -Strict`, `az bicep build` and a PowerShell parse of every hook.
6. **Hands off** with a summary and the `delivery.microhack` block for the catalog manifest.

It works on a `microhack/<slug>` branch and does not push, deploy or change anything on the console without your approval. If it finds a secret, it stops and asks you to rotate it.

## Rules the packager follows

- **Least privilege.** Participants get Reader on their resource group plus the data-plane roles each lab needs. The console grants Owner on the lab resource group by default, so the template downgrades it.
- **Deploy ahead, pause costs.** Expensive resources such as Fabric capacity are deployed days before the event and paused. Runtime owners resume them on the day.
- **Provision in the hooks.** Each lab provisions exactly what it needs in its own hooks, with event-wide resources in `global-event-deploy.ps1`. There is no separate organiser tooling.
- **No Copilot seats from the console.** Packs do not request the `GHCPUsers` group. Organisers arrange GitHub Copilot seats separately.
- **Cost estimates.** Every pack states `estimatedDailyCostsUsd` and, when used, the shared and global estimates. The global estimate must be above 5 for the console to run the global hook.

The details are in the skill's [`references/patterns.md`](../plugins/it4se/skills/microhack-packaging/references/patterns.md).

## Check a pack by hand

```bash
pwsh -NoProfile -File plugins/it4se/skills/microhack-packaging/scripts/Test-ContentPack.ps1 path/to/pack -Strict
```

It exits 0 when clean, 1 on errors (or on warnings with `-Strict`) and 2 when the path is not a folder. Add `-Json` for machine-readable output. The rule list is in the skill's [`SKILL.md`](../plugins/it4se/skills/microhack-packaging/SKILL.md).

## From pack to catalog

1. Ask a runtime owner to import the pack on a `Testing` event and run a smoke test with two or three labs.
2. Update the manifest's `delivery.microhack` block with `status: ready`, the `contentPack` folder, hooks, groups and cost estimates. The packager's hand-off prints this block.
3. Open a pull request. Promotion to Preview follows the rules in [governance](governance.md#lifecycle).

## To confirm with runtime owners

These are not documented in the console contract and should be confirmed on a `Testing` event before relying on them:

- whether the console imports a pack from a subfolder of a repository, or only from the root;
- the value to use for a secret group in `lab-defaults.json`;
- whether downgrading the participant's default Owner role on the lab resource group has side effects in the console.
