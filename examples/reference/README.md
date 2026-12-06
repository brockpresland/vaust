# Vaust reference project

The reference uses Vue 3, Vue Router, and Vite. Use Node 22.12+ or 24+, PHP 8.1+
with Sodium for headless previews, and a WordPress development site with the Vaust
plugin active. Install and activate ACF to try the subtitle field.

## Build and run

1. Run `npm ci` and `npm run build` from the plugin repository. Install
   `dist/vaust-reference.zip` as a WordPress theme and activate it.
2. On a development site, create pages with the slugs `about` and `legacy`, and a
   post with the slug `first-post`. Set the post permalink structure to
   `/journal/%postname%/`. Create an ACF text field named `subtitle` on pages,
   enable **Show in REST API** on its field group, and populate it on the About page.
3. Set `VAUST_WORDPRESS_HOME` to the WordPress home URL and
   `VAUST_WORDPRESS_REST` to its REST root. Set `VAUST_ORIGIN` to the public URL
   of the headless app and `VAUST_PHP_FALLBACK_ORIGIN` to the WordPress origin.
   Run `node dist/headless/server.mjs`. The listener binds to loopback and uses
   `PORT` if set. Open the About and First Post permalinks in both modes. The
   headless `/legacy/` route hands the document back to the WordPress PHP template.
4. Run `npm run dev` to edit `src/Template.vue` with Vite hot updates using the
   reference fixtures. Visit `/about/` or `/journal/first-post/` on the dev server.
   Set `VAUST_WATCH_POLLING=1` if the filesystem does not report changes to Vite.

## Preview from WordPress

In theme mode, leave `VAUST_PREVIEW_CALLBACK` unset and use the editor's Preview
action. Reopen the preview after editing a draft or changing its subtitle.

For headless preview, serve both sites over HTTPS and set the WordPress constant
`VAUST_PREVIEW_CALLBACK` to the exact headless URL ending in `/_vaust/preview`.
Set `VAUST_WORDPRESS_ADMIN_POST` in the headless app to your WordPress
`wp-admin/admin-post.php` URL. Terminate HTTPS at a trusted local reverse proxy
or supply `VAUST_TLS_CERT` and `VAUST_TLS_KEY` to the headless server. The editor
preview link will open headlessly. The reference uses one headless process and
stores preview sessions in memory, so restarting it ends active previews.

Bypass shared caches for private preview URLs and requests with `_vaust_route=1`.
Redact preview query values and exchange request bodies from proxy and server logs.
Apply the same cache exclusions to the WordPress admin preview launch endpoint.

Generate the ACF string-field declarations from a WordPress REST schema:

```sh
curl -fsS -X OPTIONS "$VAUST_WORDPRESS_REST/wp/v2/pages/4" \
  | node packages/cli/src/cli.js acf-types -
```

Use the ID of the page with the exposed field group. Enable the ACF group before
requesting the schema. The first generator supports string fields.

## Run the live contract suite

Use a disposable development site with the fixture routes above, a saved page draft,
and a published First Post with an autosave by the logged-in editor. Export
`VAUST_WORDPRESS_HOME` and `VAUST_ORIGIN`, and set `VAUST_TEST_PREVIEWS` to a private
JSON fixture with `theme` and `headless` entries. Each entry has `draft` and `autosave`
URLs from WordPress's `get_preview_post_link()` and the matching WordPress session's
`cookie` header. Generate theme links with the callback unset, then headless links
with it configured. Store the fixture outside the repository and keep it private.

Run `npm run test:reference`. Set `VAUST_TEST_CODE_EXPIRY=1` to also verify the
60-second handoff-code expiry against the live application. Supply an optional
`headless.logout` URL from `wp_logout_url()` to verify that logging out of
WordPress revokes the headless preview. The suite logs out that fixture session.
