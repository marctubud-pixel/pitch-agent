import {hasReviewCopy} from './client-copy.mjs';
import {speakerNotes} from './editorial.mjs';
import {directions,studyIndices} from './direction-studies.mjs';
import {measureAssets,planArtDirection,composePage,typeset} from './page-direction.mjs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyManuscriptEdits } from './layout-pages.mjs';
import { chromiumPath } from './runtime-dependencies.mjs';

const appRoot = fileURLToPath(new URL('../../apps/workbench-preview/', import.meta.url));
const requireApp = createRequire(join(appRoot, 'package.json'));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

export const DECK_STYLES = ['bento', 'editorial', 'consulting', ...directions.map(d=>d.id)];
export const DECK_STYLE_LABELS = {
  ...Object.fromEntries(directions.map(d=>[d.id,d.name])),
  bento: '现代 4A',
  editorial: '东方画册',
  consulting: '商务咨询',
};

export function normalizeDeckStyle(value) {
  return DECK_STYLES.includes(value) ? value : 'bento';
}

function esc(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replace(/(\d+(?:\.\d+)?)(%|糖|元|亿|万|家|杯|克|袋|盒|mL|ml|年)/gu, '<span class="nowrap">$1$2</span>');
}

function extractHeadlineStats(points = []) {
  const stats = [];
  const seen = new Set();
  for (const pt of points) {
    const matches = [...String(pt || '').matchAll(/(超?\d+(?:\.\d+)?%)/gu)];
    for (const m of matches) {
      const val = m[1];
      if (seen.has(val)) continue;
      seen.add(val);
      // Extract short 8-14 char context right after the stat
      const after = String(pt).slice(m.index + val.length).split(/[，,。；;]/u)[0]
        .replace(/^(?:的)?(?:泛消费者|受访宠主|受访者|消费者)?/u, '').trim();
      stats.push({ value: val, caption: clampText(after || '核心消费指标', 14) });
      if (stats.length >= 2) return stats;
    }
  }
  return stats;
}

function rgbToHex(rgbStr) {
  if (!rgbStr) return null;
  const m = rgbStr.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/);
  if (!m) return null;
  const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
  if (a < 0.03) return null;
  const hex = [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase();
  return { hex, alpha: a };
}

