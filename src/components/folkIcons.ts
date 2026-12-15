// src/components/folkIcons.ts — Warm hand-drawn Romanian folk-art SVG icon set
// Replaces inconsistent OS emojis and Windows text-code flags with cohesive storybook SVGs.

export type FolkIconName =
  | 'lamb'
  | 'map'
  | 'book'
  | 'loom'
  | 'games'
  | 'lock'
  | 'bell'
  | 'stitch'
  | 'spark'
  | 'bridge'
  | 'mill'
  | 'mountain'
  | 'basket'
  | 'stones'
  | 'eagle'
  | 'well'
  | 'scales'
  | 'palette'
  | 'noun'
  | 'adj'
  | 'verb'
  | 'pronoun'
  | 'numeral'
  | 'sentence'
  | 'detector'
  | 'calendar'
  | 'speaker'
  | 'chat'
  | 'puzzle'
  | 'star'
  | 'compass';

const PATHS: Record<FolkIconName, string> = {
  // Miorița curly lamb silhouette with brass bell
  lamb: `
    <circle cx="12" cy="12" r="6.5" fill="#FFFDF7" stroke="#3E2A1E" stroke-width="1.6"/>
    <ellipse cx="12" cy="12.5" rx="3.4" ry="3.8" fill="#5D5855" stroke="#3E2A1E" stroke-width="1.4"/>
    <path d="M5.6 10.5c-1.5-.3-2.6.2-3 1 .8.9 1.9 1.2 3.1.9M18.4 10.5c1.5-.3 2.6.2 3 1-.8.9-1.9 1.2-3.1.9" fill="#6E6864" stroke="#3E2A1E" stroke-width="1.3" stroke-linecap="round"/>
    <circle cx="10.7" cy="11.7" r=".7" fill="#FFFDF7"/><circle cx="13.3" cy="11.7" r=".7" fill="#FFFDF7"/>
    <path d="M9 16.5c1.8 1 4.2 1 6 0" stroke="#B23A2E" stroke-width="2" stroke-linecap="round"/>
    <path d="M10.8 17.5h2.4l.6 2.5h-3.6z" fill="#D4A017" stroke="#3E2A1E" stroke-width="1.2" stroke-linejoin="round"/>
  `,
  // Folded storybook parchment map
  map: `
    <path d="M3 6.2L8.8 4l6.4 2.2L21 4v13.8L15.2 20l-6.4-2.2L3 20V6.2z" fill="#FAF0DA" stroke="#3E2A1E" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M8.8 4v13.8M15.2 6.2V20" stroke="#A68B72" stroke-width="1.3"/>
    <path d="M5.5 14l2-3 2.5 2 3-4 2.5 3" stroke="#4F6D45" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="17.8" cy="10.5" r="1.5" fill="#B23A2E"/>
  `,
  // Folk embroidered grammar book
  book: `
    <path d="M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v16.5H7A2.5 2.5 0 0 0 4.5 22V5.5z" fill="#FDF5E6" stroke="#3E2A1E" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M4.5 19.5A2.5 2.5 0 0 1 7 17h12.5" stroke="#3E2A1E" stroke-width="1.5"/>
    <path d="M12.5 7l2.2 2.5-2.2 2.5-2.2-2.5z" fill="#B23A2E" stroke="#3E2A1E" stroke-width="1.1"/>
    <path d="M8.5 14h8" stroke="#2F5D8A" stroke-width="1.5" stroke-linecap="round"/>
  `,
  // Woven Romanian loom & spool
  loom: `
    <rect x="4" y="4" width="16" height="16" rx="2.5" fill="#FAF0DA" stroke="#3E2A1E" stroke-width="1.6"/>
    <path d="M4 8.5h16M4 12.5h16M4 16h16" stroke="#D7C4A8" stroke-width="1.1"/>
    <path d="M6.5 8.5l2 2 2-2 2 2 2-2 2 2" stroke="#B23A2E" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M6.5 14l2-2 2 2 2-2 2 2 2-2" stroke="#2F5D8A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  `,
  // Eight-pointed folk star for subject games
  games: `
    <path d="M12 3l2.2 5.4L20 9l-4.5 3.6 1.5 5.8L12 15.2 7 18.4l1.5-5.8L4 9l5.8-.6z" fill="#F6D88C" stroke="#3E2A1E" stroke-width="1.5" stroke-linejoin="round"/>
    <circle cx="12" cy="11.8" r="2" fill="#B23A2E"/>
  `,
  // Warm brass padlock for Parent Zone
  lock: `
    <path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3" fill="none" stroke="#3E2A1E" stroke-width="1.7" stroke-linecap="round"/>
    <rect x="5" y="11" width="14" height="9.5" rx="2.5" fill="#F2D184" stroke="#3E2A1E" stroke-width="1.6"/>
    <circle cx="12" cy="15.2" r="1.4" fill="#3E2A1E"/>
    <path d="M12 16.5v1.8" stroke="#3E2A1E" stroke-width="1.5" stroke-linecap="round"/>
  `,
  // Miorița's golden brass bell
  bell: `
    <path d="M12 4a5 5 0 0 0-5 5v3.5L5.2 16h13.6L17 12.5V9a5 5 0 0 0-5-5z" fill="#F2C85B" stroke="#3E2A1E" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M9.5 16a2.5 2.5 0 0 0 5 0" fill="#D4A017" stroke="#3E2A1E" stroke-width="1.5"/>
    <circle cx="12" cy="3.2" r="1.1" fill="#B23A2E"/>
  `,
  // Cross-stitch embroidery diamond
  stitch: `
    <path d="M12 3.5L20.5 12 12 20.5 3.5 12z" fill="#FDF2E9" stroke="#B23A2E" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M12 7.5L16.5 12 12 16.5 7.5 12z" fill="#D4A017" stroke="#3E2A1E" stroke-width="1.2"/>
    <path d="M9 4.5l1.5 1.5M15 4.5L13.5 6M9 19.5l1.5-1.5M15 19.5L13.5 18" stroke="#2F5D8A" stroke-width="1.4" stroke-linecap="round"/>
  `,
  // Lightning quest spark
  spark: `
    <path d="M13 2.8L5.5 13h5.5l-1 8.2L18.5 11H13z" fill="#F2C85B" stroke="#3E2A1E" stroke-width="1.6" stroke-linejoin="round"/>
  `,
  // Wooden village footbridge
  bridge: `
    <path d="M3 15c3-4 15-4 18 0" fill="none" stroke="#6E472B" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M4 11.5c3-3 13-3 16 0" fill="none" stroke="#8C5E3C" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M6.5 10.5v4.5M12 9.5v4M17.5 10.5v4.5" stroke="#3E2A1E" stroke-width="1.4"/>
    <path d="M3 18.5c2.5-1.2 4.5 1.2 7 0s4.5 1.2 7 0 3.5 0 4 0" fill="none" stroke="#2F5D8A" stroke-width="1.6" stroke-linecap="round"/>
  `,
  // Wooden watermill wheel
  mill: `
    <circle cx="12" cy="12" r="7.5" fill="#F5E1BE" stroke="#6E472B" stroke-width="1.8"/>
    <circle cx="12" cy="12" r="2.2" fill="#D4A017" stroke="#3E2A1E" stroke-width="1.3"/>
    <path d="M12 4.5v15M4.5 12h15M6.7 6.7l10.6 10.6M17.3 6.7L6.7 17.3" stroke="#6E472B" stroke-width="1.4"/>
  `,
  // Carpathian peaks
  mountain: `
    <path d="M2.5 19L9 6.5l4.2 7L16.5 9 21.5 19z" fill="#89A87E" stroke="#3E2A1E" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M7.2 10l1.8-3.5 1.9 3.2-1.8 1-1.9-.7zM15.2 11.6L16.5 9l1.6 2.8-1.5.7z" fill="#FFFDF9"/>
  `,
  // Orchard apple basket
  basket: `
    <path d="M7 10.5a5 5 0 0 1 10 0" fill="none" stroke="#6E472B" stroke-width="1.7"/>
    <path d="M4.5 10.5h15l-1.8 8.2a1.8 1.8 0 0 1-1.8 1.3H8.1a1.8 1.8 0 0 1-1.8-1.3z" fill="#E3B778" stroke="#3E2A1E" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="9.5" cy="9.5" r="2" fill="#B23A2E" stroke="#3E2A1E" stroke-width="1.1"/>
    <circle cx="14.2" cy="9.5" r="2" fill="#C8902E" stroke="#3E2A1E" stroke-width="1.1"/>
    <path d="M5.5 14.5h13" stroke="#8C5E3C" stroke-width="1.2"/>
  `,
  // Stepping stones path
  stones: `
    <ellipse cx="7.5" cy="16.5" rx="4.2" ry="2.6" fill="#C9D6BE" stroke="#3E2A1E" stroke-width="1.5"/>
    <ellipse cx="16.5" cy="12" rx="4" ry="2.4" fill="#E4DCCB" stroke="#3E2A1E" stroke-width="1.5"/>
    <ellipse cx="9.5" cy="7.5" rx="3.4" ry="2.1" fill="#C9D6BE" stroke="#3E2A1E" stroke-width="1.5"/>
  `,
  // Mountain eagle crest
  eagle: `
    <path d="M3 10c3-2.5 6-2 9 1 3-3 6-3.5 9-1-1.5 3.5-4.5 5-9 5s-7.5-1.5-9-5z" fill="#467199" stroke="#3E2A1E" stroke-width="1.5" stroke-linejoin="round"/>
    <circle cx="12" cy="9.2" r="2.2" fill="#FAF0DA" stroke="#3E2A1E" stroke-width="1.4"/>
    <path d="M12 15v4M10 18.5h4" stroke="#D4A017" stroke-width="1.6" stroke-linecap="round"/>
  `,
  // Village wooden bucket well
  well: `
    <path d="M7.5 8.5a4.5 4.5 0 0 1 9 0" fill="none" stroke="#3E2A1E" stroke-width="1.5"/>
    <path d="M6 9h12l-1.4 9.5a1.5 1.5 0 0 1-1.5 1.3H8.9a1.5 1.5 0 0 1-1.5-1.3z" fill="#B5D3E7" stroke="#3E2A1E" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M6.8 13.5h10.4" stroke="#2F5D8A" stroke-width="1.5"/>
  `,
  // Brass market scales
  scales: `
    <path d="M12 4v15M6 19h12M5 8h14" stroke="#3E2A1E" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M5 8l-2 5h4zM19 8l-2 5h4z" fill="#F2C85B" stroke="#3E2A1E" stroke-width="1.3" stroke-linejoin="round"/>
  `,
  // Folk pottery & color palette
  palette: `
    <path d="M12 4a8 8 0 1 0 0 16c1.5 0 2.2-.8 2.2-1.8 0-.8-.5-1.3-.5-2 0-1 .8-1.6 1.8-1.6h1.6A3.9 3.9 0 0 0 20 10.8C20 7 16.4 4 12 4z" fill="#FAF0DA" stroke="#3E2A1E" stroke-width="1.6"/>
    <circle cx="8.5" cy="9.5" r="1.4" fill="#2F5D8A"/>
    <circle cx="12.5" cy="7.8" r="1.4" fill="#B23A2E"/>
    <circle cx="15.8" cy="10.2" r="1.4" fill="#4F6D45"/>
    <circle cx="8.2" cy="13.8" r="1.4" fill="#D4A017"/>
  `,
  // Grammar colored medallions (Part of Speech)
  noun: `<circle cx="12" cy="12" r="8.5" fill="#2F5D8A" stroke="#3E2A1E" stroke-width="1.5"/><path d="M8.5 14.5l3.5-6 3.5 6z" fill="#FFFDF7"/>`,
  adj: `<circle cx="12" cy="12" r="8.5" fill="#4F6D45" stroke="#3E2A1E" stroke-width="1.5"/><path d="M12 7.2l1.4 3.4 3.6.3-2.7 2.3.8 3.5L12 14.8l-3.1 1.9.8-3.5-2.7-2.3 3.6-.3z" fill="#FFFDF7"/>`,
  verb: `<circle cx="12" cy="12" r="8.5" fill="#B23A2E" stroke="#3E2A1E" stroke-width="1.5"/><path d="M10 8.2l6 3.8-6 3.8z" fill="#FFFDF7"/>`,
  pronoun: `<circle cx="12" cy="12" r="8.5" fill="#D4A017" stroke="#3E2A1E" stroke-width="1.5"/><circle cx="12" cy="9.5" r="2.2" fill="#FFFDF7"/><path d="M8 16c.8-2.2 2.2-3 4-3s3.2.8 4 3" stroke="#FFFDF7" stroke-width="1.8" stroke-linecap="round" fill="none"/>`,
  numeral: `<circle cx="12" cy="12" r="8.5" fill="#7A4988" stroke="#3E2A1E" stroke-width="1.5"/><path d="M9.5 8.5v7M14.5 8.5v7M8 10.5h8M8 13.5h8" stroke="#FFFDF7" stroke-width="1.5" stroke-linecap="round"/>`,
  sentence: `<circle cx="12" cy="12" r="8.5" fill="#6E472B" stroke="#3E2A1E" stroke-width="1.5"/><path d="M7.5 12h9M13.5 8.5L17 12l-3.5 3.5" stroke="#FFFDF7" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  detector: `
    <circle cx="10.5" cy="10.5" r="6" fill="#FFF8E6" stroke="#3E2A1E" stroke-width="1.7"/>
    <path d="M15 15l4.8 4.8" stroke="#3E2A1E" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M8.5 10.5h4M10.5 8.5v4" stroke="#C8902E" stroke-width="1.6" stroke-linecap="round"/>
  `,
  calendar: `
    <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" fill="#FFFDF7" stroke="#3E2A1E" stroke-width="1.6"/>
    <path d="M4 10h16M8.5 3.5v3.5M15.5 3.5v3.5" stroke="#3E2A1E" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="7.5" y="13" width="3.5" height="3.5" rx=".8" fill="#D4A017"/>
  `,
  speaker: `
    <path d="M4.5 9.5h3.5l4.5-3.8v12.6L8 14.5H4.5z" fill="#D4A017" stroke="#3E2A1E" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M15.5 9.2a4 4 0 0 1 0 5.6M18 6.8a7.2 7.2 0 0 1 0 10.4" fill="none" stroke="#3E2A1E" stroke-width="1.5" stroke-linecap="round"/>
  `,
  chat: `
    <path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 17 16H10l-4 3.5V16H7a2.5 2.5 0 0 1-2.5-2.5z" fill="#FFFDF7" stroke="#3E2A1E" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="9.2" cy="10" r="1" fill="#B23A2E"/><circle cx="12" cy="10" r="1" fill="#D4A017"/><circle cx="14.8" cy="10" r="1" fill="#2F5D8A"/>
  `,
  puzzle: `
    <path d="M6 6h4.2a1.8 1.8 0 1 1 3.6 0H18v4.2a1.8 1.8 0 1 1 0 3.6V18H6v-4.2a1.8 1.8 0 1 0 0-3.6z" fill="#E6F2E1" stroke="#3E2A1E" stroke-width="1.5" stroke-linejoin="round"/>
  `,
  star: `
    <path d="M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.5l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" fill="#F2C85B" stroke="#3E2A1E" stroke-width="1.5" stroke-linejoin="round"/>
  `,
  // Brass Carpathian compass & B1 level dial
  compass: `
    <circle cx="12" cy="12" r="8.5" fill="#FAF0DA" stroke="#3E2A1E" stroke-width="1.6"/>
    <circle cx="12" cy="12" r="6.2" fill="#FFFDF7" stroke="#A68B72" stroke-width="1.1"/>
    <path d="M15.6 8.4l-2 5.2-5.2 2 2-5.2z" fill="#B23A2E" stroke="#3E2A1E" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="1.3" fill="#D4A017" stroke="#3E2A1E" stroke-width="1"/>
  `,
};

export function folkIcon(name: FolkIconName, size = 20): string {
  const body = PATHS[name] || PATHS.star;
  return `<svg class="folk-icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="display:inline-block; vertical-align:middle; flex-shrink:0;">${body}</svg>`;
}

