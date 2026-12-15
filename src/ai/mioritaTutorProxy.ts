// src/ai/mioritaTutorProxy.ts — Live Serverless Gemini Agentic Tutor Proxy for Miorița
// Uses the Clawey 11+ Gemini API key (.env GEMINI_API_KEY / GOOGLE_API_KEY) and models
// to drive real-time Socratic Romanian conversations + dynamic Full-Stage JS Visual Widget tool-calling.

import type { AnyTutorWidgetConfig } from '../components/tutorWidgets/widgetTypes';
import {
  CURATED_POC_PACK_TIER_1_2,
  CURATED_POC_PACK_TIER_3,
  normalizeRomanianDiacritics,
  validateAndNormalizePocExercise,
  type PocDifficultyTier,
  type PocExercise,
  type PocPracticePack,
} from '../content/pocPracticeEngine';
import type {
  ColorCodedWordToken,
  ConversationalGrammarLesson,
  CoreGrammarPillarId,
  GrammarRoleType,
} from '../storage/grammarProficiencyStore';

import {
  DEFAULT_GEMINI_MODELS,
  GEMINI_API_BASE,
  callGeminiJson,
} from '@atelier/kids-learning-core/ai';
import {
  ROMANIAN_LEADING_PRAISE_REGEX,
  cleanCompanionText,
} from '@atelier/kids-learning-core/companion';

export const GEMINI_MODELS = [...DEFAULT_GEMINI_MODELS];
export const GEMINI_API_URL = GEMINI_API_BASE;

export interface TutorChatMessage {
  role: 'miorita' | 'tudor';
  text: string;
  phase?: number;
}

export interface AgenticTutorRequest {
  themeId: string;
  themeLabelRo: string;
  focusCategory: string;
  secondaryCategory: string;
  checkpointId: number;
  checkpointNameRo: string;
  turnCount: number;
  messages: TutorChatMessage[];
  tudorInput?: string;
  childName?: string;
  lessonNumber?: number;
  lessonTitleRo?: string;
  learningGoalRo?: string;
  englishTrapRo?: string;
  romanianTargetRo?: string;
  targetPhrasesRo?: string[];
  pillarId?: CoreGrammarPillarId;
  proficiencyScore?: number;
  proficiencyTier?: 'Ucenic' | 'Călător' | 'Meșter';
  recentMistakes?: string[];
}

export interface AgenticTutorResponse {
  mioritaReplyRo: string;
  questionRo: string;
  quickChips: string[];
  expectedVoiceTargets: string[];
  isCorrectOrGoodEffort: boolean;
  goldenStitchesAwarded: number;
  caughtError?: {
    said: string;
    correct: string;
    category: string;
  } | null;
  bridgeEn?: string;
  activeWidget: AnyTutorWidgetConfig;
  generatedGrammarLesson?: ConversationalGrammarLesson;
  parolaDeCina?: string;
  shouldAdvancePhase?: boolean;
  source: 'gemini-live' | 'fallback';
  modelUsed?: string;
}