function mapFontFamily(ff) {
  // Test the first family, not the "serif" suffix of a sans-serif fallback.
  const first = (ff || '').split(',')[0].trim().replace(/^["']|["']$/gu, '');
  if (/^(?:Songti SC|serif|Georgia|STSong|Noto Serif(?: SC)?)$/iu.test(first)) return 'Songti SC';
  if (/^(?:monospace|Menlo|IBM Plex Mono|Courier(?: New)?)$/iu.test(first)) return 'Menlo';
  return 'PingFang SC';
}

function clampText(text, maxChars) {
  const chars = [...String(text || '').trim()];
  return chars.length <= maxChars ? chars.join('') : chars.slice(0, maxChars - 1).join('') + '…';
}

/**
 * Extract percentage metrics from page.points with clean, readable Chinese labels.
 * Flags whether all metrics share the same ratio scope (for native PPTX addChart)
 * vs. mixed growth/share metrics (rendered as editable horizontal data bars).
 */
function extractPercentMetrics(points = []) {
  const growthRe = /同比增长|环比增长|同比增|增速|增长|下降|低于|高于|涨幅|跌幅/u;
  const out = [];
  const seen = new Set();
  for (const pt of points) {
    const clauses = pt.split(/[，,；;。]/u).map((s) => s.trim()).filter(Boolean);
    let subjectHint = '';
    for (const clause of clauses) {
      const m = clause.match(/(\d+(?:\.\d+)?)\s*%/);
      if (!m) {
        const hint = clause
          .replace(/^(?:\d{4}年|同年|在|据|同一报告里|其中|而|以及|同时|且)+/u, '')
          .replace(/\d+(?:\.\d+)?(?:亿元|万元|元|万|亿|人|户|家|件|盒|袋|倍).*$/u, '')
          .replace(/《[^》]*》中?/gu, '')
          .trim();
        if (hint.length >= 2 && hint.length <= 14) subjectHint = hint;
        continue;
      }
      const val = Number(m[1]);
      if (!Number.isFinite(val) || val <= 0 || val > 100) continue;
      const isGrowth = growthRe.test(clause);
      let label = clause
        .replace(/(\d+(?:\.\d+)?)\s*%/g, '')
        .replace(/^(?:在|据|同年|同一报告里|其中|而|以及|同时|且)+/u, '')
        .replace(/《[^》]*》中?/gu, '')
        .replace(/^[^，,。]*?(?:报告|调查|调研|数据)中?/u, '')
        .replace(/^(?:高于|低于)/u, '')
        .replace(/(?:占比|占|达|达到|为|者占|约为)$/u, '')
        .replace(/[：:（）()《》“”「」]/gu, '')
        .trim();
      if (/^(?:同比增|同比增长|环比增长|增速|增长)$/u.test(label)) {
        label = (subjectHint ? subjectHint + '同比增速' : '同比增速');
      } else if (isGrowth && !/增速|增长|下降/u.test(label)) {
        label = label + '增速';
      }
      const shortLabel = clampText(label || subjectHint || '关键指标', 12);
      const key = `${shortLabel}:${val}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ label: shortLabel, value: val, isGrowth, raw: clause });
    }
  }
  return out.slice(0, 4);
}

function splitPeerLine(line) {
  const colon = line.match(/^([^，,：:]{2,14})[：:]\s*(.+)$/u);
  if (colon) {
    return { brand: colon[1].trim(), detail: colon[2].trim() };
  }
  const m = line.match(/^([^，,：:用将以把在的]{2,10})(?:用|以|将|把|在|通过|主推|采用)(.+)$/u);
  if (m && !/^(?:两家|三家|多数|同类|竞品|行业|市场|品牌|主要|目前|常见)/u.test(m[1].trim())) {
    return { brand: m[1].trim(), detail: line.trim() };
  }
  return { brand: '', detail: line.trim() };
}

function paletteFor(style, theme = {}) {
  const primary = (theme.primary || '#163028').replace(/^#?/, '#');
  const accent = (theme.accent || '#C48A3A').replace(/^#?/, '#');
  if (style === 'editorial') {
    return {
      bg: '#F5F1E7',
      dark: '#141311',
      dark2: '#22201D',
      card: '#FAF7F0',
      soft: '#E7E1D3',
      ink: '#141311',
      mute: '#6E6A61',
      line: '#CFC8B8',
      accent: '#9E2F24',
      accentSoft: '#F3E5E1',
      gold: '#A88952',
      white: '#FFFFFF',
    };
  }
  if (style === 'consulting') {
    return {
      bg: '#F7F5F0',
      dark: primary,
      dark2: '#1D3B31',
      card: '#FFFFFF',
      soft: '#ECE8DF',
      ink: '#1A1F1D',
      mute: '#5B635F',
      line: '#D8D2C5',
      accent,
      accentSoft: '#F6EBDC',
      gold: accent,
      white: '#FFFFFF',
    };
  }
  // Default: 'bento' (Modern 4A Bento Fusion)
  return {
    bg: '#F2F1EC',
    dark: '#0F1E1A',
    dark2: primary === '#143F9B' ? '#193C32' : primary,
    card: '#FFFFFF',
    soft: '#E8E5DC',
    ink: '#161A18',
    mute: '#616965',
    line: '#E0DDD4',
    accent: accent === '#E1BC42' ? '#D49B4B' : accent,
    accentSoft: '#FAF3E6',
    gold: '#D49B4B',
    white: '#FFFFFF',
  };
}

function buildHtmlSlides({ title, plan, imageByName, style, theme, art }) {
  const P = paletteFor(style, theme);
  const total = plan.pages.length;
  const deckLabel = theme.brandName || clampText(plan.pages[0]?.title || title, 20) || '品牌提案';
  const allFigures = new Map([...plan.figures, ...(plan.derivatives ?? []), ...(plan.peerImages ?? [])].map((f) => [f.id, f]));
  const copyByDir = new Map((plan.copy ?? []).filter((d) => d?.name).map((d) => [d.name, d]));
  const styleLabel = DECK_STYLE_LABELS[style] || '现代 4A';

  const imgTag = (img, css, fit = 'contain') => {
    if (!img) return '';
    return `<img data-ppt="img" data-asset="${esc(img.id)}" src="${img.data}" alt="${esc(img.alt || img.id)}" style="${css};object-fit:${fit}" />`;
  };

  const footerHtml = (num, dark = false) => {
    const col = dark ? '#8FA39C' : P.mute;
    return `
      <div data-ppt="text" style="position:absolute;left:56px;bottom:18px;font-size:11px;color:${col}">${esc(deckLabel)}</div>
      <div data-ppt="text" class="mono" style="position:absolute;right:56px;bottom:18px;font-size:11px;color:${col}">${String(num).padStart(2, '0')} / ${String(total).padStart(2, '0')}</div>
    `;
  };

  const headerHtml = (eyebrow, heading) => {
    const labelText = String(eyebrow || '').trim();
    if (style === 'editorial') {
      return `
        ${labelText ? `<div data-ppt="text" class="mono" style="position:absolute;left:60px;top:32px;font-size:11.5px;letter-spacing:.12em;color:${P.mute}">${esc(labelText)}</div>` : ''}
        <div data-ppt="text" class="serif" style="position:absolute;left:60px;top:60px;width:1160px;font-size:32px;font-weight:700;color:${P.ink}">${esc(heading)}</div>
        <div data-ppt="line" style="position:absolute;left:60px;top:116px;width:1160px;height:1px;background:${P.line}"></div>
      `;
    }
    if (style === 'consulting') {
      return `
        <div data-ppt="shape" style="position:absolute;left:60px;top:38px;width:34px;height:4px;background:${P.accent}"></div>
        ${labelText ? `<div data-ppt="text" style="position:absolute;left:104px;top:30px;font-size:12px;font-weight:700;color:${P.mute};letter-spacing:.04em">${esc(labelText)}</div>` : ''}
        <div data-ppt="text" style="position:absolute;left:60px;top:56px;width:1160px;font-size:28px;font-weight:700;color:${P.ink}">${esc(heading)}</div>
        <div data-ppt="line" style="position:absolute;left:60px;top:112px;width:1160px;height:1px;background:${P.line}"></div>
      `;
    }
    // bento (现代 4A Editorial Header: warm-gold micro-bar + tracked section label + bold serif title + 1px rule)
    return `
      <div data-ppt="shape" style="position:absolute;left:56px;top:38px;width:28px;height:3px;background:${P.accent}"></div>
      ${labelText ? `<div data-ppt="text" class="mono" style="position:absolute;left:94px;top:31px;font-size:11.5px;font-weight:700;letter-spacing:.12em;color:${P.mute}">${esc(clampText(labelText, 18))}</div>` : ''}
      <div data-ppt="text" class="serif" style="position:absolute;left:56px;top:58px;width:1168px;font-size:30px;font-weight:700;color:${P.ink}">${esc(heading)}</div>
      <div data-ppt="line" style="position:absolute;left:56px;top:112px;width:1168px;height:1px;background:${P.line}"></div>
    `;
  };

  let directionCounter = 0;
  let workCounter = 0;
  const chartSpecs = new Map(); // pageIndex -> native chart spec for PPTX injection
  const slideTemplates = [];

  const slideHtmls = plan.pages.map((page, idx) => {
    const decision = art.decisions[idx];
    // A requested gallery repair owns the full image frame and its caption.
    const gallery = page.role === 'work' && page.refinements?.includes('gallery');
    // Classic strategies and no-image comparisons keep each protected sentence in one native text object.
    // The closing salutation and its follow-up also remain separately addressable.
    const classic = !art.profile.direction && !page.editorial &&
      (page.role === 'close' || page.role === 'strategy' || (page.role === 'peers' && !page.figures?.length));
    const designed = !gallery && !classic && composePage(page, decision, art, imageByName, chartSpecs, idx);
    if (designed) {
      slideTemplates[idx] = decision.template;
      return designed;
    }
    // Keep the compatibility path for draft roles outside the planned families.
    const num = page.number;
    const pts = page.points ?? [];
    const refinements = page.refinements ?? [];
    const pageImgs = (page.figures ?? []).map((id) => {
      const fig = allFigures.get(id);
      return fig ? { fig, img: imageByName.get(fig.name) } : null;
    }).filter((x) => x?.img);

    // 1. COVER — Pure typographic cover (100% manuscript-faithful, zero artwork spoilers, zero fabricated copy)
    if (page.role === 'cover') {
      slideTemplates[idx] = 'cover.type';
      const sub = pts.join(' · ');
      const coverTitleSize = page.title.length > 16 ? 48 : page.title.length > 11 ? 54 : 62;
      if (style === 'editorial') {
        return `<section class="slide" style="background:${P.bg}">
          <div data-ppt="shape" style="position:absolute;left:96px;top:138px;width:56px;height:4px;background:${P.accent}"></div>
          ${page.label ? `<div data-ppt="text" class="mono" style="position:absolute;left:96px;top:160px;font-size:12.5px;letter-spacing:.14em;color:${P.mute}">${esc(page.label)}</div>` : ''}
          <div data-ppt="text" class="serif" style="position:absolute;left:96px;top:220px;width:1080px;font-size:${coverTitleSize}px;font-weight:700;line-height:1.28;color:${P.ink}">${esc(page.title)}</div>
          ${sub ? `
            <div data-ppt="line" style="position:absolute;left:96px;top:418px;width:88px;height:1.5px;background:${P.accent}"></div>
            <div data-ppt="text" style="position:absolute;left:96px;top:448px;width:920px;font-size:21px;line-height:1.75;color:${P.mute}">${esc(sub)}</div>
          ` : ''}
          ${footerHtml(num)}
        </section>`;
      }
      if (style === 'consulting') {
        return `<section class="slide" style="background:${P.dark};color:#fff">
          <div data-ppt="shape" style="position:absolute;left:0;top:0;width:24px;height:720px;background:${P.accent}"></div>
          <div data-ppt="shape" style="position:absolute;left:108px;top:154px;width:64px;height:4px;background:${P.accent}"></div>
          ${page.label ? `<div data-ppt="text" class="mono" style="position:absolute;left:108px;top:174px;font-size:13px;font-weight:700;color:${P.accent};letter-spacing:.12em">${esc(page.label)}</div>` : ''}
          <div data-ppt="text" class="serif" style="position:absolute;left:108px;top:232px;width:1040px;font-size:${coverTitleSize}px;font-weight:700;line-height:1.28;color:#FFFFFF">${esc(page.title)}</div>
          ${sub ? `
            <div data-ppt="line" style="position:absolute;left:108px;top:430px;width:540px;height:1px;background:#335247"></div>
            <div data-ppt="text" style="position:absolute;left:108px;top:456px;width:960px;font-size:21px;line-height:1.7;color:#D4DFDA">${esc(sub)}</div>
          ` : ''}
          ${footerHtml(num, true)}
        </section>`;
      }
      // bento (现代 4A): Pure architectural typographic cover — dramatic scale contrast, clean left axis, pure negative space on right (ZERO empty placeholder box!)
      const titleParts = page.title.split(/\s*[·｜|]\s*/u).filter(Boolean);
      const hasBrandSplit = titleParts.length >= 2 && titleParts[0].length <= 8;
      return `<section class="slide" style="background:${P.dark};color:#fff">
        <div data-ppt="shape" style="position:absolute;left:920px;top:0;width:360px;height:720px;background:${P.dark2}"></div>
        <div data-ppt="line" style="position:absolute;left:920px;top:0;width:1px;height:720px;background:#2A493E"></div>
        <div data-ppt="shape" style="position:absolute;left:96px;top:132px;width:64px;height:4px;background:${P.accent}"></div>
        ${hasBrandSplit ? `
          <div data-ppt="text" class="serif" style="position:absolute;left:96px;top:172px;width:760px;font-size:96px;font-weight:700;line-height:1.08;letter-spacing:.06em;color:#FFFFFF">${esc(titleParts[0])}</div>
          <div data-ppt="text" class="serif" style="position:absolute;left:96px;top:300px;width:760px;font-size:38px;font-weight:700;line-height:1.35;letter-spacing:.03em;color:${P.accent}">${esc(titleParts.slice(1).join(' · '))}</div>
        ` : `
          <div data-ppt="text" class="serif" style="position:absolute;left:96px;top:192px;width:780px;font-size:${coverTitleSize}px;font-weight:700;line-height:1.25;color:#FFFFFF">${esc(page.title)}</div>
        `}
        ${sub ? `
          <div data-ppt="line" style="position:absolute;left:96px;top:454px;width:540px;height:1px;background:#35594C"></div>
          <div data-ppt="text" style="position:absolute;left:96px;top:482px;width:760px;font-size:20px;line-height:1.7;letter-spacing:.02em;color:#CFE0D9">${esc(sub)}</div>
        ` : ''}
        ${footerHtml(num, true)}
      </section>`;
    }

    // 2. CONTENTS — Editorial 4A Magazine TOC (Left dark architectural column + Right hairline-separated rows, zero empty boxes!)
    if (page.role === 'contents') {
      slideTemplates[idx] = 'contents.list';
      const items = pts.length ? pts : [];
      const step = Math.min(118, Math.floor(496 / Math.max(1, items.length)));
      const startY = Math.max(124, Math.round((720 - items.length * step) / 2));
      if (style === 'editorial') {
        return `<section class="slide" style="background:${P.bg}">
          <div data-ppt="text" class="serif" style="position:absolute;left:72px;top:138px;width:300px;font-size:56px;font-weight:700;line-height:1.15;color:${P.ink}">${esc(page.title)}</div>
          <div data-ppt="shape" style="position:absolute;left:72px;top:222px;width:56px;height:3px;background:${P.accent}"></div>
          ${items.map((item, i) => `
            <div data-ppt="line" style="position:absolute;left:452px;top:${startY + i * step}px;width:768px;height:1px;background:${P.line}"></div>
            <div data-ppt="text" class="serif" style="position:absolute;left:452px;top:${startY + 22 + i * step}px;font-size:34px;font-weight:700;color:${P.accent}">${String(i + 1).padStart(2, '0')}</div>
            <div data-ppt="text" class="serif" style="position:absolute;left:532px;top:${startY + 26 + i * step}px;width:680px;font-size:${items.length > 5 ? 21 : 26}px;font-weight:700;color:${P.ink}">${esc(item)}</div>
          `).join('')}
          ${footerHtml(num)}
        </section>`;
      }
      return `<section class="slide" style="background:${P.bg}">
        <div data-ppt="shape" style="position:absolute;left:0;top:0;width:392px;height:720px;background:${P.dark}"></div>
        <div data-ppt="shape" style="position:absolute;left:72px;top:174px;width:52px;height:4px;background:${P.accent}"></div>
        <div data-ppt="text" class="serif" style="position:absolute;left:72px;top:206px;width:260px;font-size:54px;font-weight:700;color:#FFFFFF">${esc(page.title)}</div>
        <div data-ppt="line" style="position:absolute;left:72px;top:300px;width:220px;height:1px;background:#2E4F43"></div>
        ${items.map((item, i) => `
          <div data-ppt="line" style="position:absolute;left:460px;top:${startY + i * step}px;width:760px;height:1px;background:${P.line}"></div>
          <div data-ppt="text" class="serif" style="position:absolute;left:460px;top:${startY + 20 + i * step}px;font-size:38px;font-weight:700;color:${i === 2 ? P.accent : P.dark2}">${String(i + 1).padStart(2, '0')}</div>
          <div data-ppt="text" class="serif" style="position:absolute;left:546px;top:${startY + 28 + i * step}px;width:668px;font-size:${items.length > 5 ? 21 : 26}px;font-weight:700;color:${P.ink}">${esc(item)}</div>
        `).join('')}
        ${footerHtml(num)}
      </section>`;
    }

    // 3. BRIEF — Asymmetric Editorial Tension Spread (Left deep-ink mission anchor + Right hairline-separated pillars, zero empty boxes!)
    if (page.role === 'brief') {
      slideTemplates[idx] = 'summary.list';
      if (pts.length >= 2) {
        const { brand: heroBrand, detail: heroDetail } = splitPeerLine(pts[0]);
        const rightPts = pts.slice(1);
        const step = Math.min(186, Math.floor(492 / Math.max(1, rightPts.length)));
        const fontSz = rightPts.length > 3 ? 14.5 : 16.5;
        return `<section class="slide" style="background:${P.bg}">
          ${headerHtml(page.label || '课题解读', page.title)}
          <div data-ppt="shape" style="position:absolute;left:56px;top:144px;width:452px;height:498px;background:${style === 'editorial' ? P.accentSoft : P.dark}"></div>
          <div data-ppt="shape" style="position:absolute;left:56px;top:144px;width:452px;height:5px;background:${P.accent}"></div>
          <div data-ppt="text" class="mono" style="position:absolute;left:88px;top:182px;font-size:13px;font-weight:700;letter-spacing:.12em;color:${P.accent}">01${heroBrand ? ' · ' + esc(heroBrand) : ''}</div>
          <div data-ppt="text" class="serif" style="position:absolute;left:88px;top:226px;width:388px;font-size:${heroDetail.length > 48 ? 22 : 26}px;font-weight:700;line-height:1.58;color:${style === 'editorial' ? P.ink : '#FFFFFF'}">${esc(heroDetail)}</div>
          <div data-ppt="line" style="position:absolute;left:88px;top:572px;width:64px;height:2px;background:${P.accent}"></div>
          ${rightPts.map((pt, i) => {
            const { brand, detail } = splitPeerLine(pt);
            const y = 148 + i * step;
            return `
              ${i > 0 ? `<div data-ppt="line" style="position:absolute;left:552px;top:${y - 16}px;width:672px;height:1px;background:${P.line}"></div>` : ''}
              <div data-ppt="text" class="serif" style="position:absolute;left:552px;top:${y + 6}px;font-size:28px;font-weight:700;color:${i === rightPts.length - 1 ? P.accent : P.dark2}">0${i + 2}</div>
              ${brand
                ? `<div data-ppt="text" class="serif" style="position:absolute;left:618px;top:${y + 10}px;width:606px;font-size:20px;font-weight:700;color:${P.ink}">${esc(brand)}</div>
                   <div data-ppt="text" style="position:absolute;left:618px;top:${y + 44}px;width:606px;font-size:${fontSz}px;line-height:1.68;color:${P.mute}">${esc(detail)}</div>`
                : `<div data-ppt="text" style="position:absolute;left:618px;top:${y + 12}px;width:606px;font-size:${fontSz}px;line-height:1.68;color:${P.ink}">${esc(detail)}</div>`}
            `;
          }).join('')}
          ${footerHtml(num)}
        </section>`;
      }
      return `<section class="slide" style="background:${P.bg}">
        ${headerHtml(page.label || '课题解读', page.title)}
        <div data-ppt="text" class="serif" style="position:absolute;left:56px;top:180px;width:1168px;font-size:24px;line-height:1.75;color:${P.ink}">${esc(pts[0] || '')}</div>
        ${footerHtml(num)}
      </section>`;
    }

    // 4. TREND — Chart ONLY when all percentages share the same scope/denominator; otherwise clean conclusion cards!
    if (page.role === 'trend') {
      slideTemplates[idx] = 'summary.list';
      // Structured "dimension · label value%：detail" entries can describe
      // different questions. Only chart the repeated leading dimension.
      // Keep the complete supporting text, including other dimensions.
      const series = pts.map((point) => point.match(/^([^·：:]{1,16}?)\s*·\s*([^·：:%]{1,18}?)\s+(\d+(?:\.\d+)?)%\s*[：:]/u));
      const grouped = series.length && series.every(Boolean);
      const metrics = grouped
        ? series.filter((match) => match[1] === series[0][1] && Number(match[3]) <= 100)
          .slice(0, 4).map((match) => ({
            value: Number(match[3]), label: match[2].trim(), isGrowth: /增速|同比|增长|环比|下降/u.test(match[2]),
          }))
        : extractPercentMetrics(pts);
      const sourceNote = (page.sources ?? []).map((s) => s.source).filter(Boolean).join(' · ');
      if (metrics.length >= 2) {
        if (style === 'editorial') {
          const colW = Math.floor((1160 - (metrics.length - 1) * 36) / metrics.length);
          const lineStep = Math.min(56, Math.floor(236 / Math.max(1, pts.length)));
          return `<section class="slide" style="background:${P.bg}">
            ${headerHtml(page.label || '趋势洞察', page.title)}
            ${metrics.map((m, i) => {
              const x = 60 + i * (colW + 36);
              const col = i === metrics.length - 1 ? P.accent : P.ink;
              return `
                <div data-ppt="text" class="serif" style="position:absolute;left:${x}px;top:164px;font-size:82px;font-weight:700;color:${col};line-height:1">${m.value}%</div>
                <div data-ppt="shape" style="position:absolute;left:${x}px;top:270px;width:${colW}px;height:6px;background:${P.soft}"></div>
                <div data-ppt="shape" style="position:absolute;left:${x}px;top:270px;width:${Math.max(12, Math.round(colW * m.value / 100))}px;height:6px;background:${col}"></div>
                <div data-ppt="text" style="position:absolute;left:${x}px;top:294px;width:${colW}px;font-size:18px;font-weight:700;color:${P.ink}">${esc(m.label)}</div>
              `;
            }).join('')}
            <div data-ppt="line" style="position:absolute;left:60px;top:372px;width:1160px;height:1px;background:${P.line}"></div>
            ${pts.map((pt, i) => `
              <div data-ppt="text" style="position:absolute;left:60px;top:${390 + i * lineStep}px;width:1160px;font-size:${pts.length > 4 ? 13.5 : 15.5}px;line-height:1.5;color:${P.mute}">· ${esc(pt)}</div>
            `).join('')}
            ${sourceNote ? `<div data-ppt="text" style="position:absolute;left:60px;top:636px;width:1100px;font-size:11.5px;color:${P.mute}">来源：${esc(sourceNote)}</div>` : ''}
            ${footerHtml(num)}
          </section>`;
        }

        // Bento & Consulting: Native PPTX bar chart when all metrics share ratio scope;
        // clean editable horizontal data bars when growth & share metrics appear together.
        const sameScopeRatios = metrics.every((m) => !m.isGrowth);
        const maxVal = Math.min(100, Math.max(60, Math.ceil(Math.max(...metrics.map((m) => m.value)) / 10) * 10 + 10));
        if (sameScopeRatios) {
          chartSpecs.set(idx, {
            x: 68, y: 186, w: 690, h: 350,
            labels: metrics.map((m) => m.label),
            values: metrics.map((m) => m.value),
            maxVal,
            color: P.dark2.slice(1),
          });
        }
        const barPptAttr = sameScopeRatios ? '' : ' data-ppt="shape"';
        const barTxtAttr = sameScopeRatios ? '' : ' data-ppt="text"';
        const cardGap = pts.length > 4 ? 10 : 14;
        const cardH = Math.floor((492 - (Math.max(1, pts.length) - 1) * cardGap) / Math.max(1, pts.length));
        return `<section class="slide" style="background:${P.bg}">
          ${headerHtml(page.label || '趋势洞察', page.title)}
          <div data-ppt="shape" style="position:absolute;left:56px;top:138px;width:714px;height:492px;border-radius:${style === 'bento' ? '14px' : '2px'};background:${P.card};border:1px solid ${P.line}"></div>
          <div data-ppt="text" style="position:absolute;left:84px;top:162px;font-size:16px;font-weight:700;color:${P.ink}">${grouped ? esc(series[0][1]) + '（%）' : sameScopeRatios ? '关键指标对比（%）' : '关键趋势数据一览（%）'}</div>
          ${metrics.map((m, i) => {
            const y = 228 + i * Math.min(96, Math.floor(300 / metrics.length));
            const barCol = i === 0 ? P.dark2 : i === metrics.length - 1 ? P.accent : '#2F6655';
            return `
              <div${barTxtAttr} style="position:absolute;left:76px;top:${y}px;width:176px;font-size:14px;font-weight:600;color:${P.ink};text-align:right">${esc(m.label)}</div>
              <div${barPptAttr} style="position:absolute;left:266px;top:${y - 4}px;width:380px;height:28px;border-radius:${style === 'bento' ? '6px' : '0'};background:${P.soft}"></div>
              <div${barPptAttr} style="position:absolute;left:266px;top:${y - 4}px;width:${Math.max(18, Math.round(380 * m.value / maxVal))}px;height:28px;border-radius:${style === 'bento' ? '6px' : '0'};background:${barCol}"></div>
              <div${barTxtAttr} class="mono" style="position:absolute;left:660px;top:${y - 2}px;font-size:17.5px;font-weight:700;color:${barCol}">${m.value}%</div>
            `;
          }).join('')}
          ${sourceNote ? `<div data-ppt="text" style="position:absolute;left:84px;top:586px;width:660px;font-size:11.5px;color:${P.mute}">来源：${esc(sourceNote)}</div>` : ''}
          ${pts.map((pt, i) => {
            const y = 138 + i * (cardH + cardGap);
            const darkCard = style === 'bento' && i === 0;
            return `
              <div data-ppt="shape" style="position:absolute;left:792px;top:${y}px;width:432px;height:${cardH}px;border-radius:${style === 'bento' ? '14px' : '2px'};background:${darkCard ? P.dark2 : P.card};border:1px solid ${darkCard ? P.dark2 : P.line}"></div>
              <div data-ppt="text" style="position:absolute;left:818px;top:${y + Math.min(18, Math.round(cardH * 0.16))}px;width:380px;font-size:${pts.length > 4 ? 12.5 : 14.5}px;line-height:1.52;color:${darkCard ? '#FFFFFF' : P.ink}">${esc(pt)}</div>
            `;
          }).join('')}
          ${footerHtml(num)}
        </section>`;
      }
      // Qualitative or multi-scope trend/insight: clean multi-card layout (zero forced bar charts!)
      const cols = Math.min(3, Math.max(1, pts.length));
      const rows = Math.max(1, Math.ceil(pts.length / cols));
      const cardW = Math.floor((1168 - (cols - 1) * 20) / cols);
      const availH = sourceNote ? 452 : 486;
      const h = rows === 1 ? availH : Math.floor((availH - (rows - 1) * 18) / rows);
      return `<section class="slide" style="background:${P.bg}">
        ${headerHtml(page.label || '趋势洞察', page.title)}
        ${pts.map((pt, i) => {
          const x = 56 + (i % cols) * (cardW + 20);
          const y = 148 + Math.floor(i / cols) * (h + 18);
          const darkFirst = style === 'bento' && i === 0 && pts.length <= 3;
          return `
            <div data-ppt="shape" style="position:absolute;left:${x}px;top:${y}px;width:${cardW}px;height:${h}px;border-radius:${style === 'bento' ? '14px' : '2px'};background:${darkFirst ? P.dark2 : P.card};border:1px solid ${darkFirst ? P.dark2 : P.line}"></div>
            <div data-ppt="text" class="mono" style="position:absolute;left:${x + 26}px;top:${y + 24}px;font-size:20px;font-weight:700;color:${P.accent}">0${i + 1}</div>
            <div data-ppt="text" style="position:absolute;left:${x + 26}px;top:${y + 66}px;width:${cardW - 52}px;font-size:${rows > 2 ? 14 : 17.5}px;line-height:1.7;color:${darkFirst ? '#FFFFFF' : P.ink}">${esc(pt)}</div>
          `;
        }).join('')}
        ${sourceNote ? `<div data-ppt="text" style="position:absolute;left:56px;top:628px;width:1168px;font-size:11.5px;color:${P.mute}">来源：${esc(sourceNote)}</div>` : ''}
        ${footerHtml(num)}
      </section>`;
    }

    // 4B. AUDIENCE — Big Stat Hero Editorial Board (Left auto-extracted KPI pull-numbers + Right hairline-separated scenario rows)
    if (page.role === 'audience') {
      slideTemplates[idx] = 'summary.list';
      const sourceNote = [...new Set((page.sources ?? []).map((s) => s.source).filter(Boolean))].join('、');
      const heroPt = pts[0] || '';
      const rightPts = pts.slice(1);
      const stats = extractHeadlineStats(pts);
      // Leave room for the CJK qualifier and the native percent glyph.
      const statSize = Math.min(56, Math.floor(164 / Math.max(1, ...stats.map(({ value }) =>
        [...value].reduce((w, ch) => w + (ch === '超' || ch === '%' ? 1 : 0.62), 0)))));
      const availH = sourceNote ? 470 : 500;
      const step = rightPts.length ? Math.floor(availH / rightPts.length) : availH;
      const { brand: heroTitle, detail: heroBody } = splitPeerLine(heroPt);
      return `<section class="slide" style="background:${P.bg}">
        ${headerHtml(page.label || '人群与场景', page.title)}
        ${rightPts.length ? `
          <div data-ppt="shape" style="position:absolute;left:56px;top:142px;width:438px;height:${availH}px;background:${style === 'editorial' ? P.accentSoft : P.dark}"></div>
          <div data-ppt="shape" style="position:absolute;left:56px;top:142px;width:438px;height:4px;background:${P.accent}"></div>
          ${stats.length >= 2 ? `
            <div data-ppt="text" class="serif" style="position:absolute;left:86px;top:172px;width:176px;white-space:nowrap;font-size:${statSize}px;font-weight:700;line-height:1;color:${P.accent}">${esc(stats[0].value)}</div>
            <div data-ppt="text" style="position:absolute;left:86px;top:240px;width:176px;font-size:13.5px;line-height:1.45;color:${style === 'editorial' ? P.mute : '#BFD0C9'}">${esc(stats[0].caption)}</div>
            <div data-ppt="line" style="position:absolute;left:270px;top:178px;width:1px;height:86px;background:${style === 'editorial' ? P.line : '#2C4A3F'}"></div>
            <div data-ppt="text" class="serif" style="position:absolute;left:290px;top:172px;width:176px;white-space:nowrap;font-size:${statSize}px;font-weight:700;line-height:1;color:${style === 'editorial' ? P.ink : '#FFFFFF'}">${esc(stats[1].value)}</div>
            <div data-ppt="text" style="position:absolute;left:290px;top:240px;width:178px;font-size:13.5px;line-height:1.45;color:${style === 'editorial' ? P.mute : '#BFD0C9'}">${esc(stats[1].caption)}</div>
            <div data-ppt="line" style="position:absolute;left:86px;top:292px;width:378px;height:1px;background:${style === 'editorial' ? P.line : '#2C4A3F'}"></div>
            ${heroTitle ? `<div data-ppt="text" class="serif" style="position:absolute;left:86px;top:318px;width:378px;font-size:21px;font-weight:700;color:${style === 'editorial' ? P.ink : '#FFFFFF'}">${esc(heroTitle)}</div>` : ''}
            <div data-ppt="text" style="position:absolute;left:86px;top:${heroTitle ? 358 : 322}px;width:378px;font-size:15.5px;line-height:1.72;color:${style === 'editorial' ? P.ink : '#D7E4DF'}">${esc(heroBody)}</div>
          ` : `
            <div data-ppt="text" class="mono" style="position:absolute;left:86px;top:176px;font-size:12.5px;font-weight:700;color:${P.accent};letter-spacing:.12em">01 · 核心人群与痛点</div>
            ${heroTitle ? `<div data-ppt="text" class="serif" style="position:absolute;left:86px;top:214px;width:378px;font-size:27px;font-weight:700;line-height:1.35;color:${style === 'editorial' ? P.ink : '#FFFFFF'}">${esc(heroTitle)}</div>` : ''}
            <div data-ppt="text" style="position:absolute;left:86px;top:${heroTitle ? 286 : 222}px;width:378px;font-size:17px;line-height:1.78;color:${style === 'editorial' ? P.ink : '#E0EAE6'}">${esc(heroBody)}</div>
          `}
          ${rightPts.map((pt, i) => {
            const { brand, detail } = splitPeerLine(pt);
            const y = 148 + i * step;
            return `
              ${i > 0 ? `<div data-ppt="line" style="position:absolute;left:538px;top:${y - 14}px;width:686px;height:1px;background:${P.line}"></div>` : ''}
              <div data-ppt="text" class="serif" style="position:absolute;left:538px;top:${y + 6}px;font-size:26px;font-weight:700;color:${P.accent}">0${i + 2}</div>
              ${brand
                ? `<div data-ppt="text" class="serif" style="position:absolute;left:600px;top:${y + 10}px;width:624px;font-size:20px;font-weight:700;color:${P.ink}">${esc(brand)}</div>
                   <div data-ppt="text" style="position:absolute;left:600px;top:${y + 44}px;width:624px;font-size:${rightPts.length > 3 ? 14 : 15.5}px;line-height:1.68;color:${P.mute}">${esc(detail)}</div>`
                : `<div data-ppt="text" style="position:absolute;left:600px;top:${y + 10}px;width:624px;font-size:${rightPts.length > 3 ? 14.5 : 16}px;line-height:1.68;color:${P.ink}">${esc(detail)}</div>`}
            `;
          }).join('')}
        ` : `
          <div data-ppt="text" class="serif" style="position:absolute;left:56px;top:186px;width:1168px;font-size:22px;line-height:1.75;color:${P.ink}">${esc(heroPt)}</div>
        `}
        ${sourceNote ? `<div data-ppt="text" style="position:absolute;left:56px;top:632px;width:1168px;font-size:11.5px;color:${P.mute}">来源：${esc(sourceNote)}</div>` : ''}
        ${footerHtml(num)}
      </section>`;
    }

    // 5. PEERS — Real Competitor Visual Matrix (when peerImages present) OR 3-Column Comparison Cards
    if (page.role === 'peers') {
      slideTemplates[idx] = pageImgs.length ? 'compare.lineup' : 'summary.list';
      const stripColors = [P.dark2, P.accent, '#4A5550'];
      if (pageImgs.length > 0) {
        const count = Math.min(3, pageImgs.length);
        const shownImgs = pageImgs.slice(0, count);
        const bottomNote = pts.length > count ? pts.slice(count).join('；') : '';
        const colW = Math.floor((1168 - (count - 1) * 20) / count);
        const cardH = bottomNote ? 410 : 500;
        const imgH = bottomNote ? 230 : 292;
        return `<section class="slide" style="background:${P.bg}">
          ${headerHtml(page.label || '同类参考', page.title)}
          ${shownImgs.map((item, i) => {
            const x = 56 + i * (colW + 20);
            const pt = pts[i] || '';
            const { brand, detail } = splitPeerLine(pt);
            const caption = brand || item.fig.label || '';
            return `
              <div data-ppt="shape" style="position:absolute;left:${x}px;top:138px;width:${colW}px;height:${cardH}px;border-radius:${style === 'bento' ? '14px' : '2px'};background:${P.card};border:1px solid ${P.line}"></div>
              <div data-ppt="shape" style="position:absolute;left:${x + 12}px;top:150px;width:${colW - 24}px;height:${imgH}px;border-radius:${style === 'bento' ? '10px' : '2px'};background:${P.soft}"></div>
              ${imgTag(item.img, `position:absolute;left:${x + 18}px;top:156px;width:${colW - 36}px;height:${imgH - 12}px`, 'contain')}
              ${caption ? `<div data-ppt="text" class="serif" style="position:absolute;left:${x + 20}px;top:${164 + imgH}px;width:${colW - 40}px;font-size:18px;font-weight:700;color:${P.ink}">${esc(caption)}</div>` : ''}
              <div data-ppt="text" style="position:absolute;left:${x + 20}px;top:${(caption ? 196 : 168) + imgH}px;width:${colW - 40}px;font-size:13.5px;line-height:1.55;color:${P.mute}">${esc(detail)}</div>
            `;
          }).join('')}
          ${bottomNote ? `
            <div data-ppt="shape" style="position:absolute;left:56px;top:566px;width:1168px;height:80px;border-radius:${style === 'bento' ? '12px' : '2px'};background:${style === 'editorial' ? P.accentSoft : P.dark2}"></div>
            <div data-ppt="text" style="position:absolute;left:84px;top:586px;width:1112px;font-size:15px;font-weight:600;line-height:1.55;color:${style === 'editorial' ? P.ink : '#FFFFFF'}">${esc(bottomNote)}</div>
          ` : ''}
          ${footerHtml(num)}
        </section>`;
      }
      const mainPeers = pts.slice(0, Math.min(3, pts.length));
      const bottomNote = pts.length > 3 ? pts.slice(3).join('；') : '';
      const cols = Math.max(1, mainPeers.length);
      const colW = Math.floor((1168 - (cols - 1) * 20) / cols);
      const cardH = bottomNote ? 378 : 486;
      return `<section class="slide" style="background:${P.bg}">
        ${headerHtml(page.label || '同类参考', page.title)}
        ${mainPeers.map((pt, i) => {
          const { brand, detail } = splitPeerLine(pt);
          const x = 56 + i * (colW + 20);
          if (style === 'editorial') {
            return `
              ${i > 0 ? `<div data-ppt="line" style="position:absolute;left:${x - 10}px;top:156px;width:1px;height:${cardH}px;background:${P.line}"></div>` : ''}
              <div data-ppt="text" class="mono" style="position:absolute;left:${x + 6}px;top:162px;font-size:12.5px;font-weight:700;color:${P.accent}">0${i + 1}</div>
              ${brand ? `<div data-ppt="text" class="serif" style="position:absolute;left:${x + 6}px;top:194px;width:${colW - 16}px;font-size:26px;font-weight:700;color:${P.ink}">${esc(brand)}</div>` : ''}
              <div data-ppt="text" style="position:absolute;left:${x + 6}px;top:${brand ? 250 : 204}px;width:${colW - 16}px;font-size:16.5px;line-height:1.78;color:${brand ? P.mute : P.ink}">${esc(detail)}</div>
            `;
          }
          return `
            <div data-ppt="shape" style="position:absolute;left:${x}px;top:144px;width:${colW}px;height:${cardH}px;border-radius:${style === 'bento' ? '14px' : '2px'};background:${P.card};border:1px solid ${P.line}"></div>
            <div data-ppt="shape" style="position:absolute;left:${x}px;top:144px;width:${colW}px;height:8px;border-radius:${style === 'bento' ? '14px' : '0'};background:${stripColors[i % stripColors.length]}"></div>
            ${brand
              ? `<div data-ppt="text" class="serif" style="position:absolute;left:${x + 26}px;top:180px;width:${colW - 52}px;font-size:24px;font-weight:700;color:${P.ink}">${esc(brand)}</div>`
              : `<div data-ppt="text" class="mono" style="position:absolute;left:${x + 26}px;top:180px;font-size:18px;font-weight:700;color:${P.accent}">0${i + 1}</div>`}
            <div data-ppt="text" style="position:absolute;left:${x + 26}px;top:${brand ? 236 : 226}px;width:${colW - 52}px;font-size:16px;line-height:1.75;color:${brand ? P.mute : P.ink}">${esc(detail)}</div>
          `;
        }).join('')}
        ${bottomNote ? `
          <div data-ppt="shape" style="position:absolute;left:56px;top:546px;width:1168px;height:96px;border-radius:${style === 'bento' ? '12px' : '2px'};background:${style === 'editorial' ? P.accentSoft : P.dark2}"></div>
          <div data-ppt="text" style="position:absolute;left:84px;top:576px;width:1112px;font-size:16px;font-weight:600;color:${style === 'editorial' ? P.ink : '#FFFFFF'}">${esc(bottomNote)}</div>
        ` : ''}
        ${footerHtml(num)}
      </section>`;
    }

    // 5B. INSIGHT — Left-to-Right Visual Convergence Diagram (Left evidence pillars ──▶ Right Hero Opportunity Synthesis!)
    if (page.role === 'insight') {
      slideTemplates[idx] = 'summary.list';
      const hasSynthesis = pts.length >= 2;
      const inputs = hasSynthesis ? pts.slice(0, pts.length - 1) : pts;
      const synthPt = hasSynthesis ? pts[pts.length - 1] : '';
      const { brand: synthBrand, detail: synthBody } = splitPeerLine(synthPt);
      const step = Math.min(168, Math.floor(492 / Math.max(1, inputs.length)));
      const firstMidY = 148 + Math.round(step * 0.42);
      const lastMidY = 148 + (inputs.length - 1) * step + Math.round(step * 0.42);
      const centerMidY = Math.round((firstMidY + lastMidY) / 2);
      return `<section class="slide" style="background:${P.bg}">
        ${headerHtml(page.label || '破题洞察', page.title)}
        ${hasSynthesis ? `
          ${inputs.map((pt, i) => {
            const { brand, detail } = splitPeerLine(pt);
            const y = 148 + i * step;
            const midY = y + Math.round(step * 0.42);
            return `
              ${i > 0 ? `<div data-ppt="line" style="position:absolute;left:56px;top:${y - 12}px;width:584px;height:1px;background:${P.line}"></div>` : ''}
              <div data-ppt="text" class="serif" style="position:absolute;left:56px;top:${y + 6}px;font-size:28px;font-weight:700;color:${P.accent}">0${i + 1}</div>
              ${brand
                ? `<div data-ppt="text" class="serif" style="position:absolute;left:116px;top:${y + 10}px;width:518px;font-size:22px;font-weight:700;color:${P.ink}">${esc(brand)}</div>
                   <div data-ppt="text" style="position:absolute;left:116px;top:${y + 46}px;width:518px;font-size:${inputs.length > 3 ? 14.5 : 16.5}px;line-height:1.68;color:${P.mute}">${esc(detail)}</div>`
                : `<div data-ppt="text" style="position:absolute;left:116px;top:${y + 12}px;width:518px;font-size:16.5px;line-height:1.68;color:${P.ink}">${esc(detail)}</div>`}
              <div data-ppt="line" style="position:absolute;left:648px;top:${midY}px;width:34px;height:1.5px;background:${P.accent}"></div>
            `;
          }).join('')}
          ${inputs.length > 1 ? `<div data-ppt="line" style="position:absolute;left:682px;top:${firstMidY}px;width:1.5px;height:${Math.max(2, lastMidY - firstMidY)}px;background:${P.accent}"></div>` : ''}
          <div data-ppt="line" style="position:absolute;left:682px;top:${centerMidY}px;width:36px;height:2px;background:${P.accent}"></div>
          <div data-ppt="text" style="position:absolute;left:714px;top:${centerMidY - 10}px;font-size:14px;color:${P.accent}">▶︎</div>
          <div data-ppt="shape" style="position:absolute;left:736px;top:144px;width:488px;height:498px;background:${style === 'editorial' ? P.accentSoft : P.dark}"></div>
          <div data-ppt="shape" style="position:absolute;left:736px;top:144px;width:488px;height:5px;background:${P.accent}"></div>
          <div data-ppt="text" class="mono" style="position:absolute;left:772px;top:192px;font-size:13px;font-weight:700;letter-spacing:.14em;color:${P.accent}">${esc(synthBrand || '核心破题机会')}</div>
          <div data-ppt="shape" style="position:absolute;left:772px;top:226px;width:48px;height:3px;background:${P.accent}"></div>
          <div data-ppt="text" class="serif" style="position:absolute;left:772px;top:266px;width:416px;font-size:${synthBody.length > 52 ? 25 : 29}px;font-weight:700;line-height:1.62;color:${style === 'editorial' ? P.ink : '#FFFFFF'}">${esc(synthBody)}</div>
        ` : `
          <div data-ppt="text" class="serif" style="position:absolute;left:56px;top:200px;width:1168px;font-size:26px;line-height:1.7;color:${P.ink}">${esc(pts[0] || '')}</div>
        `}
        ${footerHtml(num)}
      </section>`;
    }

    // 7B. OVERVIEW — 3-Column Strategic Decision Matrix (tonal header monoliths + crisp positioning copy + dark portfolio strip, zero dead space!)
    if (page.role === 'overview') {
      slideTemplates[idx] = 'summary.list';
      const dirs = pts.slice(0, Math.min(3, pts.length));
      const summary = pts.length > 3 ? pts.slice(3).join('；') : '';
      const cols = Math.max(1, dirs.length);
      const colW = Math.floor((1168 - (cols - 1) * 28) / cols);
      const headBg = [P.dark, '#E7E3D9', '#E7E3D9'];
      const headFg = ['#FFFFFF', P.ink, P.ink];
      const numCol = [P.accent, P.dark2, '#4A665A'];
      const bodyH = summary ? 186 : 264;
      const summaryTop = 142 + 132 + bodyH + 26;
      return `<section class="slide" style="background:${P.bg}">
        ${headerHtml(page.label || '创意方向总览', page.title)}
        ${dirs.map((pt, i) => {
          const { brand, detail } = splitPeerLine(pt);
          const x = 56 + i * (colW + 28);
          return `
            <div data-ppt="shape" style="position:absolute;left:${x}px;top:142px;width:${colW}px;height:132px;background:${headBg[i % 3]}"></div>
            <div data-ppt="shape" style="position:absolute;left:${x}px;top:142px;width:${colW}px;height:4px;background:${numCol[i % 3]}"></div>
            <div data-ppt="text" class="mono" style="position:absolute;left:${x + 24}px;top:164px;font-size:12.5px;font-weight:700;letter-spacing:.12em;color:${numCol[i % 3]}">DIRECTION 0${i + 1}</div>
            <div data-ppt="text" class="serif" style="position:absolute;left:${x + 24}px;top:196px;width:${colW - 48}px;font-size:28px;font-weight:700;line-height:1.28;color:${headFg[i % 3]}">${esc(brand || '方向 ' + (i + 1))}</div>
            <div data-ppt="shape" style="position:absolute;left:${x}px;top:274px;width:${colW}px;height:${bodyH}px;background:#FFFFFF;border-bottom:1px solid ${P.line}"></div>
            <div data-ppt="text" style="position:absolute;left:${x + 24}px;top:300px;width:${colW - 48}px;font-size:17.5px;line-height:1.8;color:${P.ink}">${esc(detail)}</div>
          `;
        }).join('')}
        ${summary ? `
          <div data-ppt="shape" style="position:absolute;left:56px;top:${summaryTop}px;width:1168px;height:96px;background:${style === 'editorial' ? P.accentSoft : P.dark2}"></div>
          <div data-ppt="shape" style="position:absolute;left:56px;top:${summaryTop}px;width:5px;height:96px;background:${P.accent}"></div>
          <div data-ppt="text" class="serif" style="position:absolute;left:86px;top:${summaryTop + 32}px;width:1112px;font-size:17.5px;font-weight:700;line-height:1.55;color:${style === 'editorial' ? P.ink : '#FFFFFF'}">${esc(summary)}</div>
        ` : ''}
        ${footerHtml(num)}
      </section>`;
    }

    // 6. STRATEGY — Dramatic Anchor Slide
    if (page.role === 'strategy') {
      slideTemplates[idx] = 'summary.statement';
      const dark = style !== 'editorial';
      return `<section class="slide" style="background:${dark ? P.dark : P.bg};color:${dark ? '#fff' : P.ink}">
        <div data-ppt="text" class="mono" style="position:absolute;left:${dark ? 88 : 60}px;top:${dark ? 132 : 36}px;font-size:13px;font-weight:700;color:${P.accent};letter-spacing:.14em">${esc(page.label || '核心策略')}</div>
        <div data-ppt="shape" style="position:absolute;left:${dark ? 88 : 596}px;top:${dark ? 174 : 168}px;width:84px;height:4px;background:${P.accent}"></div>
        <div data-ppt="text" class="serif" style="position:absolute;left:${dark ? 88 : 130}px;top:${dark ? 218 : 226}px;width:${dark ? 1100 : 1020}px;font-size:46px;font-weight:700;line-height:1.45;text-align:${dark ? 'left' : 'center'};color:${dark ? '#FFFFFF' : P.ink}">${esc(page.title)}</div>
        ${pts.length ? `<div data-ppt="text" style="position:absolute;left:${dark ? 88 : 160}px;top:450px;width:${dark ? 1060 : 960}px;font-size:17px;line-height:1.7;text-align:${dark ? 'left' : 'center'};color:${dark ? '#BFD1CA' : P.mute}">${esc(pts.join(' · '))}</div>` : ''}
        ${footerHtml(num, dark)}
      </section>`;
    }

    // 7. EXECUTION — Architectural Multi-Column Blueprint Grid (horizontal columns separated by vertical hairlines!)
    if (page.role === 'execution') {
      slideTemplates[idx] = 'summary.list';
      const cols = Math.max(1, Math.min(4, pts.length));
      const colW = Math.floor((1168 - (cols - 1) * 32) / cols);
      return `<section class="slide" style="background:${P.bg}">
        ${headerHtml(page.label || '视觉与信息总法则', page.title)}
        ${pts.slice(0, 4).map((pt, i) => {
          const { brand, detail } = splitPeerLine(pt);
          const x = 56 + i * (colW + 32);
          return `
            ${i > 0 ? `<div data-ppt="line" style="position:absolute;left:${x - 16}px;top:164px;width:1px;height:444px;background:${P.line}"></div>` : ''}
            <div data-ppt="text" class="serif" style="position:absolute;left:${x}px;top:168px;font-size:46px;font-weight:700;line-height:1;color:${i === 0 ? P.accent : P.dark2}">0${i + 1}</div>
            <div data-ppt="shape" style="position:absolute;left:${x}px;top:228px;width:36px;height:3px;background:${i === 0 ? P.accent : P.line}"></div>
            ${brand
              ? `<div data-ppt="text" class="serif" style="position:absolute;left:${x}px;top:250px;width:${colW}px;font-size:21px;font-weight:700;line-height:1.35;color:${P.ink}">${esc(brand)}</div>
                 <div data-ppt="text" style="position:absolute;left:${x}px;top:308px;width:${colW}px;font-size:${cols >= 4 ? 14.5 : 16}px;line-height:1.75;color:${P.mute}">${esc(detail)}</div>`
              : `<div data-ppt="text" style="position:absolute;left:${x}px;top:256px;width:${colW}px;font-size:${cols >= 4 ? 15 : 17}px;line-height:1.75;color:${P.ink}">${esc(detail)}</div>`}
          `;
        }).join('')}
        ${footerHtml(num)}
      </section>`;
    }

    // 8. DIRECTION — Art-Directed Editorial Split Spread (clean matted artwork + bold slogan lockup + borderless hairline rationale)
    if (page.role === 'direction') {
      const side = page.imageSide || (directionCounter++ % 2 === 0 ? '左' : '右');
      const imgOnLeft = side === '左';
      slideTemplates[idx] = imgOnLeft ? 'design.half' : 'design.halfR';
      const imgX = imgOnLeft ? 56 : 756;
      const txtX = imgOnLeft ? 560 : 56;
      const mainImg = pageImgs[0]?.img;
      const copyPts = pts.filter((p) => /^(?:主标|副标) · /u.test(p));
      const detailPts = pts.filter((p) => !/^(?:主标|副标) · /u.test(p));
      const topBase = copyPts.length ? 344 : 196;
      const step = detailPts.length ? Math.min(148, Math.floor((646 - topBase) / detailPts.length)) : 0;
      const dirEyebrow = [page.chapter, page.label].filter(Boolean).join(' · ') || '方向阐述';
      return `<section class="slide" style="background:${P.bg}">
        <div data-ppt="shape" style="position:absolute;left:${txtX}px;top:44px;width:28px;height:3px;background:${P.accent}"></div>
        <div data-ppt="text" class="mono" style="position:absolute;left:${txtX + 38}px;top:37px;font-size:11.5px;font-weight:700;color:${P.mute};letter-spacing:.12em">${esc(dirEyebrow)}</div>
        <div data-ppt="text" class="serif" style="position:absolute;left:${txtX}px;top:76px;width:664px;font-size:44px;font-weight:700;line-height:1.2;color:${P.ink}">${esc(page.title)}</div>
        ${copyPts.length ? `
          <div data-ppt="shape" style="position:absolute;left:${txtX}px;top:186px;width:664px;height:132px;background:${style === 'editorial' ? P.accentSoft : P.dark}"></div>
          <div data-ppt="shape" style="position:absolute;left:${txtX}px;top:186px;width:5px;height:132px;background:${P.accent}"></div>
          <div data-ppt="text" class="serif" style="position:absolute;left:${txtX + 28}px;top:210px;width:610px;font-size:18px;font-weight:700;line-height:1.7;color:${style === 'editorial' ? P.ink : '#FFFFFF'}">${esc(copyPts.join('\n'))}</div>
        ` : ''}
        ${detailPts.map((pt, i) => {
          const { brand, detail } = splitPeerLine(pt);
          const y = topBase + i * step;
          return `
            ${i > 0 ? `<div data-ppt="line" style="position:absolute;left:${txtX}px;top:${y - 12}px;width:664px;height:1px;background:${P.line}"></div>` : ''}
            ${brand
              ? `<div data-ppt="text" class="serif" style="position:absolute;left:${txtX}px;top:${y + 6}px;width:664px;font-size:18px;font-weight:700;color:${P.ink}">${esc(brand)}</div>
                 <div data-ppt="text" style="position:absolute;left:${txtX}px;top:${y + 38}px;width:664px;font-size:${detailPts.length > 3 ? 13.5 : 15}px;line-height:1.65;color:${P.mute}">${esc(detail)}</div>`
              : `<div data-ppt="text" style="position:absolute;left:${txtX}px;top:${y + 8}px;width:664px;font-size:${detailPts.length > 3 ? 14 : 15.5}px;line-height:1.68;color:${P.ink}">${esc(detail)}</div>`}
          `;
        }).join('')}
        ${mainImg ? `
          <div data-ppt="shape" style="position:absolute;left:${imgX}px;top:40px;width:468px;height:622px;background:#FFFFFF;border:1px solid ${P.line}"></div>
          ${imgTag(mainImg, `position:absolute;left:${imgX + 12}px;top:52px;width:444px;height:598px`, 'contain')}
        ` : ''}
        ${footerHtml(num)}
      </section>`;
    }

    // 9. WORK — 3-Stage Curated Art Exhibition (each direction gets a distinct tonal & compositional stage to break visual monotony!)
    if (page.role === 'work') {
      slideTemplates[idx] = 'upload.framed';
      const mainImg = pageImgs[0]?.img;
      const figId = page.figures?.[0] || '';
      const galleryMode = refinements.includes('gallery');
      const displayTitle = esc(page.title).replace(/ · ([^·]{1,8})$/u, '<br>$1');
      const variant = galleryMode ? 0 : (workCounter++ % 3);
      if (variant === 1 && style !== 'consulting') {
        // Stage B: Warm Editorial Paper Gallery — unboxed full-height artwork directly on linen stage + minimalist curatorial placard
        return `<section class="slide" style="background:#EAE5DA;color:${P.ink}">
          ${mainImg ? imgTag(mainImg, 'position:absolute;left:84px;top:36px;width:696px;height:636px', 'contain') : ''}
          <div data-ppt="text" class="serif" style="position:absolute;left:836px;top:156px;font-size:64px;font-weight:700;line-height:1;color:${P.accent}">02</div>
          <div data-ppt="shape" style="position:absolute;left:836px;top:236px;width:48px;height:3px;background:${P.accent}"></div>
          <div data-ppt="text" class="mono" style="position:absolute;left:836px;top:256px;font-size:12px;font-weight:700;color:${P.mute};letter-spacing:.12em">${esc(page.label || '成品展示')}</div>
          <div data-ppt="text" class="serif" style="position:absolute;left:836px;top:294px;width:384px;font-size:32px;font-weight:700;line-height:1.38;color:${P.ink}">${displayTitle}</div>
          ${pts.length ? `<div data-ppt="text" style="position:absolute;left:836px;top:436px;width:384px;font-size:14.5px;line-height:1.72;color:${P.mute}">${esc(pts.join(' · '))}</div>` : ''}
          ${footerHtml(num, false)}
        </section>`;
      }
      if (variant === 2 && style !== 'editorial') {
        // Stage C: Deep Pine Atmospheric Stage — unboxed full-height artwork on right + minimalist left curatorial placard
        return `<section class="slide" style="background:${P.dark2};color:#fff">
          <div data-ppt="text" class="serif" style="position:absolute;left:72px;top:156px;font-size:64px;font-weight:700;line-height:1;color:${P.accent}">03</div>
          <div data-ppt="shape" style="position:absolute;left:72px;top:236px;width:48px;height:3px;background:${P.accent}"></div>
          <div data-ppt="text" class="mono" style="position:absolute;left:72px;top:256px;font-size:12px;font-weight:700;color:${P.accent};letter-spacing:.12em">${esc(page.label || '成品展示')}</div>
          <div data-ppt="text" class="serif" style="position:absolute;left:72px;top:294px;width:384px;font-size:32px;font-weight:700;line-height:1.38;color:#FFFFFF">${displayTitle}</div>
          ${pts.length ? `<div data-ppt="text" style="position:absolute;left:72px;top:436px;width:384px;font-size:14.5px;line-height:1.72;color:#C4D4CE">${esc(pts.join(' · '))}</div>` : ''}
          ${mainImg ? imgTag(mainImg, 'position:absolute;left:500px;top:36px;width:696px;height:636px', 'contain') : ''}
          ${footerHtml(num, true)}
        </section>`;
      }
      // Stage A (or Case B 'gallery'): Deep Museum Gallery centered showcase
      const dark = style !== 'editorial';
      return `<section class="slide" style="background:${dark ? P.dark : P.bg};color:${dark ? '#fff' : P.ink}">
        <div data-ppt="text" class="mono" style="position:absolute;left:56px;top:30px;font-size:12px;font-weight:700;color:${P.accent};letter-spacing:.1em">${esc(page.label || '成品展示')}</div>
        ${galleryMode && figId ? `<div data-ppt="text" class="mono" style="position:absolute;left:192px;top:30px;font-size:12px;font-weight:700;color:${dark ? '#8FA39C' : P.mute};letter-spacing:.1em">${esc(figId)}</div>` : ''}
        <div data-ppt="text" class="serif" style="position:absolute;right:56px;top:24px;font-size:24px;width:888px;text-align:right;font-weight:700;color:${dark ? '#FFFFFF' : P.ink}">${esc(page.title)}</div>
        ${galleryMode && figId ? `
          <div data-ppt="shape" style="position:absolute;left:56px;top:324px;width:190px;height:72px;border-radius:4px;background:${dark ? '#182A24' : P.card};border:1px solid ${P.accent}"></div>
          <div data-ppt="text" class="mono" style="position:absolute;left:72px;top:348px;width:160px;font-size:14px;font-weight:700;color:${dark ? '#FFFFFF' : P.ink}">${esc(figId + ' · 采用原图')}</div>
        ` : ''}
        ${mainImg ? (galleryMode ? `
          <div data-ppt="shape" style="position:absolute;left:286px;top:76px;width:708px;height:580px;border-radius:2px;background:transparent;border:1.5px solid ${P.accent}"></div>
          <div data-ppt="shape" style="position:absolute;left:298px;top:88px;width:684px;height:556px;border-radius:2px;background:${dark ? '#182A24' : P.card};border:1px solid ${dark ? '#FFFFFF' : P.line}"></div>
          ${imgTag(mainImg, 'position:absolute;left:314px;top:104px;width:652px;height:524px', 'contain')}
        ` : `
          <div data-ppt="shape" style="position:absolute;left:156px;top:72px;width:968px;height:592px;background:transparent;border:1px solid ${dark ? '#2D483E' : P.line}"></div>
          ${imgTag(mainImg, 'position:absolute;left:176px;top:88px;width:928px;height:560px', 'contain')}
        `) : ''}
        ${pts.length ? `<div data-ppt="text" style="position:absolute;left:56px;top:672px;width:1168px;font-size:12.5px;color:${dark ? '#B8C9C2' : P.mute}">${esc(pts.join(' · '))}</div>` : ''}
        ${footerHtml(num, dark)}
      </section>`;
    }

    // 9B. BREAKDOWN — Art Director's Precision Spec Sheet (unboxed artwork + 3 zonal callout leader dots & lines, zero orphan chars!)
    if (page.role === 'breakdown') {
      slideTemplates[idx] = pageImgs.length ? 'design.half' : 'summary.list';
      const mainImg = pageImgs[0]?.img;
      const rightX = mainImg ? 548 : 56;
      const rightW = mainImg ? 672 : 1168;
      const step = pts.length ? Math.min(172, Math.floor(500 / pts.length)) : 172;
      return `<section class="slide" style="background:${P.bg}">
        ${headerHtml(page.label || '设计拆解', page.title)}
        ${mainImg ? imgTag(mainImg, 'position:absolute;left:56px;top:134px;width:436px;height:530px', 'contain') : ''}
        ${pts.map((pt, i) => {
          const { brand, detail } = splitPeerLine(pt);
          const y = 148 + i * step;
          const leaderY = y + 22;
          return `
            ${mainImg ? `
              <div data-ppt="shape" style="position:absolute;left:492px;top:${leaderY - 4}px;width:8px;height:8px;border-radius:4px;background:${P.accent}"></div>
              <div data-ppt="line" style="position:absolute;left:500px;top:${leaderY}px;width:38px;height:1.5px;background:${P.accent}"></div>
            ` : ''}
            ${i > 0 ? `<div data-ppt="line" style="position:absolute;left:${rightX}px;top:${y - 14}px;width:${rightW}px;height:1px;background:${P.line}"></div>` : ''}
            <div data-ppt="text" class="serif" style="position:absolute;left:${rightX}px;top:${y + 6}px;font-size:26px;font-weight:700;color:${P.accent}">0${i + 1}</div>
            ${brand
              ? `<div data-ppt="text" class="serif" style="position:absolute;left:${rightX + 56}px;top:${y + 8}px;width:${rightW - 56}px;font-size:20px;font-weight:700;color:${P.ink}">${esc(brand)}</div>
                 <div data-ppt="text" style="position:absolute;left:${rightX + 56}px;top:${y + 42}px;width:${rightW - 56}px;font-size:${pts.length > 3 ? 14 : 15.5}px;line-height:1.72;color:${P.mute}">${esc(detail)}</div>`
              : `<div data-ppt="text" style="position:absolute;left:${rightX + 56}px;top:${y + 10}px;width:${rightW - 56}px;font-size:${pts.length > 3 ? 14.5 : 16}px;line-height:1.72;color:${P.ink}">${esc(detail)}</div>`}
          `;
        }).join('')}
        ${footerHtml(num)}
      </section>`;
    }

    // 10. APPLICATION (延展与样机) — Pure large-format gallery of Extension + Real Mockup ONLY, ZERO extra body text!
    if (page.role === 'application') {
      slideTemplates[idx] = pageImgs.length >= 2 ? 'compare.lineup' : 'upload.framed';
      const dark = style === 'bento';
      const gallery = pageImgs;
      const count = Math.max(1, gallery.length);
      const gap = 24;
      const cardW = count === 1 ? 1040 : Math.floor((1184 - (count - 1) * gap) / count);
      const startX = count === 1 ? 120 : 48;
      const topY = 82;
      const frameH = pts.length ? 556 : 584;
      return `<section class="slide" style="background:${dark ? P.dark : P.bg};color:${dark ? '#fff' : P.ink}">
        <div data-ppt="text" class="mono" style="position:absolute;left:48px;top:28px;font-size:12px;font-weight:700;color:${P.accent};letter-spacing:.1em">${esc(page.label || '延展与样机')}</div>
        <div data-ppt="text" class="serif" style="position:absolute;right:48px;top:22px;font-size:22px;width:888px;text-align:right;font-weight:700;color:${dark ? '#FFFFFF' : P.ink}">${esc(page.title)}</div>
        ${gallery.map((item, k) => {
          const x = startX + k * (cardW + gap);
          return `
            ${style !== 'editorial' ? `<div data-ppt="shape" style="position:absolute;left:${x}px;top:${topY}px;width:${cardW}px;height:${frameH}px;border-radius:${style === 'bento' ? '14px' : '2px'};background:${dark ? '#182A24' : P.card};border:1px solid ${dark ? '#2D483E' : P.line}"></div>` : ''}
            ${imgTag(item.img, `position:absolute;left:${x + 14}px;top:${topY + 14}px;width:${cardW - 28}px;height:${frameH - 28}px`, 'contain')}
          `;
        }).join('')}
        ${pts.length ? `<div data-ppt="text" style="position:absolute;left:48px;top:648px;width:1184px;font-size:12.5px;color:${dark ? '#B8C9C2' : P.mute}">${esc(pts.join(' · '))}</div>` : ''}
        ${footerHtml(num, dark)}
      </section>`;
    }

    // 11. COMPARE — 3-column visual triptych (preserves any overflow points cleanly!)
    if (page.role === 'compare') {
      slideTemplates[idx] = 'compare.lineup';
      const count = Math.max(1, pageImgs.length);
      const colW = Math.floor((1168 - (count - 1) * 24) / count);
      const extraNote = pts.length > pageImgs.length ? pts.slice(pageImgs.length).join(' · ') : '';
      const cardH = extraNote ? 464 : 520;
      const imgH = extraNote ? 270 : 312;
      return `<section class="slide" style="background:${P.bg}">
        ${headerHtml(page.label || '横向对比', page.title)}
        ${pageImgs.map((item, i) => {
          const x = 56 + i * (colW + 24);
          const dirTitle = copyByDir.get(item.fig.direction)?.main || item.fig.direction;
          const desc = pts[i] || '';
          return `
            ${style !== 'editorial' ? `<div data-ppt="shape" style="position:absolute;left:${x}px;top:138px;width:${colW}px;height:${cardH}px;border-radius:${style === 'bento' ? '14px' : '2px'};background:${P.card};border:1px solid ${P.line}"></div>` : ''}
            ${imgTag(item.img, `position:absolute;left:${x + 16}px;top:152px;width:${colW - 32}px;height:${imgH}px`, 'contain')}
            <div data-ppt="line" style="position:absolute;left:${x + 16}px;top:${166 + imgH}px;width:${colW - 32}px;height:1px;background:${style === 'editorial' ? P.ink : P.line}"></div>
            <div data-ppt="text" class="serif" style="position:absolute;left:${x + 18}px;top:${178 + imgH}px;width:${colW - 36}px;font-size:18px;font-weight:700;color:${P.ink}">${esc(dirTitle)}</div>
            <div data-ppt="text" style="position:absolute;left:${x + 18}px;top:${210 + imgH}px;width:${colW - 36}px;font-size:13px;line-height:1.55;color:${P.mute}">${esc(desc)}</div>
          `;
        }).join('')}
        ${extraNote ? `
          <div data-ppt="shape" style="position:absolute;left:56px;top:614px;width:1168px;height:50px;border-radius:${style === 'bento' ? '10px' : '2px'};background:${P.accentSoft};border:1px solid ${P.accent}"></div>
          <div data-ppt="text" style="position:absolute;left:78px;top:628px;width:1124px;font-size:14px;font-weight:600;color:${P.ink}">${esc(extraNote)}</div>
        ` : ''}
        ${footerHtml(num)}
      </section>`;
    }

    // 12. DECISION — Horizontal 4A Rollout Timeline (Step 01 highlighted in warm gold with label ABOVE node & clean inter-node connectors!)
    if (page.role === 'decision') {
      slideTemplates[idx] = 'summary.list';
      if (pts.length >= 2 && pts.length <= 4) {
        const cols = pts.length;
        const colW = Math.floor((1168 - (cols - 1) * 32) / cols);
        const railY = 240;
        return `<section class="slide" style="background:${P.bg}">
          ${headerHtml(page.label || '落地深化与推进', page.title)}
          ${pts.map((pt, i) => {
            const { brand, detail } = splitPeerLine(pt);
            const x = 56 + i * (colW + 32);
            const isNow = i === 0;
            const segW = colW + 32 - 64;
            return `
              ${i < cols - 1 ? `<div data-ppt="line" style="position:absolute;left:${x + 56}px;top:${railY}px;width:${segW}px;height:2px;background:${isNow ? P.accent : P.line}"></div>` : ''}
              ${isNow ? `<div data-ppt="text" class="mono" style="position:absolute;left:${x}px;top:${railY - 52}px;font-size:12px;font-weight:700;letter-spacing:.12em;color:${P.accent}">当前决策点</div>` : ''}
              <div data-ppt="shape" style="position:absolute;left:${x}px;top:${railY - 24}px;width:48px;height:48px;border-radius:24px;background:${isNow ? P.accent : P.dark}"></div>
              <div data-ppt="text" class="mono" style="position:absolute;left:${x}px;top:${railY - 12}px;width:48px;text-align:center;font-size:16px;font-weight:700;color:#FFFFFF">0${i + 1}</div>
              ${isNow ? `
                <div data-ppt="shape" style="position:absolute;left:${x}px;top:292px;width:${colW}px;height:244px;background:#FFFFFF;border-top:3px solid ${P.accent}"></div>
              ` : `
                <div data-ppt="line" style="position:absolute;left:${x}px;top:292px;width:${colW}px;height:1px;background:${P.line}"></div>
              `}
              ${brand
                ? `<div data-ppt="text" class="serif" style="position:absolute;left:${x + (isNow ? 24 : 0)}px;top:322px;width:${colW - (isNow ? 48 : 0)}px;font-size:23px;font-weight:700;line-height:1.35;color:${isNow ? P.ink : P.dark2}">${esc(brand)}</div>
                   <div data-ppt="text" style="position:absolute;left:${x + (isNow ? 24 : 0)}px;top:376px;width:${colW - (isNow ? 48 : 0)}px;font-size:16px;line-height:1.8;color:${P.mute}">${esc(detail)}</div>`
                : `<div data-ppt="text" style="position:absolute;left:${x + (isNow ? 24 : 0)}px;top:324px;width:${colW - (isNow ? 48 : 0)}px;font-size:17px;line-height:1.8;color:${P.ink}">${esc(detail)}</div>`}
            `;
          }).join('')}
          ${footerHtml(num)}
        </section>`;
      }
      const gap = pts.length > 5 ? 10 : 14;
      const rowH = Math.min(110, Math.floor((500 - (Math.max(1, pts.length) - 1) * gap) / Math.max(1, pts.length)));
      return `<section class="slide" style="background:${P.bg}">
        ${headerHtml(page.label || '决策与待确认', page.title)}
        ${pts.map((pt, i) => {
          const y = 148 + i * (rowH + gap);
          return `
            <div data-ppt="line" style="position:absolute;left:56px;top:${y}px;width:1168px;height:1px;background:${P.line}"></div>
            <div data-ppt="text" class="serif" style="position:absolute;left:56px;top:${y + 18}px;font-size:22px;font-weight:700;color:${P.accent}">0${i + 1}</div>
            <div data-ppt="text" style="position:absolute;left:118px;top:${y + 20}px;width:1100px;font-size:${pts.length > 5 ? 14 : 16.5}px;line-height:1.5;color:${P.ink}">${esc(pt)}</div>
          `;
        }).join('')}
        ${footerHtml(num)}
      </section>`;
    }

    // 13. CLOSE — Dark anchor closing slide (splits greeting cleanly just like layout-pages.mjs!)
    if (page.role === 'close') {
      const greeting = page.title.match(/^((?:感谢观看|谢谢观看|谢谢)(?:[，,。！!]|$))\s*(.*)$/u);
      slideTemplates[idx] = greeting ? 'closing.type' : 'summary.statement';
      const mainTitle = greeting ? greeting[1] : page.title;
      const subParts = [greeting?.[2], ...pts].filter(Boolean);
      return `<section class="slide" style="background:${P.dark};color:#fff">
        <div data-ppt="shape" style="position:absolute;left:580px;top:228px;width:120px;height:4px;background:${P.accent}"></div>
        <div data-ppt="text" class="serif" style="position:absolute;left:100px;top:276px;width:1080px;font-size:48px;font-weight:700;text-align:center;line-height:1.4;color:#FFFFFF">${esc(mainTitle)}</div>
        ${subParts.length ? `<div data-ppt="text" style="position:absolute;left:140px;top:392px;width:1000px;font-size:19px;text-align:center;line-height:1.65;color:#B8C9C2">${esc(subParts.join(' · '))}</div>` : ''}
        ${footerHtml(num, true)}
      </section>`;
    }

    // Generic fallback slide (ALL pts + any figures preserved!)
    slideTemplates[idx] = 'summary.list';
    const gap = pts.length > 5 ? 10 : 14;
    const rowH = Math.min(72, Math.floor((490 - (Math.max(1, pts.length) - 1) * gap) / Math.max(1, pts.length)));
    return `<section class="slide" style="background:${P.bg}">
      ${headerHtml(page.label || page.chapter || '提案内容', page.title)}
      ${pts.map((pt, i) => `
        <div data-ppt="shape" style="position:absolute;left:56px;top:${146 + i * (rowH + gap)}px;width:${pageImgs.length ? 720 : 1168}px;height:${rowH}px;border-radius:${style === 'bento' ? '10px' : '2px'};background:${P.card};border:1px solid ${P.line}"></div>
        <div data-ppt="text" style="position:absolute;left:84px;top:${146 + i * (rowH + gap) + Math.max(10, Math.round((rowH - 22) / 2))}px;width:${pageImgs.length ? 664 : 1112}px;font-size:${pts.length > 5 ? 13.5 : 16}px;color:${P.ink}">${esc(pt)}</div>
      `).join('')}
      ${pageImgs.map((item, k) => imgTag(item.img, `position:absolute;left:804px;top:${146 + k * 240}px;width:420px;height:220px`, 'contain')).join('')}
      ${footerHtml(num)}
    </section>`;
  });

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(title)} · ${esc(styleLabel)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #101211; font-family: "PingFang SC", "Noto Sans SC", "Hiragino Sans GB", sans-serif; color: ${P.ink}; overflow: hidden; }
  .slide { width: 1280px; height: 720px; position: relative; overflow: hidden; display: none; }
  .serif { font-family: "Songti SC", "STSong", "Noto Serif SC", Georgia, serif; }
  .mono { font-family: "Menlo", "IBM Plex Mono", monospace; }
  .nowrap { white-space: nowrap; }
  [data-ppt="text"] { text-wrap: pretty; }
  .deck-chrome { position: fixed; right: 22px; bottom: 18px; z-index: 99; display: flex; align-items: center; gap: 8px; }
  .deck-chrome button { padding: 7px 14px; border: 1px solid rgba(255,255,255,.28); background: rgba(15,24,20,.78); color: #fff; cursor: pointer; font-size: 12px; border-radius: 6px; backdrop-filter: blur(8px); }
  .deck-chrome span { color: rgba(255,255,255,.85); font: 12px Menlo, monospace; padding: 0 6px; }
</style>
</head>
<body>
${slideHtmls.join('\n')}
<div class="deck-chrome">
  <button type="button" onclick="go(-1)">← 上一页</button>
  <span id="deck-pos">1 / ${total}</span>
  <button type="button" onclick="go(1)">下一页 →</button>
</div>
<script>
  const sources = new Map();
  for (const el of document.querySelectorAll('img[data-asset]')) {
    if (el.hasAttribute('src')) sources.set(el.dataset.asset,el.src);
    else if (sources.has(el.dataset.asset)) el.src=sources.get(el.dataset.asset);
  }
  let cur = 0;
  const slides = [...document.querySelectorAll('.slide')];
  const pos = document.getElementById('deck-pos');
  function show(i) {
    cur = (i + slides.length) % slides.length;
    slides.forEach((s, k) => { s.style.display = k === cur ? 'block' : 'none'; });
    if (pos) pos.textContent = (cur + 1) + ' / ' + slides.length;
  }
  function go(d) { show(cur + d); }
  function fit() {
    if (location.search.includes('export=1')) return;
    const k = Math.min(innerWidth / 1280, innerHeight / 720);
    slides.forEach((s) => {
      s.style.position = 'fixed';
      s.style.left = '50%';
      s.style.top = '50%';
      s.style.transform = 'translate(-50%,-50%) scale(' + k + ')';
    });
  }
  addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); go(1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
  });
  addEventListener('resize', fit);
  show(0); fit();
  addEventListener('keydown', (e) => {
    if (e.key === 'Home') show(0);
    if (e.key === 'End') show(slides.length - 1);
  });
</script>
</body>
</html>`;

  return { html, chartSpecs, slideTemplates };
}

export async function renderHtmlDeck({
  title,
  manuscript,
  images,
  theme = {},
  edits = [],
  style = 'bento',
  sample = false,
  previewOnly = false,
  signal = new AbortController().signal,
  onEvent = () => {},
}) {
  signal.throwIfAborted();
  const resolvedStyle = normalizeDeckStyle(style);
  let editedPlan = applyManuscriptEdits(manuscript, edits);
  for (const page of editedPlan.pages) {
    if ([page.title,...(page.points ?? [])].some(hasReviewCopy))
      throw Error('第 '+page.number+' 页含内部质检指令，请核对正文');
  }
  const imageByName = new Map(images.map((img) => [img.id, img]));
  const allFigures = new Map([...editedPlan.figures, ...(editedPlan.derivatives ?? []), ...(editedPlan.peerImages ?? [])].map((f) => [f.id, f]));

  const PptxGenJS = requireApp('pptxgenjs');
  const { chromium } = requireApp('playwright');
  const browser = await chromium.launch({ headless: true, executablePath: chromiumPath() });
  const abort = () => { void browser.close().catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });

  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 1280, height: 720 }, deviceScaleFactor: previewOnly ? 1 : 2 });
    onEvent('排版前检查 · 正在读取作品宽高、文字区域和图文任务');
    const measurements = new Map(await page.evaluate(measureAssets, images.map(({id,data})=>({id,data}))));
    const art = planArtDirection(editedPlan, measurements, resolvedStyle, theme);
    if (sample || previewOnly) {
      const indices=studyIndices(editedPlan.pages);
      editedPlan={...editedPlan,pages:indices.map(i=>editedPlan.pages[i])};
      art.decisions=indices.map(i=>art.decisions[i]);
    }
    const count = art.decisions.filter(d=>d.fallback_reason).length;
    onEvent('排版计划 · ' + art.decisions.length + ' 页，' + new Set(art.decisions.map(d=>d.variant)).size +
      ' 种构图' + (count?'，需核对 '+count+' 页的材料与选型':'') + '，正在测量中文换行');
    const build = () => buildHtmlSlides({
      title, plan:editedPlan, imageByName, style:resolvedStyle, theme, art,
    });
    let {html,chartSpecs,slideTemplates} = build();
    await page.setContent(html, { waitUntil: 'load' });
    let warnings = await page.evaluate(typeset);
    if (warnings.length) {
      for (const {page:number} of warnings) {
        const entry=art.decisions.find(d=>d.number===number);
        const src=editedPlan.pages.find(p=>p.number===number);
        Object.assign(entry,{variant:'reflow',template:'summary.list',assetIds:src.figures || [],
          reason:'实际字体测量超过标准框，换宽栏保留原文',fallback_reason:'文字超出标准版式，已回排'});
      }
      onEvent('已根据字体实测切换宽栏，正在复核容量');
      ({html,chartSpecs,slideTemplates}=build());
      await page.setContent(html, { waitUntil: 'load' });
      warnings=await page.evaluate(typeset);
      if (warnings.length) throw Error('以下页需拆分原稿，无法在可读字号下完整放置：'+
        [...new Set(warnings.map(w=>w.page))].join('、'));
    }
    // Save the measured line breaks. Viewer and native export use the same text.
    const measuredHtml = previewOnly ? '' : await page.evaluate(() => {
      const clone = document.documentElement.cloneNode(true);
      const seen = new Set();
      for (const el of clone.querySelectorAll('img[data-asset]')) {
        if (seen.has(el.dataset.asset)) el.removeAttribute('src');
        seen.add(el.dataset.asset);
      }
      return '<!DOCTYPE html>\n'+clone.outerHTML;
    });
    await page.evaluate(async () => {
      await document.fonts.ready;
      const imgs = [...document.querySelectorAll('img')];
      await Promise.all(imgs.map((img) => img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 4000); })));
    });

    const slideCount = await page.locator('.slide').count();
    const PX = 96;
    const pres = new PptxGenJS();
    pres.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
    pres.title = title;
    pres.author = '夜航提案台';

    const deckPages = [];
    const pageJpegs = [];
    const renderHashes = [];

    for (let i = 0; i < slideCount; i++) {
      signal.throwIfAborted();
      await page.evaluate((idx) => {
        document.querySelectorAll('.slide').forEach((el, k) => {
          el.style.display = k === idx ? 'block' : 'none';
          el.style.position = 'fixed';
          el.style.left = '0';
          el.style.top = '0';
          el.style.width = '1280px';
          el.style.height = '720px';
          el.style.transform = 'none';
        });
        document.querySelectorAll('.deck-chrome').forEach((el) => { el.style.display = 'none'; });
      }, i);

      const jpgBytes = await page.screenshot({ type: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: 1280, height: 720 } });
      pageJpegs.push(jpgBytes);
      renderHashes.push(sha(jpgBytes));
      if (previewOnly) continue;

      const domSlide = await page.evaluate((idx) => {
        const root = document.querySelectorAll('.slide')[idx];
        const bgColor = getComputedStyle(root).backgroundColor;
        const items = [];
        for (const el of root.querySelectorAll('[data-ppt]')) {
          const kind = el.getAttribute('data-ppt');
          const r = el.getBoundingClientRect();
          if (r.width <= 0.5 || r.height <= 0.5) continue;
          const st = getComputedStyle(el);
          if (kind === 'shape' || kind === 'line') {
            items.push({
              kind, x: r.left, y: r.top, w: r.width, h: r.height,
              bg: st.backgroundColor, borderColor: st.borderTopColor,
              borderWidth: parseFloat(st.borderTopWidth) || 0,
              veil: el.dataset.veil,
              radius: parseFloat(st.borderTopLeftRadius) || 0,
              opacity: parseFloat(st.opacity) || 1,
            });
          } else if (kind === 'img') {
            // The DOM rectangle includes the empty margins of object-fit: contain.
            // Export the centered picture itself so the slide and its nodes agree.
            const nw = el.naturalWidth;
            const nh = el.naturalHeight;
            if (!nw || !nh) throw Error('图片未解码，无法排版：' + el.getAttribute('data-asset'));
            if (el.dataset.window) {
              const frame = el.parentElement.getBoundingClientRect();
              items.push({
                kind:'img', x:frame.left, y:frame.top, w:frame.width, h:frame.height,
                assetId:el.getAttribute('data-asset'), fit:'crop', round:el.parentElement.style.borderRadius==='50%',
                crop:{x:frame.left-r.left,y:frame.top-r.top,w:r.width,h:r.height},
              });
              continue;
            }
            const scale = Math.min(r.width / nw, r.height / nh);
            const w = st.objectFit === 'contain' ? nw * scale : r.width;
            const h = st.objectFit === 'contain' ? nh * scale : r.height;
            items.push({
              kind: 'img', x: r.left + (r.width - w) / 2, y: r.top + (r.height - h) / 2,
              w, h, aspect: nw / nh,
              assetId: el.getAttribute('data-asset') || '',
              fit: st.objectFit || 'contain',
            });
          } else if (kind === 'text') {
            const text = (el.innerText || '').trim();
            if (!text) continue;
            items.push({
              kind: 'text', x: r.left, y: r.top, w: r.width, h: r.height,
              text, color: st.color, fontSize: parseFloat(st.fontSize) || 14,
              fontWeight: parseInt(st.fontWeight, 10) || 400,
              noWrap: ['nowrap','pre'].includes(st.whiteSpace), lineHeight: el.dataset.slot ? parseFloat(st.lineHeight) : 0, fontFamily: st.fontFamily, textAlign: st.textAlign || 'left',
            });
          }
        }
        return { bgColor, items };
      }, i);

      const slide = pres.addSlide();
      const bg = rgbToHex(domSlide.bgColor);
      if (bg) slide.background = { color: bg.hex };

      const pageNodes = [];
      for (const item of domSlide.items) {
        const x = Math.max(0, item.x / PX);
        const y = Math.max(0, item.y / PX);
        const w = Math.max(0.02, item.w / PX);
        const h = Math.max(0.02, item.h / PX);

        if (item.kind === 'shape' || item.kind === 'line') {
          const fill = rgbToHex(item.bg);
          const stroke = item.borderWidth > 0 ? rgbToHex(item.borderColor) : null;
          const shapeType = item.radius >= 4 ? pres.ShapeType.roundRect : pres.ShapeType.rect;
          const opts = { x, y, w, h };
          if (item.veil) opts.objectName = 'NightflightArtShade-'+item.veil;
          if (fill) {
            const trans = Math.round((1 - fill.alpha * item.opacity) * 100);
            opts.fill = { color: fill.hex, ...(trans > 0 ? { transparency: Math.min(98, trans) } : {}) };
          } else {
            opts.fill = { type: 'none' };
          }
          if (stroke && item.borderWidth > 0) {
            opts.line = { color: stroke.hex, pt: Math.max(0.5, item.borderWidth * 0.75) };
          } else {
            opts.line = { type: 'none' };
          }
          if (item.radius >= 4) opts.rectRadius = Math.min(0.2, item.radius / Math.min(item.w, item.h));
          slide.addShape(shapeType, opts);
        } else if (item.kind === 'img') {
          const img = imageByName.get(item.assetId);
          if (!img) continue;
          slide.addImage({
            data: img.data,
            altText: img.alt || img.id,
            objectName: img.id, rounding:Boolean(item.round),
            x, y, w: item.fit === 'cover' ? h * item.aspect : w, h,
            ...(item.fit === 'cover' ? { sizing: { type: 'cover', w, h } } : {}),
            ...(item.crop ? {
              w:item.crop.w/PX,h:item.crop.h/PX,
              sizing:{type:'crop',w,h,x:item.crop.x/PX,y:item.crop.y/PX},
            } : {}),
          });
          pageNodes.push({
            kind: 'image',
            x: item.x, y: item.y, w: item.w, h: item.h,
            ...(item.crop && {crop:item.crop,round:item.round}),
            image: { id: img.id, alt: img.alt || img.id, data: img.data },
          });
        } else if (item.kind === 'text') {
          const col = rgbToHex(item.color) || { hex: '1A1A1A' };
          const pt = Math.max(8, Math.round(item.fontSize * 0.75 * 10) / 10);
          const align = ['center', 'right', 'justify'].includes(item.textAlign) ? item.textAlign : 'left';
          slide.addText(item.text, {
            x, y, w: Math.min(1280/PX-x, w + 0.08), h: Math.min(720/PX-y,h+0.06),
            isTextBox: true, paraSpaceBefore: 0, paraSpaceAfter: 0,
            ...(item.lineHeight ? {lineSpacing:item.lineHeight*0.75} : {}),
            color: col.hex,
            fontSize: pt,
            fontFace: mapFontFamily(item.fontFamily),
            bold: item.fontWeight >= 600,
            align,
            valign: 'top',
            margin: 0,
            wrap: !item.noWrap,
            lang: 'zh-CN',
          });
          pageNodes.push({
            kind: 'text',
            x: item.x, y: item.y, w: item.w, h: item.h,
            lines: item.text.split(/\r?\n/u),
            runs: [],
          });
        }
      }

      // Inject REAL native editable PowerPoint Bar Chart when this slide has extracted percentage metrics
      const chartSpec = chartSpecs.get(i);
      if (chartSpec) {
        slide.addChart(pres.ChartType.bar, [
          { name: '占比（%）', labels: chartSpec.labels, values: chartSpec.values },
        ], {
          x: chartSpec.x / PX,
          y: chartSpec.y / PX,
          w: chartSpec.w / PX,
          h: chartSpec.h / PX,
          barDir: 'bar',
          chartColors: [chartSpec.color],
          showLegend: false,
          showValue: true,
          dataLabelPosition: 'outEnd',
          dataLabelFormatCode: '0.##"%"',
          dataLabelFontSize: 12,
          valAxisMinVal: 0,
          valAxisMaxVal: chartSpec.maxVal,
          valAxisHidden: true,
          catAxisLabelFontSize: 11,
          catAxisOrientation: 'maxMin',
          valGridLine: { style:'none' }, catAxisLineShow:false, valAxisLineShow:false,
          lang: 'zh-CN',
        });
      }

      const planned = editedPlan.pages[i];
      // Guard against silent truncation before a batch can become a customer file.
      if (art.decisions[i].variant !== 'compat') {
        const norm = value=>value.normalize('NFKC').replace(/\s/gu,'');
        const visible=norm(pageNodes.flatMap(n=>n.lines || []).join(''));
        const required=[planned.title,...planned.points,...(planned.role==='work'?[planned.label]:[])];
        if (required.some(value=>value && !visible.includes(norm(value)))) {
          throw Error('第 '+planned.number+' 页标题或正文未能完整保留，请复核排版');
        }
      }
      const noteText = planned.editorial ? speakerNotes(planned) : [
        planned.title,
        planned.chapter,
        !hasReviewCopy(planned.notes) && planned.notes,
        planned.imageNote,

        ...(planned.sources ?? []).map((s) => s.source),
      ].filter(Boolean).join('\n');
      if (hasReviewCopy(noteText)) throw Error('第 '+planned.number+' 页讲稿含内部质检指令，请核对备注');
      if (noteText) slide.addNotes(noteText);
      deckPages.push({
        id: 'P' + String(planned.number).padStart(2, '0'),
        template: slideTemplates[i] || 'summary.list',
        artDirection: art.decisions[i],
        title: planned.title,
        chapter: planned.chapter || planned.label,
        bg: bg ? '#' + bg.hex : '#F7F5F0',
        notes: noteText,
        ...(planned.editorial && {editorial:planned.editorial}),
        previewData: 'data:image/jpeg;base64,' + jpgBytes.toString('base64'),
        nodes: pageNodes,
      });
    }

    if (previewOnly) {
      return editedPlan.pages.map((p,i)=>({number:p.number,label:p.label || p.role,
        ...(p.editorial && {editorial:p.editorial,notes:speakerNotes(p)}),
        title:p.title,role:p.role,variant:art.decisions[i].variant,
        image:'data:image/jpeg;base64,'+pageJpegs[i].toString('base64')}));
    }
    const rawPptx = Buffer.from(await pres.write({ outputType: 'nodebuffer' }));
    // Explicitly insert empty <a:effectLst/> inside shape <p:spPr> to suppress default PowerPoint/Keynote drop shadows.
    const { unzipSync, zipSync, strFromU8, strToU8 } = requireApp('fflate');
    const pkg = unzipSync(rawPptx);
    // Repeated detail crops reference the exact same original media part.
    const media = new Map(), aliases = new Map();
    for (const part of Object.keys(pkg)) {
      if (!/^ppt\/media\/image-[\d-]+\.(?:jpe?g|png)$/iu.test(part)) continue;
      const hash=sha(pkg[part]);
      if (!media.has(hash)) media.set(hash,part);
      else aliases.set(part,media.get(hash));
    }
    for (const name of Object.keys(pkg).filter(name=>name.endsWith('.rels'))) {
      pkg[name]=strToU8(strFromU8(pkg[name]).replace(/Target="\.\.\/(media\/[^"]+)"/gu,
        (xml,path)=>aliases.has('ppt/'+path) ? 'Target="../'+aliases.get('ppt/'+path).slice(4)+'"' : xml));
    }
    for (const part of aliases.keys()) delete pkg[part];
    const shade='<a:gradFill><a:gsLst>'+[[0,42000],[31000,4000],[79000,79000],[100000,89000]]
      .map(([pos,alpha])=>'<a:gs pos="'+pos+'"><a:srgbClr val="0D0F0A"><a:alpha val="'+alpha+
        '"/></a:srgbClr></a:gs>').join('')+'</a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>';
    const fade=(angle,stops)=>'<a:gradFill><a:gsLst>'+stops.map(([at,a])=>
      '<a:gs pos="'+at*1000+'"><a:srgbClr val="10120F"><a:alpha val="'+a*1000+'"/></a:srgbClr></a:gs>').join('')+
      '</a:gsLst><a:lin ang="'+angle+'" scaled="0"/></a:gradFill>';
    const shades={'1':shade,sweep:fade(0,[[0,100],[12,91],[58,0],[100,0]]),
      screen:fade(5400000,[[0,67],[100,81]]),floor:fade(5400000,[[0,0],[20,0],[65,83],[100,100]])};
    for (const key of Object.keys(pkg)) {
      if(editedPlan.edition==='talk' && /^ppt\/notesSlides\/notesSlide\d+\.xml$/u.test(key)) {
        const n=Number(key.match(/(\d+)\.xml$/u)[1]);
        // Replace only the body placeholder. Keep the master's thumbnail and page number.
        const lines=deckPages[n-1].notes.split('\n');
        const content=lines.map(line=>{
          const bold=['讲述提示','资料来源'].includes(line);
          const value=line.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
          return '<a:p><a:pPr><a:buNone/></a:pPr><a:r><a:rPr lang="zh-CN" sz="1300" b="'+(bold?1:0)+
            '"/><a:t>'+value+'</a:t></a:r></a:p>';
        }).join('');
        let count=0;
        const revised=strFromU8(pkg[key]).replace(/<p:sp>[\s\S]*?<\/p:sp>/gu,s=>{
          if(!s.includes('type="body"')) return s;
          return s.replace(/<p:txBody>[\s\S]*?<\/p:txBody>/u,()=>{
            count++; return '<p:txBody><a:bodyPr/><a:lstStyle/>'+content+'</p:txBody>';
          });
        });
        if(count!==1) throw Error('演讲备注写入失败，请检查第 '+n+' 页');
        pkg[key]=strToU8(revised);
      }
      if (!/^ppt\/slides\/slide\d+\.xml$/u.test(key)) continue;
      const xml = strFromU8(pkg[key]).replace(/<p:sp>[\s\S]*?<\/p:sp>/gu,shape=>
        shape.includes('name="NightflightArtShade-') ?
          shape.replace(/(<\/a:prstGeom>)(?:<a:noFill\s*\/>)?/u,'$1'+shades[shape.match(/NightflightArtShade-(\w+)/u)[1]]) : shape);
      pkg[key] = strToU8(xml.replace(/<p:spPr>(?![\s\S]*?<a:effectLst)/gu, (m) => m)
        .replace(/(<p:spPr>[\s\S]*?)(<\/p:spPr>)/gu, (_, inner, close) =>
          inner.includes('<a:effectLst') ? inner + close : inner + '<a:effectLst/>' + close));
    }
    // Some generator versions declare one master per page even when
    // the package contains only the shared master. Keep every real part.
    const contentTypes = '[Content_Types].xml';
    pkg[contentTypes] = strToU8(strFromU8(pkg[contentTypes]).replace(
      /<Override PartName="\/(ppt\/slideMasters\/slideMaster\d+\.xml)"[^>]*\/>/gu,
      (entry, part) => Object.hasOwn(pkg, part) ? entry : '',
    ));
    const pptxBuffer = Buffer.from(zipSync(pkg));
    const outline = {
      physical_page_count: deckPages.length,
      gaps: art.decisions.flatMap(d=>d.missing.map(id=>({
        instance_id:'P'+String(d.number).padStart(2,'0'),reason:'待补原图 '+id,
      }))),
      art_direction:art.profile,
      pages: editedPlan.pages.map((p, i) => ({
        instance_id: deckPages[i].id,
        applied_templates: [deckPages[i].template],
        fallback_reason:art.decisions[i].fallback_reason,
        art_direction:art.decisions[i],
        first_page: p.number,
        last_page: p.number,
        ...(p.editorial && {editorial:p.editorial}),
        client_title: p.title,
        content: p.points.join('\n'),
        material_ref: [
          ...(p.sources ?? []).map((s) => s.source),
          ...(p.figures ?? []).map((id) => id + ' · ' + (allFigures.get(id)?.name ?? id)),
        ].filter(Boolean).join(' ｜ '),
        status: '已排版',
      })),
    };

    const deck = {
      title,
      style: resolvedStyle,
      status: '融合版式 · ' + DECK_STYLE_LABELS[resolvedStyle],
      pages: deckPages,
      artDirection:{version:1,profile:art.profile,warnings},
      edition: {
        pptxSha256: sha(pptxBuffer),
        renderSha256: renderHashes,
      },
    };

    return { pptxBuffer, htmlContent: measuredHtml, deck, outline, pageJpegs, style: resolvedStyle };
  } finally {
    signal.removeEventListener('abort', abort);
    await browser.close();
  }
}
