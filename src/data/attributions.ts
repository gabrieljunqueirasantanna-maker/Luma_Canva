import { OfflineVectorAsset } from './vectors';
import { OpenSourceFontMeta } from './fonts';
import { CustomFontRecord, OnlineAssetResult } from '../types/studio';

export interface LicenseRules {
  shortBadge: string;
  fullName: string;
  licenseUrl: string;
  requiresAttribution: boolean;
  canDo: string[];
  cannotDo: string[];
}

export interface AssetAttributionInfo {
  title: string;
  assetKind: 'Illustration' | 'Vector Icon' | 'Online Asset' | 'Font' | 'Shape & Frame';
  shortBadge: string;
  licenseName: string;
  licenseUrl: string;
  author: string;
  sourceName: string;
  sourceUrl: string;
  requiresAttribution: boolean;
  attributionCredit?: string;
  canDo: string[];
  cannotDo: string[];
}

const LICENSE_PRESETS: Record<string, LicenseRules> = {
  CC0: {
    shortBadge: 'CC0',
    fullName: 'CC0 1.0 Universal (Public Domain Dedication)',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    requiresAttribution: false,
    canDo: [
      'Use freely in personal and commercial designs',
      'Recolor, crop, resize, remix, and export in any format',
      'Publish without mandatory credit or royalties',
    ],
    cannotDo: [
      'Cannot claim exclusive copyright or trademark over the raw asset',
      'Cannot imply endorsement by the original creator',
      'Cannot scrape/re-package the library as a competing stock archive',
    ],
  },
  PDM: {
    shortBadge: 'PD',
    fullName: 'Public Domain (No Known Copyright Restrictions)',
    licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    requiresAttribution: false,
    canDo: [
      'Copy, modify, and use in personal or commercial work',
      'Combine with other elements and export freely',
    ],
    cannotDo: [
      'Cannot claim new copyright over an unmodified copy',
      'Must respect any personality, privacy, or trademark rights if depicted',
    ],
  },
  MIT: {
    shortBadge: 'MIT',
    fullName: 'MIT Open-Source License',
    licenseUrl: 'https://opensource.org/licenses/MIT',
    requiresAttribution: false,
    canDo: [
      'Use freely in personal and commercial graphics, apps, and print',
      'Modify, recolor, adapt, and bundle into exported designs',
      'Distribute derivative artwork freely',
    ],
    cannotDo: [
      'Cannot remove copyright/license notices if redistributing the raw asset pack itself',
      'Provided as-is with no warranty or liability from the authors',
    ],
  },
  UNDRAW: {
    shortBadge: 'MIT',
    fullName: 'unDraw Open-Source Illustration License',
    licenseUrl: 'https://undraw.co/license',
    requiresAttribution: false,
    canDo: [
      'Use in unlimited personal and commercial projects without attribution',
      'Recolor, customize, and combine in web, social, and print designs',
    ],
    cannotDo: [
      'Cannot sell or redistribute unDraw illustrations alone as stock/clipart packs',
      'Cannot replicate an automated competing unDraw asset library',
    ],
  },
  ISC: {
    shortBadge: 'ISC',
    fullName: 'ISC Open-Source License',
    licenseUrl: 'https://opensource.org/licenses/ISC',
    requiresAttribution: false,
    canDo: [
      'Use freely for personal and commercial designs and exports',
      'Modify strokes, colors, and sizes without restrictions',
    ],
    cannotDo: [
      'Must retain the copyright notice when redistributing the raw icon library',
      'Provided as-is without warranty',
    ],
  },
  'CC-BY': {
    shortBadge: 'CC BY',
    fullName: 'Creative Commons Attribution 4.0 (CC BY 4.0)',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    requiresAttribution: true,
    canDo: [
      'Use in personal and commercial designs and social exports',
      'Modify, recolor, crop, and build upon the asset',
    ],
    cannotDo: [
      'Attribution is required — credit the creator, link source/license, and note edits',
      'Cannot apply legal or technical restrictions that block others from CC BY rights',
    ],
  },
  'CC-BY-SA': {
    shortBadge: 'CC BY-SA',
    fullName: 'Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA)',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    requiresAttribution: true,
    canDo: [
      'Use in personal and commercial designs',
      'Remix, recolor, transform, and build upon the asset',
    ],
    cannotDo: [
      'Attribution is required — must credit the author and link the license',
      'ShareAlike: standalone remixes of the asset must also be shared under CC BY-SA',
    ],
  },
  'CC-BY-NC': {
    shortBadge: 'CC BY-NC',
    fullName: 'Creative Commons Attribution-NonCommercial (CC BY-NC)',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
    requiresAttribution: true,
    canDo: [
      'Use in personal, educational, and non-commercial creative projects',
      'Modify, crop, and remix for non-commercial sharing',
    ],
    cannotDo: [
      'NO commercial use — cannot be used for ads, client work, merch, or paid products',
      'Attribution is required — credit the creator and note changes',
    ],
  },
  'CC-BY-NC-SA': {
    shortBadge: 'CC NC-SA',
    fullName: 'Creative Commons Attribution-NonCommercial-ShareAlike',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
    requiresAttribution: true,
    canDo: [
      'Use and remix for personal and non-commercial projects',
    ],
    cannotDo: [
      'NO commercial use — prohibited in paid products, sponsorships, or ads',
      'Attribution required & standalone remixes must use the same CC BY-NC-SA license',
    ],
  },
  'CC-BY-ND': {
    shortBadge: 'CC BY-ND',
    fullName: 'Creative Commons Attribution-NoDerivatives',
    licenseUrl: 'https://creativecommons.org/licenses/by-nd/4.0/',
    requiresAttribution: true,
    canDo: [
      'Use as-is in personal and commercial layouts when unmodified',
    ],
    cannotDo: [
      'No Derivatives — cannot distribute modified/altered versions of the image',
      'Attribution required — must credit the original creator',
    ],
  },
  'CC-BY-NC-ND': {
    shortBadge: 'CC NC-ND',
    fullName: 'Creative Commons Attribution-NonCommercial-NoDerivatives',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
    requiresAttribution: true,
    canDo: [
      'Share unmodified work in personal, non-commercial contexts with credit',
    ],
    cannotDo: [
      'NO commercial use and NO modified derivative distributions',
      'Attribution is required',
    ],
  },
  'OFL-1.1': {
    shortBadge: 'OFL',
    fullName: 'SIL Open Font License 1.1',
    licenseUrl: 'https://openfontlicense.org/',
    requiresAttribution: false,
    canDo: [
      'Use freely in personal, commercial, logo, print, and social designs',
      'Embed or outline typography inside PNG, SVG, and PDF exports',
      'Customize or bundle alongside projects without paying royalties',
    ],
    cannotDo: [
      'Cannot sell the standalone font files by themselves',
      'Modified font binaries cannot reuse reserved font names or leave OFL-1.1',
    ],
  },
  'Apache-2.0': {
    shortBadge: 'Apache',
    fullName: 'Apache License 2.0',
    licenseUrl: 'https://www.apache.org/licenses/LICENSE-2.0',
    requiresAttribution: false,
    canDo: [
      'Use freely in personal and commercial designs, apps, and exports',
      'Modify, embed, and distribute cleanly',
    ],
    cannotDo: [
      'Must retain original copyright & Apache notice if redistributing the font package',
      'Does not grant trademark rights to creator brand names',
    ],
  },
  'UFL-1.0': {
    shortBadge: 'UFL',
    fullName: 'Ubuntu Font Licence 1.0',
    licenseUrl: 'https://ubuntu.com/legal/font-licence',
    requiresAttribution: false,
    canDo: [
      'Use freely in personal and commercial artwork, documents, and web exports',
      'Embed in PDFs and graphic exports without fee',
    ],
    cannotDo: [
      'Cannot sell the standalone font files',
      'Modified font packages cannot keep the Ubuntu trademark name without permission',
    ],
  },
  CUSTOM_LOCAL: {
    shortBadge: 'Local',
    fullName: 'User-Uploaded Local Font File',
    licenseUrl: 'https://choosealicense.com/',
    requiresAttribution: false,
    canDo: [
      'Stored privately on your device inside your browser',
      'Use according to the license granted by the font file you uploaded',
    ],
    cannotDo: [
      'Verify commercial/embedding rights with the original font foundry before publishing',
    ],
  },
};

