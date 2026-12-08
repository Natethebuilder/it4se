#Requires -Version 7.2
<#
.SYNOPSIS
    Checks a content pack against the MicroHack console contract.

.DESCRIPTION
    Static checks only. Nothing is deployed or downloaded, and no file under -Path is changed.

    Errors break the console contract (the pack won't import, or a hook is skipped or fails) or
    leak a secret. Warnings are least-privilege, portability and content issues that IT4SE
    moderators ask owners to fix or justify before admitting an asset.

    Contract: https://github.com/microsoft/MicroHack/blob/main/99-MicroHack-Template/labautomation/README.md

.PARAMETER Path
    The content-pack folder, which holds Readme.md, challenges/, walkthrough/ and labautomation/.

.PARAMETER Strict
    Exit with code 1 on warnings as well as errors.

.PARAMETER Json
    Write the result as JSON: { path, errors, warnings, findings: [{ rule, severity, file, line, message }] }.

.EXAMPLE
    pwsh ./Test-ContentPack.ps1 -Path ~/src/my-lab -Strict
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$Path,

    [switch]$Strict,

    [switch]$Json
)

Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $Path -PathType Container)) {
    [Console]::Error.WriteLine("Not a folder: $Path")
    exit 2
}

$Root = (Resolve-Path -LiteralPath $Path).ProviderPath.TrimEnd('/', '\')
$Sep = [System.IO.Path]::DirectorySeparatorChar
$Findings = [System.Collections.Generic.List[object]]::new()

$SkipDirs = @('.git', 'node_modules', '.venv', 'venv', '__pycache__', 'bin', 'obj', '.terraform')
$LabDefaultsSchemaUrl = 'https://raw.githubusercontent.com/microsoft/MicroHack/refs/heads/main/lab-defaults-schema.json'
$LabDefaultsKeys = @('$schema', 'Quality', 'groups', 'deploymentType', 'labsPerSubscription', 'preferredLocation',
    'estimatedDailyCostsUsd', 'estimatedSharedDeploymentDailyCostsUsd', 'estimatedGlobalDeploymentDailyCostsUsd', 'contentPreparation')
$ContentPreparationKeys = @('variants', 'defaultVariant', 'alwaysRemove', 'variantRemovals', 'variantRenames',
    'studentZipExclusions', 'coachZipExclusions', 'banners')
$DeploymentTypes = @('resourcegroup', 'resourcegroup-with-subscriptionowner', 'subscription')
$Groups = @('', 'GHCPUsers', 'M365-E5-Users')
$Qualities = @('Testing', 'Preview', 'GA')

# Owner and Contributor role definition IDs (built-in, identical in every tenant).
$BroadRolePattern = '8e3af657-a8ff-443c-a75c-2fe8c4bcb635|b24988ac-6180-42a0-ab88-20f7382dd24c'

$HookSpecs = [ordered]@{
    'deploy-lab.ps1'          = @(
        @{ Name = 'DeploymentType'; Types = @('System.String'); Mandatory = $true; ValidateSet = $DeploymentTypes }
        @{ Name = 'SubscriptionId'; Types = @('System.String'); Mandatory = $true }
        @{ Name = 'ResourceGroupName'; Types = @('System.String'); Mandatory = $false }
        @{ Name = 'PreferredLocation'; Types = @('System.String[]', 'System.String'); Mandatory = $false }
        @{ Name = 'AllowedEntraUserIds'; Types = @('System.String[]'); Mandatory = $false }
    )
    'shared-deploy-lab.ps1'   = @(
        @{ Name = 'SubscriptionId'; Types = @('System.String'); Mandatory = $true }
        @{ Name = 'PreferredLocation'; Types = @('System.String[]', 'System.String'); Mandatory = $true }
        @{ Name = 'AllowedEntraUserIds'; Types = @('System.String[]'); Mandatory = $false }
    )
    'global-event-deploy.ps1' = @(
        @{ Name = 'SubscriptionId'; Types = @('System.String'); Mandatory = $true }
        @{ Name = 'PreferredLocation'; Types = @('System.String[]'); Mandatory = $true }
        @{ Name = 'AllowedEntraUserIds'; Types = @('System.String[]'); Mandatory = $false }
    )
}

$ForbiddenCmdlets = @('Connect-AzAccount', 'Login-AzAccount', 'Add-AzAccount', 'Disconnect-AzAccount',
    'Set-AzContext', 'Select-AzSubscription', 'Select-AzContext', 'Clear-AzContext')
$DownloadCmdlets = @('Invoke-WebRequest', 'iwr', 'wget', 'wget.exe', 'curl', 'curl.exe', 'Start-BitsTransfer',
    'Install-Module', 'Install-PSResource', 'Save-Module', 'Save-PSResource')

$SecretPatterns = [ordered]@{
    'private key'         = '-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----'
    'storage account key' = 'AccountKey=[A-Za-z0-9+/]{60,}'
    'GitHub token'        = '\bgh[pousr]_[A-Za-z0-9]{36,}|\bgithub_pat_[A-Za-z0-9_]{60,}'
    'AWS access key'      = '\bAKIA[0-9A-Z]{16}\b'
    'SAS signature'       = '[?&]sig=[A-Za-z0-9%+/=]{30,}'
}
$TextExtensions = @('.ps1', '.psm1', '.psd1', '.sh', '.bash', '.bicep', '.bicepparam', '.json', '.jsonc', '.md',
    '.yml', '.yaml', '.tf', '.tfvars', '.env', '.txt', '.py', '.ipynb', '.cs', '.js', '.mjs', '.ts', '.config',
    '.xml', '.ini', '.toml', '.cfg', '.sql', '.kql', '.csv')

# ------------------------------------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------------------------------------

function Get-RelativePath([string]$FullPath) {
    if (-not $FullPath) { return '' }
    $relative = [System.IO.Path]::GetRelativePath($Root, $FullPath) -replace '\\', '/'
    if ($relative -eq '.') { return '' }
    return $relative
}

function Add-Finding {
    param(
        [Parameter(Mandatory)][string]$Rule,
        [Parameter(Mandatory)][ValidateSet('error', 'warning')][string]$Severity,
        [Parameter(Mandatory)][string]$Message,
        [string]$File = '',
        [int]$Line = 0
    )
    $Findings.Add([pscustomobject][ordered]@{
            rule     = $Rule
            severity = $Severity
            file     = (Get-RelativePath $File)
            line     = $Line
            message  = $Message
        })
}

function Get-PackFile([string]$Directory) {
    foreach ($item in Get-ChildItem -LiteralPath $Directory -Force -ErrorAction SilentlyContinue) {
        if ($item.PSIsContainer) {
            $isLink = [bool]($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint)
            if ($item.Name -notin $SkipDirs -and -not $isLink) { Get-PackFile $item.FullName }
        }
        else { $item }
    }
}

function Get-TopFolder([string]$Name) {
    $match = @(Get-ChildItem -LiteralPath $Root -Directory -Force -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -ieq $Name }) | Select-Object -First 1
    if ($match -and $match.Name -cne $Name) {
        Add-Finding -Rule 'pack.case' -Severity warning -File $match.FullName -Message ("Rename '$($match.Name)/' to '$Name/'. " +
            'Content preparation selects folders by name, so other casing can ship solutions to students or drop content.')
    }
    return $match
}