export function buildMioritaSystemPrompt(childName = 'Copil'): string {
  const safeName = childName.trim().slice(0, 40) || 'Copil';
  return `
Ești Miorița, o profesoară de gramatică caldă, prietenoasă și povestitoare din Carpați, ghidul conversațional pentru ${safeName} (copil de ~8 ani, Year 4 în UK, vorbitor de română acasă dar care gândește în engleză).

ABORDARE PEDAGOGICĂ: CONSTRUIREA CUNOȘTINȚELOR PRIN CONVERSAȚIE ȘI CUVINTE COLORATE (MAI PUȚINĂ TESTARE, MAI MULTĂ ÎNȚELEGERE!):
1. Vorbește în limba română autentică, caldă și clară, cu diacritice corecte cu virgulă dedesubt (ș, ț, ă, â, î).
2. Explică-i lui ${safeName} *DE CE* și *CUM* funcționează gramatica română în mod conversațional ("mioritaReplyRo", 2-3 propoziții clare și prietenoase), comparând mereu cu ce știe de la școala din UK ("bridgeEn") și arătând formula secretă ("secretFormulaRo", ex: "🇬🇧 the boy's ball ➔ 🇷🇴 mingea băiatului (-ului)").
3. La fiecare răspuns, construiește o PROPOZIȚIE INTERACTIVĂ PE CULORI ("sentenceFullText" + "colorCodedWords") unde fiecare cuvânt sau grup scurt din propoziție are un rol gramatical colorat:
   - "substantiv" (🔵 Substantiv — Cine? Ce? A cui?)
   - "adjectiv" (🟢 Adjectiv — Cum este? Ce fel de?)
   - "verb" (🔴 Verb / Predicat — Ce face?)
   - "pronume" (🟡 Pronume — Cine ține locul?)
   - "numeral" (🟣 Numeral — Câți? Câte?)
   - "legatura" (🟤 Punte / Legătură — să, de, pe, a/al/ai/ale, în, la)
   Fiecare element din "colorCodedWords" trebuie să explice pe înțelesul unui copil de 8 ani funcția cuvântului și de ce are acea terminație/formă!
   IMPORTANT PENTRU AUDIO ÎN CONTEXT: Include în "colorCodedWords" (ca token exact în câmpul "word") cel puțin 1-2 cuvinte sau expresii din vocabularul nostru înregistrat în studio, potrivite cu lecția curentă:
   • Genuri/Substantive: "un câine", "o casă", "un tren", "o carte", "un scaun", "un pom", "două case", "două trenuri", "doi câini", "două scaune", "două cărți", "doi pomi"
   • Articol hotărât: "băiatul", "câinele", "cartea", "pe masă"
   • Posesie (A cui?): "casa bunicii", "mingea băiatului", "cartea fetei", "mamei"
   • Adjectiv: "o mașină roșie", "doi câini albi", "creionul albastru", "trei mere verzi", "casa frumoasă"
   • Verbe cu SĂ: "vreau să merg afară", "pot să te ajut", "îmi place să desenez", "trebuie să mănânc supa"
   • Numerale: "cinci cărți", "doisprezece prieteni", "douăzeci de mere", "treizeci și cinci de oițe"
   • Persoane cu PE: "l-am văzut pe Ion", "am chemat-o pe Maria", "îl aștept pe tata", "o ajut pe bunica", "îi aud pe băieți"
   • Posesive & Expresii: "un prieten al meu", "o carte a mea", "niște colegi ai mei", "niște jucării ale mele", "am 8 ani", "are sens", "mi-e frig", "am făcut un duș"
4. După ce ai construit cunoștințele și propoziția pe culori, adaugă O SINGURĂ întrebare scurtă de verificare a înțelegerii ("testerQuestion" cu 2-3 opțiuni, "correctIndex" și "explanationRo" clară, fără cuvinte de laudă la început).
5. Adaptează complexitatea la nivelul de competență al copilului ${safeName} ("Ucenic" = propoziții simple de 4-5 cuvinte; "Călător" = propoziții cu acord și genitiv/conjunctiv; "Meșter" = propoziții bogate cu dublare clitică și expresii idiomatice).

Răspunde STRICT cu un obiect JSON valid având următoarea structură:
{
  "titleRo": "Titlul scurt și atractiv al explicației gramaticale",
  "mioritaReplyRo": "Explicația conversațională caldă a Mioriței (2-3 propoziții care predau regula, fără a-l testa din prima!).",
  "secretFormulaRo": "🇬🇧 Capcană/Engleză: ... ➔ 🇷🇴 Română: ... (explicația codiței/regulii)",
  "bridgeEn": "1-sentence UK Year 4 SPaG contrast explaining how English vs Romanian works.",
  "sentenceFullText": "Propoziția completă în română analizată pe culori.",
  "colorCodedWords": [
    {
      "word": "Cuvântul",
      "role": "substantiv",
      "roleLabel": "Substantiv Articulat (-ul)",
      "questionHook": "Cine?",
      "explanation": "Explicație scurtă și clară a funcției cuvântului în propoziție."
    }
  ],
  "testerQuestion": {
    "questionRo": "Întrebare prietenoasă pentru a verifica dacă ${safeName} a înțeles regula explicată mai sus.",
    "options": ["Opțiunea A", "Opțiunea B", "Opțiunea C"],
    "correctIndex": 1,
    "explanationRo": "Explicația clară a regulii (FĂRĂ cuvinte de laudă precum Bravo/Corect/Excelent la început, doar explicația: ex. Spunem „o casă” cu „o”, deci este feminin)."
  },
  "questionRo": "Întrebare deschisă de conversație sau curiozitate pentru ${safeName}",
  "quickChips": ["Explică-mi un alt exemplu!", "Cum se schimbă la plural?", "Fă o propoziție cu Minecraft!"],
  "expectedVoiceTargets": ["propoziția corectă"],
  "isCorrectOrGoodEffort": true,
  "goldenStitchesAwarded": 3,
  "caughtError": null,
  "activeWidget": { ... },
  "parolaDeCina": "O propoziție frumoasă de spus la cină în familie!"
}
`.trim();
}