export function resolveLicenseRules(rawLicense: string, customLicenseUrl?: string): LicenseRules {
  const norm = rawLicense.trim().toUpperCase().replace(/_/g, ' ');
  let matched: LicenseRules | null = null;

  if (norm.includes('CC0') || norm.includes('ZERO')) {
    matched = LICENSE_PRESETS.CC0;
  } else if (norm === 'PDM' || norm === 'PD' || norm.includes('PUBLIC DOMAIN')) {
    matched = LICENSE_PRESETS.PDM;
  } else if (norm.includes('NC-ND')) {
    matched = LICENSE_PRESETS['CC-BY-NC-ND'];
  } else if (norm.includes('NC-SA')) {
    matched = LICENSE_PRESETS['CC-BY-NC-SA'];
  } else if (norm.includes('BY-ND') || norm === 'ND') {
    matched = LICENSE_PRESETS['CC-BY-ND'];
  } else if (norm.includes('BY-NC') || norm === 'NC') {
    matched = LICENSE_PRESETS['CC-BY-NC'];
  } else if (norm.includes('BY-SA') || norm.includes('SA')) {
    matched = LICENSE_PRESETS['CC-BY-SA'];
  } else if (norm.includes('CC BY') || norm.includes('CC-BY') || norm === 'BY') {
    matched = LICENSE_PRESETS['CC-BY'];
  } else if (norm.includes('OFL')) {
    matched = LICENSE_PRESETS['OFL-1.1'];
  } else if (norm.includes('APACHE')) {
    matched = LICENSE_PRESETS['Apache-2.0'];
  } else if (norm.includes('UFL') || norm.includes('UBUNTU')) {
    matched = LICENSE_PRESETS['UFL-1.0'];
  } else if (norm.includes('ISC')) {
    matched = LICENSE_PRESETS.ISC;
  } else if (norm.includes('MIT')) {
    matched = LICENSE_PRESETS.MIT;
  }

  if (matched) {
    return customLicenseUrl ? { ...matched, licenseUrl: customLicenseUrl } : matched;
  }

  return {
    shortBadge: rawLicense.slice(0, 8) || 'CC',
    fullName: rawLicense || 'Open Creative License',
    licenseUrl: customLicenseUrl || 'https://creativecommons.org/licenses/',
    requiresAttribution: true,
    canDo: [
      'Preview and insert into studio canvases',
      'Consult the source link below for detailed reuse permissions',
    ],
    cannotDo: [
      'Check specific license terms on the source page before commercial redistribution',
    ],
  };
}

