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

export interface LyricStats {
  sectionCount: number;
  lyricLineCount: number;
  wordCount: number;
  charCount: number;
}

/**
 * Classifies a locked [Header] into a visual badge type.
 * Supports both English and Thai section keywords.
 * Checks Final/Outro and Pre-Chorus BEFORE Chorus to avoid mismatching.
 */
export function classifySection(header: string): SectionBadgeType {
  const h = header.toLowerCase().trim();
  if (/final|outro|end|ending|coda|เอาท์โทร|ตอนจบ|จบเพลง/.test(h)) return 'final';
  if (/pre[\s-]*chorus|pre[\s-]*hook|build|พรี[\s-]*คอรัส|พรี[\s-]*ฮุก|ก่อนฮุก/.test(h)) {
    return 'pre';
  }
  if (/chorus|hook|refrain|คอรัส|ท่อนฮุก|ฮุก/.test(h)) return 'chorus';
  if (/intro|opening|prelude|อินโทร|เปิดเพลง/.test(h)) return 'intro';
  if (/bridge|breakdown|middle|บริดจ์|ท่อนแยก|เชื่อม/.test(h)) return 'bridge';
  if (/drop|beat\s*drop|bass\s*drop|ดรอป/.test(h)) return 'drop';
  if (/solo|instrumental|interlude|break|โซโล่|โซโล|ดนตรี|อินเตอร์ลูด|พักเสียง/.test(h)) {
    return 'solo';
  }
  if (/verse|rap|part|stanza|เวิร์ส|แร็ป|ท่อน\s*\d*/.test(h)) return 'verse';
  return 'default';
}

const STRUCTURAL_TAG_RE =
  /^(intro|verse|pre[\s-]*chorus|pre[\s-]*hook|chorus|final\s*chorus|hook|bridge|drop|beat\s*drop|bass\s*drop|outro|end|ending|instrumental|interlude|solo|guitar\s*solo|synth\s*solo|piano\s*solo|sax\s*solo|breakdown|build[\s-]*up|refrain|coda|part|rap|spoken|ad[\s-]*lib|อินโทร|เวิร์ส|พรี[\s-]*คอรัส|พรี[\s-]*ฮุก|คอรัส|ท่อนฮุก|ฮุก|บริดจ์|ท่อนแยก|ท่อน|ดรอป|โซโล่กีตาร์|โซโล่เปียโน|โซโล่|โซโล|ดนตรี|อินเตอร์ลูด|เอาท์โทร|ตอนจบ|จบเพลง|แร็ป)(?=$|[\s\d:\-–—()[\]/])/i;

/**
 * Parses inline emphasis syntax safely:
 *   ***word*** -> both (accent1 + accent2)
 *   **word**   -> accent2
 *   *word*     -> accent1
 * Leaves unmatched single asterisks untouched.
 */
export function parseInlineSpans(line: string): TextSpan[] {
  const spans: TextSpan[] = [];
  const regex = /(\*\*\*([^*\n]+?)\*\*\*|\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ type: 'plain', text: line.slice(lastIndex, match.index) });
    }
    if (match[2] !== undefined && match[2].trim()) {
      spans.push({ type: 'both', text: match[2] });
    } else if (match[3] !== undefined && match[3].trim()) {
      spans.push({ type: 'accent2', text: match[3] });
    } else if (match[4] !== undefined && match[4].trim()) {
      spans.push({ type: 'accent1', text: match[4] });
    } else {
      spans.push({ type: 'plain', text: match[0] });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    spans.push({ type: 'plain', text: line.slice(lastIndex) });
  }

  return spans.length > 0 ? spans : [{ type: 'plain', text: line }];
}

/**
 * Strips inline emphasis syntax (`*`, `**`, `***`) so users can copy clean lyrics for Suno.
 */
export function stripEmphasisMarkers(rawText: string): string {
  return rawText
    .replace(/\*\*\*([^*\n]+?)\*\*\*/g, '$1')
    .replace(/\*\*([^*\n]+?)\*\*/g, '$1')
    .replace(/\*([^*\n]+?)\*/g, '$1');
}

/**
 * Extracts one or more `[...]` tags when a line contains only bracketed tags
 * e.g. `[Verse 1] [Soft whisper]` -> `['Verse 1', 'Soft whisper']`.
 * Returns null if non-bracket text exists on the line.
 */
function extractOnlyBracketTags(trimmed: string): string[] | null {
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null;
  const tags: string[] = [];
  const remainder = trimmed.replace(/\[([^\[\]]+)\]/g, (_m, inner: string) => {
    const cleaned = inner.trim();
    if (cleaned) tags.push(cleaned);
    return '';
  });
  if (remainder.trim() !== '' || tags.length === 0) return null;
  return tags;
}

/**
 * Strictly locks `[Section Name]` lines as section headers.
 * Fixes stacked tags (`[Verse 1] [Soft piano]`), prevents short mid-section
 * cues (like `[Whisper]` or `[Guitar riff]`) from falsely splitting a verse,
 * and supports Thai section headers.
 */
