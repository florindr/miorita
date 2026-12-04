// src/stations/stanaMioritei.ts — Stâna Mioriței & Covorul Copilului (FR-REW-001)
// Interactive woven Romanian folk rug (scoarță / lăvicer) on a wooden loom and motif gallery that unlocks with progress.

import { STARTER_MOTIFS, renderMotifSVG } from '../motifs/motifRenderer';
import { sound } from '../audio/synth';
import { GrammarProficiencyStore, CUMULATIVE_NUGGET_LADDER } from '../storage/grammarProficiencyStore';
import { FamilyAuth } from '../auth/familyAuth';
import { escapeHtml } from '../utils/html';
import { folkIcon } from '../components/folkIcons';

export class StanaMioriteiStation {
  private totalStitches: number;

  constructor(totalStitches: number) {
    this.totalStitches = totalStitches;
  }

  private renderWovenBand(rowIndex: number, y: number): string {
    const bandType = rowIndex % 4;
    if (bandType === 0) {
      // Crimson stepped Romanian diamonds (Romburi) with ochre solar centers
      const tiles = Array.from({ length: 12 }).map((_, c) => {
        const cx = 42 + c * 43;
        const cy = y + 13;
        return `
          <polygon points="${cx},${cy - 9} ${cx + 15},${cy} ${cx},${cy + 9} ${cx - 15},${cy}" fill="#B23A2E" stroke="#6E2018" stroke-width="1" />
          <polygon points="${cx},${cy - 4.5} ${cx + 7.5},${cy} ${cx},${cy + 4.5} ${cx - 7.5},${cy}" fill="#F4EBD9" />
          <circle cx="${cx}" cy="${cy}" r="2.2" fill="#C8902E" />
        `;
      }).join('');
      return `
        <rect x="20" y="${y}" width="520" height="26" fill="#F8F0DF" />
        <line x1="20" y1="${y + 1}" x2="540" y2="${y + 1}" stroke="#B23A2E" stroke-width="1.2" opacity="0.55" />
        ${tiles}
        <line x1="20" y1="${y + 25}" x2="540" y2="${y + 25}" stroke="#B23A2E" stroke-width="1.2" opacity="0.55" />
      `;
    }
    if (bandType === 1) {
      // Indigo Carpathian chevron wave (Valul Apei) with golden diamond accents
      const pts: string[] = [];
      for (let i = 0; i <= 26; i++) {
        const px = 22 + i * 20;
        const py = y + (i % 2 === 0 ? 19 : 7);
        pts.push(`${px},${py}`);
      }
      const dots = Array.from({ length: 13 }).map((_, i) => `
        <polygon points="${42 + i * 40},${y + 13} ${46 + i * 40},${y + 16.5} ${42 + i * 40},${y + 20} ${38 + i * 40},${y + 16.5}" fill="#C8902E" />
      `).join('');
      return `
        <rect x="20" y="${y}" width="520" height="26" fill="#EFE7D6" />
        <polyline points="${pts.join(' ')}" fill="none" stroke="#2F5D8A" stroke-width="3.2" stroke-linejoin="miter" />
        ${dots}
      `;
    }
    if (bandType === 2) {
      // Forest olive pine-branch embroidery (Bradul) with crimson berry stitches
      const motifs = Array.from({ length: 16 }).map((_, i) => {
        const bx = 34 + i * 32;
        return `
          <path d="M ${bx - 10} ${y + 19} L ${bx} ${y + 7} L ${bx + 10} ${y + 19}" fill="none" stroke="#4F6D45" stroke-width="2.6" stroke-linecap="square" />
          <path d="M ${bx - 6} ${y + 21} L ${bx} ${y + 14} L ${bx + 6} ${y + 21}" fill="none" stroke="#4F6D45" stroke-width="2" stroke-linecap="square" />
          <circle cx="${bx}" cy="${y + 4.5}" r="2" fill="#B23A2E" />
        `;
      }).join('');
      return `
        <rect x="20" y="${y}" width="520" height="26" fill="#F8F1E3" />
        ${motifs}
      `;
    }
    // Golden ochre folk stars (Steaua Ciobanului) with walnut cross-stitches
    const stars = Array.from({ length: 10 }).map((_, i) => {
      const sx = 46 + i * 52;
      const sy = y + 13;
      return `
        <path d="M ${sx - 9} ${sy} L ${sx + 9} ${sy} M ${sx} ${sy - 9} L ${sx} ${sy + 9} M ${sx - 6} ${sy - 6} L ${sx + 6} ${sy + 6} M ${sx + 6} ${sy - 6} L ${sx - 6} ${sy + 6}" stroke="#C8902E" stroke-width="2.2" stroke-linecap="round" />
        <circle cx="${sx}" cy="${sy}" r="2.6" fill="#B23A2E" />
        <path d="M ${sx + 23} ${sy - 3} L ${sx + 29} ${sy + 3} M ${sx + 29} ${sy - 3} L ${sx + 23} ${sy + 3}" stroke="#5C3D2E" stroke-width="1.8" />
      `;
    }).join('');
    return `
      <rect x="20" y="${y}" width="520" height="26" fill="#F4EAD4" />
      ${stars}
    `;
  }

