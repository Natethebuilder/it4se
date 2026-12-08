# Domains

Hosted assets, such as planners and demo apps, get a stable address under one hub domain: `<subdomain>.it4se.io`. The catalog itself lives on the apex. Renaming or moving a repository then no longer breaks links in decks and emails.

| Address | Serves | From |
| --- | --- | --- |
| `it4se.io`, `www.it4se.io` | The catalog | GitHub Pages |
| `adoption.it4se.io` | AI adoption planner | App Service |
| `devai.it4se.io` | Dev AI day planner | App Service |
| `woodgrove.it4se.io` | Woodgrove Transfers participant guide | GitHub Pages |
| `govern-it.it4se.io` | Govern IT AI gateway demo | GitHub Pages |
| `sre.it4se.io` | SRE agent workshop guide | GitHub Pages |

These subdomains are reserved in the manifests with `hosting.status: planned`. Nothing resolves until the domain is live.

## Status: proposed

`it4se.io` is a proposal. Before anything is registered:

1. Check the name with brand and legal, including the IT4IT trademark held by The Open Group.
2. Register the domain through Microsoft's corporate domain process, not on a personal account, so ownership survives people moving on.
3. Set `domain.status: live` in `config/hub.yaml`. The freshness scan then checks every active subdomain.

Alternatives, also listed in `config/hub.yaml`:

| Option | Example | Trade-off |
| --- | --- | --- |
| Delegated subzone of microhack.cloud | `woodgrove.it4se.microhack.cloud` | Ties assets to the runtime brand and needs the MicroHack team to delegate a zone. |
| No custom domain | `natethebuilder.github.io/woodgrove-transfers` | Free and immediate, but URLs move when a repository is renamed or transferred. |

## How records are managed

Manifests are the source of truth. A subdomain gets a DNS record only when its asset has `hosting.status: active`, a `subdomain` and an `origin`:

```yaml
hosting:
  subdomain: woodgrove
  target: github-pages
  status: active
  origin: natethebuilder.github.io
```

`npm run build` turns these into `dns/records.generated.json`, the parameters for [`dns/zone.bicep`](../dns/zone.bicep):

```bash
az group create --name rg-it4se-dns --location westeurope
az deployment group create --resource-group rg-it4se-dns \
  --template-file dns/zone.bicep --parameters dns/records.generated.json
```

Point the registrar at the `nameServers` output once. After that, every change is a manifest pull request followed by the same deployment.

Rules enforced by `npm run check`:

- Subdomains are DNS labels and must be unique across the catalog.
- Reserved labels cannot be used: www, api, docs, status, runtime, hub, admin, auth, login and mail.

## Connecting an asset

**GitHub Pages.** Set `origin` to the owner's `<user>.github.io`, deploy the zone, then add the custom domain in the asset repository's Pages settings and enforce HTTPS. Verify the hub domain for the GitHub account or organisation first by putting the TXT record in `domain.pagesVerification` in `config/hub.yaml`. This stops anyone else claiming a subdomain on GitHub Pages.

**App Service.** Set `origin` to `<app>.azurewebsites.net` and `verificationId` to the app's custom-domain verification ID. The zone publishes it as `asuid.<subdomain>`. Then add the custom domain and a managed certificate on the app.

## Avoiding dangling records

A record that points at a deleted app or site can be taken over by someone else. To prevent this:

- When an asset is retired or its hosting is removed, set `hosting.status: planned` or delete `hosting`, then redeploy the zone in the same change.
- Delete the app or Pages site only after the record is gone.
- The freshness scan flags active subdomains that no longer resolve to their `origin`.