function Test-UnderFolder($File, $Folder) {
    return [bool]($Folder -and $File.FullName.StartsWith($Folder.FullName + $Sep, [System.StringComparison]::Ordinal))
}

function Find-Key($Map, [string]$Name) {
    foreach ($key in @($Map.Keys)) { if ($key -ceq $Name) { return $key } }
    return $null
}

function Test-Number($Value) {
    return ($Value -is [int] -or $Value -is [long] -or $Value -is [double] -or $Value -is [decimal])
}

function Get-KeyLine([string]$Key) {
    $lines = [System.IO.File]::ReadAllLines($script:DefaultsFile)
    $pattern = '"' + [regex]::Escape($Key) + '"\s*:'
    for ($i = 0; $i -lt $lines.Count; $i++) { if ($lines[$i] -match $pattern) { return $i + 1 } }
    return 0
}

$Parsed = @{}
function Get-ScriptAst($File) {
    if (-not $Parsed.ContainsKey($File.FullName)) {
        $tokens = $null
        $parseErrors = $null
        $ast = [System.Management.Automation.Language.Parser]::ParseFile($File.FullName, [ref]$tokens, [ref]$parseErrors)
        if ($parseErrors.Count -gt 0 -and (Test-UnderFolder $File $script:LabDir)) {
            Add-Finding -Rule 'hook.parse' -Severity error -File $File.FullName -Line $parseErrors[0].Extent.StartLineNumber `
                -Message "PowerShell can't parse this file: $($parseErrors[0].Message)"
        }
        $Parsed[$File.FullName] = $ast
    }
    return $Parsed[$File.FullName]
}

function Get-ArgumentAst($Command, [string]$ParameterName) {
    $elements = $Command.CommandElements
    for ($i = 1; $i -lt $elements.Count; $i++) {
        $element = $elements[$i]
        if ($element -isnot [System.Management.Automation.Language.CommandParameterAst] -or $element.ParameterName -ine $ParameterName) { continue }
        if ($element.Argument) { return $element.Argument }
        if ($i + 1 -lt $elements.Count -and $elements[$i + 1] -isnot [System.Management.Automation.Language.CommandParameterAst]) { return $elements[$i + 1] }
        return $null
    }
    return $null
}

function Test-InSubscriptionBranch($Node) {
    # True when the node sits in an `if ($DeploymentType -eq 'subscription') { ... }` body.
    $parent = $Node.Parent
    while ($parent) {
        if ($parent -is [System.Management.Automation.Language.IfStatementAst]) {
            foreach ($clause in $parent.Clauses) {
                $body = $clause.Item2.Extent
                $inside = $body.StartOffset -le $Node.Extent.StartOffset -and $Node.Extent.EndOffset -le $body.EndOffset
                if ($inside -and $clause.Item1.Extent.Text -match "-eq\s*['`"]subscription['`"]|['`"]subscription['`"]\s*-eq") { return $true }
            }
        }
        $parent = $parent.Parent
    }
    return $false
}

function Format-Type([string]$TypeName) {
    return '[' + ($TypeName -replace '^System\.String', 'string') + ']'
}

function Test-HookSignature($File, [object[]]$Spec) {
    $ast = Get-ScriptAst $File
    if (-not $ast.ParamBlock) {
        Add-Finding -Rule 'hook.params' -Severity error -File $File.FullName -Line 1 -Message ('No param() block. The console checks the hook signature ' +
            'and skips a hook that does not match, leaving the lab empty.')
        return
    }
    $actual = @{}
    foreach ($parameter in $ast.ParamBlock.Parameters) {
        $mandatory = $false
        $validateSet = $null
        foreach ($attribute in $parameter.Attributes) {
            if ($attribute -isnot [System.Management.Automation.Language.AttributeAst]) { continue }
            $attributeName = $attribute.TypeName.Name -replace '^System\.Management\.Automation\.', '' -replace 'Attribute$', ''
            if ($attributeName -ieq 'Parameter') {
                foreach ($named in $attribute.NamedArguments) {
                    if ($named.ArgumentName -ine 'Mandatory') { continue }
                    if ($named.ExpressionOmitted) { $mandatory = $true }
                    elseif ($named.Argument -is [System.Management.Automation.Language.VariableExpressionAst]) { $mandatory = $named.Argument.VariablePath.UserPath -ieq 'true' }
                    elseif ($named.Argument -is [System.Management.Automation.Language.ConstantExpressionAst]) { $mandatory = [bool]$named.Argument.Value }
                }
            }
            elseif ($attributeName -ieq 'ValidateSet') {
                $validateSet = @($attribute.PositionalArguments | ForEach-Object { [string]$_.SafeGetValue() })
            }
        }
        $actual[$parameter.Name.VariablePath.UserPath] = [pscustomobject]@{
            Name        = $parameter.Name.VariablePath.UserPath
            Type        = $parameter.StaticType.FullName
            Mandatory   = $mandatory
            ValidateSet = $validateSet
            Line        = $parameter.Extent.StartLineNumber
        }
    }
    $blockLine = $ast.ParamBlock.Extent.StartLineNumber
    foreach ($expected in $Spec) {
        $name = $expected.Name
        if (-not $actual.ContainsKey($name)) {
            Add-Finding -Rule 'hook.params' -Severity error -File $File.FullName -Line $blockLine -Message "Missing parameter `$$name. The console skips hooks whose signature doesn't match."
            continue
        }
        $found = $actual[$name]
        $actual.Remove($name)
        if ($found.Type -notin $expected.Types) {
            $wanted = ($expected.Types | ForEach-Object { Format-Type $_ }) -join ' or '
            Add-Finding -Rule 'hook.params' -Severity error -File $File.FullName -Line $found.Line -Message "`$$name must be $wanted, not $(Format-Type $found.Type)."
        }
        if ($found.Mandatory -ne $expected.Mandatory) {
            $state = if ($expected.Mandatory) { 'must be [Parameter(Mandatory = $true)]' } else { 'must not be mandatory' }
            Add-Finding -Rule 'hook.params' -Severity error -File $File.FullName -Line $found.Line -Message "`$$name $state."
        }
        if ($expected.ContainsKey('ValidateSet')) {
            $missing = @($expected.ValidateSet | Where-Object { $_ -notin @($found.ValidateSet) })
            $extra = @(@($found.ValidateSet) | Where-Object { $_ -and $_ -notin $expected.ValidateSet })
            if ($null -eq $found.ValidateSet -or $missing.Count -or $extra.Count) {
                $set = ($expected.ValidateSet | ForEach-Object { "'$_'" }) -join ', '
                Add-Finding -Rule 'hook.params' -Severity error -File $File.FullName -Line $found.Line -Message "`$$name needs [ValidateSet($set)]."
            }
        }
    }
    foreach ($extra in $actual.Values) {
        Add-Finding -Rule 'hook.params' -Severity error -File $File.FullName -Line $extra.Line -Message ("Unexpected parameter `$$($extra.Name). " +
            'The console passes only the documented parameters and rejects other signatures.')
    }
}