  private renderLoomTapestry(rows: number): string {
    const maxRows = 12;
    const bandH = 26;
    const rugTop = 36;
    const selvedgeH = 10;
    const wovenH = rows * bandH;
    const unwovenRows = Math.max(2, Math.min(4, maxRows - rows));
    const unwovenH = rows < maxRows ? unwovenRows * 16 : 0;
    const rugBottom = rugTop + selvedgeH + wovenH + unwovenH + selvedgeH;
    const totalH = rugBottom + 36;

    const warpLines = Array.from({ length: 34 }).map((_, i) => {
      const x = 30 + i * 15.1;
      return `<line x1="${x.toFixed(1)}" y1="22" x2="${x.toFixed(1)}" y2="${totalH - 22}" stroke="#CBB99B" stroke-width="1.3" stroke-dasharray="2 2" />`;
    }).join('');

    const topFringe = Array.from({ length: 34 }).map((_, i) => {
      const x = 30 + i * 15.1;
      return `<line x1="${x.toFixed(1)}" y1="22" x2="${x.toFixed(1)}" y2="${rugTop}" stroke="#A68B6B" stroke-width="2" stroke-linecap="round" />`;
    }).join('');

    const bottomFringe = Array.from({ length: 34 }).map((_, i) => {
      const x = 30 + i * 15.1;
      return `<line x1="${x.toFixed(1)}" y1="${rugBottom}" x2="${x.toFixed(1)}" y2="${totalH - 22}" stroke="#A68B6B" stroke-width="2" stroke-linecap="round" />`;
    }).join('');

    const wovenBands = Array.from({ length: rows })
      .map((_, r) => this.renderWovenBand(r, rugTop + selvedgeH + r * bandH))
      .join('');

    const nextRowCue = rows < maxRows
      ? `
        <rect x="20" y="${rugTop + selvedgeH + wovenH}" width="520" height="${unwovenH}" fill="#FCF8EF" opacity="0.65" />
        <line x1="20" y1="${rugTop + selvedgeH + wovenH}" x2="540" y2="${rugTop + selvedgeH + wovenH}" stroke="#C8902E" stroke-width="2" stroke-dasharray="6 4" />
        <text x="280" y="${rugTop + selvedgeH + wovenH + unwovenH / 2 + 4}" text-anchor="middle" font-family="Georgia, serif" font-size="11.5" font-style="italic" fill="#8C735B">
          Fire pregătite pe război · mai adaugă cusături ca să crească covorul!
        </text>
      `
      : '';

    return `
      <div style="background: linear-gradient(180deg, #FDF9F0 0%, #F7EFE0 100%); border: 2px solid var(--linen-dark); border-radius: 16px; padding: 16px 18px; max-width: 620px; margin: 0 auto; box-shadow: inset 0 1px 0 rgba(255,255,255,0.8), 0 6px 18px rgba(62, 42, 30, 0.08);">
        <svg viewBox="0 0 560 ${totalH}" width="100%" style="display: block; height: auto;" role="img" aria-label="Covor românesc țesut pe război cu ${rows} benzi tradiționale">
          <defs>
            <linearGradient id="walnutBeam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#8B5E3C" />
              <stop offset="45%" stop-color="#5C3D2E" />
              <stop offset="100%" stop-color="#3E271C" />
            </linearGradient>
            <linearGradient id="brassCap" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#E8C266" />
              <stop offset="100%" stop-color="#B88622" />
            </linearGradient>
          </defs>

          <!-- Vertical wooden loom side posts -->
          <rect x="8" y="10" width="8" height="${totalH - 20}" rx="4" fill="#6E4A35" />
          <rect x="544" y="10" width="8" height="${totalH - 20}" rx="4" fill="#6E4A35" />

          <!-- Linen warp threads & fringe -->
          ${warpLines}
          ${topFringe}
          ${bottomFringe}

          <!-- Woven Rug Body with subtle shadow -->
          <rect x="20" y="${rugTop}" width="520" height="${rugBottom - rugTop}" rx="3" fill="#FAF3E3" stroke="#5C3D2E" stroke-width="2" />

          <!-- Top & Bottom Crimson/Ochre Selvedge (Chenar) -->
          <rect x="20" y="${rugTop}" width="520" height="${selvedgeH}" fill="#7E2A22" />
          <line x1="20" y1="${rugTop + 5}" x2="540" y2="${rugTop + 5}" stroke="#E3B963" stroke-width="1.5" stroke-dasharray="4 4" />

          ${wovenBands}
          ${nextRowCue}

          <rect x="20" y="${rugBottom - selvedgeH}" width="520" height="${selvedgeH}" fill="#7E2A22" />
          <line x1="20" y1="${rugBottom - 5}" x2="540" y2="${rugBottom - 5}" stroke="#E3B963" stroke-width="1.5" stroke-dasharray="4 4" />

          <!-- Side red embroidery selvedge trim -->
          <line x1="23" y1="${rugTop}" x2="23" y2="${rugBottom}" stroke="#B23A2E" stroke-width="2" />
          <line x1="537" y1="${rugTop}" x2="537" y2="${rugBottom}" stroke="#B23A2E" stroke-width="2" />

          <!-- Top Wooden Loom Beam -->
          <rect x="4" y="10" width="552" height="14" rx="7" fill="url(#walnutBeam)" />
          <rect x="2" y="12" width="12" height="10" rx="3" fill="url(#brassCap)" />
          <rect x="546" y="12" width="12" height="10" rx="3" fill="url(#brassCap)" />

          <!-- Bottom Wooden Loom Beam -->
          <rect x="4" y="${totalH - 24}" width="552" height="14" rx="7" fill="url(#walnutBeam)" />
          <rect x="2" y="${totalH - 22}" width="12" height="10" rx="3" fill="url(#brassCap)" />
          <rect x="546" y="${totalH - 22}" width="12" height="10" rx="3" fill="url(#brassCap)" />
        </svg>
      </div>
    `;
  }

