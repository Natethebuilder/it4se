<#
.SYNOPSIS
Deploys resources every lab in an event shares, once per event.
.DESCRIPTION
IT4SE optional hook. To use it, copy this file and global.bicep into labautomation/, set
estimatedGlobalDeploymentDailyCostsUsd in lab-defaults.json above 5, then re-import the pack.
The console runs it once per event, in the event's lowest-GUID subscription, with the object ID
of every participant, before any shared-deploy-lab.ps1 run. If it fails, no lab deploys.
Everything emitted here is shown to every participant, so emit only non-secret names and IDs.
.PARAMETER SubscriptionId
The subscription that holds the shared resources.
.PARAMETER PreferredLocation
Regions in priority order, from lab-defaults.json.
.PARAMETER AllowedEntraUserIds
Entra object IDs of every participant in the event.
#>
param(
    [Parameter(Mandatory=$true)] [string]$SubscriptionId,
    [Parameter(Mandatory=$true)] [string[]]$PreferredLocation = @(),
    [Parameter(Mandatory=$false)] [string[]]$AllowedEntraUserIds = @()
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lab-access.ps1')

$locations = @($PreferredLocation | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
if ($locations.Count -eq 0) { throw 'No preferred regions were passed. Set preferredLocation in lab-defaults.json.' }

# A fixed name keeps re-runs idempotent when participants are added. Never deploy shared
# resources into a participant's resource group.
$resourceGroupName = 'event-shared'

$result = Invoke-MhhDeploymentWithRegionFallback `
    -PreferredLocations   $locations `
    -ResourceGroupName    $resourceGroupName `
    -TemplateFile         (Join-Path $PSScriptRoot 'global.bicep') `
    -DeploymentNamePrefix 'event' `
    -Tag                  @{ 'managed-by' = 'it4se-microhack' }
if (-not $result.Success) { throw "Deploying the shared resources into $resourceGroupName did not succeed." }

Update-MhhToken | Out-Null

# Participants can find the shared resources and read the datasets, nothing more.
$rgScope = "/subscriptions/$SubscriptionId/resourceGroups/$resourceGroupName"
$storageScope = "$rgScope/providers/Microsoft.Storage/storageAccounts/$($result.Outputs.storageAccountName)"
foreach ($userId in $AllowedEntraUserIds) {
    Grant-LabRole -Scope $rgScope -PrincipalId $userId -Role 'Reader'
    Grant-LabRole -Scope $storageScope -PrincipalId $userId -Role 'StorageBlobDataReader'
}

@{ HackboxCredential = @{ name = 'Shared Storage Account'; value = $result.Outputs.storageAccountName; note = 'Read-only datasets for every lab, in the datasets container' } }