# ------------------------------------------------------------------------------------------------
# Inventory
# ------------------------------------------------------------------------------------------------

$AllFiles = @(Get-PackFile $Root)
$ChallengesDir = Get-TopFolder 'challenges'
$WalkthroughDir = Get-TopFolder 'walkthrough'
$LabDir = Get-TopFolder 'labautomation'
$DefaultsFile = $null
$DeploymentType = $null
$GlobalCost = $null

# ------------------------------------------------------------------------------------------------
# Content: Readme, challenges, walkthrough and links
# ------------------------------------------------------------------------------------------------

$Readme = @(Get-ChildItem -LiteralPath $Root -File -Force | Where-Object { $_.Name -ieq 'readme.md' }) | Select-Object -First 1
if (-not $Readme) {
    Add-Finding -Rule 'pack.readme' -Severity error -Message 'No Readme.md in the pack folder. It is the landing page, and both students and coaches receive it.'
}

$ChallengePages = @($AllFiles | Where-Object { $_.Extension -ieq '.md' -and (Test-UnderFolder $_ $ChallengesDir) })
if ($ChallengePages.Count -eq 0) {
    Add-Finding -Rule 'pack.challenges' -Severity error -Message ('No Markdown files in challenges/. Students receive challenges/ ' +
        '(with Readme.md and img/), so their download would be empty.')
}

$WalkthroughPages = @($AllFiles | Where-Object { $_.Extension -ieq '.md' -and (Test-UnderFolder $_ $WalkthroughDir) })
if ($WalkthroughPages.Count -eq 0) {
    Add-Finding -Rule 'pack.walkthrough' -Severity warning -Message ('No Markdown files in walkthrough/. Coaches receive walkthrough/ ' +
        'instead of challenges/, so their download would hold only the Readme.')
}

