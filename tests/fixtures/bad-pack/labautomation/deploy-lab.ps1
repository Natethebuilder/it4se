# Deliberately broken test fixture for tests/Test-Checker.ps1. Do not copy.
param(
    [Parameter(Mandatory=$true)]
    [ValidateSet('subscription','resourcegroup','resourcegroup-with-subscriptionowner')]
    [string]$DeploymentType,
    [Parameter(Mandatory=$true)]
    [string]$SubscriptionId,
    [string]$ResourceGroupName = "",
    [string[]]$PreferredLocation = @(),
    [string[]]$AllowedEntraUserIds = @(),
    [string]$Location = 'westeurope'
)

. ./helpers.ps1

Connect-AzAccount -Identity
az account set --subscription $SubscriptionId

Invoke-WebRequest -Uri 'https://example.com/data.zip' -OutFile 'data.zip'

$password = ConvertTo-SecureString 'Fixture-Only-Passw0rd' -AsPlainText -Force

$result = Invoke-MhhDeploymentWithRegionFallback -ResourceGroupName $ResourceGroupName `
    -TemplateFile (Join-Path $PSScriptRoot 'main.bicep') -PreferredLocations $PreferredLocation `
    -RgOwnerEntraObjectIds $AllowedEntraUserIds

foreach ($id in $AllowedEntraUserIds) {
    New-AzRoleAssignment -ObjectId $id -RoleDefinitionName Owner -Scope "/subscriptions/$SubscriptionId"
}
