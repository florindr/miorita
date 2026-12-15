// src/stations/fantanaPosesivelor.ts — Station 6: Fântâna cu Al-A-Ai-Ale (Category POS)
// Targets the tricky possessive article agreement in Romanian.
// English: "a friend of mine" -> Tudor: "un prieten a meu" (trap: English "a") -> Romanian: "un prieten AL meu".
// Mechanic: 4 wooden buckets at the well (al, a, ai, ale); Tudor draws water with the bucket matching the noun.

import { sound } from '../audio/synth';
import { FamilyAuth } from '../auth/familyAuth';
import { recordSrsAttempt } from '../storage/srs';
import { MioritaDB } from '../storage/db';
import { escapeHtml } from '../utils/html';

export interface PossessiveItem {
  id: string;
  nounPhrase: string;        // "un prieten ..."
  pronoun: string;           // "... meu"
  correctBucket: 'al' | 'a' | 'ai' | 'ale';
  fullSentence: string;      // "un prieten al meu"
  hint: string;              // "Prieten e băiat (masculin singular), deci găleata este «al»: un prieten AL meu!"
  englishBridge: string;     // "English says 'a friend of mine'. Heritage kids copy the English 'a' and say 'un prieten a meu'. But Romanian matches the noun: un prieten AL meu."
}

export const POSSESSIVE_ITEMS: PossessiveItem[] = [
  {
    id: 'POS-01',
    nounPhrase: 'un prieten',
    pronoun: 'meu',
    correctBucket: 'al',
    fullSentence: 'un prieten al meu',
    hint: '„Prieten” este masculin (un prieten). Găleata lui este «AL»: un prieten AL meu!',
    englishBridge: 'Do not copy English "a friend"! Prieten is masculine, so it takes AL: un prieten AL meu.'
  },
  {
    id: 'POS-02',
    nounPhrase: 'o carte',
    pronoun: 'mea',
    correctBucket: 'a',
    fullSentence: 'o carte a mea',
    hint: '„Carte” este feminin (o carte). Găleata ei este «A»: o carte A mea!',
    englishBridge: 'Carte is feminine singular: o carte A mea.'
  },
  {
    id: 'POS-03',
    nounPhrase: 'niște colegi',
    pronoun: 'mei',
    correctBucket: 'ai',
    fullSentence: 'niște colegi ai mei',
    hint: '„Niște colegi” sunt băieți mulți (masculin plural). Găleata lor este «AI»: niște colegi AI mei!',
    englishBridge: 'Masculine plural nouns with "niște" take AI: niște colegi AI mei.'
  },
  {
    id: 'POS-04',
    nounPhrase: 'niște jucării',
    pronoun: 'mele',
    correctBucket: 'ale',
    fullSentence: 'niște jucării ale mele',
    hint: '„Niște jucării” sunt fete multe (feminin plural). Găleata lor este «ALE»: niște jucării ALE mele!',
    englishBridge: 'Feminine plural nouns with "niște" take ALE: niște jucării ALE mele.'
  },
  {
    id: 'POS-05',
    nounPhrase: 'un câine',
    pronoun: 'tău',
    correctBucket: 'al',
    fullSentence: 'un câine al tău',
    hint: '„Un câine” este un băiat (masculin singular). Găleata lui este «AL»: un câine AL tău!',
    englishBridge: 'Masculine singular nouns take AL: un câine AL tău (a dog of yours).'
  }
];

export class FantanaPosesivelorStation {
  private currentIndex = 0;
  private score = 0;
  private pendingTimers = new Set<ReturnType<typeof setTimeout>>();
  private roundCount = 1;
  private isAdvancing = false;
  private onStateChange: (state: { prompt: string; score: number }) => void;

  constructor(onStateChange: (state: { prompt: string; score: number }) => void) {
    this.onStateChange = onStateChange;
  }

  getCurrentItem(): PossessiveItem {
    return POSSESSIVE_ITEMS[this.currentIndex % POSSESSIVE_ITEMS.length];
  }

  speak(text: string) {
    sound.playWoodenTap();
    sound.speakRomanian(text);
  }

