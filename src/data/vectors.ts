import lucideIconsJson from '@iconify-json/lucide/icons.json';

export type OfflineVectorCategory =
  | 'Illustrations'
  | 'Animals'
  | 'Hands & Gestures'
  | 'Hearts & Love'
  | 'Paint & Textures'
  | 'People & Characters'
  | 'Nature & Botanical'
  | 'Food & Drinks'
  | 'Business'
  | 'Tech'
  | 'Media'
  | 'Travel'
  | 'Holidays & Events'
  | 'Simple Icons'
  | 'Badges'
  | 'Abstract'
  | 'Frames'
  | 'Stickers'
  | 'Arrows'
  | 'Shapes & UI';

export const OFFLINE_VECTOR_CATEGORIES: Array<'All' | OfflineVectorCategory> = [
  'All',
  'Illustrations',
  'Animals',
  'Hands & Gestures',
  'Hearts & Love',
  'Paint & Textures',
  'People & Characters',
  'Nature & Botanical',
  'Food & Drinks',
  'Business',
  'Tech',
  'Media',
  'Travel',
  'Holidays & Events',
  'Simple Icons',
  'Badges',
  'Abstract',
  'Frames',
  'Stickers',
  'Arrows',
  'Shapes & UI',
];

export interface OfflineVectorAsset {
  id: string;
  title: string;
  category: OfflineVectorCategory;
  svgMarkup: string;
  isIllustration?: boolean;
  keywords?: string;
}

interface IconifyJsonEntry {
  body: string;
  width?: number;
  height?: number;
  hidden?: boolean;
}

interface IconifyJsonCollection {
  width?: number;
  height?: number;
  icons: Record<string, IconifyJsonEntry>;
}

interface UndrawPackEntry {
  s: string;
  t: string;
  k: string;
  g: string;
}

interface GenericPackEntry {
  id: string;
  title: string;
  cat: OfflineVectorCategory;
  kw: string;
  svg: string;
}

function unwrapJson<T>(mod: unknown): T {
  if (mod && typeof mod === 'object' && 'default' in mod) {
    return (mod as { default: T }).default;
  }
  return mod as T;
}

