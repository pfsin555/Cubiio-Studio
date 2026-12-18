<?php
// This endpoint only lists firmware files from the three fixed sibling folders.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');
$result = array('version' => 1, 'models' => array());
foreach (array('1', '2', '3') as $model) {
    $dir = __DIR__ . '/FW/cubiio' . $model;
    $entries = @scandir($dir);
    if ($entries === false) {
        $result['models'][$model] = null;
        continue;
    }
    $files = array();
    foreach ($entries as $name) {
        if ($name === '' || $name[0] === '.' || !preg_match('/\.(bin|hex|uf2|zip)$/i', $name)) continue;
        $path = $dir . DIRECTORY_SEPARATOR . $name;
        if (is_file($path) && !is_link($path)) $files[] = $name;
    }
    $result['models'][$model] = $files;
}
$flags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES;
if (defined('JSON_INVALID_UTF8_SUBSTITUTE')) $flags |= constant('JSON_INVALID_UTF8_SUBSTITUTE');
$json = json_encode($result, $flags);
if ($json === false) {
    http_response_code(500);
    echo '{"error":"encoding"}';
} else {
    echo $json;
}