$LinkPattern = '!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["''][^"'']*["''])?\s*\)|<(?:img|a)\s[^>]*?(?:src|href)\s*=\s*["'']([^"'']+)["'']'
foreach ($page in @(@($Readme) + $ChallengePages + $WalkthroughPages | Where-Object { $_ })) {
    $sourceTop = ((Get-RelativePath $page.FullName) -split '/')[0].ToLowerInvariant()
    $inFence = $false
    $lineNumber = 0
    foreach ($text in [System.IO.File]::ReadAllLines($page.FullName)) {
        $lineNumber++
        if ($text -match '^\s*(```|~~~)') { $inFence = -not $inFence; continue }
        if ($inFence) { continue }
        foreach ($match in [regex]::Matches($text, $LinkPattern)) {
            $target = if ($match.Groups[1].Success) { $match.Groups[1].Value } else { $match.Groups[2].Value }
            if ($target -match '^(?:[a-z][a-z0-9+.-]*:|#|//)' -or $target.Contains('{{')) { continue }
            $target = ($target -split '[#?]')[0]
            if (-not $target) { continue }
            try { $target = [uri]::UnescapeDataString($target) } catch { }
            $resolved = if ($target.StartsWith('/')) { Join-Path $Root $target.TrimStart('/') } else { Join-Path $page.DirectoryName $target }
            $resolved = [System.IO.Path]::GetFullPath($resolved)
            $relative = [System.IO.Path]::GetRelativePath($Root, $resolved) -replace '\\', '/'
            $targetTop = ($relative -split '/')[0].ToLowerInvariant()
            $rule = $null
            $message = $null
            if ($relative -eq '..' -or $relative.StartsWith('../') -or [System.IO.Path]::IsPathRooted($relative)) {
                $rule, $message = 'link.broken', "Link to '$target' leaves the pack folder. Downloads only contain the pack."
            }
            elseif ($targetTop -eq 'labautomation') {
                $rule, $message = 'link.broken', "Link to '$target' points into labautomation/, which students and coaches don't receive."
            }
            elseif ($sourceTop -eq 'challenges' -and $targetTop -eq 'walkthrough') {
                $rule, $message = 'link.spoiler', ("Challenge links to the solution '$target'. Students don't receive walkthrough/, " +
                    'so the link breaks for them; link to the Readme or the next challenge instead.')
            }
            elseif ($sourceTop -eq 'walkthrough' -and $targetTop -eq 'challenges') {
                $rule, $message = 'link.broken', "Walkthrough links to '$target', but coaches don't receive challenges/. Link to a solution page or the Readme."
            }
            elseif (-not (Test-Path -LiteralPath $resolved)) {
                $rule, $message = 'link.broken', "Link target '$target' doesn't exist."
            }
            if ($rule) { Add-Finding -Rule $rule -Severity warning -File $page.FullName -Line $lineNumber -Message $message }
        }
    }
}

# ------------------------------------------------------------------------------------------------
# lab-defaults.json
# ------------------------------------------------------------------------------------------------

if ($LabDir) {
    $DefaultsFile = Join-Path $LabDir.FullName 'lab-defaults.json'
    if (-not (Test-Path -LiteralPath $DefaultsFile -PathType Leaf)) {
        Add-Finding -Rule 'defaults.missing' -Severity error -File $LabDir.FullName -Message 'labautomation/ has no lab-defaults.json. The console needs it to size and scope labs.'
        $DefaultsFile = $null
    }
}