  render(container: HTMLElement) {
    const rows = Math.min(12, Math.floor(this.totalStitches / 15) + 3);
    const unlockedCount = Math.min(STARTER_MOTIFS.length, Math.floor(this.totalStitches / 20) + 1);
    const spiral = GrammarProficiencyStore.getSpiralState();
    const childName = FamilyAuth.getActiveProfile().name || 'Copil';

    container.innerHTML = `
      <section style="max-width: 740px; margin: 12px auto; background: #FFFDF9; border: 2px solid var(--linen-dark); border-radius: 20px; padding: 26px 28px; box-shadow: 0 8px 28px rgba(62, 42, 30, 0.06); display: flex; flex-direction: column; gap: 22px;">
        
        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; border-bottom: 1px solid var(--linen-dark); padding-bottom: 12px;">
          <div>
            <h2 style="font-family: var(--font-serif); font-size: 22px; color: var(--walnut); margin: 0; display: inline-flex; align-items: center; gap: 8px;">
              ${folkIcon('loom', 22)} Covorul lui ${escapeHtml(childName)}
            </h2>
            <p style="font-size: 13px; color: #7C6A58; margin: 2px 0 0 0;">
              Fiecare lecție învățată adaugă fire și motive tradiționale în covorul tău!
            </p>
          </div>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="background: var(--linen-card); border: 1px solid var(--linen-dark); border-radius: 999px; padding: 5px 12px; font-size: 12px; font-weight: 800; color: var(--walnut); display: inline-flex; align-items: center; gap: 5px;">
              ${folkIcon('star', 15)} Lecții: ${spiral.masteredNuggets.length} / ${CUMULATIVE_NUGGET_LADDER.length}
            </span>
            <span style="background: #FFFDF0; border: 1.5px solid var(--gold-bell); border-radius: 999px; padding: 5px 12px; font-size: 12px; font-weight: 800; color: #8A5A00; display: inline-flex; align-items: center; gap: 5px;">
              ${folkIcon('stitch', 15)} ${this.totalStitches} cusături
            </span>
          </div>
        </div>

        <div style="text-align: center;">
          ${this.renderLoomTapestry(rows)}
        </div>

        <!-- Unlocked Motifs Gallery -->
        <div style="background: var(--linen-card); border-radius: 14px; padding: 18px;">
          <h3 style="font-family: var(--font-serif); font-size: 16px; color: var(--walnut); margin: 0 0 12px 0; display: inline-flex; align-items: center; gap: 7px;">
            ${folkIcon('star', 17)} Motive Tradiționale Deblocate (${unlockedCount} / ${STARTER_MOTIFS.length})
          </h3>

          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(145px, 1fr)); gap: 12px;">
            ${STARTER_MOTIFS.map((motif, idx) => {
              const isUnlocked = idx < unlockedCount;
              return `
                <div class="motif-card" data-motif="${motif.id}" style="background: ${isUnlocked ? '#FFF' : 'rgba(255,255,255,0.55)'}; border: 1.5px solid ${isUnlocked ? 'var(--walnut)' : 'var(--linen-dark)'}; border-radius: 10px; padding: 10px; text-align: center; cursor: ${isUnlocked ? 'pointer' : 'default'}; opacity: ${isUnlocked ? 1 : 0.72};">
                  <div style="min-height: 76px; display: flex; align-items: center; justify-content: center; margin-bottom: 6px;">
                    ${isUnlocked ? renderMotifSVG(motif, 6) : folkIcon('lock', 26)}
                  </div>
                  <div style="font-family: var(--font-serif); font-size: 13px; font-weight: bold; color: var(--walnut); margin-bottom: 2px;">
                    ${motif.nameRo}
                  </div>
                  <div style="font-size: 11px; color: #6E6259; line-height: 1.3;">
                    ${isUnlocked ? motif.description : `La ${(idx + 1) * 20} cusături`}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Lada de Zestre (Folk Badges & Collectibles FR-REW-003) -->
        <div style="background: var(--linen-card); border-radius: 14px; padding: 18px;">
          <h3 style="font-family: var(--font-serif); font-size: 16px; color: var(--walnut); margin: 0 0 10px 0; display: inline-flex; align-items: center; gap: 7px;">
            ${folkIcon('spark', 17)} Lada de Zestre
          </h3>

          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(145px, 1fr)); gap: 10px;">
            ${FOLK_BADGES.map((b) => {
              const isEarned = this.totalStitches >= b.requiredStitches;
              return `
                <div class="badge-card" data-badge="${b.title}" style="background: ${isEarned ? '#FFF' : 'rgba(255,255,255,0.55)'}; border: 1.5px solid ${isEarned ? 'var(--gold-bell)' : 'var(--linen-dark)'}; border-radius: 10px; padding: 10px 8px; text-align: center; cursor: ${isEarned ? 'pointer' : 'default'}; opacity: ${isEarned ? 1 : 0.72};">
                  <div style="min-height: 36px; display: flex; align-items: center; justify-content: center; margin-bottom: 4px;">
                    ${isEarned ? b.icon : folkIcon('lock', 22)}
                  </div>
                  <div style="font-family: var(--font-serif); font-size: 13px; font-weight: bold; color: var(--walnut); margin-bottom: 2px;">
                    ${b.title}
                  </div>
                  <div style="font-size: 11px; color: #6E6259;">
                    ${isEarned ? b.desc : `La ${b.requiredStitches} cusături`}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </section>
    `;

    this.bindEvents(container);
  }

  private bindEvents(container: HTMLElement) {
    container.querySelectorAll('.motif-card').forEach((card) => {
      card.addEventListener('click', () => {
        sound.playBrassBell();
      });
    });

    container.querySelectorAll('.badge-card').forEach((card) => {
      card.addEventListener('click', () => {
        sound.playBrassBell();
      });
    });
  }

  public destroy(): void {}
}

export interface FolkBadge {
  id: string;
  icon: string;
  title: string;
  desc: string;
  requiredStitches: number;
}

export const FOLK_BADGES: FolkBadge[] = [
  { id: 'pastor', icon: folkIcon('lamb', 26), title: 'Păstorul Cuvintelor', desc: 'Prima sesiune în satul românesc', requiredStitches: 10 },
  { id: 'mester', icon: folkIcon('loom', 26), title: 'Meșterul Țesător', desc: 'Primul motiv tradițional descifrat', requiredStitches: 20 },
  { id: 'vanator', icon: folkIcon('eagle', 26), title: 'Vânătorul Iscusit', desc: 'Englezisme vânate și înlocuite', requiredStitches: 40 },
  { id: 'podar', icon: folkIcon('bridge', 26), title: 'Meșterul Podului', desc: 'Stăpânirea formelor „casa bunicii”', requiredStitches: 60 },
  { id: 'clitic', icon: folkIcon('mountain', 26), title: 'Ecoul Carpaților', desc: 'Dublarea pronumelor cu «pe»', requiredStitches: 80 },
  { id: 'boier', icon: folkIcon('star', 26), title: 'Meșterul vorbelor curate', desc: 'Peste 100 de cusături pe covor', requiredStitches: 100 },
];
