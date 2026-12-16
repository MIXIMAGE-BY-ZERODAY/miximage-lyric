export type SectionBadgeType =
  | 'intro'
  | 'verse'
  | 'pre'
  | 'chorus'
  | 'bridge'
  | 'drop'
  | 'solo'
  | 'final'
  | 'default';

export interface TextSpan {
  type: 'plain' | 'accent1' | 'accent2' | 'both';
  text: string;
}

export interface LyricLine {
  kind: 'lyric' | 'gap' | 'direction';
  spans?: TextSpan[];
  raw?: string;
}

export interface LyricSection {
  id: string;
  /** Locked header text inside [] e.g. "Verse 1" */
  header: string;
  /** Optional Suno cue / direction note right under the header */
  note?: string;
  badgeType: SectionBadgeType;
  lines: LyricLine[];
  /** Visual weight estimate for balanced multi-column distribution */
  weight: number;
}

/**
 * Classifies a locked [Header] into a visual badge type.
 * Checks Pre-Chorus BEFORE Chorus to avoid mismatching.
 */
export function classifySection(header: string): SectionBadgeType {
  const h = header.toLowerCase().trim();
  if (/final|outro|end|ending|coda/.test(h)) return 'final';
  if (/pre[\s-]*chorus|pre[\s-]*hook|build/.test(h)) return 'pre';
  if (/chorus|hook|refrain/.test(h)) return 'chorus';
  if (/intro|opening|prelude/.test(h)) return 'intro';
  if (/bridge|breakdown|middle/.test(h)) return 'bridge';
  if (/drop|beat\s*drop|bass\s*drop/.test(h)) return 'drop';
  if (/solo|instrumental|interlude|break/.test(h)) return 'solo';
  if (/verse|rap|part|stanza/.test(h)) return 'verse';
  return 'default';
}

/**
 * Parses inline emphasis syntax:
 *   ***word*** -> both (accent1 + accent2)
 *   **word**   -> accent2
 *   *word*     -> accent1
 */
export function parseInlineSpans(line: string): TextSpan[] {
  const spans: TextSpan[] = [];
  const regex = /(\*\*\*([^*]+)\*\*\*|\*\*([^*]+)\*\*|\*([^*]+)\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ type: 'plain', text: line.slice(lastIndex, match.index) });
    }
    if (match[2] !== undefined) {
      spans.push({ type: 'both', text: match[2] });
    } else if (match[3] !== undefined) {
      spans.push({ type: 'accent2', text: match[3] });
    } else if (match[4] !== undefined) {
      spans.push({ type: 'accent1', text: match[4] });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    spans.push({ type: 'plain', text: line.slice(lastIndex) });
  }

  return spans.length > 0 ? spans : [{ type: 'plain', text: line }];
}

/**
 * Strictly locks `[Section Name]` lines as section headers.
 * If a second `[cue]` line immediately follows a header before any lyrics
 * (common in Suno prompts, e.g. `[Outro]` + `[Fade out with glitch synth]`),
 * it attaches cleanly as the section's note/cue.
 * Standalone `[cue]` lines inside a section become subtle italicized direction cues.
 */