export function getOfflineVectorAttribution(asset: OfflineVectorAsset): AssetAttributionInfo {
  const id = asset.id;

  if (id.startsWith('undraw-')) {
    const rules = LICENSE_PRESETS.UNDRAW;
    return {
      title: asset.title,
      assetKind: 'Illustration',
      shortBadge: rules.shortBadge,
      licenseName: rules.fullName,
      licenseUrl: rules.licenseUrl,
      author: 'Katerina Limpitsouni',
      sourceName: 'unDraw Open-Source Illustrations',
      sourceUrl: 'https://undraw.co/illustrations',
      requiresAttribution: rules.requiresAttribution,
      canDo: rules.canDo,
      cannotDo: rules.cannotDo,
    };
  }

  if (id.startsWith('coco-')) {
    const cocoNum = id.replace(/^coco-/, '');
    const rules = LICENSE_PRESETS.CC0;
    return {
      title: asset.title,
      assetKind: 'Illustration',
      shortBadge: rules.shortBadge,
      licenseName: rules.fullName,
      licenseUrl: rules.licenseUrl,
      author: 'CocoMaterial / Kaleidos Open Source',
      sourceName: 'CocoMaterial Vector Library',
      sourceUrl: /^\d+$/.test(cocoNum)
        ? `https://cocomaterial.com/results?q=${encodeURIComponent(asset.title)}`
        : 'https://cocomaterial.com/',
      requiresAttribution: rules.requiresAttribution,
      canDo: rules.canDo,
      cannotDo: rules.cannotDo,
    };
  }

  if (id.startsWith('od-')) {
    const rules = LICENSE_PRESETS.CC0;
    return {
      title: asset.title,
      assetKind: 'Illustration',
      shortBadge: rules.shortBadge,
      licenseName: rules.fullName,
      licenseUrl: rules.licenseUrl,
      author: 'Pablo Stanley',
      sourceName: 'Open Doodles',
      sourceUrl: 'https://www.opendoodles.com/',
      requiresAttribution: rules.requiresAttribution,
      canDo: rules.canDo,
      cannotDo: rules.cannotDo,
    };
  }

  if (id.startsWith('il-')) {
    const rules = LICENSE_PRESETS.MIT;
    return {
      title: asset.title,
      assetKind: 'Illustration',
      shortBadge: rules.shortBadge,
      licenseName: rules.fullName,
      licenseUrl: rules.licenseUrl,
      author: 'Vijay Verma (@realvjy)',
      sourceName: 'illlustrations Open-Source Kit',
      sourceUrl: 'https://github.com/realvjy/illlustrations',
      requiresAttribution: rules.requiresAttribution,
      canDo: rules.canDo,
      cannotDo: rules.cannotDo,
    };
  }

  if (id.startsWith('fb-')) {
    const rules = LICENSE_PRESETS.MIT;
    return {
      title: asset.title,
      assetKind: 'Illustration',
      shortBadge: rules.shortBadge,
      licenseName: rules.fullName,
      licenseUrl: rules.licenseUrl,
      author: 'Themesberg / Flowbite',
      sourceName: 'Flowbite Illustrations (MIT)',
      sourceUrl: 'https://github.com/themesberg/flowbite-illustrations',
      requiresAttribution: rules.requiresAttribution,
      canDo: rules.canDo,
      cannotDo: rules.cannotDo,
    };
  }

  if (id.startsWith('gp-')) {
    const rules = LICENSE_PRESETS.CC0;
    return {
      title: asset.title,
      assetKind: 'Illustration',
      shortBadge: rules.shortBadge,
      licenseName: rules.fullName,
      licenseUrl: rules.licenseUrl,
      author: 'MariaLetta',
      sourceName: 'Free Gophers Pack (GitHub)',
      sourceUrl: 'https://github.com/MariaLetta/free-gophers-pack',
      requiresAttribution: rules.requiresAttribution,
      canDo: rules.canDo,
      cannotDo: rules.cannotDo,
    };
  }

  if (id.startsWith('pk-')) {
    const rules = LICENSE_PRESETS.MIT;
    return {
      title: asset.title,
      assetKind: 'Illustration',
      shortBadge: rules.shortBadge,
      licenseName: rules.fullName,
      licenseUrl: rules.licenseUrl,
      author: 'Pastelki Contributors (tobob)',
      sourceName: 'Pastelki SVG Assets (GitHub)',
      sourceUrl: 'https://github.com/tobob/pastelki-assets',
      requiresAttribution: rules.requiresAttribution,
      canDo: rules.canDo,
      cannotDo: rules.cannotDo,
    };
  }

  if (id.startsWith('freehand-')) {
    const slug = id.replace(/^freehand-/, '');
    const rules = LICENSE_PRESETS['CC-BY'];
    return {
      title: asset.title,
      assetKind: 'Vector Icon',
      shortBadge: rules.shortBadge,
      licenseName: rules.fullName,
      licenseUrl: rules.licenseUrl,
      author: 'Streamline (Webalys)',
      sourceName: 'Streamline Freehand Color via Iconify',
      sourceUrl: `https://icon-sets.iconify.design/streamline-freehand-color/${encodeURIComponent(slug)}.html`,
      requiresAttribution: true,
      attributionCredit: `"${asset.title}" by Streamline (Webalys) via Iconify — CC BY 4.0`,
      canDo: rules.canDo,
      cannotDo: rules.cannotDo,
    };
  }

  if (id.startsWith('kameleon-')) {
    const slug = id.replace(/^kameleon-/, '');
    const rules = LICENSE_PRESETS['CC-BY'];
    return {
      title: asset.title,
      assetKind: 'Vector Icon',
      shortBadge: rules.shortBadge,
      licenseName: rules.fullName,
      licenseUrl: rules.licenseUrl,
      author: 'Streamline (Webalys)',
      sourceName: 'Streamline Kameleon Color via Iconify',
      sourceUrl: `https://icon-sets.iconify.design/streamline-kameleon-color/${encodeURIComponent(slug)}.html`,
      requiresAttribution: true,
      attributionCredit: `"${asset.title}" by Streamline (Webalys) via Iconify — CC BY 4.0`,
      canDo: rules.canDo,
      cannotDo: rules.cannotDo,
    };
  }

  if (id.startsWith('flatcolor-')) {
    const rules = LICENSE_PRESETS.MIT;
    return {
      title: asset.title,
      assetKind: 'Vector Icon',
      shortBadge: rules.shortBadge,
      licenseName: rules.fullName,
      licenseUrl: rules.licenseUrl,
      author: 'Icons8',
      sourceName: 'Flat Color Icons (GitHub)',
      sourceUrl: 'https://github.com/icons8/flat-color-icons',
      requiresAttribution: rules.requiresAttribution,
      canDo: rules.canDo,
      cannotDo: rules.cannotDo,
    };
  }

  if (id.startsWith('lucide-')) {
    const slug = id.replace(/^lucide-/, '');
    const rules = LICENSE_PRESETS.ISC;
    return {
      title: asset.title,
      assetKind: 'Vector Icon',
      shortBadge: rules.shortBadge,
      licenseName: rules.fullName,
      licenseUrl: rules.licenseUrl,
      author: 'Lucide Contributors',
      sourceName: 'Lucide Open-Source Icons',
      sourceUrl: `https://lucide.dev/icons/${encodeURIComponent(slug)}`,
      requiresAttribution: rules.requiresAttribution,
      canDo: rules.canDo,
      cannotDo: rules.cannotDo,
    };
  }

  // motif-* and vec-* built-in CC0 studio vector collections
  const rules = LICENSE_PRESETS.CC0;
  return {
    title: asset.title,
    assetKind: asset.isIllustration ? 'Illustration' : 'Vector Icon',
    shortBadge: rules.shortBadge,
    licenseName: rules.fullName,
    licenseUrl: rules.licenseUrl,
    author: 'LumaCanvas Studio CC0 Collection',
    sourceName: 'Built-In Public Domain Vector Set (CC0)',
    sourceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    requiresAttribution: false,
    canDo: rules.canDo,
    cannotDo: rules.cannotDo,
  };
}

