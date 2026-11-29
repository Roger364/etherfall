import type { EndingId } from './types';

export interface Archive {
  events: string[];
  xeno: string[];
  endings: EndingId[];
  bestScore: number;
  runs: number;
  lost: string[];
  /** The last expedition counted, so a replayed reducer never counts it twice. */
  lastRun: string;
}

const ARCHIVE_KEY = 'aetherfall.archive.v1';

const empty = (): Archive => ({
  events: [],
  xeno: [],
  endings: [],
  bestScore: 0,
  runs: 0,
  lost: [],
  lastRun: '',
});

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function readArchive(): Archive {
  try {
    const raw = localStorage.getItem(ARCHIVE_KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Partial<Archive>;
    return {
      events: unique(Array.isArray(parsed.events) ? parsed.events : []),
      xeno: unique(Array.isArray(parsed.xeno) ? parsed.xeno : []),
      endings: (Array.isArray(parsed.endings) ? parsed.endings : []).filter(
        (id): id is EndingId => id === 'escape' || id === 'colony',
      ),
      bestScore: Math.max(0, Number(parsed.bestScore) || 0),
      runs: Math.max(0, Number(parsed.runs) || 0),
      lost: unique(Array.isArray(parsed.lost) ? parsed.lost : []),
      lastRun: typeof parsed.lastRun === 'string' ? parsed.lastRun : '',
    };
  } catch {
    return empty();
  }
}

function update(change: (archive: Archive) => void) {
  try {
    const archive = readArchive();
    change(archive);
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(archive));
  } catch {
    /* The codex is a bonus; a full or blocked storage must not stop the game. */
  }
}

export function recordArchiveEvent(id: string) {
  update((archive) => {
    archive.events = unique([...archive.events, id]);
  });
}

export function recordArchiveXeno(id: string) {
  update((archive) => {
    archive.xeno = unique([...archive.xeno, id]);
  });
}

export function recordArchiveLost(names: string[]) {
  if (!names.length) return;
  update((archive) => {
    archive.lost = unique([...archive.lost, ...names]).slice(-24);
  });
}

/** One completed expedition, win or loss. Safe to call twice for the same run. */
export function recordArchiveRun(ending: EndingId | null, score: number, runId: string) {
  update((archive) => {
    if (runId && archive.lastRun === runId) return;
    archive.runs += 1;
    archive.lastRun = runId;
    archive.bestScore = Math.max(archive.bestScore, Math.max(0, Math.round(score)));
    if (ending && !archive.endings.includes(ending)) archive.endings.push(ending);
  });
}
