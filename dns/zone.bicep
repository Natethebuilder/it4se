// Azure DNS zone for the IT4SE hub domain and asset subdomains.
// Records come from the catalog: `npm run build` writes dns/records.generated.json.
//
//   az group create --name rg-it4se-dns --location westeurope
//   az deployment group create --resource-group rg-it4se-dns \
//     --template-file dns/zone.bicep --parameters dns/records.generated.json
//
// Then point the registrar at the nameServers output.

@description('Hub apex, for example it4se.io.')
param zoneName string

@description('One CNAME per asset with active hosting: { name, target }.')
param cnameRecords array = []

@description('App Service custom-domain verification records: { name: asuid.<subdomain>, value }.')
param appServiceVerifications array = []

@description('GitHub Pages domain verification TXT record. Leave the name empty to skip it.')
param pagesVerification object = {
  name: ''
  value: ''
}

@description('Serve the catalog itself on the apex and www through GitHub Pages.')
param hubOnApex bool = true

@description('GitHub Pages host that serves the catalog.')
param pagesHost string = 'natethebuilder.github.io'

@minValue(60)
param ttl int = 3600

// GitHub Pages apex addresses: https://docs.github.com/pages/configuring-a-custom-domain-for-your-github-pages-site
var pagesIPv4 = [
  '185.199.108.153'
  '185.199.109.153'
  '185.199.110.153'
  '185.199.111.153'
]
var pagesIPv6 = [
  '2606:50c0:8000::153'
  '2606:50c0:8001::153'
  '2606:50c0:8002::153'
  '2606:50c0:8003::153'
]

resource zone 'Microsoft.Network/dnsZones@2018-05-01' = {
  name: zoneName
  location: 'global'
}

resource assetCnames 'Microsoft.Network/dnsZones/CNAME@2018-05-01' = [
  for record in cnameRecords: {
    parent: zone
    name: record.name
    properties: {
      TTL: ttl
      CNAMERecord: {
        cname: record.target
      }
    }
  }
]

resource appServiceTxt 'Microsoft.Network/dnsZones/TXT@2018-05-01' = [
  for record in appServiceVerifications: {
    parent: zone
    name: record.name
    properties: {
      TTL: ttl
      TXTRecords: [
        {
          value: [record.value]
        }
      ]
    }
  }
]

resource pagesTxt 'Microsoft.Network/dnsZones/TXT@2018-05-01' = if (!empty(pagesVerification.name)) {
  parent: zone
  name: empty(pagesVerification.name) ? 'unused-pages-verification' : pagesVerification.name
  properties: {
    TTL: ttl
    TXTRecords: [
      {
        value: [pagesVerification.value]
      }
    ]
  }
}

resource apexA 'Microsoft.Network/dnsZones/A@2018-05-01' = if (hubOnApex) {
  parent: zone
  name: '@'
  properties: {
    TTL: ttl
    ARecords: [for ip in pagesIPv4: { ipv4Address: ip }]
  }
}

resource apexAaaa 'Microsoft.Network/dnsZones/AAAA@2018-05-01' = if (hubOnApex) {
  parent: zone
  name: '@'
  properties: {
    TTL: ttl
    AAAARecords: [for ip in pagesIPv6: { ipv6Address: ip }]
  }
}

resource www 'Microsoft.Network/dnsZones/CNAME@2018-05-01' = if (hubOnApex) {
  parent: zone
  name: 'www'
  properties: {
    TTL: ttl
    CNAMERecord: {
      cname: pagesHost
    }
  }
}

output nameServers array = zone.properties.nameServers