export function getOnlineAssetAttribution(asset: OnlineAssetResult): AssetAttributionInfo {
  const rules = resolveLicenseRules(asset.license, asset.licenseUrl);
  const sourceLabels: Record<OnlineAssetResult['source'], string> = {
    iconify: 'Iconify Open-Source API',
    wikimedia: 'Wikimedia Commons',
    openverse: 'Openverse Media Catalog',
  };
  const fallbackUrls: Record<OnlineAssetResult['source'], string> = {
    iconify: 'https://icon-sets.iconify.design/',
    wikimedia: 'https://commons.wikimedia.org/',
    openverse: 'https://openverse.org/',
  };

  return {
    title: asset.title,
    assetKind: 'Online Asset',
    shortBadge: rules.shortBadge,
    licenseName: rules.fullName,
    licenseUrl: rules.licenseUrl,
    author: asset.author || `${sourceLabels[asset.source]} Creator`,
    sourceName: sourceLabels[asset.source],
    sourceUrl: asset.sourceUrl || asset.assetUrl || fallbackUrls[asset.source],
    requiresAttribution: rules.requiresAttribution,
    attributionCredit: rules.requiresAttribution
      ? `"${asset.title}" by ${asset.author || 'Creator'} (${rules.fullName}) via ${sourceLabels[asset.source]}`
      : undefined,
    canDo: rules.canDo,
    cannotDo: rules.cannotDo,
  };
}