if ($DefaultsFile) {
    $defaults = $null
    $raw = Get-Content -LiteralPath $DefaultsFile -Raw
    if ([string]::IsNullOrWhiteSpace($raw)) {
        Add-Finding -Rule 'defaults.json' -Severity error -File $DefaultsFile -Message 'lab-defaults.json is empty.'
    }
    else {
        try { $defaults = $raw | ConvertFrom-Json -AsHashtable }
        catch { Add-Finding -Rule 'defaults.json' -Severity error -File $DefaultsFile -Message "Not valid JSON: $($_.Exception.Message)" }
        if ($null -ne $defaults -and $defaults -isnot [System.Collections.IDictionary]) {
            Add-Finding -Rule 'defaults.json' -Severity error -File $DefaultsFile -Message 'lab-defaults.json must be a JSON object.'
            $defaults = $null
        }
    }

    if ($null -ne $defaults) {
        foreach ($key in @($defaults.Keys)) {
            if ($key -cin $LabDefaultsKeys) { continue }
            $hint = $LabDefaultsKeys | Where-Object { $_ -ieq $key } | Select-Object -First 1
            $message = if ($hint) { "Spell '$key' as '$hint'; keys are case-sensitive and the console's schema rejects unknown keys." }
            else { "Unknown key '$key'. The console validates lab-defaults.json against its schema, which rejects unknown keys." }
            Add-Finding -Rule 'defaults.key' -Severity error -File $DefaultsFile -Line (Get-KeyLine $key) -Message $message
        }

        if (-not (Find-Key $defaults '$schema')) {
            Add-Finding -Rule 'defaults.schema' -Severity warning -File $DefaultsFile -Line 1 -Message "Add `"`$schema`": `"$LabDefaultsSchemaUrl`" so editors validate the file."
        }

        $key = Find-Key $defaults 'deploymentType'
        if (-not $key) {
            Add-Finding -Rule 'defaults.deploymentType' -Severity warning -File $DefaultsFile -Line 1 -Message 'Set deploymentType explicitly so reviewers can see what scope participants get.'
        }
        elseif ($defaults[$key] -is [string] -and $defaults[$key] -cin $DeploymentTypes) {
            $DeploymentType = $defaults[$key]
        }
        else {
            Add-Finding -Rule 'defaults.deploymentType' -Severity error -File $DefaultsFile -Line (Get-KeyLine $key) -Message "deploymentType must be one of: $($DeploymentTypes -join ', ')."
        }

        $key = Find-Key $defaults 'labsPerSubscription'
        if ($key) {
            $value = $defaults[$key]
            $isInteger = (Test-Number $value) -and [math]::Floor([double]$value) -eq [double]$value
            if (-not $isInteger -or $value -lt 1 -or $value -gt 100) {
                Add-Finding -Rule 'defaults.labsPerSubscription' -Severity error -File $DefaultsFile -Line (Get-KeyLine $key) -Message 'labsPerSubscription must be a whole number from 1 to 100.'
            }
        }

        $key = Find-Key $defaults 'Quality'
        if ($key -and -not ($defaults[$key] -is [string] -and $defaults[$key] -cin $Qualities)) {
            Add-Finding -Rule 'defaults.quality' -Severity error -File $DefaultsFile -Line (Get-KeyLine $key) -Message "Quality must be one of: $($Qualities -join ', ')."
        }

        $key = Find-Key $defaults 'groups'
        if ($key) {
            $value = $defaults[$key]
            if ($value -is [string] -or $value -isnot [System.Collections.IList]) {
                Add-Finding -Rule 'defaults.groups' -Severity error -File $DefaultsFile -Line (Get-KeyLine $key) -Message 'groups must be an array.'
            }
            else {
                $unknown = @($value | Where-Object { -not ($_ -is [string] -and $_ -cin $Groups) })
                if ($unknown.Count) {
                    Add-Finding -Rule 'defaults.groups' -Severity error -File $DefaultsFile -Line (Get-KeyLine $key) -Message ("groups accepts only GHCPUsers, M365-E5-Users or an empty string; found: $($unknown -join ', ').")
                }
                if (@($value | Group-Object | Where-Object Count -gt 1).Count) {
                    Add-Finding -Rule 'defaults.groups' -Severity error -File $DefaultsFile -Line (Get-KeyLine $key) -Message 'groups lists the same value twice.'
                }
            }
        }

        $key = Find-Key $defaults 'preferredLocation'
        if (-not $key) {
            Add-Finding -Rule 'defaults.location' -Severity warning -File $DefaultsFile -Line 1 -Message ('Set preferredLocation to several regions in priority order ' +
                '(for example "swedencentral, norwayeast") so deployments can fall back when a region lacks capacity.')
        }
        elseif (-not ($defaults[$key] -is [string] -and $defaults[$key].Trim())) {
            Add-Finding -Rule 'defaults.location' -Severity error -File $DefaultsFile -Line (Get-KeyLine $key) -Message 'preferredLocation must be a comma-separated string of regions.'
        }
        elseif (@($defaults[$key] -split ',' | Where-Object { $_.Trim() }).Count -lt 2) {
            Add-Finding -Rule 'defaults.location' -Severity warning -File $DefaultsFile -Line (Get-KeyLine $key) -Message 'Only one region in preferredLocation. Add fallbacks so a capacity shortage does not stop the event.'
        }

        foreach ($name in 'estimatedDailyCostsUsd', 'estimatedSharedDeploymentDailyCostsUsd', 'estimatedGlobalDeploymentDailyCostsUsd') {
            $key = Find-Key $defaults $name
            if (-not $key) { continue }
            $value = $defaults[$key]
            if (-not (Test-Number $value) -or $value -lt 0) {
                Add-Finding -Rule 'defaults.cost' -Severity error -File $DefaultsFile -Line (Get-KeyLine $key) -Message "$name must be a number of at least 0."
            }
            elseif ($name -eq 'estimatedGlobalDeploymentDailyCostsUsd') {
                $GlobalCost = [double]$value
            }
        }
        if (-not (Find-Key $defaults 'estimatedDailyCostsUsd')) {
            Add-Finding -Rule 'defaults.cost-missing' -Severity warning -File $DefaultsFile -Line 1 -Message 'Set estimatedDailyCostsUsd (per lab, per day) so organisers can forecast cost before deploying.'
        }

        $key = Find-Key $defaults 'contentPreparation'
        if ($key) {
            $value = $defaults[$key]
            if ($value -isnot [System.Collections.IDictionary]) {
                Add-Finding -Rule 'defaults.key' -Severity error -File $DefaultsFile -Line (Get-KeyLine $key) -Message 'contentPreparation must be an object.'
            }
            else {
                foreach ($inner in @($value.Keys)) {
                    if ($inner -cnotin $ContentPreparationKeys) {
                        Add-Finding -Rule 'defaults.key' -Severity error -File $DefaultsFile -Line (Get-KeyLine $inner) -Message "Unknown contentPreparation key '$inner'."
                    }
                }
            }
        }
    }
}

# ------------------------------------------------------------------------------------------------
# Hooks: names, placement and signatures
# ------------------------------------------------------------------------------------------------

$HookFiles = @{}
if ($LabDir) {
    foreach ($hookName in $HookSpecs.Keys) {
        $file = @(Get-ChildItem -LiteralPath $LabDir.FullName -File -Force | Where-Object { $_.Name -ieq $hookName }) | Select-Object -First 1
        if (-not $file) { continue }
        if ($file.Name -cne $hookName) {
            Add-Finding -Rule 'pack.case' -Severity warning -File $file.FullName -Message "Rename '$($file.Name)' to '$hookName'. The console finds hooks by exact file name."
        }
        $HookFiles[$hookName] = $file
        Test-HookSignature -File $file -Spec $HookSpecs[$hookName]
    }
}

if ($HookFiles.ContainsKey('global-event-deploy.ps1') -and -not ($null -ne $GlobalCost -and $GlobalCost -gt 5)) {
    Add-Finding -Rule 'hook.global-cost' -Severity error -File $HookFiles['global-event-deploy.ps1'].FullName -Line 1 -Message ('The console runs global-event-deploy.ps1 only when ' +
        'estimatedGlobalDeploymentDailyCostsUsd in lab-defaults.json is greater than 5. Set it, then re-import the pack.')
}

$HookLikeNames = @($HookSpecs.Keys) + 'lab-defaults.json'
foreach ($file in $AllFiles) {
    if ($file.Name -notin $HookLikeNames) { continue }
    if ($LabDir -and $file.DirectoryName -eq $LabDir.FullName) { continue }
    Add-Finding -Rule 'hook.location' -Severity warning -File $file.FullName -Message "The console only picks up $($file.Name) directly inside labautomation/."
}

# ------------------------------------------------------------------------------------------------
# Automation scripts: platform rules and least privilege
# ------------------------------------------------------------------------------------------------

$AutomationScripts = @($AllFiles | Where-Object { $_.Extension -in '.ps1', '.psm1' -and (Test-UnderFolder $_ $LabDir) })
$EmitsCredential = $false
$WithdrawsRoles = $false
$NewGroupCalls = [System.Collections.Generic.List[object]]::new()

foreach ($scriptFile in $AutomationScripts) {
    $ast = Get-ScriptAst $scriptFile
    $isDeployLab = $scriptFile.Name -ieq 'deploy-lab.ps1' -and $scriptFile.DirectoryName -eq $LabDir.FullName

    foreach ($table in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.HashtableAst] }, $true)) {
        foreach ($pair in $table.KeyValuePairs) {
            $keyName = if ($pair.Item1 -is [System.Management.Automation.Language.StringConstantExpressionAst]) { $pair.Item1.Value } else { '' }
            if ($keyName -ieq 'HackboxCredential') { $EmitsCredential = $true }
            if ($keyName -ieq 'RgOwnerEntraObjectIds' -and $pair.Item2.Extent.Text -notmatch '^@\(\s*\)$') {
                Add-Finding -Rule 'access.rg-owner' -Severity warning -File $scriptFile.FullName -Line $pair.Item1.Extent.StartLineNumber -Message ('RgOwnerEntraObjectIds makes participants Owner ' +
                    'of the resource group on every deployment phase. Omit it unless the lab needs Owner, and justify that in the IT4SE manifest.')
            }
        }
    }

    foreach ($command in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.CommandAst] }, $true)) {
        $name = $command.GetCommandName()
        $line = $command.Extent.StartLineNumber
        $words = @($command.CommandElements | ForEach-Object {
                if ($_ -is [System.Management.Automation.Language.StringConstantExpressionAst]) { $_.Value.ToLowerInvariant() } else { '' }
            }) + @('', '', '', '')

        if ($command.InvocationOperator -eq [System.Management.Automation.Language.TokenKind]::Dot) {
            $first = $command.CommandElements[0]
            if ($first -is [System.Management.Automation.Language.StringConstantExpressionAst] -and -not [System.IO.Path]::IsPathRooted($first.Value)) {
                Add-Finding -Rule 'hook.dotsource' -Severity warning -File $scriptFile.FullName -Line $line -Message ("Dot-source with `$PSScriptRoot, for example " +
                    ". (Join-Path `$PSScriptRoot '$([System.IO.Path]::GetFileName($first.Value))'). The console doesn't run hooks from the labautomation folder.")
            }
            continue
        }
        if (-not $name) { continue }

        if ($name -ieq 'Import-Module') {
            $module = @($command.CommandElements | Select-Object -Skip 1 | Where-Object { $_ -is [System.Management.Automation.Language.StringConstantExpressionAst] }) | Select-Object -First 1
            if ($module -and $module.Value -match '\.ps[md]?1$|^\.{1,2}[\\/]' -and -not [System.IO.Path]::IsPathRooted($module.Value)) {
                Add-Finding -Rule 'hook.dotsource' -Severity warning -File $scriptFile.FullName -Line $line -Message "Import modules from the pack with `$PSScriptRoot, for example Import-Module (Join-Path `$PSScriptRoot '$([System.IO.Path]::GetFileName($module.Value))')."
            }
        }

        if ($name -in $ForbiddenCmdlets) {
            Add-Finding -Rule 'hook.forbidden' -Severity error -File $scriptFile.FullName -Line $line -Message ("Remove $name. The console signs in and selects the lab subscription " +
                'before the hook runs; changing the context breaks the deployment.')
        }
        if ($name -ieq 'az' -and ($words[1] -in 'login', 'logout' -or ($words[1] -eq 'account' -and $words[2] -in 'set', 'clear'))) {
            Add-Finding -Rule 'hook.forbidden' -Severity error -File $scriptFile.FullName -Line $line -Message ("Remove 'az $(($words[1..2] | Where-Object { $_ }) -join ' ')'. " +
                'The console signs in and selects the lab subscription for you.')
        }
        if ($name -in 'tofu', 'terraform', 'tofu.exe', 'terraform.exe') {
            Add-Finding -Rule 'hook.forbidden' -Severity error -File $scriptFile.FullName -Line $line -Message 'Run OpenTofu through Invoke-MhhTofuCommand, which passes the platform credentials.'
        }

        $downloads = $name -in $DownloadCmdlets -or
            ($name -ieq 'git' -and $words[1] -eq 'clone') -or
            ($name -in 'pip', 'pip3', 'npm' -and $words[1] -eq 'install')
        if ($downloads) {
            Add-Finding -Rule 'hook.internet' -Severity warning -File $scriptFile.FullName -Line $line -Message ("$name downloads at deploy time. Ship what the lab needs " +
                'in the pack or deploy it from a template; downloads make 50 parallel runs slow and fragile.')
        }

        $grantsBroadRole = ($name -ieq 'New-AzRoleAssignment' -and $command.Extent.Text -match "(?i)-RoleDefinitionName\s+['`"]?(Owner|Contributor)(['`"]|\s|$)|$BroadRolePattern") -or
            ($name -ieq 'az' -and $words[1] -eq 'role' -and $words[2] -eq 'assignment' -and $words[3] -eq 'create' -and
            $command.Extent.Text -match "(?i)--role\s+['`"]?(Owner|Contributor)(['`"]|\s|$)|$BroadRolePattern")
        if ($grantsBroadRole) {
            Add-Finding -Rule 'access.grant' -Severity warning -File $scriptFile.FullName -Line $line -Message ('Grants Owner or Contributor. Give participants the narrowest role ' +
                'the lab needs (Reader plus data-plane roles is usually enough) and justify anything broader in the IT4SE manifest.')
        }

        $ownerArgument = Get-ArgumentAst $command 'RgOwnerEntraObjectIds'
        if ($ownerArgument -and $ownerArgument.Extent.Text -notmatch '^@\(\s*\)$') {
            Add-Finding -Rule 'access.rg-owner' -Severity warning -File $scriptFile.FullName -Line $line -Message ('-RgOwnerEntraObjectIds makes participants Owner ' +
                'of the resource group on every deployment phase. Omit it unless the lab needs Owner, and justify that in the IT4SE manifest.')
        }

        $method = Get-ArgumentAst $command 'Method'
        if ($name -ieq 'Remove-AzRoleAssignment' -or
            ($name -ieq 'az' -and $words[1] -eq 'role' -and $words[2] -eq 'assignment' -and $words[3] -eq 'delete') -or
            ($method -and $method.Extent.Text.Trim('"', "'") -ieq 'DELETE')) {
            $WithdrawsRoles = $true
        }

        if ($isDeployLab -and ($name -ieq 'New-AzResourceGroup' -or ($name -ieq 'az' -and $words[1] -eq 'group' -and $words[2] -eq 'create'))) {
            if (-not (Test-InSubscriptionBranch $command)) { $NewGroupCalls.Add(@($scriptFile.FullName, $line)) }
        }
    }
}

foreach ($file in @($AllFiles | Where-Object { $_.Extension -in '.sh', '.bash' -and (Test-UnderFolder $_ $LabDir) })) {
    $lines = [System.IO.File]::ReadAllLines($file.FullName)
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match '\baz\s+(login|logout)\b|\baz\s+account\s+(set|clear)\b') {
            Add-Finding -Rule 'hook.forbidden' -Severity error -File $file.FullName -Line ($i + 1) -Message 'Remove az login / az account set. The console signs in and selects the lab subscription for you.'
        }
    }
}

