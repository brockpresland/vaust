<?php

declare(strict_types=1);

namespace Vaust;

final class Plugin
{
    private const REST_NAMESPACE = 'vaust/v1';

    private static bool $booted = false;

    public static function boot(): void
    {
        if (self::$booted) {
            return;
        }

        self::$booted = true;

        add_action('init', [self::class, 'loadTextDomain']);
        add_action('rest_api_init', [self::class, 'registerRestRoutes']);
        add_action('template_redirect', [self::class, 'sendRouteContext'], PHP_INT_MAX);
        Preview::boot();
    }

    public static function sendRouteContext(): void
    {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET' || ($_GET['_vaust_route'] ?? null) !== '1') {
            return;
        }

        nocache_headers();
        $post = get_queried_object();

        if (is_preview() || is_404() || (is_singular(['page', 'post']) &&
            (! $post instanceof \WP_Post || $post->post_status !== 'publish' || $post->post_password !== ''))) {
            wp_send_json(['kind' => 'missing', 'status' => 404, 'template' => '404'], 404);
        }

        if (is_singular(['page', 'post']) && $post instanceof \WP_Post) {
            wp_send_json([
                'kind' => 'singular',
                'status' => 200,
                'template' => is_page() ? 'page' : 'single',
                'type' => $post->post_type,
                'id' => $post->ID,
            ], 200);
        }

        if (is_search() || is_archive() || is_home()) {
            global $wp_query;
            $items = [];
            foreach ($wp_query->posts as $item) {
                if ($item instanceof \WP_Post && in_array($item->post_type, ['page', 'post'], true) &&
                    $item->post_status === 'publish' && $item->post_password === '') {
                    $items[] = ['type' => $item->post_type, 'id' => $item->ID];
                }
            }
            $kind = is_search() ? 'search' : 'archive';
            wp_send_json(['kind' => $kind, 'status' => 200, 'template' => $kind, 'items' => $items], 200);
        }

        wp_send_json(['kind' => 'unsupported', 'status' => 501], 501);
    }

    public static function loadTextDomain(): void
    {
        load_plugin_textdomain(
            'vaust',
            false,
            dirname(plugin_basename(VAUST_PLUGIN_FILE)) . '/languages'
        );
    }

    public static function registerRestRoutes(): void
    {
        register_rest_route(
            self::REST_NAMESPACE,
            '/capabilities',
            [
                'methods' => 'GET',
                'callback' => [self::class, 'getCapabilities'],
                'permission_callback' => '__return_true',
            ]
        );
    }

    public static function getCapabilities(): \WP_REST_Response
    {
        $acfAvailable = function_exists('get_field');

        return new \WP_REST_Response(
            [
                'plugin' => [
                    'name' => 'Vaust',
                    'version' => VAUST_VERSION,
                ],
                'wordpress' => [
                    'version' => get_bloginfo('version'),
                    'restUrl' => rest_url(),
                    'homeUrl' => home_url('/'),
                ],
                'features' => [
                    'acf' => $acfAvailable,
                    'wpGraphql' => class_exists('WPGraphQL'),
                ],
                'runtime' => apply_filters('vaust_runtime_capabilities', [
                    'mode' => 'theme',
                    'provider' => 'rest',
                    'authenticatedPreview' => false,
                    'phpFallback' => false,
                    'acf' => $acfAvailable,
                ]),
            ]
        );
    }
}

