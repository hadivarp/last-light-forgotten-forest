// LAST LIGHT — Forgotten Forest: the make.fun hand-in program.
//
// The game itself is the static files under game/: open game/index.html in a desktop
// browser and it plays, offline, with no build step and no network request. This
// program's only job is to hand that folder in. It copies game/ and screenshots/ to
// /output and writes /output/dossier.json with buildDossier from the kit's vendored
// library, which is what the judge reads.
//
// Node 22, standard library only, no network, 10 seconds, run twice and expected to
// write the same bytes both times.
//
//   Play locally:  node serve.ts        then open http://localhost:8080
//   Hand-in dry run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/**
 * The scorer's own limits. Only `text_max_bytes` shapes what the dossier holds; the
 * rest are here so a local run refuses exactly what the grader would refuse, and says
 * why, rather than failing silently in a sandbox whose output nobody gets to read.
 */
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at the first thing it refuses. Print every one, so a local run
  // fixes them all in a single pass instead of one per attempt.
  console.error(report(out, err));
  process.exitCode = 1;
}

/** Every refusal buildDossier would make of `dir`, one per line, with its own words last. */
function report(dir: string, err: Error): string {
  let found: string[] = [];
  try {
    found = [...gameRefusals(dir), ...screenshotRefusals(dir)];
  } catch {
    // A file that went away mid-walk; buildDossier's own message below still names it.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length}):`,
    ...found.map((line) => `  ${line}`),
    `(it stopped at the first: ${err.message})`,
  ].join('\n');
}

const count = (v: number) => v.toLocaleString('en-US');

/** Walks game/ the way buildDossier does and names everything over a cap. */
function gameRefusals(dir: string): string[] {
  const found: string[] = [];
  const root = join(dir, 'game');
  if (!isDir(root)) return ['dossier: game/ is missing or is not a directory'];

  const files: { path: string; bytes: number }[] = [];
  const longPaths: string[] = [];
  let entries = 0;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    for (const e of readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true })) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      entries++;
      if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        longPaths.push(`dossier cap: game/${path} is a path of ${count(Buffer.byteLength(path))} bytes`);
      }
      const st = lstatSync(join(root, path));
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) files.push({ path, bytes: st.size });
      else found.push(`dossier: game/${path} is a symlink or special file (game/ holds plain files only)`);
    }
  }

  found.push(...longPaths.slice(0, 5));
  if (entries > caps.game_max_files!) {
    found.push(`dossier cap: game/ holds ${count(entries)} entries (max ${count(caps.game_max_files!)})`);
  }
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  if (total > caps.game_max_bytes!) {
    const biggest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3)
      .map((f) => `game/${f.path} (${count(f.bytes)} bytes)`);
    found.push(`dossier cap: game/ comes to ${count(total)} bytes; largest: ${biggest.join(', ')}`);
  }
  const index = files.find((f) => f.path === 'index.html');
  if (!index) found.push('dossier: game/index.html is missing (the page a browser opens)');
  else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    found.push(`dossier cap: game/index.html is ${count(index.bytes)} bytes (max ${count(INDEX_HTML_MAX_BYTES)})`);
  }
  return found;
}

/** Checks screenshots/ against the scorer's count, name, size and format rules. */
function screenshotRefusals(dir: string): string[] {
  const found: string[] = [];
  const root = join(dir, 'screenshots');
  if (!isDir(root)) return ['dossier: screenshots/ is missing or is not a directory'];

  const shots = readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();

  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) found.push(`dossier cap: screenshots/ holds ${shots.length} files (max ${maxShots})`);

  for (const name of shots) {
    const path = join(root, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxBytes) found.push(`dossier cap: screenshots/${name} is ${count(bytes)} bytes (max ${count(maxBytes)})`);
    if (!isPngOrJpeg(path)) found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
  }
  return found;
}

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Reads the first eight bytes and matches them against the PNG and JPEG signatures. */
function isPngOrJpeg(path: string): boolean {
  const head = Buffer.alloc(8);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, head, 0, 8, 0);
  } finally {
    closeSync(fd);
  }
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return head.equals(png) || (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff);
}
