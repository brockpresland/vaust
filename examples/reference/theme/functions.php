<?php

add_filter('vaust_runtime_capabilities', static function (array $capabilities): array {
    $capabilities['authenticatedPreview'] = true;
    $capabilities['phpFallback'] = true;
    return $capabilities;
});
