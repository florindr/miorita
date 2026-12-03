// scripts/lintContent.ts — Pedagogical & Typographical Content Linter
// Enforces:
// 1. Strict comma-below Romanian diacritics (ș, ț vs obsolete Turkish cedillas ş, ţ)
// 2. ADHD sentence constraint: hints must be <= 2 sentences
// 3. Zod schema compliance for Item data model
// 4. Contrastive bridge notes for English interference
// Run with: npm run content:lint

import * as fs from 'fs';
import * as path from 'path';
import { z } from 'zod';
import { ROMANIAN_DICTIONARY } from '../src/content/dictionary';
import { CASE_BANK } from '../src/content/caseBank';
import { CALQUE_BANK } from '../src/content/calqueBank';
import { ARTICLE_BANK } from '../src/content/articleBank';
import { SUBJUNCTIVE_BANK } from '../src/content/subjunctiveBank';
import { NUMBER_BANK } from '../src/content/numberBank';
import { QUEST_SETS } from '../src/content/questSets';
import { YEAR_SYLLABUS_96_LESSONS } from '../src/content/yearSyllabus';

const ItemSchema = z.object({
  id: z.string().min(3),
  category: z.enum(['GEN', 'AGR', 'ART', 'POS', 'CAS', 'CLI', 'SUB', 'NUM', 'CLQ', 'ORD']),
  station: z.string().min(2),
  mechanic: z.enum(['sort3', 'choose', 'tiles', 'gapfill', 'catch-calque', 'say']),
  promptRo: z.string().min(1),
  englishShape: z.string().optional(),
  answer: z.string().min(1),
  accepted: z.array(z.string()).optional(),
  options: z.array(z.string()).optional(),
  tiles: z.array(z.string()).optional(),
  hintRo: z.string().min(1),
  bridgeEn: z.string().min(1),
  image: z.string().optional(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  status: z.enum(['draft', 'approved']),
  source: z.enum(['curated', 'ai-draft', 'caiet', 'gem-import']),
});

// Forbidden Turkish cedilla diacritics that should be comma-below in Romanian
const FORBIDDEN_CEDILLAS = /[\u015E\u015F\u0162\u0163]/;

function countSentences(text: string): number {
  const clean = text.trim();
  const sentences = clean.split(/[.!?]+/).filter((s) => s.trim().length > 0);
  return sentences.length;
}

function lintFile(filePath: string): { errors: string[]; warnings: string[]; count: number } {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!fs.existsSync(filePath)) {
    return { errors: [`File not found: ${filePath}`], warnings: [], count: 0 };
  }

  const raw = fs.readFileSync(filePath, 'utf-8');
  let items: any[] = [];
  try {
    items = JSON.parse(raw);
  } catch (err: any) {
    return { errors: [`JSON parse error in ${filePath}: ${err.message}`], warnings: [], count: 0 };
  }

  items.forEach((item, idx) => {
    const itemPrefix = `[Item ${item.id || idx}]`;

    // 1. Zod schema validation
    const parsed = ItemSchema.safeParse(item);
    if (!parsed.success) {
      errors.push(`${itemPrefix} Schema error: ${parsed.error.message}`);
    }

    // 2. Comma-below typography check
    const textFields = [item.promptRo, item.answer, item.hintRo, ...(item.options || [])];
    textFields.forEach((str) => {
      if (typeof str === 'string' && FORBIDDEN_CEDILLAS.test(str)) {
        errors.push(`${itemPrefix} Contains forbidden cedilla (ş/ţ instead of Romanian comma-below ș/ț): "${str}"`);
      }
    });

    // 3. ADHD hint length check: <= 2 sentences
    if (item.hintRo && countSentences(item.hintRo) > 2) {
      warnings.push(`${itemPrefix} Hint exceeds ADHD limit (found ${countSentences(item.hintRo)} sentences, max 2 allowed): "${item.hintRo}"`);
    }

    // 4. Contrastive bridge check
    if (!item.bridgeEn || item.bridgeEn.trim().length < 10) {
      warnings.push(`${itemPrefix} Missing or too short English contrastive bridge explanation.`);
    }
  });

  return { errors, warnings, count: items.length };
}

