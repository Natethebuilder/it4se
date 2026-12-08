// IT4SE template: everything one participant's lab needs, deployed into the lab resource group.
// Keep resources small, and use `location` everywhere so region fallback can move the lab.

@description('Region for every resource. Defaults to the region the fallback helper chose.')
param location string = resourceGroup().location

@description('Short prefix for resource names.')
@maxLength(10)
param namePrefix string = 'lab'

var suffix = uniqueString(resourceGroup().id)

// Example resource. Replace it with what the lab needs.
resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${namePrefix}-id-${suffix}'
  location: location
}

output identityName string = identity.name
output principalId string = identity.properties.principalId
