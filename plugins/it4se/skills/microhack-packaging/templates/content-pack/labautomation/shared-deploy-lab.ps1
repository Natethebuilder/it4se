<#
.SYNOPSIS
Prepares a lab subscription once, before its deploy-lab.ps1 runs start.
.DESCRIPTION
IT4SE template. The console runs this once per subscription; if it fails, no lab in that
subscription deploys. Registering resource providers here stops parallel lab runs racing to
register them. Everything emitted here is shown to every participant in the subscription, so
never emit anything participant-specific.
.PARAMETER SubscriptionId
The subscription that holds the labs.
.PARAMETER PreferredLocation
Regions in priority order, from lab-defaults.json.
.PARAMETER AllowedEntraUserIds
Entra object IDs of every participant with a lab in this subscription.
#>
param(
    [Parameter(Mandatory=$true)]
    [string]$SubscriptionId,

    [Parameter(Mandatory=$true)]
    [string[]]$PreferredLocation = @(),

    [Parameter(Mandatory=$false)]
    [string[]]$AllowedEntraUserIds = @()
)

$ErrorActionPreference = 'Stop'

# Resource providers main.bicep needs. Keep this list in step with the template.
$requiredProviders = @('Microsoft.ManagedIdentity')

foreach ($namespace in $requiredProviders) {
    $state = (Get-AzResourceProvider -ProviderNamespace $namespace | Select-Object -First 1).RegistrationState
    if ($state -ne 'Registered') {
        Write-Host "[$SubscriptionId] Registering $namespace"
        $null = Register-AzResourceProvider -ProviderNamespace $namespace
    }
}

# Wait briefly, so the first lab deployments don't fail with MissingSubscriptionRegistration.
$deadline = (Get-Date).AddMinutes(5)
foreach ($namespace in $requiredProviders) {
    while ((Get-AzResourceProvider -ProviderNamespace $namespace | Select-Object -First 1).RegistrationState -ne 'Registered') {
        if ((Get-Date) -gt $deadline) {
            Write-Warning "[$SubscriptionId] $namespace is still registering. Lab deployments will wait for it."
            break
        }
        Start-Sleep -Seconds 10
        Update-MhhToken | Out-Null
    }
}
