# Git branch governance

## Intended branch roles

- preview is the active development and staging branch.
- main is the production release branch.
- Feature branches must open pull requests into preview.
- Production releases are promoted from a reviewed and green preview state to main.
- CI runs only for pushes to preview and pull requests targeting preview.
- There is no deployment workflow in this repository. CI does not deploy.

## Required GitHub repository settings

The connected GitHub integration can create files and refs, but it does not expose repository administration endpoints for changing the default branch or enforcing branch protection. Apply these controls in GitHub Settings:

1. Settings → General → Default branch → set preview as default.
2. Settings → Rules → Rulesets → New branch ruleset.
3. Name: Protect production main.
4. Enforcement status: Active.
5. Target branches: include branch main.
6. Enable:
   - Restrict deletions.
   - Block force pushes.
   - Require a pull request before merging.
   - Require at least one approval (or two for a multi-maintainer team).
   - Dismiss stale approvals when new commits are pushed.
   - Require conversation resolution.
   - Require status checks before merging; select the quality job after the first successful CI run.
   - Require branches to be up to date before merging.
7. Restrict direct updates to maintainers/release managers where your GitHub plan supports it.
8. Save the ruleset and verify the ruleset page shows Active and targets main.

Do not protect preview with the same release restrictions; it is the working integration branch.

## Legacy branch note

A Git production branch was created during the earlier foundation setup. The current requested policy supersedes that naming: use GitHub main for production and preview for development. The legacy production ref is intentionally left untouched rather than deleted without approval. Neon still uses its environment branches named production and preview.

## Release policy

No automatic deployment to main is configured. Production deploys must be a separate, explicit, reviewed release action after store/backend readiness checks.