export function getOpenSourceFontAttribution(font: OpenSourceFontMeta): AssetAttributionInfo {
  const rules = LICENSE_PRESETS[font.license] || LICENSE_PRESETS['OFL-1.1'];
  const specimenUrl = `https://fonts.google.com/specimen/${encodeURIComponent(font.family).replace(/%20/g, '+')}`;
  return {
    title: font.family,
    assetKind: 'Font',
    shortBadge: rules.shortBadge,
    licenseName: rules.fullName,
    licenseUrl: rules.licenseUrl,
    author: font.author || 'Open-Source Font Designers',
    sourceName: font.bundled ? 'Google Fonts (Bundled Offline via Fontsource)' : 'Google Fonts Catalog',
    sourceUrl: specimenUrl,
    requiresAttribution: rules.requiresAttribution,
    canDo: rules.canDo,
    cannotDo: rules.cannotDo,
  };
}

export function getCustomFontAttribution(font: CustomFontRecord): AssetAttributionInfo {
  const rules = LICENSE_PRESETS.CUSTOM_LOCAL;
  return {
    title: font.family,
    assetKind: 'Font',
    shortBadge: rules.shortBadge,
    licenseName: rules.fullName,
    licenseUrl: rules.licenseUrl,
    author: 'Uploaded by You',
    sourceName: `Device Upload (${font.fileName})`,
    sourceUrl: 'https://choosealicense.com/',
    requiresAttribution: false,
    canDo: rules.canDo,
    cannotDo: rules.cannotDo,
  };
}

