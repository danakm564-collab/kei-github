# Distribution and pilot runbook

Status: proposed v1.2 stable source. Publication and verified host activation remain separate. The code does not publish, deploy or create a GitHub App. The canonical skill remains `skills/kei-github/`. The generated plugin is checked byte-for-byte against it. Do not install both the standalone skill and the bundled plugin into the same host if duplicate skill discovery is undesirable.

## One-command setup from a reviewed checkout

With Node 22.9+ and npm 11.21.3+ and Git, run one command from the repository root:

- Codex (Bash): `node bin/kei-github.mjs codex "$(git rev-parse HEAD)"`. This registers the public GitHub marketplace at the specified commit and verifies plugin activation via Codex CLI. The commit must be available upstream. Use a CLI with `plugin marketplace list --json`, `plugin marketplace add --ref` and `plugin list --json`.
- ChatGPT (Bash): `node bin/kei-github.mjs chatgpt "$(git rev-parse HEAD)"`. This prints the admin import fields offline. Follow section 2 to complete the import. A pinned commit stays fixed until an admin changes the ref.

Choose one installation per host. The Codex command stops if it finds the standalone user skill or an existing marketplace. If registration succeeds but installation fails, inspect `codex plugin marketplace list --json` and verify the source and configured ref before retrying only `codex plugin add kei-github@kei-github-marketplace`. Check `codex plugin list --marketplace kei-github-marketplace --json` for the enabled plugin. The standalone CLI doctor only reports the standalone skill.

## 1. Review and local pilot (no remote changes)

- Use a reviewed Git commit of this repository. Do not follow an unreviewed development branch in a shared workspace.
- Run `python3 scripts/validate.py`, `python3 -m unittest discover -s tests -v`, `npm run check:plugin`, and `npm test` (Node 22.9+ and npm 11.21.3+).
- Register the checkout as a local marketplace in a compatible Codex CLI:

  ```sh
  codex plugin marketplace add .
  codex plugin list --marketplace kei-github-marketplace --available
  codex plugin add kei-github@kei-github-marketplace
  codex plugin list --marketplace kei-github-marketplace
  ```

- In ChatGPT desktop, select the marketplace/plugin in the directory if supported. Start a fresh conversation, connect GitHub through the official host UI, and invoke Kei with a read-only request. Do not expect a skill installation to authorize GitHub.
- Run the separate CLI locally with `node bin/kei-github.mjs install` (not required when installing the plugin).

## 2. Workspace pilot, OTA (admin action)

Official guide: https://learn.chatgpt.com/docs/enterprise/plugin-management

Use an isolated test workspace or restricted pilot role, with explicit workspace-admin approval:

1. In Admin > Plugins > Add > Import marketplace, enter the public repository URL in Source.
2. Leave Path blank (catalog at `.agents/plugins/marketplace.json`). Enter the exact reviewed commit as Branch, tag, or commit for the first pilot.
3. Inspect import results, choose Available for the pilot role only, and keep connector permissions separate. Each tester authorizes their own GitHub account through the official connector.
4. Test install, fresh-chat invocation, authorized and unauthorized repo discovery, and no mutation from read-only prompts.
5. After maintainer approval and a staged release, configure a reviewed release branch as source if automatic daily sync is desired. Verify Sync now, exact version, per-plugin errors, and no unintended permission changes.
6. For rollback, use the approved prior commit/package via administrator-controlled source or a new reviewed revert release. Do not delete the marketplace as a rollback (that can delete imported plugins). Validate the effective version and settings.

Workspace UI availability, admin authorization, remote import, daily sync and cross-account testing are not proven by local marketplace installation.

## 3. npm CLI and rollback

Verify the release on https://www.npmjs.com/package/kei-github before installation.

```sh
npx kei-github@1.2.0 install
npx kei-github@1.2.0 doctor
npx kei-github@1.2.0 update
npx kei-github@1.2.0 rollback
```

