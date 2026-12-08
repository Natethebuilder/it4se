# Security policy

## Report privately

Do not open a public issue for a vulnerability or an exposed secret. Report it through [GitHub private vulnerability reporting](https://github.com/Natethebuilder/it4se/security/advisories/new) instead. The maintainers reply within five working days.

Include the affected asset or file, what an attacker could do, and steps to reproduce if you have them.

## Exposed secrets

If a password, key or token appears in this repository or in a listed asset's repository:

1. **Rotate it first.** Revoke or change the secret where it is issued, or ask its owner to do so straight away. Removing it from Git does not make it safe, because forks and clones keep the history.
2. **Report it** privately as above, without repeating the secret in the report.
3. **Unlist the asset.** A moderator unlists it from the console under the `security` retirement trigger until it is fixed.
4. **Clean up the history** once the secret is rotated.

## Scope

| In scope | Report to |
| --- | --- |
| This repository: the site, schema, scripts, workflows and Copilot CLI plugin | This repository, as above |
| A listed asset's own code or infrastructure | The asset's repository, and this repository so moderators can unlist it |
| A vulnerability in a Microsoft product or service | The [Microsoft Security Response Center](https://msrc.microsoft.com/create-report) |
