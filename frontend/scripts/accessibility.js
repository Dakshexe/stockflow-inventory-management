import axe from 'axe-core';
const findings = [];
export async function accessibilityCheck(page, name) {
  await page.evaluate(axe.source);
  const report = await page.evaluate(async () => {
    const audit = await window.axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
      },
    });
    const violations = audit.violations.map((v) => ({
      rule: v.id,
      selectors: v.nodes.map((n) => n.target).slice(0, 6),
    }));
    return {
      violations,
      passes: audit.passes.length,
      incomplete: audit.incomplete.length,
      paint: performance
        .getEntriesByType('paint')
        .map((e) => [e.name, Math.round(e.startTime)]),
    };
  });
  console.info('ACCESSIBILITY', name, JSON.stringify(report));
  findings.push(...report.violations.map((v) => name + ': ' + v.rule));
}
export function verifyAccessibility() {
  if (findings.length)
    throw Error('Accessibility findings: ' + findings.join(', '));
}
