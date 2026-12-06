<?php

declare(strict_types=1);

namespace Vaust;

final class Preview
{
    public static function boot(): void
    {
        add_filter('preview_post_link', [self::class, 'editorLink'], 10, 2);
        add_action('init', [self::class, 'protectThemeRequest'], 0);
        add_action('admin_post_vaust_preview', [self::class, 'launch']);
        add_action('admin_post_nopriv_vaust_preview', [self::class, 'launch']);
        add_action('vaust_expire_preview_code', 'delete_option');
        add_action('rest_api_init', [self::class, 'register']);
    }

    public static function protectThemeRequest(): void
    {
        if (isset($_GET['vaust_preview'])) {
            self::headers();
        }
    }

    public static function register(): void
    {
        foreach (['exchange', 'read'] as $operation) {
            register_rest_route('vaust/v1', '/preview/' . $operation, [
                'methods' => 'POST',
                'callback' => [self::class, $operation],
                'permission_callback' => '__return_true',
            ]);
        }
    }

    public static function callback(): ?string
    {
        $url = defined('VAUST_PREVIEW_CALLBACK') ? VAUST_PREVIEW_CALLBACK : '';
        $parts = is_string($url) ? wp_parse_url($url) : false;
        if (! is_array($parts) || ($parts['scheme'] ?? '') !== 'https' ||
            empty($parts['host']) || empty($parts['path']) ||
            isset($parts['user']) || isset($parts['pass']) ||
            isset($parts['query']) || isset($parts['fragment']) ||
            ! function_exists('sodium_crypto_secretbox')) {
            return null;
        }
        return $url;
    }

    public static function editorLink(string $url, \WP_Post $post): string
    {
        if (! in_array($post->post_type, ['page', 'post'], true) || ! current_user_can('edit_post', $post->ID)) {
            return $url;
        }

        $until = time() + 900;
        $nonce = wp_create_nonce('vaust_preview_' . $post->ID . '_' . $until);
        $callback = self::callback();
        if ($callback !== null) {
            $launch = add_query_arg([
                'action' => 'vaust_preview', 'post' => $post->ID, 'nonce' => $nonce, 'until' => $until,
            ], admin_url('admin-post.php'));
            return add_query_arg('launch', rawurlencode($launch), $callback . '/start');
        }
        return add_query_arg(['vaust_preview' => $nonce, 'vaust_until' => $until], $url);
    }

    public static function launch(): void
    {
        $callback = self::callback();
        $id = is_string($_GET['post'] ?? null) ? absint($_GET['post']) : 0;
        $nonce = $_GET['nonce'] ?? null;
        $challenge = $_GET['challenge'] ?? null;
        $token = wp_get_session_token();
        $user = get_current_user_id();
        self::headers();

        if ($callback === null || ! $token || ! self::validNonce($nonce, $_GET['until'] ?? null, $id) ||
            ! self::hex($challenge) || ! user_can($user, 'edit_post', $id)) {
            wp_die('Reopen the preview from the WordPress editor.', '', ['response' => 403]);
        }

        $revision = wp_get_post_autosave($id, $user);
        $version = $revision instanceof \WP_Post ? (int) $revision->ID : 0;
        $grant = self::seal([
            'site' => get_current_blog_id(), 'user' => $user, 'token' => $token,
            'post' => $id, 'revision' => $version, 'expiry' => time() + 900, 'callback' => $callback,
        ]);
        $code = bin2hex(random_bytes(32));
        $key = self::codeKey($code);
        if (! add_option($key, [
            'challenge' => $challenge, 'callback' => $callback, 'grant' => $grant, 'expiry' => time() + 60,
        ], '', false) || ! wp_schedule_single_event(time() + 61, 'vaust_expire_preview_code', [$key])) {
            delete_option($key);
            wp_die('Could not create a preview session.', '', ['response' => 503]);
        }
        wp_redirect(add_query_arg('code', $code, $callback), 302);
        exit;
    }

    public static function exchange(\WP_REST_Request $request): \WP_REST_Response
    {
        $code = $request->get_param('code');
        $verifier = $request->get_param('verifier');
        $callback = self::callback();
        if ($request->get_header('origin') || $callback === null || $request->get_param('callback') !== $callback ||
            ! self::hex($code) || ! self::hex($verifier)) {
            return self::response(['outcome' => 'denied'], 403);
        }
        $key = self::codeKey($code);
        $stored = get_option($key);
        if (! is_array($stored) || $stored['expiry'] <= time() || $stored['callback'] !== $callback ||
            ! hash_equals($stored['challenge'], hash('sha256', $verifier)) || ! delete_option($key)) {
            return self::response(['outcome' => 'denied'], 403);
        }
        return self::response(['grant' => $stored['grant']], 200);
    }