Use these commands only after v1.2.0 has been published and independently verified; do not use an unreviewed latest version. See [migration](release-v120.md). Before publication, run the same actions with `node bin/kei-github.mjs` from a reviewed checkout. npm is the transport: the CLI installs its own bundled version, not arbitrary remote URLs or scripts. An explicit legacy update uses the version of the invoked executable. The v1.2 candidate adds opt-in standalone OTA at invocation of `kei-github start`, using the selected npm channel; it never runs a background service or silently changes a host-managed plugin. See [v1.2 guide](v12.md).

The standalone installer writes only its user-level standalone skill and its manager state under `~/.agents`. It refuses unmanaged or modified content, checks local content SHA-256, stages updates and preserves one previous version. The hash detects corruption/editing, not authenticity of a publisher; use registry integrity, reviewed commit/release and signed provenance at publication. Recovery from abrupt interruption may require manual inspection of lock, stage, old and previous directories; do not delete them blindly. On disk errors, inspect doctor and preserve files before retrying.

Run `kei-github uninstall` only to remove a managed installation including rollback history. This does not disconnect GitHub or remove host-managed plugins. Manually review local modifications before switching installers.

## 4. GitHub authorization and local MCP

`kei-github login` explicitly invokes official GitHub CLI browser authorization. It stores no additional credentials; GitHub CLI owns its credential storage. Review the consent scopes. The CLI/MCP calls use only GET but the underlying gh token can have wider permissions; do not equate read-only functions with a read-only token. Use `kei-github whoami`, `kei-github repos` (first 30 results) and `kei-github status owner/repo` to verify selected context. To revoke/change accounts use the official GitHub or gh controls; the installer does not revoke shared gh credentials.

Local experimental stdio MCP can be started with `node bin/kei-github.mjs mcp` from a trusted checkout, or an installed executable `kei-github mcp` in a compatible local client. It exposes only identity, repo list and exact repo status, using local gh authorization. Never forward its stdio to an unauthenticated public web endpoint. GitHub data returned by tools is private to the authorized client session, and must not be published in a public issue. The protocol handshake, three-tool discovery and fail-closed unauthenticated paths were exercised as real stdio processes. Full external MCP client and authenticated second-user tests remain separate.

Next stage, if approved: create a dedicated GitHub App with selected-repository access, OAuth authorization with state/PKCE as appropriate, short-lived tokens, tenant isolation and revocation; integrate a maintained MCP SDK with Streamable HTTP and OAuth 2.1, public HTTPS, origin/client checks, explicit audience validation, rate limits and redacted logging. Use official GitHub and OpenAI auth documentation; independently test anonymous, expired-token, wrong-user and cross-tenant requests. No remote MCP URL or OAuth credential is bundled in the alpha marketplace. Public submission with remote MCP should wait for that integration: OpenAI currently requires the MCP configuration on initial submission if used.

## 5. Release and public directory gates

See [grouped approval plans and automatic distribution](approvals-and-updates.md). A successful release should lead to distribution for users who explicitly selected a verified tracking channel, without forcing updates to pinned or personal-host installations.

- Confirm repository access, package name availability, branch protection and package privacy scan.
- Run tests on supported OSes, create signed immutable release/tag and provenance/checksum, and package only reviewed files. Never publish from a pull request's unreviewed branch.
- Admin completes workspace pilot and a second authorized account tests its own repositories. A public release is not proof of a ChatGPT directory listing.
- For a public plugin, prepare the separate reviewed package, publisher verification, privacy and terms disclosures, stable HTTPS/OAuth configuration if using remote MCP, platform review, and maintainer-approved publication. End users install through the directory, not ZIP.
- Do not grant write access or deploy production on the basis of successful local tests.

Official guides:
- https://developers.openai.com/plugins/build/plugins
- https://developers.openai.com/plugins/deploy/submission
- https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/deciding-when-to-build-a-github-app
