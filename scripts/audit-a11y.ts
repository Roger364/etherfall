import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { writeFileSync } from 'node:fs';

async function main() {
  const browser = await chromium.launch();
  // The intro uses a 0.9-1.6 s `rise` fade; sampling mid-animation reports
  // false color-contrast failures. `reducedMotion` collapses animations in CSS.
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('http://localhost:4173', { waitUntil: 'networkidle' });

  // Wait for the app to render
  await page.waitForSelector('.app', { timeout: 10000 });

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  const report = {
    timestamp: new Date().toISOString(),
    url: page.url(),
    violations: results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      help: v.help,
      helpUrl: v.helpUrl,
      nodes: v.nodes.length,
      targets: v.nodes.slice(0, 3).map((n) => n.target),
      details: v.nodes.slice(0, 3).map((n) => ({
        target: n.target,
        fgColor: n.any?.[0]?.data?.fgColor,
        bgColor: n.any?.[0]?.data?.bgColor,
        contrastRatio: n.any?.[0]?.data?.contrastRatio,
        expectedContrastRatio: n.any?.[0]?.data?.expectedContrastRatio,
      })),
    })),
    passes: results.passes.length,
    incomplete: results.incomplete.length,
  };

  writeFileSync('a11y-report.json', JSON.stringify(report, null, 2));
  console.log(`A11y audit: ${results.violations.length} violations, ${results.passes.length} passes, ${results.incomplete.length} incomplete`);

  for (const v of results.violations) {
    console.log(`  [${v.impact}] ${v.id}: ${v.description} (${v.nodes.length} nodes)`);
    for (const node of v.nodes.slice(0, 3)) {
      const data = node.any?.[0]?.data;
      const colors = data
        ? ` fg=${String(data.fgColor)} bg=${String(data.bgColor)} ratio=${String(data.contrastRatio)} expected=${String(data.expectedContrastRatio)}`
        : '';
      console.log(`    target=${JSON.stringify(node.target)}${colors}`);
    }
  }

  await browser.close();
  process.exit(results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious').length > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
