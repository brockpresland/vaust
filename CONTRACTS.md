# Version 0 observable contracts

The [contract types](tests/contracts.d.ts) define the boundary between the data provider,
delivery runtime, and framework adapter. WordPress resolves permalinks and template context.
The provider normalizes the result for both modes. Public resolution accepts a site URL and
returns published content, a redirect with its original status and location, or a 404.
Archive and search routes yield ordered results. An empty search yields a 200 with an empty list.
The first ACF fixture uses a text field exposed under its field name.

`createWordPressRestProvider(restUrl).getPublishedContent(type, id)` reads pages and
posts by WordPress ID. It returns the site-relative permalink path and query, WordPress's
rendered title, and string-valued ACF fields from groups exposed in REST. It returns
`null` for an invalid WordPress post ID, an unpublished record, or a password-protected
record in a successful response. Other HTTP failures reject.

On the server, `provider.resolve(wordPressUrl)` asks the WordPress front-end query for
public page, post, archive, search, and 404 context via the reserved `_vaust_route=1`
query parameter. The URL must share the configured REST origin. The provider keeps
WordPress's 301 and 302 responses and retrieves published content by ID for the resolved
route. Route-context requests must reach WordPress. Configure any front-end cache to
bypass requests with that parameter. The reference app gives the `legacy` page to
WordPress PHP and uses framework templates for the other tested routes.

Identity is anonymous or a WordPress user ID. The provider receives a server-side preview
context and checks the session and permissions on every read. An identity value alone grants
no access. Preview results name the requested version or report denial or unavailability.
The current [preview policy](MEMORY.md) defines the response headers and the headless exchange.
Capability discovery reports the delivery mode and support for REST, authenticated preview,
PHP fallback, and ACF without exposing private configuration. The WordPress companion
publishes its capabilities under `runtime` at `GET /wp-json/vaust/v1/capabilities`.
The reference theme advertises its features through that endpoint. The reference headless
server reports its configuration at `GET /_vaust/capabilities`. See the
[reference guide](examples/reference/README.md) for enabling those features.

## Rendering and fallback

- Migrated routes render through the framework adapter in both modes. The adapter receives
  normalized route and template data after routing and authorization.
- In theme mode, an unmigrated route stays in the WordPress template hierarchy. Framework
  navigation to that URL performs a full document load so PHP owns the response.
- In headless mode, an unmigrated route sends the public request to the configured WordPress
  origin with the path and query intact. If no fallback origin is configured, return an explicit
  503. Reject fallback configuration that points back to the headless origin.
- Redirects bypass both renderers. The selected renderer owns the 404 document while preserving
  the HTTP 404. Private preview failures render the preview error and never enter public fallback.

Run `npm test` for the fixture-backed route and preview suites. The fixture adapters exercise
the test contracts without a WordPress installation. Run `npm run test:reference` against
the installed theme and headless output as described in the reference guide. The standalone
preview runner also accepts custom adapters via `npm run test:preview -- <adapter module>`.
