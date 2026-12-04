<?php
declare(strict_types=1);

header('Content-Type: text/html; charset=UTF-8');

header('Cache-Control: private, no-store');

$base = '/var/www/theangle';

$allowed = [
    'Article.html',
    'ElectionArticle.html',
    'PerspectiveArticle.html'
];

$page = basename($_SERVER['REQUEST_URI']
    ? parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH)
    : '');

if (!in_array($page, $allowed, true)) {
    header('X-Robots-Tag: noindex, nofollow');
    http_response_code(404);
    exit('Page not found');
}

$template = file_get_contents($base . '/' . $page);

if ($template === false) {
    header('X-Robots-Tag: noindex, nofollow');
    http_response_code(500);
    exit('Template unavailable');
}

function esc($value): string {
    return htmlspecialchars(
        (string)$value,
        ENT_QUOTES | ENT_SUBSTITUTE,
        'UTF-8'
    );
}

function plain($value): string {
    return trim(html_entity_decode(
        strip_tags((string)$value),
        ENT_QUOTES | ENT_HTML5,
        'UTF-8'
    ));
}

function cleanTitle($value): string {
    return preg_replace(
        '/\s*[-|–]\s*The Angle (CMS|Africa)\s*$/iu',
        '',
        plain($value)
    );
}

// Keep one authoritative robots meta tag even if a template gains an older one.
function withoutRobotsMeta(string $html): string {
    return preg_replace(
        '~<meta\b(?=[^>]*\bname\s*=\s*["\x27]?robots(?:["\x27\s/>]))[^>]*>~i',
        '',
        $html
    );
}

function isProductionHost($host): bool {
    return is_string($host) &&
        preg_match('/^(?:theangle\.co\.za|www\.theangle\.co\.za)(?::[0-9]{1,5})?$/iD', $host) === 1;
}

function robotsDirective($seo, $host): string {
    if (!isProductionHost($host)) return 'noindex, nofollow';
    $robots = is_array($seo) ? ($seo['robots'] ?? null) : false;
    if ($robots === null) return 'index, follow';
    if (!is_array($robots) || ($robots !== [] && array_is_list($robots))) return 'noindex, nofollow';
    $directives = [];
    foreach (['index' => 'noindex', 'follow' => 'nofollow'] as $positive => $negative) {
        if (!array_key_exists($positive, $robots)) {
            $directives[] = $positive;
            continue;
        }
        $value = $robots[$positive];
        $value = is_string($value) ? strtolower(trim($value)) : '';
        $directives[] = $value === $positive ? $positive : $negative;
    }
    return implode(', ', $directives);
}

function unavailable($template, $status): void {
    header('X-Robots-Tag: noindex, nofollow');
    http_response_code($status);
    $template = withoutRobotsMeta($template);
    echo str_replace(
        '</head>',
        '<meta name="robots" content="noindex, nofollow" data-angle-seo="server"></head>',
        $template
    );
    exit;
}

$legacyIds = [
    '1793697093422' => '/Article.html?slug=scammers-study-you-south-africa-needs-a-cybersecurity-wake-up-call-3',
    '1793638716032' => '/Article.html?slug=when-the-system-cannot-see-the-student-the-human-cost-of-nsfas-s-digital-bureaucracy',
    '1780608584958' => '/Article.html?slug=practicality-grit-and-the-new-face-of-leadership',
    '1780608485517' => '/Article.html?slug=human-centric-ai-balancing-innovation-ethics-and-work-in-africa',
    '1780608410764' => '/Article.html?slug=building-not-just-buying-the-case-for-african-ai-sovereignty',
    '1780608303763' => '/Article.html?slug=the-leadership-gap-in-africa-s-ai-journey',
    '1780608090963' => '/Article.html?slug=from-engineering-student-to-content-infrastructure-builder-ndivho-manginyas-long-game',
    '1780607825651' => '/Article.html?slug=from-township-streets-to-tech-publishing-philisos-journey-to-amplify-the-unheard',
    '1780605994957' => '/Article.html?slug=beyond-the-checklist-khothatso-masentle-on-building-local-solutions-to-climate-risk',
    '1780605812826' => '/Article.html?slug=the-api-village-africa-talking-on-building-a-marketplace-for-the-next-generation-of-devs',
];

if ($page === 'Article.html' && isset($_GET['id'])) {
    $id = $_GET['id'];

    if (is_string($id) && isset($legacyIds[$id])) {
        header('Location: ' . $legacyIds[$id], true, 301);
        exit;
    }

    unavailable($template, 404);
}

$slug = $_GET['slug'] ?? '';

if (!is_string($slug) ||
    !preg_match('/^[a-z0-9-]{1,200}$/D', $slug)) {
    unavailable($template, 404);
}

$api = 'https://cms.theangle.co.za/wp-json/wp/v2/posts'
    . '?status=publish&per_page=1&_embed&slug='
    . rawurlencode($slug);

$ch = curl_init($api);

curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 3,
    CURLOPT_TIMEOUT => 8,
    CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_SSL_VERIFYPEER => true
]);

$response = curl_exec($ch);
$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($response === false || $status !== 200) {
    unavailable($template, 503);
}

$posts = json_decode($response, true);

if (!is_array($posts)) {
    unavailable($template, 503);
}

$post = $posts[0] ?? null;

if (!$post || ($post['status'] ?? '') !== 'publish') {
    unavailable($template, 404);
}

$rawSeo = $post['yoast_head_json'] ?? null;
$validSeo = is_array($rawSeo) && ($rawSeo === [] || !array_is_list($rawSeo));
$seo = $validSeo ? $rawSeo : [];
$robotsSeo = $rawSeo === null || $validSeo ? $seo : false;
$template = withoutRobotsMeta($template);
$categories = array_map('intval', $post['categories'] ?? []);

if (in_array(9, $categories, true) ||
    in_array(10, $categories, true)) {
    unavailable($template, 404);
}

$route = 'Article.html';

if (in_array(11, $categories, true)) {
    $route = 'ElectionArticle.html';
} elseif (in_array(12, $categories, true)) {
    $route = 'PerspectiveArticle.html';
}

if ($page !== $route) {
    header('Location: /' . $route
        . '?slug=' . rawurlencode($slug), true, 302);
    exit;
}

$title = cleanTitle(
    $seo['title'] ?? $post['title']['rendered'] ?? 'Article'
);

$description = plain(
    ($seo['description'] ?? '')
    ?: ($seo['og_description']
    ?? $post['excerpt']['rendered']
    ?? '')
);

$socialTitle = cleanTitle($seo['og_title'] ?? $title);

$socialDescription = plain(
    $seo['og_description'] ?? $description
);

$image = $seo['og_image'][0]['url']
    ?? $post['_embedded']['wp:featuredmedia'][0]['source_url']
    ?? '';

$canonical = 'https://theangle.co.za/'
    . $route . '?slug=' . rawurlencode($slug);

$meta = [
    'description' => $description,
    'robots' => robotsDirective($robotsSeo, $_SERVER['HTTP_HOST'] ?? ''),
    'twitter:card' => 'summary_large_image',
    'twitter:title' => $socialTitle,
    'twitter:description' => $socialDescription,
    'twitter:image' => $image
];

$og = [
    'og:type' => 'article',
    'og:title' => $socialTitle,
    'og:description' => $socialDescription,
    'og:image' => $image,
    'og:url' => $canonical,
    'og:site_name' => 'The Angle Africa'
];

$head = '<link rel="canonical" href="'
    . esc($canonical) . '">' . PHP_EOL;

foreach ($meta as $name => $value) {
    $head .= '<meta name="' . esc($name)
        . '" content="' . esc($value) . '"'
        . ($name === 'robots' ? ' data-angle-seo="server"' : '')
        . '>' . PHP_EOL;
}

foreach ($og as $property => $value) {
    $head .= '<meta property="' . esc($property)
        . '" content="' . esc($value) . '">' . PHP_EOL;
}


$authors = [];

foreach (($post['authors'] ?? []) as $author) {
    $name = plain($author['display_name'] ?? '');

    if ($name !== '') {
        $authors[] = [
            '@type' => 'Person',
            'name' => $name
        ];
    }
}

if (!$authors) {
    $name = plain(
        $post['_embedded']['author'][0]['name'] ?? ''
    );

    $authors[] = [
        '@type' => $name ? 'Person' : 'Organization',
        'name' => $name ?: 'The Angle Africa'
    ];
}

$schema = [
    '@context' => 'https://schema.org',
    '@type' => 'NewsArticle',
    'headline' => plain($post['title']['rendered'] ?? $title),
    'description' => $description,
    'author' => $authors,
    'publisher' => [
        '@type' => 'Organization',
        'name' => 'The Angle Africa',
        'url' => 'https://theangle.co.za/'
    ],
    'mainEntityOfPage' => [
        '@type' => 'WebPage',
        '@id' => $canonical
    ]
];

if (!empty($post['date_gmt'])) {
    $schema['datePublished'] = $post['date_gmt'] . 'Z';
}

if (!empty($post['modified_gmt'])) {
    $schema['dateModified'] = $post['modified_gmt'] . 'Z';
}

if ($image !== '') {
    $schema['image'] = [$image];
}

$head .= '<script type="application/ld+json" data-admin-schema="article">'
    . json_encode(
        $schema,
        JSON_HEX_TAG | JSON_HEX_AMP |
        JSON_HEX_APOS | JSON_HEX_QUOT |
        JSON_INVALID_UTF8_SUBSTITUTE
    )
    . '</script>' . PHP_EOL;

$template = preg_replace_callback(
    '/<title>.*?<\/title>/is',
    fn() => '<title>' . esc($title)
        . ' | The Angle Africa</title>',
    $template,
    1
);

echo str_replace('</head>', $head . '</head>', $template);