    public static function read(\WP_REST_Request $request): \WP_REST_Response
    {
        $sealed = $request->get_param('grant');
        $grant = ! $request->get_header('origin') && self::callback() !== null && is_string($sealed)
            ? self::open($sealed) : null;
        if ($grant === null || $grant['site'] !== get_current_blog_id() || $grant['expiry'] <= time() ||
            $grant['callback'] !== self::callback() ||
            ! \WP_Session_Tokens::get_instance($grant['user'])->verify($grant['token'])) {
            return self::response(['outcome' => 'denied'], 403);
        }
        return self::resolve($grant['user'], $grant['post'], $grant['revision']);
    }

    public static function themeContext(): ?\WP_REST_Response
    {
        if (! isset($_GET['vaust_preview'])) {
            return null;
        }
        self::headers();
        $id = get_queried_object_id();
        $nonce = $_GET['vaust_preview'];
        $origin = get_http_origin();
        if (! is_preview() || ! self::validNonce($nonce, $_GET['vaust_until'] ?? null, $id) ||
            ($origin && ! is_allowed_http_origin($origin)) ||
            (isset($_SERVER['HTTP_SEC_FETCH_MODE'], $_SERVER['HTTP_SEC_FETCH_SITE']) &&
                $_SERVER['HTTP_SEC_FETCH_MODE'] === 'cors' && $_SERVER['HTTP_SEC_FETCH_SITE'] === 'cross-site')) {
            return self::response(['outcome' => 'denied'], 403);
        }
        $user = get_current_user_id();
        $autosave = $user ? wp_get_post_autosave($id, $user) : null;
        return self::resolve($user, $id, $autosave instanceof \WP_Post ? (int) $autosave->ID : 0);
    }

    private static function validNonce(mixed $nonce, mixed $until, int $id): bool
    {
        return is_string($nonce) && is_string($until) && ctype_digit($until) &&
            (int) $until > time() && (int) $until <= time() + 900 &&
            (bool) wp_verify_nonce($nonce, 'vaust_preview_' . $id . '_' . $until);
    }

    public static function resolve(int $user, int $id, int $revision): \WP_REST_Response
    {
        if (! $user || ! user_can($user, 'edit_post', $id)) {
            return self::response(['outcome' => 'denied'], 403);
        }
        $post = get_post($id);
        $source = $revision ? wp_get_post_autosave($id, $user) : $post;
        if (! $post instanceof \WP_Post || ! in_array($post->post_type, ['page', 'post'], true) ||
            ! $source instanceof \WP_Post || ($revision && (int) $source->ID !== $revision)) {
            return self::response(['outcome' => 'unavailable'], 404);
        }
        $link = get_permalink($post);
        $parts = $link ? wp_parse_url($link) : false;
        $path = $parts['path'] ?? '/';
        $fields = null;
        if (function_exists('get_field')) {
            $fields = $revision && metadata_exists('post', $revision, 'subtitle')
                ? get_field('subtitle', $revision, false)
                : get_field('subtitle', $id, false);
        }
        return self::response([
            'outcome' => 'ok',
            'version' => $revision ? ['kind' => 'autosave', 'revisionId' => $revision] : ['kind' => 'draft'],
            'content' => [
                'id' => $id, 'type' => $post->post_type, 'title' => $source->post_title,
                'permalink' => $path . (isset($parts['query']) ? '?' . $parts['query'] : ''),
                'fields' => (object) (is_string($fields) ? ['subtitle' => $fields] : []),
            ],
        ], 200);
    }

    public static function headers(): void
    {
        header('Cache-Control: private, no-store');
        header('Referrer-Policy: no-referrer');
    }

    private static function response(array $data, int $status): \WP_REST_Response
    {
        return new \WP_REST_Response($data, $status, [
            'Cache-Control' => 'private, no-store',
            'Referrer-Policy' => 'no-referrer',
        ]);
    }

    private static function hex(mixed $value): bool
    {
        return is_string($value) && preg_match('/\A[0-9a-f]{64}\z/D', $value) === 1;
    }

    private static function codeKey(string $code): string
    {
        return 'vaust_preview_code_' . hash('sha256', $code);
    }

    private static function key(): string
    {
        return hash_hmac('sha256', 'vaust-preview-v1', wp_salt('auth'), true);
    }

    private static function seal(array $grant): string
    {
        $nonce = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        return bin2hex($nonce . sodium_crypto_secretbox(wp_json_encode($grant), $nonce, self::key()));
    }

    private static function open(string $grant): ?array
    {
        if (strlen($grant) > 4096 || strlen($grant) <= 2 * SODIUM_CRYPTO_SECRETBOX_NONCEBYTES ||
            strlen($grant) % 2 !== 0 || ! ctype_xdigit($grant)) {
            return null;
        }
        $value = hex2bin($grant);
        $nonce = substr($value, 0, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        $payload = sodium_crypto_secretbox_open(substr($value, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES), $nonce, self::key());
        return $payload === false ? null : json_decode($payload, true);
    }
}
