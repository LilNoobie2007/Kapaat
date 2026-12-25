/**
 * Documentation audit (CLAUDE.md section 5): every source file has a header comment and every
 * export has TSDoc, with @param and @returns where a function has parameters or a result.
 * Depends on Vitest and Node's file system; reads source text only.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== 'vite-env.d.ts' ? [path] : [];
  });
}

const FILES = sourceFiles('src');
const EXPORT = /^export (?:async )?(function|const|class|interface|type|enum)\s+(\w+)/;

/** The TSDoc block that ends right above `index`, or null when the previous code line is not a comment end. */
function docAbove(lines: readonly string[], index: number): string | null {
  let i = index - 1;
  while (i >= 0 && lines[i]!.trim() === '') i--;
  if (i < 0 || !lines[i]!.trim().endsWith('*/')) return null;
  const end = i;
  while (i >= 0 && !lines[i]!.includes('/**')) i--;
  return i < 0 ? null : lines.slice(i, end + 1).join('\n');
}

describe('documentation audit', () => {
  it('finds the source files', () => expect(FILES.length).toBeGreaterThan(60));

  it('every file begins with a header block comment', () => {
    const bad = FILES.filter((f) => !readFileSync(f, 'utf8').trimStart().startsWith('/**'));
    expect(bad).toEqual([]);
  });

  it('every export has TSDoc', () => {
    const missing: string[] = [];
    for (const file of FILES) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        const match = EXPORT.exec(line);
        if (match && docAbove(lines, i) === null) missing.push(`${file}: ${match[2]}`);
      });
    }
    expect(missing).toEqual([]);
  });

  it('exported functions document @param and @returns', () => {
    const problems: string[] = [];
    for (const file of FILES) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        const match = EXPORT.exec(line);
        if (!match) return;
        const kind = match[1];
        // Signature = this line up to the first line that opens the body.
        let signature = line;
        for (let j = i; j < Math.min(lines.length, i + 40) && !/[{]\s*$|=>/.test(lines[j]!); j++) signature += '\n' + lines[j + 1];
        const isFunction = kind === 'function' || (kind === 'const' && /=\s*(async\s*)?(\(|\w+\s*=>)/.test(line));
        if (!isFunction) return;
        const doc = docAbove(lines, i);
        if (doc === null) return;
        const head = signature.split(/\)\s*(?::[^{=]*)?\s*(?:\{|=>)/)[0] ?? signature;
        const hasParams = !/\(\s*$/.test(head.trimEnd()) && !/\(\s*\)/.test(signature.split('{')[0] ?? '');
        const voidResult = /\)\s*:\s*(?:Promise<void>|void)\b/.test(signature.split('{')[0] ?? '');
        if (hasParams && !doc.includes('@param')) problems.push(`${file}: ${match[2]} lacks @param`);
        if (!voidResult && !doc.includes('@returns')) problems.push(`${file}: ${match[2]} lacks @returns`);
      });
    }
    expect(problems).toEqual([]);
  });
});