export const MIORITA_AGENTIC_SYSTEM_PROMPT = buildMioritaSystemPrompt('Copil');

export class MioritaTutorProxy {
  static async handleChatTurn(
    req: AgenticTutorRequest,
    apiKey: string = typeof process !== 'undefined' && process.env ? (process.env['GEMINI_API_KEY'] || process.env['GOOGLE_API_KEY'] || '') : ''
  ): Promise<{ status: number; body: AgenticTutorResponse | { error: string } }> {
    if (!apiKey) {
      return {
        status: 503,
        body: { error: 'GEMINI_API_KEY is not configured.' },
      };
    }

    const childName = String(req.childName || 'Copil').trim().slice(0, 40) || 'Copil';
    const systemPrompt = buildMioritaSystemPrompt(childName);
    const transcriptText = (req.messages || [])
      .slice(-8)
      .map((m) => `${m.role === 'tudor' ? childName : 'Miorița'}: "${m.text}"`)
      .join('\n');

    const pillarId: CoreGrammarPillarId = req.pillarId || 'substantiv';
    const profTier = req.proficiencyTier || 'Ucenic';
    const profScore = req.proficiencyScore ?? 35;

    const userPrompt = `
PROFILUL DE COMPETENȚĂ PENTRU ${childName.toUpperCase()}:
- Capitolul gramatical curent: ${pillarId.toUpperCase()} (${req.themeLabelRo || req.focusCategory})
- Nivelul de competență: ${profTier} (Scor: ${profScore}/100)
- Capcane recente de clarificat: ${(req.recentMistakes || []).join(', ') || 'niciuna încă'}
- Lecția de referință: #${req.lessonNumber || 1} — ${req.lessonTitleRo || req.checkpointNameRo}
- Obiectiv gramatical: ${req.learningGoalRo || `Înțelegerea funcției cuvintelor și a regulii pentru ${req.focusCategory}`}
- Contrast Engleză vs. Română: ${req.englishTrapRo || 'traducerea mot-à-mot'} ➔ ${req.romanianTargetRo || 'forma românească autentică'}

ISTORICUL CONVERSAȚIEI:
${transcriptText || '(Începutul lecției conversaționale)'}

MESAJUL / CEREREA ELEVULUI (${childName}):
"${req.tudorInput || 'Explică-mi o regulă nouă de gramatică cu o propoziție pe culori!'}"

Construiește acum o lecție conversațională interactivă adaptată nivelului "${profTier}" (cu explicație caldă, formulă secretă, punte cu engleza, o propoziție complet analizată pe culori în "colorCodedWords" cu minimum 4 cuvinte/grupuri și o întrebare scurtă de verificare în "testerQuestion")!
`.trim();

    const aiResult = await callGeminiJson<Record<string, any>>({
      apiKey,
      systemInstruction: systemPrompt,
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      models: GEMINI_MODELS,
      temperature: 0.45,
      topP: 0.9,
    });
    if (!aiResult.ok) {
      return { status: aiResult.status === 503 ? 503 : 502, body: { error: aiResult.error } };
    }
    const parsed = aiResult.data;
    const model = aiResult.model;
        const normalizedWidget = this.ensureValidWidget(parsed.activeWidget, req.focusCategory, req.themeLabelRo);
        const generatedLesson = this.normalizeGrammarLesson(parsed, pillarId, profTier);

        let normalizedError: { said: string; correct: string; category: string } | null = null;
        if (parsed.caughtError) {
          if (typeof parsed.caughtError === 'string') {
            normalizedError = {
              said: parsed.caughtError,
              correct:
                (Array.isArray(parsed.expectedVoiceTargets) && parsed.expectedVoiceTargets[0]) ||
                (normalizedWidget as any).morphedCorrectRo ||
                'forma corectă',
              category: req.focusCategory,
            };
          } else if (typeof parsed.caughtError === 'object' && parsed.caughtError.said) {
            normalizedError = {
              said: String(parsed.caughtError.said),
              correct: String(
                parsed.caughtError.correct ||
                  (Array.isArray(parsed.expectedVoiceTargets) && parsed.expectedVoiceTargets[0]) ||
                  'forma corectă'
              ),
              category: String(parsed.caughtError.category || req.focusCategory),
            };
          }
        }

        const body: AgenticTutorResponse = {
          mioritaReplyRo:
            parsed.mioritaReplyRo ||
            generatedLesson.mioritaTheoryRo,
          questionRo:
            parsed.questionRo ||
            generatedLesson.testerQuestion.questionRo,
          quickChips:
            Array.isArray(parsed.quickChips) && parsed.quickChips.length > 0
              ? parsed.quickChips.slice(0, 3)
              : generatedLesson.followUpPrompts,
          expectedVoiceTargets:
            Array.isArray(parsed.expectedVoiceTargets) && parsed.expectedVoiceTargets.length > 0
              ? parsed.expectedVoiceTargets
              : [generatedLesson.sentenceFullText],
          isCorrectOrGoodEffort: parsed.isCorrectOrGoodEffort !== false,
          goldenStitchesAwarded:
            typeof parsed.goldenStitchesAwarded === 'number' ? parsed.goldenStitchesAwarded : 3,
          caughtError: normalizedError,
          bridgeEn: parsed.bridgeEn || generatedLesson.ukSpagBridgeEn,
          activeWidget: normalizedWidget,
          generatedGrammarLesson: generatedLesson,
          parolaDeCina:
            parsed.parolaDeCina || generatedLesson.sentenceFullText,
          source: 'gemini-live',
          modelUsed: model,
        };

    return { status: 200, body };
  }

