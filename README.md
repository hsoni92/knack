<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/knack-readme-banner-dark.svg">
    <img src="brand/knack-readme-banner.svg" alt="KNACK" width="520" />
  </picture>
</p>

<p align="center">
  CLI for hosts, Git, credentials, tunnels, tasks, workspaces, and <strong>encrypted GitHub backup</strong> of your appliance state.
</p>

## Install (curl)

1. Create a [GitHub OAuth App](https://github.com/settings/applications/new) with **Device flow** enabled (no callback URL required for device flow).
2. Export credentials (or copy `install/github-oauth.sample.json` → `install/github-oauth.json` inside the clone after install):

```bash
export KNACK_OAUTH_CLIENT_ID='…'
export KNACK_OAUTH_CLIENT_SECRET='…'
```

3. Run:

```bash
curl -fsSL https://raw.githubusercontent.com/hsoni92/knack/main/install/bootstrap.sh | bash
```

This installs to `~/.knack`, injects `knack()` into your shell, and runs **`knack onboard`**:

- GitHub **device flow** login (open URL, enter code)
- Creates your private repo **`knack-appliance`**
- Writes `~/.knack/.env` (encryption key + token)
- **Auto-restores** from `backup.enc` when the repo already has a backup

**Second device:** use the same `BACKUP_ENC_KEY` when prompted, or:

```bash
export KNACK_BACKUP_ENC_KEY='…'
curl -fsSL …/bootstrap.sh | bash
```

## Daily use

```bash
knack backup    # encrypt filesystem → push to github.com/you/knack-appliance
knack restore   # pull and decrypt (onboard does this automatically when possible)
knack sync      # pull a newer backup if this machine has no unsynced local changes
knack status    # sync state, remote backup history, config (add --json for machine output)
```

**Multiple machines:** each machine records the remote backup it last restored from or pushed (`~/.knack/sync-state.json`, not committed). `knack backup` refuses to push if another machine has pushed since, so a stale machine can't overwrite newer state. Run `knack restore` first, or `knack backup --force` to deliberately overwrite.


Install path: `~/.knack` (`RC_DIR`). OAuth scopes: private `repo`, profile.

```bash
knack uninstall      # confirm; removes ~/.knack, shell hook, PATH shim
knack uninstall -y   # no prompt
```

Remote `knack-appliance` backups are kept; only this machine is cleaned up.

## Development (repo clone)

JS dependencies use [pnpm](https://pnpm.io) (`js/pnpm-lock.yaml`). Install scripts enable pnpm via corepack, npm, or the official installer.

```bash
cd js
pnpm install          # also wires git pre-commit (Knip unlisted deps + vitest)
pnpm test
pnpm run lint         # unused / unlisted dependencies (Knip)
pnpm run knip         # full Knip report (files, exports, deps)
```

`install/dependency-checks.sh` and `install/bootstrap.sh` install pnpm when missing and run `pnpm install` under `js/`.

## Kits & dashboard

Appliance state (`filesystem/`: jsondb, kits, tunnels, keys, datastore, tasks, …) is **not** in this source repo. It is encrypted and synced with **`knack backup`** to your private `knack-appliance` repo. After onboard/restore, named playbooks live under `filesystem/kits/` (YAML) and the dashboard snapshot at `filesystem/jsondb/dashboard.json`.

Reference samples only: `filesystem/datastore/samples/` and `filesystem/tasks/samples/`.

```bash
knack kit list
knack kit show bootstrap
knack kit run bootstrap        # skills + git map-sync + deps + dashboard
knack kit run sweep            # git fetch + sweep summary
knack dashboard                # refresh snapshot + summary table
knack dashboard --json         # machine-readable status
knack dashboard --cached       # last saved JSON without rebuilding
```