foreach ($file in @($AllFiles | Where-Object { (Test-UnderFolder $_ $LabDir) -and ($_.Extension -ieq '.bicep' -or ($_.Extension -ieq '.json' -and $_.Name -ine 'lab-defaults.json')) })) {
    $lines = [System.IO.File]::ReadAllLines($file.FullName)
    $assignsRoles = ($lines -join "`n") -match 'Microsoft\.Authorization/roleAssignments'
    for ($i = 0; $i -lt $lines.Count; $i++) {
        $text = $lines[$i]
        if ($file.Extension -ieq '.bicep') {
            if ($text -match "^\s*param\s+location\s+string\s*=\s*'([^']*)'") {
                Add-Finding -Rule 'bicep.location' -Severity warning -File $file.FullName -Line ($i + 1) -Message "Default location to resourceGroup().location, not '$($Matches[1])', so region fallback can move the lab."
            }
            elseif ($text -match "^\s*location:\s*'([^']+)'" -and $Matches[1] -ine 'global') {
                Add-Finding -Rule 'bicep.location' -Severity warning -File $file.FullName -Line ($i + 1) -Message "Hard-coded location '$($Matches[1])'. Use the location parameter so region fallback works."
            }
        }
        if ($assignsRoles -and $text -match $BroadRolePattern) {
            Add-Finding -Rule 'access.grant' -Severity warning -File $file.FullName -Line ($i + 1) -Message ('Template assigns Owner or Contributor. If participants receive it, ' +
                'use the narrowest role the lab needs and justify anything broader in the IT4SE manifest.')
        }
    }
}