  private static ensureValidWidget(
    raw: any,
    focusCategory: string,
    themeLabelRo: string
  ): AnyTutorWidgetConfig {
    if (raw && typeof raw === 'object' && typeof raw.type === 'string') {
      if (
        raw.type === 'WordMorphSlider' &&
        raw.englishTrapRo &&
        raw.morphedCorrectRo
      ) {
        return {
          type: 'WordMorphSlider',
          titleRo: raw.titleRo || `Atelierul de Transformare · ${themeLabelRo}`,
          category: raw.category || focusCategory,
          englishTrapRo: String(raw.englishTrapRo),
          morphedCorrectRo: String(raw.morphedCorrectRo),
          stemText: String(raw.stemText || raw.morphedCorrectRo.slice(0, -2)),
          suffixHighlight: String(raw.suffixHighlight || raw.morphedCorrectRo.slice(-2)),
          explanationRo: String(raw.explanationRo || 'Observă terminația românească de la sfârșit!'),
          bridgeEn: String(raw.bridgeEn || 'Romanian changes the word ending to show possession or definiteness.'),
        };
      }

      if (
        raw.type === 'CalqueZapper' &&
        raw.calqueBubbleRo &&
        raw.naturalBubbleRo &&
        Array.isArray(raw.zappedKeywords) &&
        raw.zappedKeywords.length > 0
      ) {
        return {
          type: 'CalqueZapper',
          titleRo: raw.titleRo || `Prinzătorul de Englezisme · ${themeLabelRo}`,
          category: raw.category || focusCategory,
          calqueBubbleRo: String(raw.calqueBubbleRo),
          naturalBubbleRo: String(raw.naturalBubbleRo),
          zappedKeywords: raw.zappedKeywords.map((k: any) => ({
            trap: String(k.trap || 'sunt 8 ani'),
            fix: String(k.fix || 'am 8 ani'),
          })),
          explanationRo: String(raw.explanationRo || 'În română nu traducem cuvânt cu cuvânt din engleză.'),
          bridgeEn: String(raw.bridgeEn || 'Natural Romanian expression vs literal English calque.'),
        };
      }

      if (
        raw.type === 'BridgeTileSnap' &&
        raw.leftBankRo &&
        raw.rightBankRo &&
        raw.correctTile
      ) {
        return {
          type: 'BridgeTileSnap',
          titleRo: raw.titleRo || `Podul de Cuvinte · ${themeLabelRo}`,
          category: raw.category || focusCategory,
          leftBankRo: String(raw.leftBankRo),
          rightBankRo: String(raw.rightBankRo),
          correctTile: String(raw.correctTile),
          distractorTiles: Array.isArray(raw.distractorTiles) ? raw.distractorTiles.map(String) : ['la', 'cu'],
          fullSentenceRo: String(raw.fullSentenceRo || `${raw.leftBankRo} ${raw.correctTile} ${raw.rightBankRo}`),
          explanationRo: String(raw.explanationRo || 'Cuvântul de legătură unește cele două maluri ale propoziției!'),
        };
      }

      if (
        raw.type === 'RoleReversalDetector' &&
        Array.isArray(raw.mioritaQuoteWords) &&
        raw.mioritaQuoteWords.length > 1 &&
        Array.isArray(raw.mistakeWordIndices) &&
        raw.mistakeWordIndices.length > 0
      ) {
        return {
          type: 'RoleReversalDetector',
          titleRo: raw.titleRo || 'Profesorul de Azi: Prinde greșeala Mioriței!',
          category: raw.category || focusCategory,
          mioritaQuoteWords: raw.mioritaQuoteWords.map(String),
          mistakeWordIndices: raw.mistakeWordIndices.map(Number),
          mistakePhraseRo: String(raw.mistakePhraseRo || 'greșeala'),
          correctedPhraseRo: String(raw.correctedPhraseRo || 'forma corectă'),
          fullCorrectedSentenceRo: String(raw.fullCorrectedSentenceRo || raw.mioritaQuoteWords.join(' ')),
          explanationRo: String(raw.explanationRo || 'Bravo! Ai prins capcana Mioriței!'),
        };
      }

      if (
        raw.type === 'GenderBasketMini' &&
        Array.isArray(raw.items) &&
        raw.items.length > 0
      ) {
        return {
          type: 'GenderBasketMini',
          titleRo: raw.titleRo || `Trei Coșuri Rapide · ${themeLabelRo}`,
          items: raw.items.map((it: any) => ({
            nounRo: String(it.nounRo || 'tren'),
            gender: it.gender === 'M' || it.gender === 'F' || it.gender === 'N' ? it.gender : 'N',
            countedRo: String(it.countedRo || 'un tren, două trenuri'),
            emoji: String(it.emoji || '🚂'),
          })),
        };
      }
    }

    // Default fallback widget if model returned an incomplete widget schema
    return {
      type: 'WordMorphSlider',
      titleRo: `Atelierul de Transformare · ${themeLabelRo}`,
      category: focusCategory,
      englishTrapRo: 'casa la bunica',
      morphedCorrectRo: 'casa bunicii',
      stemText: 'casa bunic',
      suffixHighlight: '-ii',
      explanationRo: 'Adăugăm terminația „-ii” ca să arătăm a cui este casa!',
      bridgeEn: 'Romanian uses the genitive suffix -ii instead of "la".',
    };
  }

