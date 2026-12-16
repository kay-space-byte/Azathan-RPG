export type IconName =
  | 'compass'
  | 'book'
  | 'archive'
  | 'shield'
  | 'sword'
  | 'backpack'
  | 'scroll'
  | 'flag'
  | 'users'
  | 'map'
  | 'sparkles'
  | 'plug'
  | 'menu'
  | 'close'
  | 'eye'
  | 'lock'
  | 'check';

const ICON_PATHS: Record<IconName, string> = {
  compass:
    '<circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5a2.5 2.5 0 0 0-2.5 2.5V5.5z"/><path d="M6.5 15H20"/>',
  archive:
    '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 12h4"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/>',
  sword:
    '<path d="M14.5 3.5L20.5 9.5 10 20H4v-6L14.5 3.5z"/><path d="M12 6l6 6"/>',
  backpack:
    '<path d="M6 10a6 6 0 0 1 12 0v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-9z"/><path d="M9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1"/><path d="M9 13h6"/>',
  scroll:
    '<path d="M8 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z"/><path d="M9 9h8"/><path d="M9 13h6"/>',
  flag: '<path d="M5 21V4"/><path d="M5 5h11l-1.5 4L16 13H5"/>',
  users:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 4.13a3 3 0 0 1 0 5.74"/>',
  map: '<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>',
  sparkles:
    '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3z"/><path d="M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z"/>',
  plug: '<path d="M9 7V3"/><path d="M15 7V3"/><path d="M7 7h10v4a5 5 0 0 1-10 0V7z"/><path d="M12 16v5"/>',
  menu: '<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>',
  close: '<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  check: '<polyline points="5 12 10 17 19 8"/>'
};

export function renderIcon(name: IconName, size = 16): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]}</svg>`;
}

/**
 * Emblema vetorial inspirado na identidade cromática de Azathan:
 * grafite, azul oceânico cartográfico, aro dourado e núcleo violeta arcano.
 */
export function renderAzathanEmblem(size = 40): string {
  const idSuffix = size;
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="azOcean-${idSuffix}" cx="45%" cy="40%" r="65%">
          <stop offset="0%" stop-color="#478DB5" />
          <stop offset="55%" stop-color="#24618A" />
          <stop offset="100%" stop-color="#173B59" />
        </radialGradient>
        <linearGradient id="azGold-${idSuffix}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#F3D17B" />
          <stop offset="52%" stop-color="#D5A443" />
          <stop offset="100%" stop-color="#A66B2E" />
        </linearGradient>
        <radialGradient id="azViolet-${idSuffix}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#D094F0" />
          <stop offset="48%" stop-color="#963BC4" />
          <stop offset="100%" stop-color="#63218D" stop-opacity="0.2" />
        </radialGradient>
      </defs>

      <!-- Cantoneiras douradas discretas -->
      <path d="M18 18h14l-14 14V18zM102 18H88l14 14V18zM18 102h14l-14-14v14zM102 102H88l14-14v14z" fill="url(#azGold-${idSuffix})" opacity="0.72" />

      <!-- Orbe oceânico -->
      <circle cx="60" cy="60" r="46" fill="url(#azOcean-${idSuffix})" />

      <!-- Linhas cartográficas sutis -->
      <path d="M22 48c10-6 18-3 24 4s14 5 22-2 16-8 26-2" stroke="#F3D17B" stroke-opacity="0.32" stroke-width="1.3" fill="none" />
      <path d="M24 76c14-4 22 4 34 2s20-10 35-4" stroke="#F3D17B" stroke-opacity="0.26" stroke-width="1.2" fill="none" />

      <!-- Vórtices arcanos em violeta -->
      <circle cx="60" cy="61" r="14" fill="url(#azViolet-${idSuffix})" />
      <circle cx="88" cy="62" r="9" fill="url(#azViolet-${idSuffix})" opacity="0.85" />

      <!-- Aro dourado -->
      <circle cx="60" cy="60" r="46" stroke="url(#azGold-${idSuffix})" stroke-width="4.5" />
      <circle cx="60" cy="60" r="41" stroke="#101114" stroke-opacity="0.5" stroke-width="1.2" />

      <!-- Monograma A esculpido -->
      <path d="M60 24L38 89h11l5-15h12l5 15h11L60 24zm-2.5 39L60 44l2.5 19h-5z" fill="url(#azGold-${idSuffix})" stroke="#101114" stroke-width="1.5" stroke-linejoin="round" />
    </svg>
  `;
}
