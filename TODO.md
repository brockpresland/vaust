# Vaust To-Do List

The list is ordered to prove the riskiest workflow before expanding the platform. Check off work only when its acceptance criteria pass.

## Phase 0: Resolve the Unknowns

- [x] Use a plugin-only repository located at `wp-content/plugins/vaust` during local development.
- [x] Add an installable WordPress plugin bootstrap.
- [x] Add initial Composer and npm workspace manifests.
- [ ] Confirm the final project name, public package namespaces, and license.
- [ ] Choose the minimum WordPress, PHP, Node.js, and browser support matrix.
- [x] Use WordPress REST as the Version 0 default provider.
- [ ] Choose the reference Vue runtime for the headless target.
- [ ] Write an architecture decision for theme-mode rendering on PHP-only hosting.
- [x] Define the authenticated preview threat model and reviewer-access policy in `MEMORY.md`.
- [ ] Select the ACF field types required for the first proof.

Exit criteria: every open choice that changes the Version 0 architecture has a recorded decision in `MEMORY.md` or an architecture decision record.

## Phase 1: Define Observable Contracts

- [x] Create fixtures for a page, post, archive, search result, redirect, 404, draft, autosave, and ACF field.
- [x] Specify the normalized content, route, template, identity, preview, and runtime-capability contracts.
- [x] Define data-provider and framework-adapter interfaces.
- [x] Define the PHP fallback behavior for migrated and unmigrated routes.
- [x] Write delivery-mode parity tests before implementing packages.
- [x] Write security tests for expired, tampered, unauthorized, and cross-origin preview requests.

See [the Version 0 contracts](CONTRACTS.md). Run the fixture suites with `npm test`.
Run the same contracts against the WordPress and headless implementations in Phase 2.

Run the preview cases against both delivery modes with a saved draft, a published post with different autosaves from two users, and a reviewer who lacks permission to edit the parent post.

| Case | Expected result |
| --- | --- |
| Authorized draft or autosave | Both modes show the same requested content. The public permalink continues to serve published content or a public 404. |
| Draft saved in place by WordPress | Both modes show the updated stored draft. |
| Missing or mismatched autosave | Both modes report an unavailable preview and expose no content from another version or user. |
| Signed-out user, expired session, or permission removed after launch | Both modes deny the preview and direct the user back to the editor. |
| Tampered or replayed handoff, wrong browser, or unconfigured callback | The headless exchange fails without creating a session or returning unpublished content. |
| Cross-origin request or shared-cache probe | Private endpoints refuse access and no preview response is served from a shared cache. |

Run the executable preview contract with `npm run test:preview -- <preview adapter module>`.
The module exports `theme` and `headless` adapters. Each adapter seeds the supplied fixture data
for each case and implements `preview(caseName, fixtures)` using the corresponding delivery mode.
The headless adapter also implements `handoff(caseName, fixtures)`. Report the observed response
using the fields asserted in `tests/preview-contract.mjs`. Wire up the real adapters when the
preview endpoints and renderers are available.

Exit criteria: the contract suite describes the same visible behavior for theme and headless targets.

## Phase 2: Build the Vertical Slice

- [x] Create the minimal WordPress companion plugin.
- [x] Expose WordPress runtime capabilities through the existing REST discovery endpoint.
- [x] Implement published page and post reads by ID through WordPress REST.
- [x] Implement public WordPress permalink and template-context resolution.
- [x] Implement secure authenticated draft and autosave previews.
- [x] Implement the first ACF schema-to-TypeScript generator.
- [x] Build the Vue adapter and router integration.
- [x] Render the fixture page and post through Vue.
- [x] Add fast-refresh development behavior.
- [x] Add a PHP fallback for one unmigrated route.
- [x] Produce an installable theme build.
- [x] Produce an equivalent headless build.
- [x] Run the same contract suite against both outputs.

See the [reference project](examples/reference/README.md) for build, preview, and live test commands.

Exit criteria: one reference project completes the end-to-end journey documented in `PROJECT_BRIEF.md`.

## Phase 3: Make It Usable by Someone Else

- [ ] Create a guided project generator.
- [ ] Add configuration validation with actionable error messages.
- [ ] Add a `doctor` command for environment and compatibility checks.
- [ ] Document local development, preview setup, theme builds, and headless builds.
- [ ] Provide a reproducible local WordPress environment with seeded fixtures.
- [ ] Test onboarding with at least three external theme or agency developers without live assistance.
- [ ] Record setup time, failed steps, and misunderstood concepts.
- [ ] Fix every blocker found during those sessions.

Exit criteria: an external developer connects WordPress and completes both builds in under 15 minutes without private instructions.

## Phase 4: Package and Release

- [ ] Finalize package boundaries based on the working slice.
- [ ] Publish the core, Vue adapter, CLI, and build adapters to npm.
- [ ] Build an installable plugin ZIP with `vaust.php` at its root and no development-only files.
- [ ] Publish the plugin through Composer and GitHub Releases.
- [ ] Add CI for PHP, TypeScript, Vue, integration, security, and cross-mode contract tests.
- [ ] Add automated versioning, changelogs, checksums, and release notes.
- [ ] Publish the compatibility matrix and upgrade policy.
- [ ] Add contribution guidelines, code of conduct, issue templates, and architectural overview.
- [ ] Tag the first experimental release.

Exit criteria: a clean machine can install only public artifacts and reproduce the reference workflow.

## Phase 5: Expand Carefully

- [ ] Add menus, pagination, archives, redirects, SEO metadata, and canonical URL parity.
- [ ] Add block-to-Vue component mapping.
- [ ] Add live preview updates without manual refresh.
- [ ] Add a real-content component playground.
- [ ] Add plugin compatibility declarations and diagnostics.
- [ ] Add safe server-rendered markup escape hatches for shortcodes and dynamic blocks.
- [ ] Publish the framework adapter SDK and conformance suite.
- [ ] Validate the adapter boundary with one small non-Vue proof.
- [ ] Explore PWA output.
- [ ] Prototype the Capacitor mobile adapter only after the web contracts stabilize.

## Later Ideas

- [ ] Visual editing bridge from WordPress fields or blocks to rendered components.
- [ ] Deployment adapters for static, Node, edge, and conventional WordPress hosting.
- [ ] Offline content and synchronization policies.
- [ ] Push notifications and deep-link routing for mobile.
- [ ] WooCommerce identity, cart, checkout, and order contracts.
- [ ] Agency starter kits and reusable integration recipes.

## Definition of Done for Any Feature

- [ ] Observable behavior is documented.
- [ ] Theme and headless implications are considered.
- [ ] Authentication and authorization implications are tested.
- [ ] Failure messages tell the developer what to do next.
- [ ] Automated tests cover success and failure paths.
- [ ] User-facing documentation and migration notes are updated.
- [ ] The decision memory is updated when the feature changes a durable project rule.
