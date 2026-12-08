<#
.SYNOPSIS
Idempotent Azure role helpers for IT4SE lab hooks.
.DESCRIPTION
Dot-source from a hook:  . (Join-Path $PSScriptRoot 'lab-access.ps1')
The helpers call the ARM REST API through Invoke-AzRestMethod, so they use the context the
console signs in with and need no extra modules or Microsoft Graph permissions.
#>

# Built-in role definition IDs. They are the same in every tenant.
$LabRoles = @{
    Owner                 = '8e3af657-a8ff-443c-a75c-2fe8c4bcb635'
    Contributor           = 'b24988ac-6180-42a0-ab88-20f7382dd24c'
    Reader                = 'acdd72a7-3385-48ef-bd42-f606fba81ae7'
    StorageBlobDataReader = '2a2b9908-6ea1-4ae2-8e65-a410df84e7d1'
}
$LabRoleApiVersion = '2022-04-01'

function Get-LabRoleDefinitionId {
    param([Parameter(Mandatory)][string]$Role)
    if ($LabRoles.ContainsKey($Role)) { return $LabRoles[$Role] }
    if ($Role -match '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$') { return $Role.ToLowerInvariant() }
    throw "Unknown role '$Role'. Add its built-in role definition ID to `$LabRoles in lab-access.ps1."
}

function Grant-LabRole {
    <#
    .SYNOPSIS
    Assigns a role at a scope. Safe to re-run: an existing assignment counts as success.
    #>
    param(
        [Parameter(Mandatory)][string]$Scope,
        [Parameter(Mandatory)][string]$PrincipalId,
        [Parameter(Mandatory)][string]$Role,
        [ValidateSet('User', 'Group', 'ServicePrincipal')][string]$PrincipalType = 'User'
    )
    $roleId = Get-LabRoleDefinitionId -Role $Role
    $subscriptionId = ($Scope -split '/')[2]

    # A name derived from scope, principal and role keeps re-runs from creating duplicates.
    $seed = ('{0}|{1}|{2}' -f $Scope, $PrincipalId, $roleId).ToLowerInvariant()
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try { $hash = $sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($seed)) } finally { $sha.Dispose() }
    $name = [guid]::new([byte[]]$hash[0..15]).ToString()

    $body = @{
        properties = @{
            roleDefinitionId = "/subscriptions/$subscriptionId/providers/Microsoft.Authorization/roleDefinitions/$roleId"
            principalId      = $PrincipalId
            principalType    = $PrincipalType
        }
    } | ConvertTo-Json -Depth 4
    $path = "$Scope/providers/Microsoft.Authorization/roleAssignments/$($name)?api-version=$LabRoleApiVersion"

    for ($attempt = 1; ; $attempt++) {
        $response = Invoke-AzRestMethod -Method PUT -Path $path -Payload $body
        if ($response.StatusCode -in 200, 201) { return }
        if ($response.StatusCode -eq 409 -and $response.Content -match 'RoleAssignmentExists') { return }
        if ($response.Content -match 'PrincipalNotFound' -and $attempt -lt 4) {
            # New users can take a minute to replicate to Azure RBAC.
            Start-Sleep -Seconds (10 * $attempt)
            continue
        }
        throw "Granting $Role on $Scope to $PrincipalId failed ($($response.StatusCode)): $($response.Content)"
    }
}

function Revoke-LabRole {
    <#
    .SYNOPSIS
    Removes a role a principal holds directly at a scope. Inherited assignments are left alone.
    Safe to re-run.
    #>
    param(
        [Parameter(Mandatory)][string]$Scope,
        [Parameter(Mandatory)][string]$PrincipalId,
        [Parameter(Mandatory)][string]$Role
    )
    $roleId = Get-LabRoleDefinitionId -Role $Role
    $filter = [uri]::EscapeDataString("principalId eq '$PrincipalId'")
    $listPath = "$Scope/providers/Microsoft.Authorization/roleAssignments?api-version=$LabRoleApiVersion&`$filter=$filter"
    $response = Invoke-AzRestMethod -Method GET -Path $listPath
    if ($response.StatusCode -ne 200) {
        throw "Listing role assignments on $Scope failed ($($response.StatusCode)): $($response.Content)"
    }
    $assignments = @(($response.Content | ConvertFrom-Json).value | Where-Object {
            $_.properties.scope -ieq $Scope -and ($_.properties.roleDefinitionId -split '/')[-1] -ieq $roleId
        })
    foreach ($assignment in $assignments) {
        $deleted = Invoke-AzRestMethod -Method DELETE -Path "$($assignment.id)?api-version=$LabRoleApiVersion"
        if ($deleted.StatusCode -notin 200, 204, 404) {
            throw "Removing $Role on $Scope from $PrincipalId failed ($($deleted.StatusCode)): $($deleted.Content)"
        }
    }
}