  render(container: HTMLElement) {
    this.isAdvancing = false;
    if (this.currentIndex >= POSSESSIVE_ITEMS.length) {
      this.renderRoundComplete(container);
      return;
    }
    const item = this.getCurrentItem();

    container.innerHTML = `
      <section class="station-card">
        <div class="station-banner">
          <img src="/art/stations/fantana_posesivelor.jpg" alt="Fântâna Posesivelor" onerror="this.parentElement.style.display='none';"/>
        </div>
        <div class="station-header">
          <h2>Fântâna cu Al-A-Ai-Ale 🪣</h2>
          <p>Scoate apă cu găleata care se potrivește cu substantivul!</p>
        </div>

        <!-- The Well Graphic and Phrase with Gap -->
        <div style="background: var(--linen-card); border: 2px solid var(--walnut-light); border-radius: var(--radius-md); padding: 24px 20px; text-align: center;">
          <div style="font-size: 38px; margin-bottom: 8px;">🪵⛲</div>
          <div style="font-size: 15px; color: var(--walnut); margin-bottom: 8px;">
            Alege găleata pentru:
          </div>

          <div style="display: inline-flex; align-items: center; gap: 10px; background: #FFF; border: 3px solid var(--walnut); border-radius: var(--radius-md); padding: 14px 28px; box-shadow: var(--soft-shadow); font-family: var(--font-serif); font-size: 26px; font-weight: bold;">
            <span>${item.nounPhrase}</span>
            <span id="bucketSlot" style="background: var(--linen-pure); border: 2.5px dashed var(--walnut); border-radius: 6px; padding: 4px 16px; color: var(--gen-feminin); min-width: 54px; text-align: center;">
              ... ? ...
            </span>
            <span>${item.pronoun}</span>
          </div>
        </div>

        <!-- 4 Wooden Bucket Options -->
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px;" id="bucketGrid">
          <button class="bucket-btn" data-bucket="al" style="background: #FFF; border: 2.5px solid var(--gen-masculin); border-radius: var(--radius-md); padding: 16px 12px; font-family: var(--font-serif); font-size: 24px; font-weight: bold; color: var(--gen-masculin); cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; box-shadow: var(--soft-shadow);">
            <span>🪣</span>
            <span>al</span>
            <span style="font-size: 11px; font-weight: normal; opacity: 0.8;">un băiat</span>
          </button>

          <button class="bucket-btn" data-bucket="a" style="background: #FFF; border: 2.5px solid var(--gen-feminin); border-radius: var(--radius-md); padding: 16px 12px; font-family: var(--font-serif); font-size: 24px; font-weight: bold; color: var(--gen-feminin); cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; box-shadow: var(--soft-shadow);">
            <span>🪣</span>
            <span>a</span>
            <span style="font-size: 11px; font-weight: normal; opacity: 0.8;">o fată</span>
          </button>

          <button class="bucket-btn" data-bucket="ai" style="background: #FFF; border: 2.5px solid var(--walnut); border-radius: var(--radius-md); padding: 16px 12px; font-family: var(--font-serif); font-size: 24px; font-weight: bold; color: var(--walnut); cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; box-shadow: var(--soft-shadow);">
            <span>🪣</span>
            <span>ai</span>
            <span style="font-size: 11px; font-weight: normal; opacity: 0.8;">doi băieți</span>
          </button>

          <button class="bucket-btn" data-bucket="ale" style="background: #FFF; border: 2.5px solid var(--gen-neutru); border-radius: var(--radius-md); padding: 16px 12px; font-family: var(--font-serif); font-size: 24px; font-weight: bold; color: var(--gen-neutru); cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; box-shadow: var(--soft-shadow);">
            <span>🪣</span>
            <span>ale</span>
            <span style="font-size: 11px; font-weight: normal; opacity: 0.8;">două fete</span>
          </button>
        </div>

        <!-- Podul Englez (Non-spoiler before answering; reveals specific explanation on tap) -->
        <div class="bridge-box">
          <span class="bridge-flag">🇬🇧</span>
          <div>
            <strong>Pont · English Tip: </strong>
            <span id="posBridgeText">In Romanian, "of mine / of yours" changes to match the noun's gender and number — never just copy English "a"!</span>
          </div>
        </div>

        <div class="progress-container">
          <span>Găleți scoase: ${this.currentIndex + 1} / ${POSSESSIVE_ITEMS.length}</span>
          <div class="progress-dots">
            ${POSSESSIVE_ITEMS.map((_, i) => `<span class="dot ${i < this.currentIndex ? 'done' : ''}"></span>`).join('')}
          </div>
        </div>
      </section>
    `;

    this.bindEvents(container);
  }