if ($HookFiles.ContainsKey('deploy-lab.ps1') -and -not $EmitsCredential) {
    Add-Finding -Rule 'hook.credential' -Severity warning -File $HookFiles['deploy-lab.ps1'].FullName -Line 1 -Message ('No HackboxCredential is emitted, so participants ' +
        'see only platform defaults. Emit the names, endpoints or region they need (never secrets they do not need).')
}

if ($DeploymentType -in 'resourcegroup', 'resourcegroup-with-subscriptionowner') {
    foreach ($call in $NewGroupCalls) {
        Add-Finding -Rule 'hook.new-rg' -Severity warning -File $call[0] -Line $call[1] -Message ("In $DeploymentType mode the platform creates the lab resource group " +
            'and passes its name. Deploy into $ResourceGroupName; resources elsewhere sit outside the participant''s scope.')
    }
}

if ($DeploymentType -eq 'resourcegroup' -and $HookFiles.ContainsKey('deploy-lab.ps1') -and -not $WithdrawsRoles) {
    Add-Finding -Rule 'access.downgrade' -Severity warning -File $HookFiles['deploy-lab.ps1'].FullName -Line 1 -Message ('Participants keep the Owner role the platform grants ' +
        'on their resource group. If the lab does not need it, swap it for Reader after deploying (see the template deploy-lab.ps1); otherwise justify Owner in the IT4SE manifest.')
}

