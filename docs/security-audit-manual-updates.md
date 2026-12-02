# Manual-update fork security review

Reviewed 2026-12-02, based on upstream v2.1.57 (7b1bfad6). This is a targeted source review and npm dependency scan, not a certification of safety or a binary malware scan.

## Update policy

- No desktop release polling, staged installer downloads, install-on-quit, or updater-triggered restart.
- Explicit manual download opens the fork's releases page; inspect and verify the release before installation.
- Browser companion update offers are ignored; desktop bridge does not offer or prepare companion updates. Connector schema refresh remains available separately.
- Firefox packaging omits the upstream update URL and uses a fork-specific add-on ID. The fork needs its own signing/distribution; an installed upstream add-on is not changed by this source patch.
- Previously installed upstream binaries are unaffected until replaced with a trusted build of this fork. Monitor security advisories and apply security fixes manually.

## Dependency findings

`npm audit --omit=dev` reported 8 affected package entries (1 critical, 5 high, 2 moderate). These are dependency advisory findings, not proof of exploitability in this application. No dependencies were upgraded in the updater-removal patch.

| Package | Severity | Finding / remediation |
| --- | --- | --- |
| cross-spawn | Critical | [Windows command injection](https://github.com/advisories/GHSA-ghv9-86vm-4v8m); update transitive dependency. |
| sharp | High | [librsvg vulnerability](https://github.com/advisories/GHSA-wq5f-xc86-pv6w); audit recommends 0.35.6. |
| ws | High | [Memory exhaustion](https://github.com/advisories/GHSA-37g9-w4hg-h9qr); audit recommends 8.23.1. |
| node-forge | High | Multiple crypto/parser/TLS advisories; update transitive dependency. |
| zod | High | [Memory exhaustion](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5); no automatic fix reported. |
| @anthropic-ai/mcpb | High | Inherits zod finding; no automatic fix reported. |
| hono | Moderate | Multiple middleware/path handling advisories; update transitive dependency. |
| @hono/node-server | Moderate | Path handling/middleware bypass advisories; update transitive dependency. |

## Residual risk

The application intentionally bridges browser content and desktop tools, including filesystem and command execution. Treat the desktop application, extension, local bridge, installed connectors, and release build process as sensitive trust boundaries. Removing the updater does not sandbox these capabilities or resolve dependency vulnerabilities. Run only trusted builds with limited permissions, preferably in an isolated environment, until dependencies are patched and a broader review is completed. No installer was built, installed, or dynamically examined in this review.

## Validation

TypeScript type-check and JavaScript syntax checks passed. The focused suite initially passed 979/980 tests; the one failure was a UI test expecting the old restart notice. After updating that assertion to the manual-only notice, the individual failing test passed. The full repository suite and packaged binaries were not tested.
