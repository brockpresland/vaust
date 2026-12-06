<?php
if (is_preview() || isset($_GET['vaust_preview'])) {
    require __DIR__ . '/index.php';
    return;
}
?>
<!doctype html>
<html <?php language_attributes(); ?>>
<head>
    <meta charset="<?php bloginfo('charset'); ?>">
    <?php wp_head(); ?>
</head>
<body>
<?php wp_body_open(); ?>
<main data-renderer="php">
    <?php while (have_posts()) : the_post(); ?>
        <h1><?php echo esc_html(get_the_title()); ?></h1>
        <?php the_content(); ?>
    <?php endwhile; ?>
</main>
<?php wp_footer(); ?>
</body>
</html>