export function parseSunoLyrics(rawText: string): LyricSection[] {
  const rawLines = rawText.replace(/\r\n/g, '\n').split('\n');
  const sections: LyricSection[] = [];
  let current: LyricSection | null = null;

  const isBracketLine = (trimmed: string): string | null => {
    const m = trimmed.match(/^\[(.+?)\]$/);
    return m ? m[1].trim() : null;
  };

  const isStructuralTag = (tag: string): boolean => {
    return /^(intro|verse|pre[\s-]*chorus|pre[\s-]*hook|chorus|final\s*chorus|hook|bridge|drop|outro|end|ending|instrumental|interlude|solo|guitar\s*solo|synth\s*solo|breakdown|build[\s-]*up|refrain|coda|part|rap|spoken|ad[\s-]*lib)/i.test(
      tag.trim(),
    );
  };

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      if (current && current.lines.length > 0) {
        const last = current.lines[current.lines.length - 1];
        if (last.kind !== 'gap') {
          current.lines.push({ kind: 'gap' });
        }
      }
      continue;
    }

    const bracketContent = isBracketLine(trimmed);
    if (bracketContent !== null) {
      // If we just opened a section with 0 lyric lines and this second bracket is a non-structural Suno cue, attach as header note
      if (
        current &&
        current.lines.length === 0 &&
        !current.note &&
        !isStructuralTag(bracketContent)
      ) {
        current.note = bracketContent;
        continue;
      }

      // If inside an active section that already has lyrics, and bracket is clearly a brief Suno vocal/music cue (not a new structural section)
      if (
        current &&
        current.lines.length > 0 &&
        !isStructuralTag(bracketContent) &&
        bracketContent.length > 26
      ) {
        current.lines.push({ kind: 'direction', raw: bracketContent });
        continue;
      }

      // Locked `[...]` as a new Section Header!
      current = {
        id: `sec-${sections.length}-${i}`,
        header: bracketContent,
        badgeType: classifySection(bracketContent),
        lines: [],
        weight: 2.8,
      };
      sections.push(current);
      continue;
    }

    // Plain lyric line before any `[Header]` -> create default locked `[Lyrics]` section
    if (!current) {
      current = {
        id: `sec-0`,
        header: 'Lyrics',
        badgeType: 'default',
        lines: [],
        weight: 2.8,
      };
      sections.push(current);
    }

    current.lines.push({
      kind: 'lyric',
      spans: parseInlineSpans(trimmed),
      raw: trimmed,
    });
  }

  // Clean trailing gaps and compute weights
  for (const sec of sections) {
    while (sec.lines.length > 0 && sec.lines[sec.lines.length - 1].kind === 'gap') {
      sec.lines.pop();
    }
    const lineWeight = sec.lines.reduce(
      (sum, l) => sum + (l.kind === 'gap' ? 0.55 : l.kind === 'direction' ? 0.9 : 1.05),
      0,
    );
    sec.weight = 2.6 + lineWeight;
  }

  return sections;
}

/**
 * Splits Suno Style Prompt string into clean tag chips.
 */
export function parseSunoStyleTags(stylePrompt: string): string[] {
  return stylePrompt
    .split(/[,|\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Distributes sections in reading order (sequential chunks) across N columns
 * so column heights are as balanced as possible while preserving song order
 * top-to-bottom, left-to-right.
 */
export function distributeIntoColumns(
  sections: LyricSection[],
  columnCount: 1 | 2 | 3,
): LyricSection[][] {
  if (columnCount === 1 || sections.length <= 1) {
    return [sections];
  }

  const n = sections.length;
  const cols = Math.min(columnCount, n);

  if (cols === 2) {
    // Find best split index minimizing max(leftWeight, rightWeight)
    const total = sections.reduce((s, sec) => s + sec.weight, 0);
    let bestIdx = 1;
    let bestDiff = Infinity;
    let acc = 0;
    for (let i = 0; i < n - 1; i++) {
      acc += sections[i].weight;
      const diff = Math.abs(total - 2 * acc);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i + 1;
      }
    }
    return [sections.slice(0, bestIdx), sections.slice(bestIdx)];
  }

  // cols === 3: exact optimal 2-cut partition minimizing max column weight
  const prefix = [0];
  for (const sec of sections) {
    prefix.push(prefix[prefix.length - 1] + sec.weight);
  }
  let bestI = 1;
  let bestJ = 2;
  let bestMax = Infinity;
  for (let i = 1; i < n - 1; i++) {
    const w1 = prefix[i];
    for (let j = i + 1; j < n; j++) {
      const w2 = prefix[j] - prefix[i];
      const w3 = prefix[n] - prefix[j];
      const maxW = Math.max(w1, w2, w3);
      if (maxW < bestMax) {
        bestMax = maxW;
        bestI = i;
        bestJ = j;
      }
    }
  }
  return [
    sections.slice(0, bestI),
    sections.slice(bestI, bestJ),
    sections.slice(bestJ),
  ];
}
