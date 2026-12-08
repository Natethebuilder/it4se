<#
.SYNOPSIS
Deploys one participant's lab. The MicroHack console runs it once per lab, many labs in parallel.
.DESCRIPTION
IT4SE template. Before it runs, the console signs in, selects the lab subscription and, in
resourcegroup mode, creates the lab resource group and makes the participant its Owner.
This script:
  1. deploys main.bicep into the lab resource group, falling back to the next preferred
     region when one lacks capacity;
  2. leaves the participant with the narrowest role the lab needs ($ParticipantRgRole);
  3. emits the values the participant needs as HackboxCredential entries.
It is idempotent: a re-run updates the lab in place.
.PARAMETER DeploymentType
resourcegroup, resourcegroup-with-subscriptionowner or subscription, from lab-defaults.json.
.PARAMETER SubscriptionId
The subscription that holds the lab.
.PARAMETER ResourceGroupName
The lab resource group. Empty in subscription mode, where this script derives a stable name.
.PARAMETER PreferredLocation
Regions in priority order, from lab-defaults.json.
.PARAMETER AllowedEntraUserIds
Entra object IDs of the participants who use this lab.
#>
param(
    [Parameter(Mandatory=$true)]
    [ValidateSet('subscription','resourcegroup', 'resourcegroup-with-subscriptionowner')]
    [string]$DeploymentType,

    [Parameter(Mandatory=$true)]
    [string]$SubscriptionId,

    [string]$ResourceGroupName = "",

    [string[]]$PreferredLocation = @(),

    [string[]]$AllowedEntraUserIds = @()
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lab-access.ps1')

# ---- Settings ---------------------------------------------------------------------------------
# Role participants keep on their resource group in resourcegroup mode. The platform grants
# Owner; the IT4SE least-privilege gate asks for the narrowest role the lab needs. Prefer Reader
# plus data-plane roles. Contributor or Owner needs a justification in the asset manifest
# (delivery.microhack.participantAccess).
$ParticipantRgRole = 'Reader'

# In resourcegroup mode participants are also Reader on the whole subscription, so they can see
# the other labs' resource groups. Set to $true to remove that.
$RemoveSubscriptionReader = $false

$TemplateFile = Join-Path $PSScriptRoot 'main.bicep'
$TemplateParameters = @{ namePrefix = 'lab' }
# -----------------------------------------------------------------------------------------------

$locations = @($PreferredLocation | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
if ($locations.Count -eq 0) { throw 'No preferred regions were passed. Set preferredLocation in lab-defaults.json.' }

if ($DeploymentType -eq 'subscription') {
    # The console creates no resource group in subscription mode. Derive a name that is the same
    # on every run, so a re-run updates the lab instead of creating a second one.
    $ResourceGroupName = 'lab-' + (Get-MhhStableHash -Value $AllowedEntraUserIds -Length 12)
}
elseif ([string]::IsNullOrWhiteSpace($ResourceGroupName)) {
    throw "ResourceGroupName must be provided when DeploymentType is '$DeploymentType'."
}

# RgOwnerEntraObjectIds is left out on purpose: the helper would make participants Owner on every
# attempt. The role is set below instead, which also restores access if the group was recreated.
$result = Invoke-MhhDeploymentWithRegionFallback `
    -PreferredLocations      $locations `
    -ResourceGroupName       $ResourceGroupName `
    -TemplateFile            $TemplateFile `
    -TemplateParameterObject $TemplateParameters `
    -DeploymentNamePrefix    'lab' `
    -Tag                     @{ 'managed-by' = 'it4se-microhack' }
if (-not $result.Success) { throw "Deploying the lab into $ResourceGroupName did not succeed." }

Update-MhhToken | Out-Null

if ($DeploymentType -eq 'resourcegroup') {
    $rgScope = "/subscriptions/$SubscriptionId/resourceGroups/$ResourceGroupName"
    foreach ($userId in $AllowedEntraUserIds) {
        # Grant first, then remove broader roles, so the participant never loses access mid-run.
        Grant-LabRole -Scope $rgScope -PrincipalId $userId -Role $ParticipantRgRole
        foreach ($role in 'Owner', 'Contributor') {
            if ($role -ne $ParticipantRgRole) { Revoke-LabRole -Scope $rgScope -PrincipalId $userId -Role $role }
        }
        if ($RemoveSubscriptionReader) {
            Revoke-LabRole -Scope "/subscriptions/$SubscriptionId" -PrincipalId $userId -Role 'Reader'
        }

        # Data-plane example: let the participant read blobs in a storage account main.bicep creates.
        # Grant-LabRole -Role 'StorageBlobDataReader' -PrincipalId $userId `
        #     -Scope "$rgScope/providers/Microsoft.Storage/storageAccounts/$($result.Outputs.storageAccountName)"
    }
}

# Cost control: to deploy days ahead, pause expensive resources here (for example
# Suspend-AzFabricCapacity or Stop-AzVM -NoWait) and resume them on the day.

# Values for the participant's lab dashboard. Emit each as its own hashtable, and only once the
# resource exists. The console shows Subscription ID and Resource Group Name itself.
@{ HackboxCredential = @{ name = 'Region'; value = $result.LocationUsed; note = 'Region your lab was deployed to' } }
if ($DeploymentType -eq 'subscription') {
    @{ HackboxCredential = @{ name = 'Lab Resource Group'; value = $ResourceGroupName; note = 'Resource group that holds your lab resources' } }
}
@{ HackboxCredential = @{ name = 'Managed Identity'; value = $result.Outputs.identityName; note = 'Example output from main.bicep. Replace it with what your lab needs.' } }
