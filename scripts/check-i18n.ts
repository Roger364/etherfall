/**
 * Dictionary coverage check.
 *
 * Fails when a French content string (data.ts / events.ts), a `t()` key, a
 * `tr()` literal or a static accessible attribute has no translation for the
 * five supported languages.
 *
 * Run with: bun run scripts/check-i18n.ts
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { BUILDINGS, CATEGORIES, OBJECTIVES, RESOURCES, TECHS, TERRAIN } from '../src/game/data';
import { EVENTS } from '../src/game/events';
import { CONTENT } from '../src/game/i18n';

const problems: string[] = [];
const add = (kind: string, detail: string) => problems.push(`${kind} :: ${detail}`);

const requireContent = (kind: string, text: string) => {
  if (!CONTENT[text]) add(kind, text.slice(0, 110));
};

// ---- game content
for (const r of RESOURCES) requireContent('resource', r.label);
for (const c of CATEGORIES) requireContent('category', c.label);
for (const t of Object.values(TERRAIN)) {
  requireContent('terrain.name', t.name);
  requireContent('terrain.short', t.short);
  requireContent('terrain.desc', t.desc);
}
for (const b of Object.values(BUILDINGS)) {
  requireContent('building.name', b.name);
  requireContent('building.desc', b.desc);
}
for (const t of TECHS) {
  requireContent('tech.name', t.name);
  requireContent('tech.branch', t.branch);
  requireContent('tech.desc', t.desc);
}
for (const o of OBJECTIVES) {
  requireContent('objective.title', o.title);
  requireContent('objective.hint', o.hint);
}
for (const e of EVENTS) {
  requireContent('event.title', e.title);
  requireContent('event.text', e.text);
  for (const c of e.choices) {
    requireContent('choice.label', c.label);
    requireContent('choice.hint', c.hint);
  }
}

// ---- event outcome log texts (still authored in French in events.ts)
const eventsSource = readFileSync('src/game/events.ts', 'utf8');
for (const match of eventsSource.matchAll(/text:\s*(['"])((?:\\.|(?!\1).)*)\1/g)) {
  const raw = match[2].replace(/\\'/g, "'").replace(/\\"/g, '"');
  requireContent('event.outcome', raw);
}

// ---- UI keys
const i18nSource = readFileSync('src/game/i18n.ts', 'utf8');
const uiRows = new Map<string, string[]>();
for (const match of i18nSource.matchAll(/^ {2}'([\w.]+)': \[([\s\S]*?)\]/gm)) {
  const values = [
    ...match[2].matchAll(/'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"/g),
  ].map((m) => m[1] ?? m[2]);
  uiRows.set(match[1], values);
  if (values.length !== 5) add('ui.shape', `${match[1]} has ${values.length} values`);
  if (values.some((value) => !value.trim())) add('ui.empty', match[1]);
}

const files: string[] = [];
const walk = (dir: string) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.tsx?$/.test(full)) files.push(full);
  }
};
walk('src');

for (const file of files) {
  if (file.includes('i18n')) continue;
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(/\bt\(\s*'([\w.]+)'/g)) {
    if (!uiRows.has(match[1])) add('ui.missing', `${file} :: ${match[1]}`);
  }
  for (const match of text.matchAll(/\btr\(\s*'([^']+)'/g)) {
    requireContent('tr.literal', match[1]);
  }
  // Static accessible attributes must be translated through t().
  for (const match of text.matchAll(/(aria-label|title|placeholder|alt)="([^"{][^"]*)"/g)) {
    if (/[A-Za-zÀ-ÿ]{2}/.test(match[2])) {
      add('attr.hardcoded', `${file} :: ${match[1]}="${match[2]}"`);
    }
  }
}

if (problems.length) {
  console.log(`i18n problems (${problems.length}):`);
  for (const problem of problems) console.log('  ' + problem);
  process.exit(1);
}

console.log(
  `i18n coverage OK — ${uiRows.size} UI keys, ${Object.keys(CONTENT).length} content strings, 5 languages.`,
);
