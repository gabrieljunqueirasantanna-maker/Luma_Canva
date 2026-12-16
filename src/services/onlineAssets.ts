import { OnlineAssetResult } from '../types/studio';

export async function searchIconifyAssets(query: string, collection?: string): Promise<OnlineAssetResult[]> {
  const q = query.trim() || 'design';
  const prefixes = collection ? `&prefix=${encodeURIComponent(collection)}` : '';
  const url = `https://api.iconify.design/search?query=${encodeURIComponent(q)}&limit=36${prefixes}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Iconify search failed');
  const data = (await res.json()) as {
    icons?: string[];
    collections?: Record<
      string,
      {
        name?: string;
        author?: { name?: string; url?: string };
        license?: { title?: string; spdx?: string; url?: string };
      }
    >;
  };

  const icons = data.icons ?? [];
  return icons.map((fullName) => {
    const [prefix, name] = fullName.split(':');
    const colInfo = data.collections?.[prefix];
    const svgUrl = `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`;
    return {
      id: `iconify-${fullName}`,
      title: name.replace(/[-_]/g, ' '),
      source: 'iconify',
      kind: 'svg',
      previewUrl: svgUrl,
      assetUrl: svgUrl,
      license: colInfo?.license?.spdx || colInfo?.license?.title || 'Open Source',
      licenseUrl: colInfo?.license?.url,
      sourceUrl: `https://icon-sets.iconify.design/${encodeURIComponent(prefix)}/?keyword=${encodeURIComponent(name)}`,
      author: colInfo?.author?.name || colInfo?.name || prefix,
    };
  });
}

export async function searchWikimediaAssets(
  query: string,
  svgOnly: boolean
): Promise<OnlineAssetResult[]> {
  const baseQuery = query.trim() || (svgOnly ? 'illustration' : 'landscape nature');
  const searchStr = svgOnly ? `${baseQuery} filetype:svg` : `${baseQuery} filetype:bitmap`;
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: searchStr,
    gsrlimit: '24',
    prop: 'imageinfo|info',
    inprop: 'url',
    iiprop: 'url|mime|size|extmetadata',
    iiurlwidth: '640',
    format: 'json',
    origin: '*',
  });

  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
  if (!res.ok) throw new Error('Wikimedia Commons search failed');
  const data = (await res.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          pageid: number;
          title: string;
          canonicalurl?: string;
          fullurl?: string;
          imageinfo?: Array<{
            url: string;
            descriptionurl?: string;
            thumburl?: string;
            mime?: string;
            width?: number;
            height?: number;
            extmetadata?: {
              LicenseShortName?: { value?: string };
              LicenseUrl?: { value?: string };
              Artist?: { value?: string };
            };
          }>;
        }
      >;
    };
  };

  const pages = Object.values(data.query?.pages ?? {});
  const results: OnlineAssetResult[] = [];

  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info || !info.url) continue;
    const mime = info.mime || '';
    const isSvg = mime.includes('svg') || info.url.toLowerCase().endsWith('.svg');
    if (!isSvg && !mime.startsWith('image/')) continue;

    const cleanTitle = p.title.replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ');
    const artistRaw = info.extmetadata?.Artist?.value ?? '';
    const artist = artistRaw.replace(/<[^>]+>/g, '').trim().slice(0, 64);
    const pageUrl =
      info.descriptionurl ||
      p.canonicalurl ||
      p.fullurl ||
      `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`;

    results.push({
      id: `wm-${p.pageid}`,
      title: cleanTitle,
      source: 'wikimedia',
      kind: isSvg ? 'svg' : 'image',
      previewUrl: info.thumburl || info.url,
      assetUrl: isSvg ? info.url : info.thumburl || info.url,
      license: info.extmetadata?.LicenseShortName?.value || 'CC / Public Domain',
      licenseUrl: info.extmetadata?.LicenseUrl?.value,
      sourceUrl: pageUrl,
      author: artist || 'Wikimedia Commons Contributor',
      width: info.width,
      height: info.height,
    });
  }

  return results;
}

export async function searchOpenverseAssets(query: string): Promise<OnlineAssetResult[]> {
  const q = query.trim() || 'minimal nature';
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=20`;
  const res = await fetch(url);
  if (!res.ok) {
    let msg = `Openverse returned ${res.status}`;
    try {
      const errBody = (await res.json()) as { detail?: string };
      if (errBody.detail) msg = errBody.detail;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const data = (await res.json()) as {
    results?: Array<{
      id: string;
      title?: string;
      url: string;
      thumbnail?: string;
      foreign_landing_url?: string;
      detail_url?: string;
      license?: string;
      license_version?: string;
      license_url?: string;
      creator?: string;
      width?: number;
      height?: number;
    }>;
  };

  return (data.results ?? []).map((item) => {
    const rawLic = (item.license || 'cc').toUpperCase();
    const formattedLic =
      rawLic === 'CC0' || rawLic === 'PDM'
        ? rawLic
        : rawLic.startsWith('CC')
        ? rawLic
        : `CC ${rawLic}${item.license_version ? ` ${item.license_version}` : ''}`;
    return {
      id: `ov-${item.id}`,
      title: item.title || 'Openverse Image',
      source: 'openverse',
      kind: item.url.toLowerCase().endsWith('.svg') ? 'svg' : 'image',
      previewUrl: item.thumbnail || item.url,
      assetUrl: item.url,
      license: formattedLic,
      licenseUrl: item.license_url,
      sourceUrl: item.foreign_landing_url || `https://openverse.org/image/${item.id}`,
      author: item.creator || 'Openverse Creator',
      width: item.width,
      height: item.height,
    };
  });
}

export async function fetchOnlineAssetPayload(
  asset: OnlineAssetResult
): Promise<{ kind: 'svg'; svgMarkup: string } | { kind: 'image'; dataUrl: string; width: number; height: number }> {
  if (asset.kind === 'svg') {
    const res = await fetch(asset.assetUrl);
    if (!res.ok) throw new Error('Failed to download SVG asset');
    const svgMarkup = await res.text();
    if (!svgMarkup.includes('<svg')) {
      throw new Error('Downloaded file is not valid SVG');
    }
    return { kind: 'svg', svgMarkup };
  }

  // Try fetching the raster image as a CORS-clean blob so it works offline & exports cleanly
  const tryUrls = [asset.assetUrl];
  if (asset.previewUrl && asset.previewUrl !== asset.assetUrl) {
    tryUrls.push(asset.previewUrl);
  }

  for (const targetUrl of tryUrls) {
    try {
      const res = await fetch(targetUrl, { mode: 'cors' });
      if (!res.ok) continue;
      const blob = await res.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      const dims = await new Promise<{ width: number; height: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth || 600, height: img.naturalHeight || 600 });
        img.onerror = () => resolve({ width: asset.width || 600, height: asset.height || 600 });
        img.src = dataUrl;
      });
      return { kind: 'image', dataUrl, width: dims.width, height: dims.height };
    } catch {
      // try next URL
    }
  }

  throw new Error(
    'This external image host restricts cross-origin canvas downloads. Try another item or Wikimedia Commons.'
  );
}
