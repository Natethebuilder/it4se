# Packaging patterns

Proven approaches for the decisions the packager makes most. Each states what to change in the
template.

## Least-privilege participants

The console makes participants Owner of their resource group. Owner lets them change SKUs and
scale up spend, so the IT4SE gate asks for the narrowest role the lab needs.

- The template's `deploy-lab.ps1` grants `$ParticipantRgRole` (Reader by default) after
  deploying, then removes Owner and Contributor. It skips `-RgOwnerEntraObjectIds` on the
  region-fallback helper so a retry cannot hand Owner back.
- Add data-plane roles for what participants actually do. Common ones: Storage Blob Data Reader
  or Contributor, Cognitive Services OpenAI User, Azure AI Developer, Search Index Data Reader,
  Key Vault Secrets User. Look up the ID, add it to `$LabRoles` in `lab-access.ps1`, and grant it
  at the narrowest scope:

  ```powershell
  # az role definition list --name "Cognitive Services OpenAI User" --query "[0].name" -o tsv
  Grant-LabRole -Scope $openAiId -PrincipalId $userId -Role 'CognitiveServicesOpenAIUser'
  ```

- Set `$ParticipantRgRole = 'Contributor'` only when participants must create or change
  resources, and record why in the manifest's `participantAccess.justification`.
- Non-Azure products: grant workload roles instead (for example Fabric workspace Contributor
  through the Fabric REST API) rather than Azure roles on the capacity.

## Isolating labs that share a subscription

In `resourcegroup` mode participants are Reader on the whole subscription and can browse other
labs. Set `$RemoveSubscriptionReader = $true` in `deploy-lab.ps1` to remove it. They still see
their own resource group in the portal.

## Deploy ahead, pause, resume on the day

For labs with expensive or slow resources (capacities, clusters, VMs):

1. Deploy days ahead so provisioning problems surface early.
2. At the end of `deploy-lab.ps1`, pause what costs money while idle and tag it:

   ```powershell
   # Fabric capacity example; repeat for each pausable resource
   $capacityId = "/subscriptions/$SubscriptionId/resourceGroups/$ResourceGroupName/providers/Microsoft.Fabric/capacities/$($result.Outputs.capacityName)"
   $null = Invoke-AzRestMethod -Method POST -Path "$capacityId/suspend?api-version=2023-11-01"
   ```

   Tag the resource in Bicep with `'it4se-pause': 'true'`.
3. On the day, a runtime owner resumes everything with Copilot CLI and the Azure CLI:

   ```bash
   for id in $(az resource list --tag it4se-pause=true --query "[].id" -o tsv); do
     az rest --method post --url "https://management.azure.com${id}/resume?api-version=2023-11-01"
   done
   ```

Estimate cost for the paused state, and note the resume step in the walkthrough's coach notes.

## Shared data and services

- Small files participants need locally: put them under `challenges/` (students) or
  `walkthrough/` (coaches) so they ship in the download.
- Read-only data every lab uses: the optional global hook deploys one storage account with
  shared keys and public access off, and grants every participant Reader and Storage Blob Data
  Reader. Upload files with Entra auth, for example
  `az storage blob upload-batch --auth-mode login`; the deploying identity needs Storage Blob
  Data Contributor on the account first.
- Shared per-subscription services (a hub network, a shared model deployment): put them in
  `shared-deploy-lab.ps1` and set `estimatedSharedDeploymentDailyCostsUsd`.

## Subscription mode

Use it only for subscription-level work such as policy or management groups.

- `$ResourceGroupName` arrives empty. The template derives a stable name with
  `Get-MhhStableHash -Value $AllowedEntraUserIds` and lets the region-fallback helper create it.
- Emit the group name as a credential; the console shows none in this mode.
- Participants are subscription Owner, so justify it in the manifest.

## Long deployments

Submit, then poll the deployment and refresh credentials on each loop:

```powershell
$name = "lab-$(Get-Date -Format yyyyMMddHHmmss)"
az deployment group create --name $name --resource-group $ResourceGroupName --template-file $template --no-wait
do {
    Start-Sleep -Seconds 30
    Update-MhhToken | Out-Null
    $state = az deployment group show --resource-group $ResourceGroupName --name $name --query properties.provisioningState -o tsv 2>$null
} while ($state -notin 'Succeeded', 'Failed', 'Canceled')
if ($state -ne 'Succeeded') { throw "Deployment $name ended as $state." }
```

This path has no region fallback; prefer the helper when the template fits its limits.

## Passwords

Use `New-MhhStablePassword -Purpose 'vm-admin'` so a re-run produces the same password, and emit
it as a credential only if participants sign in with it.