function main() {
  console.log('--- Miorița Pedagogical & Typographical Content Linter ---');
  const curatedPath = path.resolve(process.cwd(), 'content/items/curated.json');
  const result = lintFile(curatedPath);

  console.log(`Audited ${result.count} curated items in content/items/curated.json`);

  // Also audit 1-Year Agentic Tutor JSON files for comma-below compliance
  const tutorFiles = ['content/tutor/year-plan.json', 'content/tutor/tudor-progress.json'];
  for (const rel of tutorFiles) {
    const abs = path.resolve(process.cwd(), rel);
    if (!fs.existsSync(abs)) {
      result.errors.push(`Missing required tutor file: ${rel}`);
    } else {
      const raw = fs.readFileSync(abs, 'utf-8');
      if (FORBIDDEN_CEDILLAS.test(raw)) {
        result.errors.push(`${rel} contains forbidden Turkish cedillas (ş/ţ instead of comma-below ș/ț).`);
      }
      try {
        JSON.parse(raw);
        console.log(`Audited ${rel} (valid JSON & comma-below compliant)`);
      } catch (e: any) {
        result.errors.push(`Invalid JSON in ${rel}: ${e.message}`);
      }
    }
  }

  // Audit active TypeScript content banks in src/content/*.ts
  const checkBank = (
    name: string,
    rows: Array<{ id: string; texts: string[]; answer?: string; options?: string[]; hint?: string; bridge?: string }>
  ) => {
    const seenIds = new Set<string>();
    for (const row of rows) {
      const prefix = `[${name} ${row.id}]`;
      if (!row.id || seenIds.has(row.id)) {
        result.errors.push(`${prefix} Missing or duplicate item ID.`);
      }
      seenIds.add(row.id);
      for (const s of row.texts) {
        if (FORBIDDEN_CEDILLAS.test(s)) {
          result.errors.push(`${prefix} Contains forbidden Turkish cedilla (ş/ţ): "${s}"`);
        }
      }
      if (row.options && row.answer !== undefined && !row.options.includes(row.answer)) {
        result.errors.push(`${prefix} Correct answer "${row.answer}" is not selectable in options.`);
      }
      if (row.hint !== undefined && row.hint.trim().length < 5) {
        result.errors.push(`${prefix} Missing or empty hint.`);
      }
      if (row.bridge !== undefined && row.bridge.trim().length < 10) {
        result.errors.push(`${prefix} Missing or too short English contrastive bridge.`);
      }
    }
    console.log(`Audited ${rows.length} active items in ${name}`);
  };

  checkBank(
    'ROMANIAN_DICTIONARY',
    ROMANIAN_DICTIONARY.map((d) => ({
      id: d.id,
      texts: [d.word, d.plural, d.articled, d.hint, d.englishBridge],
      hint: d.hint,
      bridge: d.englishBridge,
    }))
  );
  checkBank(
    'CASE_BANK',
    CASE_BANK.map((c) => ({
      id: c.id,
      texts: [c.promptSentence, c.correctAnswer, c.correctEnding, c.hint, c.englishBridge, ...c.options],
      answer: c.correctEnding,
      options: c.options,
      hint: c.hint,
      bridge: c.englishBridge,
    }))
  );
  checkBank(
    'CALQUE_BANK',
    CALQUE_BANK.map((c) => ({
      id: c.id,
      texts: [c.promptContext, c.calqueSaid, c.authenticRom, c.hint, c.englishBridge, ...c.options],
      answer: c.authenticRom,
      options: c.options,
      hint: c.hint,
      bridge: c.englishBridge,
    }))
  );
  checkBank(
    'ARTICLE_BANK',
    ARTICLE_BANK.map((a) => ({
      id: a.id,
      texts: [a.bareWord, a.promptContext, a.correctArticle, a.articledWord, a.hint, a.englishBridge, ...a.options],
      answer: a.correctArticle,
      options: a.options,
      hint: a.hint,
      bridge: a.englishBridge,
    }))
  );
  checkBank(
    'SUBJUNCTIVE_BANK',
    SUBJUNCTIVE_BANK.map((s) => ({
      id: s.id,
      texts: [s.triggerVerb, s.correctPhrase, s.fullCorrect, s.hint, s.englishBridge, ...s.options],
      answer: s.correctPhrase,
      options: s.options,
      hint: s.hint,
      bridge: s.englishBridge,
    }))
  );
  checkBank(
    'NUMBER_BANK',
    NUMBER_BANK.map((n) => ({
      id: n.id,
      texts: [n.numberDisplay, n.noun, n.correctPhrase, n.hint, n.englishBridge, ...n.options],
      answer: n.correctPhrase,
      options: n.options,
      hint: n.hint,
      bridge: n.englishBridge,
    }))
  );
  checkBank(
    'QUEST_SETS',
    QUEST_SETS.flatMap((set) =>
      set.questions.map((q) => ({
        id: q.id,
        texts: [q.title, q.situation, q.authenticRom, q.hint, q.bridge, ...q.options],
        answer: q.authenticRom,
        options: q.options,
        hint: q.hint,
        bridge: q.bridge,
      }))
    )
  );
  checkBank(
    'YEAR_SYLLABUS_96_LESSONS',
    YEAR_SYLLABUS_96_LESSONS.map((l) => ({
      id: `L${l.lessonNumber}`,
      texts: [l.titleRo, l.learningGoalRo, l.englishTrapRo, l.romanianTargetRo, l.tenMinutePlan.min0to2Ro, l.tenMinutePlan.min2to5Ro, l.tenMinutePlan.min5to8Ro, l.tenMinutePlan.min8to10Ro],
    }))
  );

  if (result.warnings.length > 0) {
    console.log(`\n⚠️ Warnings (${result.warnings.length}):`);
    result.warnings.forEach((w) => console.log(`  - ${w}`));
  }

  if (result.errors.length > 0) {
    console.log(`\n❌ Errors (${result.errors.length}):`);
    result.errors.forEach((e) => console.log(`  - ${e}`));
    process.exit(1);
  }

  console.log('\n✅ All content is linguistically sound, comma-below compliant, and schema-valid!');
}

main();
