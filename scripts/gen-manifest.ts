#!/usr/bin/env bun
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

// Get all tracked files from git
const tracked = execSync('git ls-files', { encoding: 'utf-8' })
  .trim()
  .split('\n')
  .filter(Boolean);

const entries: string[] = [];

for (const file of tracked) {
  if (file === 'MANIFEST.sha256') continue;
  if (!existsSync(file)) continue;

  const content = readFileSync(file);
  const hash = createHash('sha256').update(content).digest('hex');
  entries.push(`${hash} *${file}`);
}

// Sort by filename for deterministic output
entries.sort((a, b) => {
  const fa = a.split(' *')[1];
  const fb = b.split(' *')[1];
  return fa < fb ? -1 : fa > fb ? 1 : 0;
});

writeFileSync('MANIFEST.sha256', entries.join('\n') + '\n', { encoding: 'utf-8' });
console.log(`MANIFEST.sha256 regenerated: ${entries.length} entries`);
