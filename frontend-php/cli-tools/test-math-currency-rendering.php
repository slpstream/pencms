<?php

declare(strict_types=1);

/**
 * Regression tests for currency $ signs vs KaTeX math delimiters in PostRenderer
 * and across all theme footer templates.
 *
 * Usage: php cli-tools/test-math-currency-rendering.php
 */

require_once __DIR__ . '/../src/core/PostRenderer.php';
require_once __DIR__ . '/../src/core/ContentUrls.php';
require_once __DIR__ . '/../src/core/InternalAPIClient.php';

use Dossier\ContentUrls;
use Dossier\InternalAPIClient;
use Dossier\PostRenderer;

$passed = 0;
$failed = 0;
$failures = [];

function check(bool $condition, string $label): void
{
    global $passed, $failed, $failures;
    if ($condition) {
        $passed++;
        return;
    }
    $failed++;
    $failures[] = $label;
}

final class MathCurrencyFakeApi extends InternalAPIClient
{
    public function __construct()
    {
    }

    public function getSiteId(): string
    {
        return 'default';
    }
}

ContentUrls::$basePath = '/assets/';
ContentUrls::setLanguage(null);

$renderer = new PostRenderer(new MathCurrencyFakeApi());

// 1. Single-$ currency with Markdown
$html = $renderer->renderMarkdownFragment('The price was $10 and **free** shipping');
check(str_contains($html, '<strong>free</strong>'), 'Single-$ preserves bold formatting');
check(str_contains($html, '$10'), 'Single-$ preserves literal $10');

// 2. Multiple-$ with space before second $
$html = $renderer->renderMarkdownFragment('The price was $10and there was **an extra fee** of $2 for shipping');
check(str_contains($html, '<strong>an extra fee</strong>'), 'Multiple-$ with space preserves bold');
check(str_contains($html, '$10and'), 'Multiple-$ preserves $10and');
check(str_contains($html, '$2'), 'Multiple-$ preserves $2');

// 3. Multiple-$ with punctuation before second $ (previously triggered PostRenderer inline math)
$html = $renderer->renderMarkdownFragment('The price was ($10) and **an extra fee** ($2) for shipping');
check(str_contains($html, '<strong>an extra fee</strong>'), 'Multiple-$ with parens preserves bold');
check(str_contains($html, '($10)') && str_contains($html, '($2)'), 'Multiple-$ with parens preserves literals');

// 4. Multiple-$ across paragraphs
$html = $renderer->renderMarkdownFragment("Cost is \$10.\n\n**Bold** and (\$2).");
check(str_contains($html, '<strong>Bold</strong>'), 'Multiple-$ across paragraphs preserves bold');
check(str_contains($html, '<p>Cost is $10.</p>'), 'First paragraph intact');

// 5. Escaped \$
$html = $renderer->renderMarkdownFragment('The price was \$10 and **bold** and \$2');
check(str_contains($html, '<strong>bold</strong>'), 'Escaped \\$ preserves bold');

// 6. Inline math \( ... \)
$html = $renderer->renderMarkdownFragment('Energy is \(E = mc^2\) here.');
check(str_contains($html, '\(E = mc^2\)'), 'Inline \\(...\\) preserved');
check(!str_contains($html, '<sup>2</sup>'), 'Inline \\(...\\) not corrupted by superscript');

$html = $renderer->renderMarkdownFragment('Compare \(a < b & c > d\) here.');
check(str_contains($html, '\(a &lt; b &amp; c &gt; d\)'), 'Inline \\(...\\) HTML-escapes angle brackets and ampersands');

$html = $renderer->renderMarkdownFragment('Line break \(a \\\\ b\) and paren \(a \\\\) b\) and end \(a \\\\\)');
check(str_contains($html, '\(a \\\\ b\)'), 'LaTeX \\\\ inside \\(...\\) preserved');
check(str_contains($html, '\(a \\\\) b\)'), 'Escaped backslash before literal ) inside \\(...\\) works');
check(str_contains($html, '\(a \\\\\)'), 'LaTeX \\\\ immediately before \\) works');

// 7. Display math $$ ... $$ and \[ ... \]
$html = $renderer->renderMarkdownFragment("$$\na^2 + b^2 = c^2\n$$");
check(str_contains($html, "$$\na^2 + b^2 = c^2\n$$"), 'Display $$...$$ preserved');

$html = $renderer->renderMarkdownFragment('\[x^2 + y^2\]');
check(str_contains($html, '\[x^2 + y^2\]'), 'Display \\[...\\] preserved');
check(!str_contains($html, '<sup>2</sup>'), 'Display \\[...\\] not corrupted by superscript');

// 8. Escaped \\( does not start math
$html = $renderer->renderMarkdownFragment('Literal \\\\(not **math**\\) here.');
check(str_contains($html, '<strong>math</strong>'), 'Escaped \\\\( allows inner markdown');

// 9. Unclosed \( does not swallow next paragraph
$html = $renderer->renderMarkdownFragment("Unclosed \\(x + y\n\nNext **bold** paragraph.");
check(str_contains($html, '<strong>bold</strong>'), 'Unclosed \\( does not swallow next paragraph');

// 10. Code spans and fenced code blocks protect math delimiters
$html = $renderer->renderMarkdownFragment('Code `\(x^2\)` and `$$y^2$$`.');
check(str_contains($html, '<code>\(x^2\)</code>'), 'Inline code protects \\(...\\)');
check(str_contains($html, '<code>$$y^2$$</code>'), 'Inline code protects $$...$$');

// 11. All 47 themes omit single-$ from KaTeX auto-render while keeping $$, \(, and \[
$themesDir = __DIR__ . '/../src/blog/themes';
$footers = glob($themesDir . '/*/partials/_footer.html.twig') ?: [];
check(count($footers) === 47, 'Found all 47 theme _footer.html.twig files');
foreach ($footers as $footerPath) {
    $themeName = basename(dirname(dirname($footerPath)));
    $contents = file_get_contents($footerPath);
    check($contents !== false, "Read footer for {$themeName}");
    if ($contents === false) {
        continue;
    }
    $hasSingleDollar = preg_match('/left:\s*[\'"]\$[\'"]\s*,\s*right:\s*[\'"]\$[\'"]/', $contents) === 1;
    check(!$hasSingleDollar, "Theme {$themeName} does not configure single-$ KaTeX delimiter");
    check(str_contains($contents, '$$'), "Theme {$themeName} keeps $$ KaTeX delimiter");
    check(str_contains($contents, '\\\\(') || str_contains($contents, '\\('), "Theme {$themeName} keeps \\( KaTeX delimiter");
    check(str_contains($contents, '\\\\[') || str_contains($contents, '\\['), "Theme {$themeName} keeps \\[ KaTeX delimiter");
}

foreach ($failures as $failure) {
    fwrite(STDERR, "[FAIL] {$failure}\n");
}
echo "Math & currency rendering: {$passed} passed, {$failed} failed\n";
exit($failed > 0 ? 1 : 0);
