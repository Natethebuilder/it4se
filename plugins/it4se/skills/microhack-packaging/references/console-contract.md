# MicroHack console contract (condensed)

A summary of the [lab automation README](https://github.com/microsoft/MicroHack/blob/main/99-MicroHack-Template/labautomation/README.md)
in microsoft/MicroHack (MIT). The source wins whenever the two disagree; check it before relying
on a detail here.

## What the console does

1. Imports the content pack from a repository and prepares the student and coach downloads.
2. Creates one Entra user per participant and adds them to any `groups` the pack asks for.
3. Picks subscriptions from its pool: one per lab in `subscription` mode, otherwise
   `labsPerSubscription` labs per subscription.
4. Runs `global-event-deploy.ps1` once per event, if it is enabled.
5. Runs `shared-deploy-lab.ps1` once per subscription.
6. Runs `deploy-lab.ps1` once per lab, in parallel, and shows each participant the credentials
   their run emitted.
7. Deletes every lab scope when the event ends.

## Downloads

| Audience | Receives |
| --- | --- |
| Students | `Readme.md`, `challenges/`, `img/` |
| Coaches | `Readme.md`, `walkthrough/`, `img/` |
| Nobody | `labautomation/` |

Pages support GitHub-flavoured Markdown, KaTeX, Mermaid, syntax highlighting and
`<secret group="..." name="..." show="true|false|alwayshidden|always" />`, which renders an
emitted credential.

## `lab-defaults.json`

Lives next to `deploy-lab.ps1`. Keys are case-sensitive; omitted keys take platform defaults.

| Key | Values |
| --- | --- |
| `$schema` | `https://raw.githubusercontent.com/microsoft/MicroHack/refs/heads/main/lab-defaults-schema.json` |
| `deploymentType` | `resourcegroup`, `resourcegroup-with-subscriptionowner` or `subscription` |
| `labsPerSubscription` | 1 to 100; ignored in `subscription` mode |
| `preferredLocation` | Comma-separated regions in priority order |
| `groups` | `GHCPUsers` (a GitHub Copilot seat), `M365-E5-Users` (an E5 licence), or empty |
| `estimatedDailyCostsUsd` | Per lab, at least 0 |
| `estimatedSharedDeploymentDailyCostsUsd` | Per subscription, at least 0 |
| `estimatedGlobalDeploymentDailyCostsUsd` | Per event; above 5 enables the global hook |
| `Quality` | `Testing`, `Preview` or `GA` |
| `contentPreparation` | Variants, removals, renames, ZIP exclusions and banners |

Forecast: `subs = labs` in `subscription` mode, otherwise `ceil(labs / labsPerSubscription)`;
`cost = days x (labs x (perLab + group surcharges) + subs x perSubscription + global)`.

## Scope and roles before your hook runs

| `deploymentType` | Participant scope | Subscription role | Resource group role |
| --- | --- | --- | --- |
| `resourcegroup` | A resource group in a shared subscription | Reader | Owner |
| `resourcegroup-with-subscriptionowner` | A resource group in a shared subscription | Owner | Owner |
| `subscription` | A whole subscription | Owner | none created |

The hook runs as a service principal with subscription Owner. Az PowerShell (`Az.Accounts`,
`Az.Resources`) and the Azure CLI are signed in with the lab subscription selected, and each
lab's CLI login is isolated. In the resource-group modes the group already exists in the first
preferred region. In `subscription` mode no group exists and `$ResourceGroupName` is empty.

## Hook signatures

The console validates the parameter block and skips a hook that does not match, leaving the
lab empty.

```powershell
# deploy-lab.ps1
param(
    [Parameter(Mandatory=$true)]
    [ValidateSet('subscription','resourcegroup','resourcegroup-with-subscriptionowner')]
    [string]$DeploymentType,
    [Parameter(Mandatory=$true)]
    [string]$SubscriptionId,
    [string]$ResourceGroupName = "",
    [string[]]$PreferredLocation = @(),
    [string[]]$AllowedEntraUserIds = @()
)

# shared-deploy-lab.ps1 and global-event-deploy.ps1
param(
    [Parameter(Mandatory=$true)]
    [string]$SubscriptionId,
    [Parameter(Mandatory=$true)]
    [string[]]$PreferredLocation = @(),
    [Parameter(Mandatory=$false)]
    [string[]]$AllowedEntraUserIds = @()
)
```

`deploy-lab.ps1` and `shared-deploy-lab.ps1` may declare `PreferredLocation` as a
comma-separated `[string]`; split it before use.

| Hook | Runs | Notes |
| --- | --- | --- |
| `global-event-deploy.ps1` | Once per event, in the lowest-GUID subscription, before shared hooks | Receives every participant. A failure stops the whole event. Its credentials go to everyone. |
| `shared-deploy-lab.ps1` | Once per subscription, before that subscription's labs | A failure stops every lab in the subscription. Credentials go to everyone in it. |
| `deploy-lab.ps1` | Once per lab, in parallel | `AllowedEntraUserIds` holds that lab's participants. |

## Credentials

Emit one hashtable per value. Names must be non-empty and unique; emitting a name again
replaces it.

```powershell
@{ HackboxCredential = @{ name = 'Search Endpoint'; value = $endpoint; note = 'Optional help text' } }
```

`PSCustomObject` output is ignored. The console supplies Subscription ID, Resource Group Name,
Entra ID and Portal URL values itself and drops emitted values with those names. Generate
passwords with `New-MhhStablePassword -Purpose '<name>'` so re-runs return the same value.

## Helper cmdlets

Auto-imported in every hook; `Get-Help <name> -Full` works.

| Cmdlet | Use |
| --- | --- |
| `Invoke-MhhDeploymentWithRegionFallback` | Deploys a resource-group Bicep or ARM template, falling back through `-PreferredLocations`. Creates or reuses the group, recreates it when needed and returns `Success`, `LocationUsed`, `DeploymentName`, `Outputs` (name to value), `DeploymentResult`, `Attempts` and `ReusedExistingResourceGroup`. Throws `RegionFallbackExhausted` when every region fails. `-RgOwnerEntraObjectIds` makes those IDs Owner on each attempt. |
| `Update-MhhToken` | Refreshes Az, CLI and OpenTofu credentials. Call between phases and inside polling loops; keep any single command under about 90 minutes. |
| `Get-MhhStableHash -Value -Length` | Deterministic, order-insensitive hash for stable names. |
| `New-MhhStablePassword -Purpose` | Password that stays the same across re-runs. |
| `Get-MhhLabUser` | Resolves `AllowedEntraUserIds` to users without a directory call. |
| `Get-MhhGroupName`, `Get-MhhDefaultLabGroup` | Entra groups the console created for the event. |
| `Invoke-MhhSynchronized` | Runs a block under a cross-lab lock. |
| `Set-MhhManagedIdentityRoleMember` | Adds a managed identity to a directory role. |
| `Remove-MhhResourceGroup` | Deletes a group, draining backup vaults and purging soft-deleted names. |
| `Invoke-MhhTofuCommand`, `Remove-MhhTofuWorkspace` | The only supported way to run OpenTofu. |
| `Test-MhhDeploymentFailureRetryable` | Classifies a failed deployment for custom retry loops. |

## Authoring rules

- Write for exactly one lab, and make re-runs converge on the same working lab.
- Never call `Connect-AzAccount`, `Set-AzContext`, `az login` or `az account set`.
- Avoid downloads and global state; up to 100 copies run at once.
- Honour `PreferredLocation` in order; warn when skipping a region and throw when none work.
  Never hard-code a region.
- Prefer Bicep or ARM through the region-fallback helper. OpenTofu state does not survive a
  reschedule and has no fallback helper.
- Grant `AllowedEntraUserIds` access to anything you create beyond the default roles.
- Delete groups with `Remove-MhhResourceGroup`, and re-grant access after recreating one.