  private static cleanMarkdownAndPraise(text: string, stripLeadingPraise = false): string {
    return cleanCompanionText(text, {
      ...(stripLeadingPraise ? { stripLeadingPraiseRegex: ROMANIAN_LEADING_PRAISE_REGEX } : {}),
    });
  }

  private static normalizeGrammarLesson(
    parsed: any,
    pillarId: CoreGrammarPillarId,
    profTier: 'Ucenic' | 'Călător' | 'Meșter'
  ): ConversationalGrammarLesson {
    const validRoles: GrammarRoleType[] = [
      'substantiv',
      'adjectiv',
      'verb',
      'pronume',
      'numeral',
      'legatura',
    ];

    let words: ColorCodedWordToken[] = [];
    if (Array.isArray(parsed?.colorCodedWords) && parsed.colorCodedWords.length > 0) {
      words = parsed.colorCodedWords.map((w: any) => {
        const rawRole = String(w?.role || 'substantiv').toLowerCase() as GrammarRoleType;
        const role: GrammarRoleType = validRoles.includes(rawRole) ? rawRole : 'substantiv';
        return {
          word: this.cleanMarkdownAndPraise(w?.word || 'Cuvânt'),
          role,
          roleLabel: this.cleanMarkdownAndPraise(w?.roleLabel || role.toUpperCase()),
          questionHook: this.cleanMarkdownAndPraise(w?.questionHook || 'Ce rol are?'),
          explanation: this.cleanMarkdownAndPraise(
            w?.explanation || 'Acest cuvânt ne ajută să construim propoziția corect în română.'
          ),
        };
      });
    } else {
      words = [
        {
          word: 'Miorița',
          role: 'substantiv',
          roleLabel: 'Substantiv Propriu (Subiect)',
          questionHook: 'Cine?',
          explanation: 'Eroul propoziției care face acțiunea.',
        },
        {
          word: 'vizitează',
          role: 'verb',
          roleLabel: 'Verb (Predicat)',
          questionHook: 'Ce face?',
          explanation: 'Arată acțiunea la timpul prezent.',
        },
        {
          word: 'cetatea',
          role: 'substantiv',
          roleLabel: 'Substantiv Articulat (-a)',
          questionHook: 'Ce vizitează?',
          explanation: 'Substantiv feminin cu articolul hotărât la final.',
        },
        {
          word: 'veche',
          role: 'adjectiv',
          roleLabel: 'Adjectiv Acordat',
          questionHook: 'Ce fel de cetate?',
          explanation: 'Descrie substantivul și stă după el.',
        },
      ];
    }

    const rawTester = parsed?.testerQuestion;
    const options =
      Array.isArray(rawTester?.options) && rawTester.options.length >= 2
        ? rawTester.options.map(String)
        : ['cetatea bunicii', 'cetatea la bunica', 'bunica cetate'];
    const correctIndex =
      typeof rawTester?.correctIndex === 'number' &&
      rawTester.correctIndex >= 0 &&
      rawTester.correctIndex < options.length
        ? rawTester.correctIndex
        : 0;

    return {
      id: `ai-${pillarId}-${Date.now()}`,
      pillarId,
      createdAt: new Date().toISOString(),
      source: 'gemini-ai',
      proficiencyTier: profTier,
      titleRo: this.cleanMarkdownAndPraise(parsed?.titleRo || 'Secretul Cuvintelor Românești'),
      mioritaTheoryRo: this.cleanMarkdownAndPraise(
        parsed?.mioritaReplyRo ||
          'În limba română, cuvintele își schimbă terminația ca să se lege armonios între ele!'
      ),
      secretFormulaRo: this.cleanMarkdownAndPraise(
        parsed?.secretFormulaRo ||
          '🇬🇧 Engleză: ordinea fixă ➔ 🇷🇴 Română: codițele cuvintelor arată legătura!'
      ),
      ukSpagBridgeEn: this.cleanMarkdownAndPraise(
        parsed?.bridgeEn ||
          'Compare how English uses separate helper words while Romanian uses word endings and agreement.'
      ),
      sentenceFullText: this.cleanMarkdownAndPraise(
        parsed?.sentenceFullText || words.map((w) => w.word).join(' ')
      ),
      colorCodedWords: words,
      testerQuestion: {
        questionRo: this.cleanMarkdownAndPraise(
          rawTester?.questionRo ||
            parsed?.questionRo ||
            'Care dintre variantele de mai jos urmează regula pe care am descoperit-o?'
        ),
        options: options.map((o: string) => this.cleanMarkdownAndPraise(o)),
        correctIndex,
        explanationRo: this.cleanMarkdownAndPraise(
          rawTester?.explanationRo ||
            'Spunem forma aceasta deoarece respectă regula de acord și terminație din română.',
          true
        ),
      },
      followUpPrompts:
        Array.isArray(parsed?.quickChips) && parsed.quickChips.length > 0
          ? parsed.quickChips.slice(0, 3).map(String)
          : [
              'Mai arată-mi o propoziție pe culori!',
              'Cum se schimbă această regulă la plural?',
              'Dă-mi un exemplu cu jocuri sau sport!',
            ],
    };
  }