const HANDCRAFTED_MULTI_COLOR_ASSETS: OfflineVectorAsset[] = [
  {
    id: 'vec-mountain-sun',
    title: 'Alpine Horizon',
    category: 'Illustrations',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <circle cx="172" cy="68" r="32" fill="#F59E0B"/>
      <path d="M18 192L88 86L138 152L174 108L222 192H18Z" fill="#2563EB"/>
      <path d="M88 86L114 122L94 134L74 114L88 86Z" fill="#EFF6FF"/>
      <path d="M18 192H222" stroke="#0F172A" stroke-width="8" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'vec-botanical-leaf',
    title: 'Botanical Branch',
    category: 'Nature & Botanical',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M50 205C85 155 130 100 192 36" stroke="#065F46" stroke-width="8" stroke-linecap="round"/>
      <path d="M84 156C50 142 36 106 58 76C90 92 104 122 84 156Z" fill="#10B981"/>
      <path d="M126 112C158 106 190 120 196 154C160 158 134 142 126 112Z" fill="#059669"/>
      <path d="M138 92C116 64 116 32 146 18C166 42 164 74 138 92Z" fill="#34D399"/>
      <path d="M168 62C194 56 218 66 224 94C196 98 176 86 168 62Z" fill="#047857"/>
    </svg>`,
  },
  {
    id: 'vec-megaphone',
    title: 'Announcement Megaphone',
    category: 'Media',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M46 104L172 48V176L46 132V104Z" fill="#2563EB"/>
      <rect x="28" y="98" width="24" height="40" rx="8" fill="#0F172A"/>
      <path d="M68 138L84 192H62L48 134" fill="#1E293B"/>
      <path d="M188 92L214 78M192 114H222M188 136L214 150" stroke="#F59E0B" stroke-width="10" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'vec-coffee-cup',
    title: 'Studio Espresso',
    category: 'Food & Drinks',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M52 88H166V154C166 182 142 202 109 202C76 202 52 182 52 154V88Z" fill="#0F172A"/>
      <path d="M166 104H186C198 104 206 114 206 126C206 138 198 148 186 148H166" stroke="#0F172A" stroke-width="12"/>
      <path d="M84 64C84 48 98 44 96 28M112 64C112 48 126 44 124 28M140 64C140 48 154 44 152 28" stroke="#EA580C" stroke-width="8" stroke-linecap="round"/>
      <rect x="40" y="202" width="142" height="14" rx="7" fill="#CBD5E1"/>
    </svg>`,
  },
  {
    id: 'vec-camera-lens',
    title: 'Retro Camera',
    category: 'Media',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <rect x="24" y="64" width="192" height="132" rx="24" fill="#1E293B"/>
      <path d="M76 64L92 38H148L164 64H76Z" fill="#334155"/>
      <circle cx="120" cy="130" r="44" fill="#F8FAFC"/>
      <circle cx="120" cy="130" r="28" fill="#2563EB"/>
      <circle cx="110" cy="120" r="8" fill="#BAE6FD"/>
      <circle cx="184" cy="92" r="10" fill="#F59E0B"/>
    </svg>`,
  },
  {
    id: 'vec-rocket-launch',
    title: 'Launch Rocket',
    category: 'Tech',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M120 22C156 58 172 104 166 154H74C68 104 84 58 120 22Z" fill="#2563EB"/>
      <path d="M74 128L40 166L76 164Z" fill="#1E293B"/>
      <path d="M166 128L200 166L164 164Z" fill="#1E293B"/>
      <circle cx="120" cy="96" r="22" fill="#EFF6FF"/>
      <path d="M98 164L120 218L142 164H98Z" fill="#F59E0B"/>
    </svg>`,
  },
  {
    id: 'vec-sunset-island',
    title: 'Coastal Sunset',
    category: 'Nature & Botanical',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <circle cx="120" cy="124" r="68" fill="#F97316"/>
      <rect x="20" y="138" width="200" height="72" rx="16" fill="#0284C7"/>
      <path d="M40 162H140M96 184H194" stroke="#E0F2FE" stroke-width="8" stroke-linecap="round"/>
      <circle cx="176" cy="54" r="14" fill="#FDE047"/>
    </svg>`,
  },
  {
    id: 'vec-vinyl-record',
    title: 'Studio Vinyl',
    category: 'Media',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <circle cx="120" cy="120" r="98" fill="#0F172A"/>
      <circle cx="120" cy="120" r="72" stroke="#334155" stroke-width="4"/>
      <circle cx="120" cy="120" r="46" stroke="#334155" stroke-width="4"/>
      <circle cx="120" cy="120" r="32" fill="#EC4899"/>
      <circle cx="120" cy="120" r="9" fill="#FFFFFF"/>
    </svg>`,
  },
  {
    id: 'vec-palette-art',
    title: 'Painter Palette',
    category: 'Paint & Textures',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M120 28C66 28 24 68 24 118C24 166 64 206 112 206C128 206 140 194 140 180C140 168 134 160 134 150C134 136 146 128 162 128H184C204 128 216 112 216 92C216 54 172 28 120 28Z" fill="#FEF3C7" stroke="#0F172A" stroke-width="6"/>
      <circle cx="76" cy="96" r="14" fill="#EF4444"/>
      <circle cx="114" cy="68" r="14" fill="#2563EB"/>
      <circle cx="160" cy="78" r="14" fill="#10B981"/>
      <circle cx="76" cy="144" r="14" fill="#F59E0B"/>
    </svg>`,
  },
  {
    id: 'vec-trophy-cup',
    title: 'Award Trophy',
    category: 'Business',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M68 42H172V104C172 134 149 156 120 156C91 156 68 134 68 104V42Z" fill="#F59E0B"/>
      <path d="M68 58H40C40 94 54 112 68 112M172 58H200C200 94 186 112 172 112" stroke="#D97706" stroke-width="10" stroke-linecap="round"/>
      <rect x="108" y="156" width="24" height="34" fill="#D97706"/>
      <rect x="76" y="190" width="88" height="18" rx="6" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: 'vec-desk-workspace',
    title: 'Creator Workspace',
    category: 'Business',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <circle cx="120" cy="116" r="90" fill="#EFF6FF"/>
      <rect x="50" y="68" width="140" height="92" rx="12" fill="#1E293B"/>
      <rect x="60" y="78" width="120" height="72" rx="6" fill="#38BDF8"/>
      <rect x="72" y="92" width="54" height="28" rx="4" fill="#FFFFFF"/>
      <circle cx="152" cy="108" r="16" fill="#F59E0B"/>
      <path d="M36 160H204L214 176H26L36 160Z" fill="#94A3B8"/>
      <rect x="24" y="176" width="192" height="14" rx="7" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: 'vec-potted-monstera',
    title: 'Potted Monstera',
    category: 'Nature & Botanical',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M74 148H166L154 214H86L74 148Z" fill="#EA580C"/>
      <rect x="66" y="138" width="108" height="16" rx="8" fill="#C2410C"/>
      <path d="M120 138V82" stroke="#065F46" stroke-width="8" stroke-linecap="round"/>
      <path d="M120 106C84 106 58 80 62 46C96 42 122 68 120 106Z" fill="#10B981"/>
      <path d="M120 96C156 96 184 68 178 34C144 30 118 58 120 96Z" fill="#059669"/>
      <path d="M120 74C102 44 106 20 124 14C142 22 144 48 120 74Z" fill="#34D399"/>
    </svg>`,
  },
  {
    id: 'vec-desert-cactus',
    title: 'Desert Horizon',
    category: 'Nature & Botanical',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <circle cx="120" cy="116" r="88" fill="#FFEDD5"/>
      <circle cx="156" cy="72" r="24" fill="#F97316"/>
      <path d="M36 168C76 146 156 144 204 170V196H36V168Z" fill="#FDBA74"/>
      <rect x="104" y="72" width="28" height="106" rx="14" fill="#15803D"/>
      <path d="M104 114H84C74 114 68 106 68 96V82" stroke="#16A34A" stroke-width="18" stroke-linecap="round"/>
      <path d="M132 128H154C164 128 170 120 170 110V98" stroke="#16A34A" stroke-width="18" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'vec-podcast-mic',
    title: 'Podcast Studio',
    category: 'Media',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <circle cx="120" cy="120" r="94" fill="#EEF2FF"/>
      <rect x="88" y="42" width="64" height="98" rx="32" fill="#4F46E5"/>
      <path d="M98 74H142M98 94H142M98 114H142" stroke="#A5B4FC" stroke-width="6" stroke-linecap="round"/>
      <path d="M68 114C68 144 91 168 120 168C149 168 172 144 172 114" stroke="#0F172A" stroke-width="10" stroke-linecap="round"/>
      <path d="M120 168V200M88 200H152" stroke="#0F172A" stroke-width="10" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'vec-creative-bulb',
    title: 'Spark Idea',
    category: 'Business',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M120 18V36M44 50L58 64M196 50L182 64M26 118H44M196 118H214" stroke="#F59E0B" stroke-width="10" stroke-linecap="round"/>
      <path d="M120 52C85 52 58 80 58 114C58 136 72 154 88 168V184H152V168C168 154 182 136 182 114C182 80 155 52 120 52Z" fill="#FDE047"/>
      <rect x="92" y="184" width="56" height="16" rx="6" fill="#475569"/>
      <rect x="100" y="204" width="40" height="14" rx="7" fill="#0F172A"/>
      <path d="M106 116L120 100L134 116" stroke="#D97706" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'vec-travel-globe',
    title: 'Global Explorer',
    category: 'Travel',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <circle cx="120" cy="120" r="88" fill="#0EA5E9"/>
      <path d="M72 68C96 64 116 82 106 106C96 126 66 132 54 116C44 102 52 72 72 68Z" fill="#22C55E"/>
      <path d="M138 78C164 76 188 102 182 134C176 164 142 182 124 166C110 152 120 116 122 102C124 88 126 80 138 78Z" fill="#16A34A"/>
      <ellipse cx="120" cy="120" rx="108" ry="34" transform="rotate(-22 120 120)" stroke="#F59E0B" stroke-width="8"/>
      <circle cx="206" cy="84" r="10" fill="#EF4444"/>
    </svg>`,
  },
  {
    id: 'vec-travel-suitcase',
    title: 'Adventure Bag',
    category: 'Travel',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <rect x="92" y="34" width="56" height="36" rx="10" stroke="#0F172A" stroke-width="10"/>
      <rect x="44" y="64" width="152" height="132" rx="22" fill="#2563EB"/>
      <rect x="74" y="64" width="18" height="132" fill="#F59E0B"/>
      <rect x="148" y="64" width="18" height="132" fill="#F59E0B"/>
      <circle cx="120" cy="130" r="20" fill="#FFFFFF"/>
      <circle cx="72" cy="204" r="10" fill="#0F172A"/>
      <circle cx="168" cy="204" r="10" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: 'vec-confetti-party',
    title: 'Celebration Burst',
    category: 'Holidays & Events',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M40 200L92 78L162 148L40 200Z" fill="#F59E0B"/>
      <path d="M92 78L162 148L142 158L82 98L92 78Z" fill="#D97706"/>
      <circle cx="152" cy="52" r="12" fill="#EC4899"/>
      <circle cx="198" cy="108" r="10" fill="#2563EB"/>
      <rect x="172" y="62" width="20" height="10" rx="4" transform="rotate(-35 172 62)" fill="#10B981"/>
      <rect x="122" y="36" width="18" height="9" rx="4" transform="rotate(30 122 36)" fill="#8B5CF6"/>
      <circle cx="186" cy="154" r="8" fill="#EF4444"/>
    </svg>`,
  },
  {
    id: 'vec-retro-boombox',
    title: 'Retro Speaker',
    category: 'Media',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <rect x="52" y="32" width="136" height="176" rx="22" fill="#1E293B"/>
      <circle cx="120" cy="74" r="20" fill="#94A3B8"/>
      <circle cx="120" cy="74" r="8" fill="#0F172A"/>
      <circle cx="120" cy="148" r="44" fill="#334155"/>
      <circle cx="120" cy="148" r="28" fill="#F97316"/>
      <circle cx="120" cy="148" r="12" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: 'vec-mountain-van',
    title: 'Camper Roadtrip',
    category: 'Travel',
    isIllustration: true,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <circle cx="120" cy="120" r="96" fill="#FEF3C7"/>
      <path d="M40 162H200" stroke="#0F172A" stroke-width="6" stroke-linecap="round"/>
      <path d="M46 154V110C46 90 62 76 82 76H158C178 76 194 94 196 116L200 154H46Z" fill="#0D9488"/>
      <path d="M46 118H196V154H46V118Z" fill="#14B8A6"/>
      <rect x="66" y="88" width="38" height="24" rx="6" fill="#E0F2FE"/>
      <rect x="114" y="88" width="44" height="24" rx="6" fill="#E0F2FE"/>
      <circle cx="82" cy="158" r="18" fill="#0F172A"/>
      <circle cx="82" cy="158" r="7" fill="#CBD5E1"/>
      <circle cx="164" cy="158" r="18" fill="#0F172A"/>
      <circle cx="164" cy="158" r="7" fill="#CBD5E1"/>
    </svg>`,
  },
  {
    id: 'vec-burst-seal',
    title: 'Promo Starburst',
    category: 'Badges',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M120 12L144 46L185 33L187 75L226 89L203 125L226 161L187 175L185 217L144 204L120 238L96 204L55 217L53 175L14 161L37 125L14 89L53 75L55 33L96 46L120 12Z" fill="#2563EB"/>
      <circle cx="120" cy="125" r="64" stroke="#FFFFFF" stroke-width="5" stroke-dasharray="10 8"/>
    </svg>`,
  },
  {
    id: 'vec-ribbon-banner',
    title: 'Header Ribbon',
    category: 'Badges',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" fill="none">
      <path d="M12 34H54V98H12L30 66L12 34Z" fill="#1D4ED8"/>
      <path d="M228 34H186V98H228L210 66L228 34Z" fill="#1D4ED8"/>
      <rect x="42" y="20" width="156" height="68" rx="10" fill="#2563EB"/>
    </svg>`,
  },
  {
    id: 'vec-check-shield',
    title: 'Verified Crest',
    category: 'Badges',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M120 20L202 52V114C202 166 167 204 120 222C73 204 38 166 38 114V52L120 20Z" fill="#0D9488"/>
      <path d="M84 120L108 144L158 92" stroke="#FFFFFF" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'vec-laurel-badge',
    title: 'Champion Seal',
    category: 'Badges',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <circle cx="120" cy="116" r="78" fill="#0F172A"/>
      <circle cx="120" cy="116" r="64" stroke="#F59E0B" stroke-width="6"/>
      <path d="M120 76L132 102L160 106L140 125L145 152L120 139L95 152L100 125L80 106L108 102L120 76Z" fill="#F59E0B"/>
    </svg>`,
  },
  {
    id: 'vec-price-tag',
    title: 'Sale Hangtag',
    category: 'Badges',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M36 36H118L206 124L124 206L36 118V36Z" fill="#EA580C"/>
      <circle cx="76" cy="76" r="14" fill="#FFFFFF"/>
    </svg>`,
  },
  {
    id: 'vec-organic-blob-1',
    title: 'Organic Blob',
    category: 'Abstract',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M196 135C184 184 139 224 89 213C40 202 14 146 28 96C42 46 99 17 151 31C203 45 208 87 196 135Z" fill="#DBEAFE"/>
    </svg>`,
  },
  {
    id: 'vec-organic-blob-2',
    title: 'Coral Pebble',
    category: 'Abstract',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M204 112C212 162 174 204 124 208C74 212 28 178 24 128C20 78 62 34 112 28C162 22 196 62 204 112Z" fill="#FED7AA"/>
      <path d="M174 118C180 152 152 182 118 184C84 186 54 162 52 128C50 94 78 64 112 60C146 56 168 84 174 118Z" fill="#FB923C"/>
    </svg>`,
  },
  {
    id: 'vec-dot-grid',
    title: 'Geometric Dots',
    category: 'Abstract',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" fill="none">
      <circle cx="28" cy="28" r="10" fill="#2563EB"/>
      <circle cx="76" cy="28" r="10" fill="#2563EB"/>
      <circle cx="124" cy="28" r="10" fill="#2563EB"/>
      <circle cx="172" cy="28" r="10" fill="#2563EB"/>
      <circle cx="28" cy="76" r="10" fill="#2563EB"/>
      <circle cx="76" cy="76" r="10" fill="#2563EB"/>
      <circle cx="124" cy="76" r="10" fill="#2563EB"/>
      <circle cx="172" cy="76" r="10" fill="#2563EB"/>
      <circle cx="28" cy="124" r="10" fill="#2563EB"/>
      <circle cx="76" cy="124" r="10" fill="#2563EB"/>
      <circle cx="124" cy="124" r="10" fill="#2563EB"/>
      <circle cx="172" cy="124" r="10" fill="#2563EB"/>
      <circle cx="28" cy="172" r="10" fill="#2563EB"/>
      <circle cx="76" cy="172" r="10" fill="#2563EB"/>
      <circle cx="124" cy="172" r="10" fill="#2563EB"/>
      <circle cx="172" cy="172" r="10" fill="#2563EB"/>
    </svg>`,
  },
  {
    id: 'vec-arch-waves',
    title: 'Bauhaus Arches',
    category: 'Abstract',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M24 204V120C24 67 67 24 120 24C173 24 216 67 216 120V204H176V120C176 89 151 64 120 64C89 64 64 89 64 120V204H24Z" fill="#0F172A"/>
      <path d="M84 204V124C84 104 100 88 120 88C140 88 156 104 156 124V204H84Z" fill="#EA580C"/>
    </svg>`,
  },
  {
    id: 'vec-radial-rays',
    title: 'Sunburst Rays',
    category: 'Abstract',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <circle cx="120" cy="120" r="36" fill="#F59E0B"/>
      <path d="M120 18V56M120 184V222M18 120H56M184 120H222M48 48L76 76M164 164L192 192M192 48L164 76M76 164L48 192" stroke="#F59E0B" stroke-width="12" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'vec-wave-divider',
    title: 'Studio Wave',
    category: 'Abstract',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" fill="none">
      <path d="M12 60C42 20 72 20 102 60C132 100 162 100 192 60C208 38 220 34 228 40" stroke="#2563EB" stroke-width="14" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'vec-corner-frame',
    title: 'Editorial Frame',
    category: 'Frames',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <rect x="16" y="16" width="208" height="208" rx="16" stroke="#0F172A" stroke-width="6"/>
      <rect x="30" y="30" width="180" height="180" rx="8" stroke="#2563EB" stroke-width="2" stroke-dasharray="8 6"/>
    </svg>`,
  },
  {
    id: 'vec-polaroid-frame',
    title: 'Photo Card Frame',
    category: 'Frames',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 280" fill="none">
      <rect x="12" y="12" width="216" height="256" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
      <rect x="28" y="28" width="184" height="178" rx="6" fill="#E2E8F0"/>
    </svg>`,
  },
  {
    id: 'vec-brackets-frame',
    title: 'Viewfinder Corners',
    category: 'Frames',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
      <path d="M24 72V24H72M168 24H216V72M216 168V216H168M72 216H24V168" stroke="#0F172A" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'vec-browser-frame',
    title: 'Browser Mockup',
    category: 'Frames',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180" fill="none">
      <rect x="12" y="12" width="216" height="156" rx="14" fill="#FFFFFF" stroke="#0F172A" stroke-width="6"/>
      <path d="M12 48H228" stroke="#0F172A" stroke-width="6"/>
      <circle cx="34" cy="30" r="6" fill="#EF4444"/>
      <circle cx="56" cy="30" r="6" fill="#F59E0B"/>
      <circle cx="78" cy="30" r="6" fill="#10B981"/>
    </svg>`,
  },
  {
    id: 'vec-curved-arrow',
    title: 'Hand-Drawn Arrow',
    category: 'Stickers',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" fill="none">
      <path d="M24 124C54 44 134 32 198 68" stroke="#0F172A" stroke-width="12" stroke-linecap="round"/>
      <path d="M168 34L210 72L158 92" stroke="#0F172A" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'vec-spark-cluster',
    title: 'Four-Point Glint',
    category: 'Stickers',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" fill="none">
      <path d="M100 14L118 82L186 100L118 118L100 186L82 118L14 100L82 82L100 14Z" fill="#F59E0B"/>
      <path d="M164 20L170 42L192 48L170 54L164 76L158 54L136 48L158 42L164 20Z" fill="#2563EB"/>
    </svg>`,
  },
  {
    id: 'vec-speech-bubble',
    title: 'Quote Bubble',
    category: 'Stickers',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200" fill="none">
      <path d="M28 36C28 24 38 16 50 16H190C202 16 212 24 212 36V132C212 144 202 152 190 152H96L54 184V152H50C38 152 28 144 28 132V36Z" fill="#2563EB"/>
      <circle cx="88" cy="84" r="10" fill="#FFFFFF"/>
      <circle cx="120" cy="84" r="10" fill="#FFFFFF"/>
      <circle cx="152" cy="84" r="10" fill="#FFFFFF"/>
    </svg>`,
  },
  {
    id: 'vec-crown-sticker',
    title: 'Royal Crown',
    category: 'Stickers',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200" fill="none">
      <path d="M28 156L42 64L92 108L120 44L148 108L198 64L212 156H28Z" fill="#F59E0B" stroke="#0F172A" stroke-width="6" stroke-linejoin="round"/>
      <rect x="28" y="164" width="184" height="18" rx="8" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: 'vec-lightning-bolt',
    title: 'Bolt Sticker',
    category: 'Stickers',
    isIllustration: false,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240" fill="none">
      <path d="M118 16L36 128H98L82 224L164 112H102L118 16Z" fill="#FACC15" stroke="#0F172A" stroke-width="8" stroke-linejoin="round"/>
    </svg>`,
  },
];

function formatIconTitle(slug: string): string {
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function categorizeAssetSlug(name: string, fallback: OfflineVectorCategory = 'Shapes & UI'): OfflineVectorCategory {
  if (/arrow|chevron|corner|move|undo|redo|refresh|repeat|rotate|shuffle|trending/.test(name)) {
    return fallback === 'Illustrations' ? 'Illustrations' : 'Arrows';
  }
  if (/animal|cat|dog|pet|bird|fish|bear|lion|fox|wolf|rabbit|owl|bee|butterfly|dino|dragon|horse|cow|pig|frog|whale|octopus|monkey|duck|chicken|elephant|snake|turtle|deer|mouse|spider|crab|shark|penguin|wildlife|koi|toucan|gopher/.test(name)) {
    return 'Animals';
  }
  if (/\bhand|\bhands|\bfist|\bfists|finger|thumb|clap|gesture|palm|wave|fist-bump|rock-on/.test(name)) {
    return 'Hands & Gestures';
  }
  if (/heart|love|romance|valentine|cupid|kiss|wedding|marriage|couple/.test(name)) {
    return 'Hearts & Love';
  }
  if (/spray|splatter|watercolor|brush|paint|ink|halftone|graffiti|palette|art|sketch|creative|draw|crayon/.test(name)) {
    return 'Paint & Textures';
  }
  if (/christmas|halloween|holiday|party|gift|birthday|balloon|confetti|celebrat|easter|graduation|festive/.test(name)) {
    return 'Holidays & Events';
  }
  if (/briefcase|chart|dollar|euro|pound|yen|wallet|bank|credit|receipt|coin|building|factory|store|shopping|bag|cart|tag|percent|badge|award|trophy|target|presentation|calendar|clock|business|money|office|accounting|analytics|finance|marketing|startup|meeting|team|hire|interview|invoice|pitch|project|work/.test(name)) {
    return 'Business';
  }
  if (/camera|video|film|music|mic|volume|speaker|headphones|radio|tv|image|gallery|play|pause|disc|podcast|megaphone|bell|share|smile|message|mail|photo|audio|studio|social|chat|streaming|playlist|media|blog/.test(name)) {
    return 'Media';
  }
  if (/leaf|tree|flower|sun|moon|cloud|rain|snow|wind|flame|droplet|mountain|waves|sprout|feather|clover|palmtree|ecology|plant|forest|weather|nature|earth|fire|garden|park|botanical|rose/.test(name)) {
    return 'Nature & Botanical';
  }
  if (/coffee|cup|wine|beer|utensils|pizza|apple|banana|cherry|grape|cake|cookie|croissant|egg|salad|soup|sandwich|ice-cream|candy|carrot|citrus|food|drink|burger|breakfast|fruit|tea|kitchen|dining|restaurant|barbecue|chef|baking/.test(name)) {
    return 'Food & Drinks';
  }
  if (/plane|car|bus|train|ship|bike|compass|map|globe|luggage|tent|anchor|rocket|navigation|locate|pin|flag|ticket|travel|holiday|beach|hotel|camp|airport|passport|bicycle|adventure|flight|trip|vacation|road|street/.test(name)) {
    return 'Travel';
  }
  if (/cpu|code|terminal|laptop|smartphone|tablet|monitor|server|database|wifi|bluetooth|usb|hard-drive|battery|plug|circuit|bot|qr|scan|key|lock|shield|computer|tech|robot|app|gadget|gaming|science|developer|software|data|mobile|web|ui|vr|ai|space|planet/.test(name)) {
    return 'Tech';
  }
  if (/person|people|woman|man|girl|boy|avatar|user|profile|family|fitness|sport|yoga|meditat|reading|danc|character|student|doctor/.test(name)) {
    return 'People & Characters';
  }
  return fallback;
}

const UNDRAW_ACCENT_PALETTE = ['#4F46E5', '#2563EB', '#0D9488', '#7C3AED', '#E11D48'];

function namespaceSvgIds(body: string, prefix: string): string {
  if (!body.includes('id=')) return body;
  return body
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefix}-${id}"`)
    .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${prefix}-${id})`)
    .replace(/href="#([^"]+)"/g, (_, id) => `href="#${prefix}-${id}"`);
}

function parseUndrawPack(entries: UndrawPackEntry[]): OfflineVectorAsset[] {
  return entries.map((entry, idx) => {
    const accent = UNDRAW_ACCENT_PALETTE[idx % UNDRAW_ACCENT_PALETTE.length];
    const colored = entry.g.replace(/currentColor/g, accent);
    const svgMarkup = namespaceSvgIds(colored, `undraw-${entry.s}`);
    return {
      id: `undraw-${entry.s}`,
      title: entry.t,
      category: categorizeAssetSlug(`${entry.s} ${entry.k}`, 'Illustrations'),
      isIllustration: true,
      keywords: entry.k,
      svgMarkup,
    };
  });
}

function parseGenericPack(entries: GenericPackEntry[]): OfflineVectorAsset[] {
  return entries.map((entry) => ({
    id: entry.id,
    title: entry.title,
    category: entry.cat || 'Illustrations',
    isIllustration: true,
    keywords: entry.kw,
    svgMarkup: namespaceSvgIds(entry.svg, entry.id),
  }));
}

function interleaveGroups(groups: OfflineVectorAsset[][]): OfflineVectorAsset[] {
  const result: OfflineVectorAsset[] = [];
  const maxLen = Math.max(...groups.map((g) => g.length), 0);
  for (let i = 0; i < maxLen; i++) {
    for (const g of groups) {
      if (i < g.length) result.push(g[i]);
    }
  }
  return result;
}

function parseIconifyPack(
  collection: IconifyJsonCollection,
  prefix: string,
  options: { isIllustration: boolean; replaceCurrentColor?: boolean }
): OfflineVectorAsset[] {
  const rawIcons = collection.icons || {};
  const defaultW = collection.width || 24;
  const defaultH = collection.height || 24;
  const list: OfflineVectorAsset[] = [];

  for (const [slug, entry] of Object.entries(rawIcons)) {
    if (!entry || entry.hidden || !entry.body) continue;
    const w = entry.width || defaultW;
    const h = entry.height || defaultH;
    let body = entry.body;
    if (options.replaceCurrentColor) {
      body = body.replace(/currentColor/g, '#0F172A');
    }
    body = namespaceSvgIds(body, `${prefix}-${slug}`);
    list.push({
      id: `${prefix}-${slug}`,
      title: formatIconTitle(slug),
      category: categorizeAssetSlug(slug),
      isIllustration: options.isIllustration,
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="none">${body}</svg>`,
    });
  }

  return list;
}

