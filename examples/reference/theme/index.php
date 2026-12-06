<?php

if (! class_exists(\Vaust\Preview::class)) {
    wp_die('Activate the Vaust plugin to run the reference theme.', '', ['response' => 503]);
}

function vaust_reference_content(WP_Post $post): array
{
    $parts = wp_parse_url(get_permalink($post));
    $subtitle = function_exists('get_field') ? get_field('subtitle', $post->ID, false) : null;
    return [
        'id' => (int) $post->ID,
        'type' => $post->post_type,
        'title' => get_the_title($post),
        'permalink' => ($parts['path'] ?? '/') . (isset($parts['query']) ? '?' . $parts['query'] : ''),
        'fields' => (object) (is_string($subtitle) ? ['subtitle' => $subtitle] : []),
    ];
}

$preview = \Vaust\Preview::themeContext();
if ($preview !== null) {
    status_header($preview->get_status());
    $data = $preview->get_data();
    if ($data['outcome'] !== 'ok') {
        wp_die('Reopen the preview from the WordPress editor.', '', ['response' => $preview->get_status()]);
    }
    $route = ['kind' => 'singular', 'status' => 200, 'content' => $data['content']];
    $key = $data['content']['type'] === 'page' ? 'page' : 'single';
} elseif (! is_preview() && is_singular(['page', 'post']) &&
    get_queried_object()->post_status === 'publish' && get_queried_object()->post_password === '') {
    $post = get_queried_object();
    $route = ['kind' => 'singular', 'status' => 200, 'content' => vaust_reference_content($post)];
    $key = is_page() ? 'page' : 'single';
} elseif (is_search() || is_archive() || is_home()) {
    $key = is_search() ? 'search' : 'archive';
    $items = array_filter($wp_query->posts, static fn ($post) =>
        $post instanceof WP_Post && in_array($post->post_type, ['page', 'post'], true) &&
        $post->post_status === 'publish' && $post->post_password === '');
    $route = ['kind' => $key, 'status' => 200, 'items' => array_values(array_map('vaust_reference_content', $items))];
} else {
    status_header(404);
    $key = '404';
    $route = ['kind' => 'missing', 'status' => 404];
}
$route['template'] = ['key' => $key, 'renderer' => 'framework'];
$asset = require __DIR__ . '/asset.php';
wp_enqueue_script_module('vaust-reference', get_theme_file_uri($asset));
?>
<!doctype html>
<html <?php language_attributes(); ?>>
<head>
    <meta charset="<?php bloginfo('charset'); ?>">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<main id="vaust"></main>
<script id="vaust-route" type="application/json"><?php
    echo wp_json_encode($route, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
?></script>
<?php wp_footer(); ?>
</body>
</html>