export function getBuiltinStudioToolAttribution(
  title: string,
  kindLabel: string
): AssetAttributionInfo {
  const rules = LICENSE_PRESETS.CC0;
  return {
    title,
    assetKind: 'Shape & Frame',
    shortBadge: rules.shortBadge,
    licenseName: rules.fullName,
    licenseUrl: rules.licenseUrl,
    author: 'LumaCanvas Studio Built-In',
    sourceName: `Built-In Studio ${kindLabel}`,
    sourceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    requiresAttribution: false,
    canDo: rules.canDo,
    cannotDo: rules.cannotDo,
  };
}

export function getBadgeColorClasses(shortBadge: string): string {
  const upper = shortBadge.toUpperCase();
  if (upper === 'CC0' || upper === 'PD') {
    return 'bg-emerald-50/95 text-emerald-700 border-emerald-200 hover:bg-emerald-100';
  }
  if (upper.includes('NC') || upper.includes('ND')) {
    return 'bg-amber-50/95 text-amber-800 border-amber-200 hover:bg-amber-100';
  }
  if (upper.startsWith('CC')) {
    return 'bg-blue-50/95 text-blue-700 border-blue-200 hover:bg-blue-100';
  }
  return 'bg-slate-100/95 text-slate-700 border-slate-300/80 hover:bg-slate-200';
}