const LUCIDE_BASE_ASSETS = parseIconifyPack(
  unwrapJson<IconifyJsonCollection>(lucideIconsJson),
  'lucide',
  { isIllustration: false, replaceCurrentColor: true }
);

export const OFFLINE_VECTOR_ASSETS: OfflineVectorAsset[] = [
  ...HANDCRAFTED_MULTI_COLOR_ASSETS,
  ...LUCIDE_BASE_ASSETS,
];

let extendedCache: OfflineVectorAsset[] | null = null;
let extendedPromise: Promise<OfflineVectorAsset[]> | null = null;

/**
 * Loads the bundled 3,450+ full multi-vector illustrations (unDraw, CocoMaterial,
 * Pastelki, Open Doodles, illlustrations, Flowbite, Free Gophers, & Spray/Hands/Hearts motifs)
 * plus 3,400+ simple/color icons from local Vite code-split chunks (precached by PWA Service Worker).
 */
export async function loadExtendedOfflineAssets(): Promise<OfflineVectorAsset[]> {
  if (extendedCache) return extendedCache;
  if (!extendedPromise) {
    extendedPromise = Promise.all([
      import('./paintAndMotifsPack.json'),
      import('./editorialPack1.json'),
      import('./editorialPack2.json'),
      import('./pastelkiPack.json'),
      import('./cocoPack1.json'),
      import('./cocoPack2.json'),
      import('./cocoPack3.json'),
      import('./undrawPack1.json'),
      import('./undrawPack2.json'),
      import('./undrawPack3.json'),
      import('./undrawPack4.json'),
      import('@iconify-json/streamline-freehand-color/icons.json'),
      import('@iconify-json/streamline-kameleon-color/icons.json'),
      import('@iconify-json/flat-color-icons/icons.json'),
    ]).then(
      ([
        motifsMod,
        edit1Mod,
        edit2Mod,
        pastelkiMod,
        coco1Mod,
        coco2Mod,
        coco3Mod,
        undraw1Mod,
        undraw2Mod,
        undraw3Mod,
        undraw4Mod,
        freehandMod,
        kameleonMod,
        flatMod,
      ]) => {
        const motifs = parseGenericPack(unwrapJson<GenericPackEntry[]>(motifsMod));
        const edit1 = parseGenericPack(unwrapJson<GenericPackEntry[]>(edit1Mod));
        const edit2 = parseGenericPack(unwrapJson<GenericPackEntry[]>(edit2Mod));
        const pastelki = parseGenericPack(unwrapJson<GenericPackEntry[]>(pastelkiMod));
        const coco1 = parseGenericPack(unwrapJson<GenericPackEntry[]>(coco1Mod));
        const coco2 = parseGenericPack(unwrapJson<GenericPackEntry[]>(coco2Mod));
        const coco3 = parseGenericPack(unwrapJson<GenericPackEntry[]>(coco3Mod));

        const undraw1 = parseUndrawPack(unwrapJson<UndrawPackEntry[]>(undraw1Mod));
        const undraw2 = parseUndrawPack(unwrapJson<UndrawPackEntry[]>(undraw2Mod));
        const undraw3 = parseUndrawPack(unwrapJson<UndrawPackEntry[]>(undraw3Mod));
        const undraw4 = parseUndrawPack(unwrapJson<UndrawPackEntry[]>(undraw4Mod));

        const freehand = parseIconifyPack(
          unwrapJson<IconifyJsonCollection>(freehandMod),
          'freehand',
          { isIllustration: false }
        );
        const kameleon = parseIconifyPack(
          unwrapJson<IconifyJsonCollection>(kameleonMod),
          'kameleon',
          { isIllustration: false }
        );
        const flat = parseIconifyPack(
          unwrapJson<IconifyJsonCollection>(flatMod),
          'flatcolor',
          { isIllustration: false }
        );

        const diverseIllustrations = interleaveGroups([
          motifs,
          edit1,
          pastelki,
          coco1,
          undraw1,
          edit2,
          coco2,
          undraw2,
          coco3,
          undraw3,
          undraw4,
        ]);

        extendedCache = [
          ...diverseIllustrations,
          ...HANDCRAFTED_MULTI_COLOR_ASSETS,
          ...freehand,
          ...kameleon,
          ...flat,
          ...LUCIDE_BASE_ASSETS,
        ];
        return extendedCache;
      }
    );
  }
  return extendedPromise;
}