if ($DeploymentType -in 'subscription', 'resourcegroup-with-subscriptionowner') {
    Add-Finding -Rule 'access.scope' -Severity warning -File $DefaultsFile -Line (Get-KeyLine 'deploymentType') -Message ("deploymentType '$DeploymentType' makes every participant " +
        'Owner of the whole subscription. Use resourcegroup unless the lab needs subscription-level actions, and justify it in the IT4SE manifest.')
}

# ------------------------------------------------------------------------------------------------
# Secrets, anywhere in the pack
# ------------------------------------------------------------------------------------------------

foreach ($file in $AllFiles) {
    if ($file.Extension -notin $TextExtensions -or $file.Length -gt 2MB) { continue }
    $lines = [System.IO.File]::ReadAllLines($file.FullName)
    for ($i = 0; $i -lt $lines.Count; $i++) {
        foreach ($kind in $SecretPatterns.Keys) {
            if ($lines[$i] -cmatch $SecretPatterns[$kind]) {
                Add-Finding -Rule 'secret' -Severity error -File $file.FullName -Line ($i + 1) -Message "Possible $kind. Remove and rotate it; pass values through deployment outputs or Key Vault."
            }
        }
    }
}

foreach ($scriptFile in @($AllFiles | Where-Object { $_.Extension -in '.ps1', '.psm1' })) {
    $ast = Get-ScriptAst $scriptFile
    $conversions = $ast.FindAll({
            param($n)
            $n -is [System.Management.Automation.Language.CommandAst] -and $n.GetCommandName() -ieq 'ConvertTo-SecureString'
        }, $true)
    foreach ($command in $conversions) {
        $plainText = @($command.CommandElements | Where-Object { $_ -is [System.Management.Automation.Language.CommandParameterAst] -and $_.ParameterName -ieq 'AsPlainText' }).Count -gt 0
        if (-not $plainText) { continue }
        $literal = @($command.CommandElements | Select-Object -Skip 1 | Where-Object { $_ -is [System.Management.Automation.Language.StringConstantExpressionAst] }).Count -gt 0
        if (-not $literal -and $command.Parent -is [System.Management.Automation.Language.PipelineAst]) {
            $index = $command.Parent.PipelineElements.IndexOf($command)
            if ($index -gt 0) {
                $previous = $command.Parent.PipelineElements[$index - 1]
                $literal = $previous -is [System.Management.Automation.Language.CommandExpressionAst] -and
                    $previous.Expression -is [System.Management.Automation.Language.StringConstantExpressionAst]
            }
        }
        if ($literal) {
            Add-Finding -Rule 'secret' -Severity error -File $scriptFile.FullName -Line $command.Extent.StartLineNumber -Message ('Hard-coded password in ConvertTo-SecureString. ' +
                'Generate one with New-MhhStablePassword, or take it from a deployment output.')
        }
    }
}

# ------------------------------------------------------------------------------------------------
# Report
# ------------------------------------------------------------------------------------------------

$errorCount = @($Findings | Where-Object { $_.severity -eq 'error' }).Count
$warningCount = @($Findings | Where-Object { $_.severity -eq 'warning' }).Count
$sorted = @($Findings | Sort-Object @{ Expression = { $_.severity -ne 'error' } }, file, line, rule)

if ($Json) {
    [ordered]@{ path = $Root; errors = $errorCount; warnings = $warningCount; findings = $sorted } | ConvertTo-Json -Depth 4
}
else {
    foreach ($finding in $sorted) {
        $location = if (-not $finding.file) { '.' } elseif ($finding.line) { "$($finding.file):$($finding.line)" } else { $finding.file }
        '{0,-7} {1,-24} {2}  {3}' -f $finding.severity.ToUpperInvariant(), $finding.rule, $location, $finding.message
    }
    if ($sorted.Count) { '' }
    '{0}: {1} error(s), {2} warning(s).' -f (Split-Path $Root -Leaf), $errorCount, $warningCount
}

exit ([int]($errorCount -gt 0 -or ($Strict -and $warningCount -gt 0)))