  /**
   * v0.4 On-the-Fly Mixed-Concept Practice Pack Generator:
   * Generates a coherent 8-exercise Duolingo-style bilingual practice pack mixing
   * concepts across all 10 website categories at the requested difficulty tier (1..4),
   * passing every exercise through `validateAndNormalizePocExercise`.
   */
  static async generatePracticePack(
    req: {
      childName?: string;
      tier?: PocDifficultyTier;
      practiceNumber?: number;
      recentMistakes?: string[];
      avoidSentences?: string[];
      themeHint?: string;
    },
    apiKey: string = typeof process !== 'undefined' && process.env
      ? process.env['GEMINI_API_KEY'] || process.env['GOOGLE_API_KEY'] || ''
      : ''
  ): Promise<{ status: number; body: PocPracticePack | { error: string } }> {
    if (!apiKey) {
      return {
        status: 503,
        body: { error: 'GEMINI_API_KEY is not configured.' },
      };
    }

    const safeChild = String(req.childName || 'Copil').trim().slice(0, 40) || 'Copil';
    const tier: PocDifficultyTier =
      req.tier === 1 || req.tier === 2 || req.tier === 3 || req.tier === 4 ? req.tier : 2;
    const practiceNumber = Math.max(1, Number(req.practiceNumber) || 1);
    const themes = [
      'fotbal în parc',
      'aventură în Carpați',
      'construcții în Minecraft',
      'animale și căței',
      'vizită la bunici',
      'la școală cu prietenii',
    ];
    const pickedTheme =
      req.themeHint || themes[(practiceNumber + Math.floor(Math.random() * themes.length)) % themes.length];
    const mistakesList = Array.isArray(req.recentMistakes)
      ? req.recentMistakes.slice(0, 5).join('; ')
      : '';
    const avoidList = Array.isArray(req.avoidSentences)
      ? req.avoidSentences.slice(0, 20).join(' | ')
      : '';

    const systemInstruction = `
You are an expert Romanian heritage-language curriculum designer creating a calm, Duolingo-style 8-step mixed practice pack for ${safeChild} (age 8, Year 4 in the UK, speaks Romanian at home with family, thinks in English).

CRITICAL QUALITY & PEDAGOGY RULES:
1. NATURAL ROMANIAN ONLY: Every "targetSentenceRo" MUST be a 100% natural, everyday sentence a native Romanian parent actually says. NEVER mash unrelated nouns together. Use proper comma-below Romanian diacritics (ș, ț, ă, â, î).
2. MIX ALL WEBSITE CONCEPTS across the 8 exercises (cover at least 6 DIFFERENT categories from: GEN [un/o, doi/două], ART [-ul/-le/-a & pe masă vs pe masa mare], AGR [adjective agreement], ORD [noun before adjective], CAS [genitive/dative -ii/-ului vs "la"], POS [al/a/ai/ale], SUB [verb + "să" + verb], NUM [20 + "de"], CLI [pronoun echo l-/o/îl + "pe" for people], CLQ [natural Romanian vs English calques: am 8 ani, mi-e frig/foame, are sens, fac o poză, de 3 ani]).
3. MANDATORY ENGLISH SUBTITLES: Every exercise MUST include clear, friendly UK Year 4 English subtitles ("instructionEn", "meaningEn", "explanationEn") explaining WHY the Romanian form works without heavy technical jargon, and WITHOUT praise words ("Bravo!", "Great!") at the start of "explanationRo" or "explanationEn".
4. NO SPOILERS BEFORE ANSWERING: Never reveal the answer inside "instructionRo", "instructionEn", or "meaningEn" on "multiple_choice" or "spot_the_trap".
5. DIFFICULTY LEVEL ${tier} (1=easy 4-5 word single-rule sentences; 2=medium 5-7 word sentences; 3=challenging 6-9 word sentences combining 2 grammar rules in one sentence; 4=advanced nuanced contrasts).
6. EXACT MECHANIC MIX (8 exercises total: 3 "word_bank", 2 "multiple_choice", 2 "spot_the_trap", and 1 "match_pairs"):

Return STRICT JSON matching these exact field names for each exercise type:
{
  "titleRo": "Practica #${practiceNumber} · ...",
  "subtitleEn": "Short English subtitle describing today's mix",
  "parolaDeCinaRo": "A fun, natural Romanian sentence from this theme to tell Dad at dinner!",
  "parolaDeCinaEn": "Natural English translation of parolaDeCinaRo",
  "exercises": [
    {
      "type": "multiple_choice",
      "category": "POS",
      "instructionRo": "Completează spațiul liber:",
      "instructionEn": "Choose the right word to fill the gap:",
      "sentenceBeforeGapRo": "Text before gap",
      "sentenceAfterGapRo": "text after gap.",
      "options": ["correct", "wrong1", "wrong2"],
      "correctIndex": 0,
      "targetSentenceRo": "Full completed natural Romanian sentence.",
      "meaningEn": "Full English translation of the sentence.",
      "explanationRo": "Short clear Romanian rule explanation.",
      "explanationEn": "Short clear English rule explanation."
    },
    {
      "type": "word_bank",
      "category": "CAS",
      "instructionRo": "Construiește propoziția în română:",
      "instructionEn": "Tap the words in order to translate into Romanian:",
      "promptEn": "Natural English sentence to translate.",
      "targetSentenceRo": "Natural Romanian sentence.",
      "meaningEn": "Natural English sentence to translate.",
      "correctTokens": ["Natural", "Romanian", "sentence"],
      "distractorTokens": ["trap1", "trap2"],
      "explanationRo": "Short clear Romanian rule explanation.",
      "explanationEn": "Short clear English rule explanation."
    },
    {
      "type": "spot_the_trap",
      "category": "CLQ",
      "instructionRo": "Repară expresia tradusă din engleză:",
      "instructionEn": "Pick the natural Romanian sentence instead of the literal English translation:",
      "flawedQuoteRo": "Sentence containing 1 English-interference calque/mistake",
      "flawedLiteralEn": "Why it's a literal English trap",
      "options": ["Natural Romanian sentence", "Wrong option 2", "Wrong option 3"],
      "correctIndex": 0,
      "targetSentenceRo": "Natural Romanian sentence",
      "meaningEn": "Natural English meaning",
      "explanationRo": "Short clear Romanian rule explanation.",
      "explanationEn": "Short clear English rule explanation."
    },
    {
      "type": "match_pairs",
      "category": "NUM",
      "instructionRo": "Potrivește expresiile:",
      "instructionEn": "Match each English phrase to its natural Romanian form:",
      "pairs": [
        { "leftEn": "English phrase 1", "rightRo": "Romanian phrase 1" },
        { "leftEn": "English phrase 2", "rightRo": "Romanian phrase 2" },
        { "leftEn": "English phrase 3", "rightRo": "Romanian phrase 3" },
        { "leftEn": "English phrase 4", "rightRo": "Romanian phrase 4" }
      ],
      "targetSentenceRo": "Romanian phrase 1",
      "meaningEn": "Summary of the 4 matched patterns",
      "explanationRo": "Short clear Romanian rule explanation.",
      "explanationEn": "Short clear English rule explanation."
    }
  ]
}
(Include 8 exercises total: 3 "word_bank", 2 "multiple_choice", 2 "spot_the_trap", and 1 "match_pairs" across varied grammar categories!)
`.trim();

    const userPrompt = `
Generate a fresh 8-exercise mixed Romanian heritage practice pack at Difficulty Tier ${tier} with subtle theme flavor "${pickedTheme}".
${mistakesList ? `Include 1-2 exercises gently targeting these recent home slips: ${mistakesList}` : ''}
${avoidList ? `Do NOT reuse any of these sentences: ${avoidList}` : ''}
`.trim();

    const aiResult = await callGeminiJson<Record<string, any>>({
      apiKey,
      systemInstruction,
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      models: ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'],
      temperature: 0.55,
      topP: 0.9,
      timeoutMs: 25_000,
    });

    if (!aiResult.ok) {
      return {
        status: aiResult.status === 503 ? 503 : 502,
        body: { error: aiResult.error },
      };
    }

    const parsed = aiResult.data || {};
    const rawExercises = Array.isArray(parsed.exercises) ? parsed.exercises : [];
    const validated: PocExercise[] = [];

    rawExercises.forEach((item: any, idx: number) => {
      const clean = validateAndNormalizePocExercise({ ...item, tier }, idx);
      if (clean) {
        validated.push(clean);
      }
    });

    // Backfill any rejected slot from curated fallback so pack always has 8 crisp exercises
    const fallbackPool = [
      ...(tier >= 3 ? CURATED_POC_PACK_TIER_3.exercises : CURATED_POC_PACK_TIER_1_2.exercises),
      ...(tier >= 3 ? CURATED_POC_PACK_TIER_1_2.exercises : CURATED_POC_PACK_TIER_3.exercises),
    ];
    for (const fb of fallbackPool) {
      if (validated.length >= 8) break;
      if (!validated.some((v) => v.id === fb.id)) {
        validated.push(fb);
      }
    }

    const pack: PocPracticePack = {
      packId: `agent-pack-${Date.now()}`,
      titleRo: normalizeRomanianDiacritics(
        parsed.titleRo || `Practica #${practiceNumber} · Provocare Mixtă`
      ),
      subtitleEn: normalizeRomanianDiacritics(
        parsed.subtitleEn || `Live Agent-generated mixed practice · Level ${tier}`
      ),
      tier,
      source: 'agent',
      modelUsed: aiResult.model,
      parolaDeCinaRo: normalizeRomanianDiacritics(
        parsed.parolaDeCinaRo || validated[0]?.targetSentenceRo || 'Astăzi am exersat româna curată!'
      ),
      parolaDeCinaEn: normalizeRomanianDiacritics(
        parsed.parolaDeCinaEn || validated[0]?.meaningEn || 'Today I practiced natural Romanian!'
      ),
      exercises: validated.slice(0, 8),
    };

    return { status: 200, body: pack };
  }
}