export function parseSunoLyrics(rawText: string): LyricSection[] {
  const rawLines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const sections: LyricSection[] = [];
  let current: LyricSection | null = null;

  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i].trim();

    if (!trimmed) {
      if (current && current.lines.length > 0) {
        const last = current.lines[current.lines.length - 1];
        if (last.kind !== 'gap') {
          current.lines.push({ kind: 'gap' });
        }
      }
      continue;
    }

    const bracketTags = extractOnlyBracketTags(trimmed);
    if (bracketTags !== null) {
      for (let tIdx = 0; tIdx < bracketTags.length; tIdx++) {
        const tag = bracketTags[tIdx];
        const isStruct = STRUCTURAL_TAG_RE.test(tag);

        // If this is the 2nd+ tag on a stacked header line `[Verse 1] [Whisper]`, attach as note
        if (tIdx > 0 && current && current.lines.length === 0 && !current.note && !isStruct) {
          current.note = tag;
          continue;
        }

        // Right after a section header with 0 lyrics, a non-structural tag becomes its header note
        if (current && current.lines.length === 0 && !current.note && !isStruct) {
          current.note = tag;
          continue;
        }

        // Inside an active section that already has lyrics, a non-structural tag becomes an inline direction cue
        // (prevents short cues like [Whisper] or [Soft piano] from splitting a verse into a new section card!)
        if (current && current.lines.length > 0 && !isStruct) {
          current.lines.push({ kind: 'direction', raw: tag });
          continue;
        }

        // Open a locked `[Header]` section
        current = {
          id: `sec-${sections.length}-${i}-${tIdx}`,
          header: tag,
          badgeType: classifySection(tag),
          lines: [],
          weight: 2.8,
        };
        sections.push(current);
      }
      continue;
    }

    // Plain lyric line before any `[Header]` -> create default locked `[Lyrics]` section
    if (!current) {
      current = {
        id: 'sec-0',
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

  // Clean trailing gaps and compute preliminary weights
  for (const sec of sections) {
    while (sec.lines.length > 0 && sec.lines[sec.lines.length - 1].kind === 'gap') {
      sec.lines.pop();
    }
    const lineWeight = sec.lines.reduce((sum, l) => {
      if (l.kind === 'gap') return sum + 0.55;
      if (l.kind === 'direction') return sum + 0.9;
      const chars = (l.raw ?? '').replace(/\*/g, '').length;
      const wrapFactor = chars > 44 ? 1.55 : chars > 30 ? 1.2 : 1.0;
      return sum + 1.05 * wrapFactor;
    }, 0);
    sec.weight = 2.6 + (sec.note ? 0.6 : 0) + lineWeight;
  }

  return sections;
}

/**
 * Computes live document statistics for the sidebar.
 */
export function computeLyricStats(sections: LyricSection[]): LyricStats {
  let lyricLineCount = 0;
  let wordCount = 0;
  let charCount = 0;

  for (const sec of sections) {
    for (const line of sec.lines) {
      if (line.kind !== 'lyric') continue;
      lyricLineCount += 1;
      const clean = stripEmphasisMarkers(line.raw ?? '').trim();
      charCount += clean.length;
      if (clean) {
        wordCount += clean.split(/\s+/).filter(Boolean).length;
      }
    }
  }

  return {
    sectionCount: sections.length,
    lyricLineCount,
    wordCount,
    charCount,
  };
}

/**
 * Splits Suno Style Prompt string into clean deduplicated tag chips.
 */
export function parseSunoStyleTags(stylePrompt: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of stylePrompt.split(/[,|\n]+/)) {
    const t = raw.trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

/**
 * Estimates a section's wrapped visual weight for a given column width capacity.
 */
function estimateSectionWeight(sec: LyricSection, charsPerLine: number): number {
  const lineWeight = sec.lines.reduce((sum, l) => {
    if (l.kind === 'gap') return sum + 0.55;
    if (l.kind === 'direction') return sum + 0.9;
    const visibleChars = stripEmphasisMarkers(l.raw ?? '').length;
    const wrapped = Math.max(1, Math.ceil(visibleChars / charsPerLine));
    return sum + wrapped * 1.08;
  }, 0);
  return 2.6 + (sec.note ? 0.65 : 0) + lineWeight;
}

/**
 * Distributes sections in reading order (sequential chunks) across N columns
 * so column heights are as balanced as possible while preserving song order
 * top-to-bottom, left-to-right.
 */
export function distributeIntoColumns(
  sections: LyricSection[],
  columnCount: 1 | 2 | 3,
  approxCharsPerLine = 40,
): LyricSection[][] {
  if (columnCount === 1 || sections.length <= 1) {
    return [sections];
  }

  const n = sections.length;
  const cols = Math.min(columnCount, n);
  const weights = sections.map((sec) =>
    estimateSectionWeight(sec, approxCharsPerLine),
  );

  if (cols === 2) {
    const total = weights.reduce((s, w) => s + w, 0);
    let bestIdx = 1;
    let bestDiff = Infinity;
    let acc = 0;
    for (let i = 0; i < n - 1; i++) {
      acc += weights[i];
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
  for (const w of weights) {
    prefix.push(prefix[prefix.length - 1] + w);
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