/** Crisp inline UK flag pill (avoids broken "GB" letters on Windows) */
export function flagGB(size = 18): string {
  const h = Math.round(size * 0.7);
  return `<svg class="folk-flag" width="${size}" height="${h}" viewBox="0 0 24 16" aria-label="English" style="display:inline-block; vertical-align:-2px; border-radius:3px; box-shadow:0 0 0 1px rgba(62,42,30,0.18); flex-shrink:0;">
    <rect width="24" height="16" fill="#1F4A8A"/>
    <path d="M0 0l24 16M24 0L0 16" stroke="#FFF" stroke-width="3.2"/>
    <path d="M0 0l24 16M24 0L0 16" stroke="#C82829" stroke-width="1.5"/>
    <path d="M12 0v16M0 8h24" stroke="#FFF" stroke-width="4.5"/>
    <path d="M12 0v16M0 8h24" stroke="#C82829" stroke-width="2.5"/>
  </svg>`;
}

/** Crisp inline Romanian tricolor flag pill (avoids broken "RO" letters on Windows) */
export function flagRO(size = 18): string {
  const h = Math.round(size * 0.7);
  return `<svg class="folk-flag" width="${size}" height="${h}" viewBox="0 0 24 16" aria-label="Română" style="display:inline-block; vertical-align:-2px; border-radius:3px; box-shadow:0 0 0 1px rgba(62,42,30,0.18); flex-shrink:0;">
    <rect width="8" height="16" fill="#1E4B94"/>
    <rect x="8" width="8" height="16" fill="#F2C63B"/>
    <rect x="16" width="8" height="16" fill="#C42B2B"/>
  </svg>`;
}

/** Replaces raw GB/RO emoji sequences in already-escaped/clean HTML strings with crisp inline SVG flags */
export function replaceFlagEmojisWithSvg(html: string): string {
  return html
    .replace(/🇬🇧/g, flagGB(17))
    .replace(/🇷🇴/g, flagRO(17));
}