  private bindEvents(container: HTMLElement) {
    const buttons = container.querySelectorAll('.bucket-btn');
    const slot = container.querySelector('#bucketSlot') as HTMLElement;

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const bucket = btn.getAttribute('data-bucket');
        this.handleAttempt(bucket || '', slot, btn as HTMLElement, container);
      });
    });
  }

  private handleAttempt(selectedBucket: string, slot: HTMLElement, btn: HTMLElement, container: HTMLElement) {
    if (this.isAdvancing) return;
    const item = this.getCurrentItem();

    const bridgeTextEl = container.querySelector<HTMLElement>('#posBridgeText');
    if (bridgeTextEl) {
      bridgeTextEl.textContent = item.englishBridge;
    }

    if (selectedBucket === item.correctBucket) {
      // SUCCESS!
      this.isAdvancing = true;
      sound.playBrassBell();
      btn.style.background = 'var(--gen-neutru-bg)';
      btn.style.borderColor = 'var(--gen-neutru)';
      slot.textContent = selectedBucket;
      slot.style.background = 'var(--gen-neutru)';
      slot.style.color = '#FFF';
      slot.style.borderStyle = 'solid';

      this.score += 15;
      recordSrsAttempt(item.id, 'POS', true);
      void MioritaDB.recordAttempt({ itemId: item.id, category: 'POS', correct: true }, FamilyAuth.getActiveProfile().id);

      this.onStateChange({
        prompt: `Excelent! Zicem: <strong>${item.fullSentence}</strong>! Găleata «${selectedBucket}» s-a potrivit la fântână!`,
        score: this.score
      });

      this.speak(item.fullSentence);

      this.scheduleTimeout(() => {
        this.currentIndex++;
        this.render(container);
      }, 1000);
    } else {
      // Socratic Nudge
      sound.playGentleNudge();
      recordSrsAttempt(item.id, 'POS', false);
      void MioritaDB.recordAttempt({ itemId: item.id, category: 'POS', correct: false }, FamilyAuth.getActiveProfile().id);
      btn.classList.add('shake');
      this.scheduleTimeout(() => btn.classList.remove('shake'), 450);

      this.onStateChange({
        prompt: `Aproape! ${item.hint}`,
        score: this.score
      });
    }
  }

  private renderRoundComplete(container: HTMLElement) {
    const childName = escapeHtml(FamilyAuth.getActiveProfile().name);
    container.innerHTML = `
      <section class="station-card">
        <div class="round-complete-stage">
          <div class="round-complete-icon">🪣 🎉</div>
          <h3>Rundă reușită!</h3>
          <p>Bravo, <strong>${childName}</strong>! Ai scos toate cele ${POSSESSIVE_ITEMS.length} găleți din Fântâna cu Al-A-Ai-Ale!</p>
          <div class="round-stats-box">
            <div class="round-stat-pill"><span>Scor rundă</span><span class="round-stat-val">${this.score} ⭐</span></div>
            <div class="round-stat-pill"><span>Ronduri</span><span class="round-stat-val">${this.roundCount} 🧵</span></div>
          </div>
          <div class="round-actions-row">
            <button id="btnNextRound" class="btn-round-next">🪣 Rundă nouă (${POSSESSIVE_ITEMS.length} Găleți) ➔</button>
            <button id="btnReplayRound" class="btn-round-replay">🔄 Reia runda</button>
          </div>
        </div>
      </section>
    `;
    container.querySelector('#btnNextRound')?.addEventListener('click', () => {
      sound.playBrassBell();
      this.roundCount++;
      this.currentIndex = 0;
      this.render(container);
    });
    container.querySelector('#btnReplayRound')?.addEventListener('click', () => {
      sound.playWoodenTap();
      this.currentIndex = 0;
      this.render(container);
    });
  }

  private scheduleTimeout(fn: () => void, ms: number): void {
    const id = setTimeout(() => {
      this.pendingTimers.delete(id);
      fn();
    }, ms);
    this.pendingTimers.add(id);
  }

  public destroy(): void {
    for (const id of this.pendingTimers) clearTimeout(id);
    this.pendingTimers.clear();
  }
}
