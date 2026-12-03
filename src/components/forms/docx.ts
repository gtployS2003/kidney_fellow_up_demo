/**
 * ส่งออกหน้ากระดาษ (Preview) เป็นไฟล์ Word จริง (.docx · Office Open XML)
 *
 * ทำไมไม่ใช้ไฟล์ .doc แบบ HTML แบบเดิม: Word อ่าน HTML แบบเก่า ไม่รู้จัก flexbox / gap / SVG
 * → แถวแนวนอนกลายเป็นเรียงลงมา ช่องติ๊กหาย เส้นขอบเพี้ยน ไม่ตรงกับแบบฟอร์ม
 *
 * วิธีนี้: วางสำเนาหน้ากระดาษไว้นอกจอให้ browser จัดหน้าเสร็จ → วัดตำแหน่ง / ขนาดจริงของทุกชิ้น
 * แล้วสร้างเอกสาร Word ที่มีตารางความกว้างคงที่ตามที่วัดได้ (แถวแนวนอน = ตาราง 1 แถว · กล่องมีเส้นขอบ = ตาราง 1 ช่อง)
 * ช่องติ๊ก → ☑ / ☐ · โลโก้ → รูปในไฟล์ · ไม่ต้องใช้ไลบรารีเพิ่ม (เขียน zip แบบไม่บีบอัดเอง)
 */

// ---------------------------------------------------------------- หน่วย
const PAGE_W = 794; // px (A4 ที่ 96 dpi)
const MARGIN = { top: 36, right: 50, bottom: 42, left: 50 }; // ตรงกับ padding ของ .a4-page
const CONTENT_W = PAGE_W - MARGIN.left - MARGIN.right;
const FONT = 'TH Sarabun New';
/** TH Sarabun New ตัวเล็กกว่า Sarabun บนเว็บ (16pt ≈ Sarabun 12pt) → ขยายขนาดตัวอักษร 4/3 ให้ขนาดที่เห็นเท่าบนเว็บ */
const TH = 4 / 3;
let SCALE = 1; // ย่อเมื่อเนื้อหากว้างกว่าหน้ากระดาษ (เช่น รายงาน)
const tw = (px: number) => Math.max(0, Math.round(px * SCALE * 15)); // px → twips
const hp = (px: number) => Math.max(2, Math.floor(px * SCALE * 1.5)); // px → half-point (ปัดลง: ขนาดไม่เกินบนเว็บ กันข้อความตัดบรรทัด)
const emu = (px: number) => Math.round(px * SCALE * 9525);
const x = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------------------------------------------------------------- โมเดลเอกสาร
type Run = { k: 'text'; text: string; sz: number; b: boolean; i: boolean; color: string; font?: string } | { k: 'img'; rid: string; w: number; h: number; id: number } | { k: 'br' };
type Para = { k: 'p'; runs: Run[]; align?: string; exact?: number; lh?: number; ind?: number; indR?: number; before?: number; after?: number };
type Cell = { w: number; blocks: Block[]; valign: string; borders: string[]; shade?: string; pad?: [number, number, number, number]; span?: number; vm?: 'restart' | 'continue' ; cw?: number };
type Tbl = { k: 't'; cols: number[]; rows: Cell[][]; box?: boolean; heights?: number[] };
type Block = Para | Tbl | { k: 'page' };

type Media = { name: string; rid: string; data: Uint8Array };
let media: Media[] = [];
let imgSeq = 0;

// ---------------------------------------------------------------- อ่านค่าจาก DOM
const css = (el: Element) => getComputedStyle(el);
const isSvg = (el: Element) => el.tagName.toLowerCase() === 'svg';
function hex(c: string) {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return '000000';
  const [r, g, b] = m[1].split(',').map((v) => parseFloat(v));
  return [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}
const hasBg = (cs: CSSStyleDeclaration) => !!cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
function borders(cs: CSSStyleDeclaration): string[] {
  const out: string[] = [];
  for (const side of ['top', 'left', 'bottom', 'right'] as const) {
    const w = parseFloat(cs.getPropertyValue(`border-${side}-width`));
    const st = cs.getPropertyValue(`border-${side}-style`);
    if (w > 0 && st !== 'none' && st !== 'hidden') {
      const val = st === 'dotted' ? 'dotted' : st === 'dashed' ? 'dashed' : 'single';
      out.push(`<w:${side} w:val="${val}" w:sz="${Math.max(2, Math.round(w * 6))}" w:space="0" w:color="${hex(cs.getPropertyValue(`border-${side}-color`))}"/>`);
    }
  }
  return out;
}
const decorated = (cs: CSSStyleDeclaration) => borders(cs).length > 0 || hasBg(cs);
const rowFlex = (cs: CSSStyleDeclaration) => (cs.display.includes('flex') && !cs.flexDirection.startsWith('column')) || cs.display.includes('grid');
const colFlex = (cs: CSSStyleDeclaration) => cs.display.includes('flex') && cs.flexDirection.startsWith('column');
const isInline = (cs: CSSStyleDeclaration) => cs.display === 'inline';

type Kid = { node: Node; rect: DOMRect; parent: Element };
function rectOf(n: Node): DOMRect | null {
  if (n.nodeType === Node.ELEMENT_NODE) {
    const b = (n as Element).getBoundingClientRect();
    return b.width || b.height ? b : null;
  }
  if (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) {
    const range = document.createRange();
    range.selectNodeContents(n);
    const b = range.getBoundingClientRect();
    return b.width || b.height ? b : null;
  }
  return null;
}
function kidsOf(el: Element): Kid[] {
  const out: Kid[] = [];
  el.childNodes.forEach((n) => {
    if (n.nodeType === Node.ELEMENT_NODE) {
      const t = (n as Element).tagName;
      if (t === 'SCRIPT' || t === 'STYLE' || css(n as Element).display === 'none') return;
    }
    const rect = rectOf(n);
    if (rect) out.push({ node: n, rect, parent: el });
  });
  return out;
}
/** จัดเป็นบรรทัดตามแนวตั้ง (รองรับ flex-wrap / grid) */
function lines(kids: Kid[]): Kid[][] {
  const rows: Kid[][] = [];
  for (const k of [...kids].sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left)) {
    const row = rows.find((rw) => k.rect.top < Math.max(...rw.map((q) => q.rect.bottom)) - 2 && k.rect.bottom > Math.min(...rw.map((q) => q.rect.top)) + 2);
    if (row) row.push(k);
    else rows.push([k]);
  }
  rows.forEach((rw) => rw.sort((a, b) => a.rect.left - b.rect.left));
  return rows;
}
const top = (row: Kid[]) => Math.min(...row.map((k) => k.rect.top));
const bottom = (row: Kid[]) => Math.max(...row.map((k) => k.rect.bottom));

// ---------------------------------------------------------------- ข้อความ (runs)
function textRun(text: string, cs: CSSStyleDeclaration): Run {
  return { k: 'text', text, sz: Math.max(2, Math.round(parseFloat(cs.fontSize) * SCALE * 1.5 * TH)), b: Number(cs.fontWeight) >= 600, i: cs.fontStyle === 'italic', color: hex(cs.color) };
}
function glyph(el: Element): Run | null {
  const h = el as HTMLElement;
  if (h.dataset?.box !== undefined) return { k: 'text', text: h.dataset.box === '1' ? '☑' : '☐', sz: hp(13), b: false, i: false, color: h.dataset.box === '1' ? '1D4ED8' : '111827', font: 'Segoe UI Symbol' };
  if (isSvg(el)) return el.innerHTML.includes('M20 6') ? { k: 'text', text: '✓', sz: hp(12), b: true, i: false, color: hex(css(el).stroke || 'rgb(29,78,216)'), font: 'Segoe UI Symbol' } : null;
  return null;
}
/** รูปที่ไม่ใช่ data URI (เช่น /assets/nuh-logo-xxx.png) → แปลงเป็น PNG ไว้ก่อนสร้างไฟล์ (ดู buildDocxAsync) */
let imgData = new Map<string, string>();
function imgRun(img: HTMLImageElement): Run | null {
  const m = (imgData.get(img.src) ?? img.src).match(/^data:image\/(png|jpe?g);base64,(.+)$/);
  if (!m || !m[2]) return null;
  const bin = atob(m[2]);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  const rid = `rIdImg${++imgSeq}`;
  media.push({ name: `image${imgSeq}.${m[1] === 'png' ? 'png' : 'jpeg'}`, rid, data });
  const b = img.getBoundingClientRect();
  return { k: 'img', rid, w: b.width, h: b.height, id: imgSeq };
}
/** เนื้อหาแบบ inline → runs */
function runsOf(n: Node, parent: Element): Run[] {
  if (n.nodeType === Node.TEXT_NODE) {
    const t = (n.textContent ?? '').replace(/\s+/g, ' ');
    return t.trim() || t === ' ' ? [textRun(t, css(parent))] : [];
  }
  if (n.nodeType !== Node.ELEMENT_NODE) return [];
  const el = n as Element;
  if (css(el).display === 'none') return [];
  const g = glyph(el);
  if (g || isSvg(el) || (el as HTMLElement).dataset?.box !== undefined) return g ? [g] : [];
  if (el.tagName === 'IMG') {
    const r = imgRun(el as HTMLImageElement);
    return r ? [r] : [];
  }
  if (el.tagName === 'BR') return [{ k: 'br' }];
  return [...el.childNodes].flatMap((c) => runsOf(c, el));
}
/** ระยะบรรทัดเท่าบนเว็บ (line-height จริง) */
const lhOf = (cs: CSSStyleDeclaration) => (cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.35 : parseFloat(cs.lineHeight));
const para = (runs: Run[], align?: string, lh?: number): Para => ({ k: 'p', runs, align, lh });
const spacer = (px: number): Para => ({ k: 'p', runs: [], exact: px });
const jc = (cs: CSSStyleDeclaration) => (cs.textAlign === 'center' ? 'center' : cs.textAlign === 'right' || cs.textAlign === 'end' ? 'right' : undefined);

// ---------------------------------------------------------------- บล็อก
/** ทั้งกล่อง (รวมเส้นขอบ) */
function blocksOfNode(k: Kid, align?: string): Block[] {
  if (k.node.nodeType === Node.TEXT_NODE) return [para(runsOf(k.node, k.parent), align ?? jc(css(k.parent)), lhOf(css(k.parent)))];
  const el = k.node as HTMLElement;
  const cs = css(el);
  const g = glyph(el);
  // ช่องติ๊ก / ไอคอน: ความสูงบรรทัดเท่าตัวไอคอนบนเว็บ (ไม่ใช้ระยะบรรทัดของข้อความ ไม่งั้นแถวสูงกว่าเดิม)
  if (g || el.tagName === 'IMG') return [para(runsOf(el, k.parent), align, el.tagName === 'IMG' ? undefined : Math.max(14, k.rect.height))];
  if (el.tagName === 'TABLE') return [tableOf(el as HTMLTableElement)];
  if (decorated(cs) && !isInline(cs)) {
    const w = el.getBoundingClientRect().width;
    return [{ k: 't', cols: [w], rows: [[cellOf(el, w, 'top')]], box: true }];
  }
  if (isInline(cs) || (cs.display === 'inline-block' && !el.querySelector('div'))) return [para(runsOf(el, k.parent), align ?? jc(cs), lhOf(cs))];
  return blocksOf(el, align);
}

/** เนื้อหาภายในกล่อง (กล่องไม่มีเส้นขอบ: padding → เว้นบน/ล่าง + ย่อหน้าซ้าย/ขวา) */
function blocksOf(el: Element, align?: string): Block[] {
  const cs = css(el);
  const inner = blocksIn(el, cs, align);
  if (decorated(cs) || !inner.length) return inner;
  const [pt, pr, pb, pl] = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map((v) => parseFloat(v) || 0);
  if (pl > 0.5 || pr > 0.5)
    inner.forEach((b) => {
      if (b.k === 'p' && b.exact === undefined) {
        b.ind = (b.ind ?? 0) + pl;
        b.indR = (b.indR ?? 0) + pr;
      }
    });
  return [...(pt > 1.5 ? [spacer(pt)] : []), ...inner, ...(pb > 1.5 ? [spacer(pb)] : [])];
}
function blocksIn(el: Element, cs: CSSStyleDeclaration, align?: string): Block[] {
  const kids = kidsOf(el);
  if (!kids.length) return [];
  const a = align ?? jc(cs);
  if (rowFlex(cs)) {
    const sr = simpleRow(el);
    if (sr) return [simpleRowPara(el, sr, a)];
    // แถวที่มีชิ้นเดียว (เช่น ✓ จัดกลางช่อง) ไม่ต้องสร้างตารางซ้อน — ใช้การจัดย่อหน้าแทน
    if (kids.length === 1 && !(kids[0].node.nodeType === Node.ELEMENT_NODE && rowFlex(css(kids[0].node as Element)))) {
      const jcFlex = cs.justifyContent === 'center' ? 'center' : cs.justifyContent === 'flex-end' || cs.justifyContent === 'end' ? 'right' : a;
      return blocksOfNode(kids[0], jcFlex);
    }
    return rowTables(el, cs, kids);
  }
  // ข้อความ + ช่องกรอก (inline-block มีเส้นใต้) อยู่บรรทัดเดียวกัน → ตาราง 1 แถว ไม่งั้นช่องกรอกตกลงบรรทัดใหม่
  if (!colFlex(cs) && kids.length > 1 && lines(kids).length === 1 && kids.some((k) => k.node.nodeType === Node.ELEMENT_NODE && (decorated(css(k.node as Element)) || css(k.node as Element).display === 'inline-block')))
    return rowTables(el, cs, kids);
  const out: Block[] = [];
  const childAlign = colFlex(cs) && cs.alignItems === 'center' ? 'center' : a;
  // ไหลแบบ block: ข้อความ / inline ติดกันรวมเป็นย่อหน้าเดียว
  let inline: Kid[] = [];
  let prevBottom: number | null = null;
  const flush = () => {
    if (!inline.length) return;
    gap(inline[0].rect.top);
    out.push(para(inline.flatMap((k) => runsOf(k.node, k.parent)), childAlign, lhOf(cs)));
    prevBottom = Math.max(...inline.map((k) => k.rect.bottom));
    inline = [];
  };
  const gap = (t: number) => {
    if (prevBottom !== null && t - prevBottom > 1.5) out.push(spacer(t - prevBottom));
  };
  for (const k of kids) {
    const inl = k.node.nodeType === Node.TEXT_NODE || (isInline(css(k.node as Element)) && !decorated(css(k.node as Element)) && !(k.node as Element).querySelector?.('div'));
    if (inl && !colFlex(cs)) {
      inline.push(k);
      continue;
    }
    flush();
    gap(k.rect.top);
    out.push(...blocksOfNode(k, childAlign));
    prevBottom = k.rect.bottom;
  }
  flush();
  return out;
}

/** ตาราง HTML จริง (<table>) → ตาราง Word: คอลัมน์จากขอบซ้าย-ขวาของทุกช่อง · colspan = gridSpan */
function tableOf(t: HTMLTableElement): Tbl {
  const rows = [...t.rows].filter((r) => css(r).display !== 'none');
  const xs = new Set<number>();
  rows.forEach((r) => [...r.cells].forEach((c) => {
    const b = c.getBoundingClientRect();
    xs.add(Math.round(b.left));
    xs.add(Math.round(b.right));
  }));
  const edges = [...xs].sort((a, b) => a - b).filter((v, i, arr) => i === 0 || v - arr[i - 1] > 1);
  const cols = edges.slice(1).map((v, i) => v - edges[i]);
  const idx = (v: number) => edges.reduce((best, e, i) => (Math.abs(e - v) < Math.abs(edges[best] - v) ? i : best), 0);
  // rowspan → vMerge: แถวถัดไปใส่ช่อง “ต่อเนื่อง” ที่ตำแหน่งคอลัมน์เดิม
  const pending = new Map<number, { left: number; span: number; w: number; borders: string[] }>();
  const out: Cell[][] = rows.map((r) => {
    const rcs = css(r);
    const real = [...r.cells].map((c) => {
      const b = c.getBoundingClientRect();
      const ccs = css(c);
      const cell = cellOf(c, b.width, ccs.verticalAlign === 'middle' ? 'center' : ccs.verticalAlign === 'bottom' ? 'bottom' : 'top');
      if (!cell.shade && hasBg(rcs)) cell.shade = hex(rcs.backgroundColor);
      cell.span = Math.max(1, idx(b.right) - idx(b.left));
      return { start: idx(b.left), cell, rowSpan: (c as HTMLTableCellElement).rowSpan || 1 };
    });
    const items: { start: number; cell: Cell }[] = real.map((x) => ({ start: x.start, cell: x.cell }));
    pending.forEach((p, start) => {
      items.push({ start, cell: { w: p.w, blocks: [spacer(1)], valign: 'top', borders: p.borders, span: p.span, vm: 'continue' } });
      p.left -= 1;
      if (p.left <= 0) pending.delete(start);
    });
    real.forEach((x) => {
      if (x.rowSpan > 1) {
        x.cell.vm = 'restart';
        pending.set(x.start, { left: x.rowSpan - 1, span: x.cell.span ?? 1, w: x.cell.w, borders: x.cell.borders });
      }
    });
    return items.sort((p, q) => p.start - q.start).map((x) => x.cell);
  });
  return { k: 't', cols, box: true, rows: out, heights: rows.map((r) => r.getBoundingClientRect().height) };
}

/** แถบแนวนอนที่ไม่มีเส้นขอบ / พื้น และอยู่ในบรรทัดเดียว → แตกเป็นช่องย่อย (ไม่ซ้อนตาราง) */
/** แถวเล็ก ๆ ที่มีแต่ข้อความ / ช่องติ๊ก (เช่น ☑ Influenza vaccine) → ย่อหน้าเดียว
 *  ถ้าแยกเป็นช่องตาราง ช่องติ๊กกับข้อความจะไม่อยู่บรรทัดฐานเดียวกันใน Word */
function simpleRow(el: Element): Kid[] | null {
  const cs = css(el);
  if (!rowFlex(cs) || decorated(cs)) return null;
  const kids = kidsOf(el);
  if (kids.length < 2 || lines(kids).length > 1 || !kids.some((k) => k.node.nodeType === Node.ELEMENT_NODE && glyph(k.node as Element))) return null;
  const ok = (k: Kid) => {
    if (k.node.nodeType !== Node.ELEMENT_NODE) return true;
    const e = k.node as Element;
    if (glyph(e)) return true;
    const c = css(e);
    return !decorated(c) && !rowFlex(c) && ![...e.children].some((x) => !isInline(css(x)));
  };
  return kids.every(ok) ? kids : null;
}
function simpleRowPara(el: Element, kids: Kid[], align?: string): Para {
  const cs = css(el);
  const runs: Run[] = [];
  kids.forEach((k, i) => {
    const r = runsOf(k.node, k.parent);
    if (i && r.length && k.rect.left - kids[i - 1].rect.right > 2) {
      const f = r[0];
      if (f.k === 'text' && !f.font) f.text = ' ' + f.text.replace(/^\s+/, '');
      else runs.push(textRun(' ', cs));
    }
    runs.push(...r);
  });
  return para(runs, align, lhOf(cs));
}

function expand(k: Kid): Kid[] {
  if (k.node.nodeType !== Node.ELEMENT_NODE) return [k];
  const el = k.node as HTMLElement;
  if (glyph(el) || el.dataset.box !== undefined || el.tagName === 'IMG') return [k];
  const cs = css(el);
  if (!rowFlex(cs) || decorated(cs) || simpleRow(el)) return [k];
  const kids = kidsOf(el);
  if (!kids.length || lines(kids).length > 1) return [k];
  return kids.flatMap(expand);
}

function valign(cs: CSSStyleDeclaration) {
  const a = cs.alignItems;
  if (a === 'flex-end' || a === 'end' || a.includes('baseline')) return 'bottom';
  if (a === 'center') return 'center';
  return 'top';
}

/** ช่องตาราง: กล่องที่มีเส้นขอบใช้เส้นขอบ / พื้น / padding ของตัวเองเป็นของช่อง */
function cellOf(el: Element, w: number, va: string): Cell {
  const cs = css(el);
  const pad: [number, number, number, number] = [parseFloat(cs.paddingTop), parseFloat(cs.paddingRight), parseFloat(cs.paddingBottom), parseFloat(cs.paddingLeft)];
  const inner = blocksOf(el);
  const own = kidsOf(el).length === 0 ? [para([textRun(el.textContent ?? '', cs)], jc(cs), lhOf(cs))] : inner;
  return { w, blocks: own, valign: va, borders: borders(cs), shade: hasBg(cs) ? hex(cs.backgroundColor) : undefined, pad };
}

/** แถวแนวนอน (flex row / grid / wrap) → ตาราง 1 แถวต่อบรรทัดที่เห็น */
function rowTables(el: Element, cs: CSSStyleDeclaration, kids: Kid[]): Block[] {
  const box = el.getBoundingClientRect();
  // กล่องมีเส้นขอบ: padding เป็นระยะขอบของช่อง · กล่องธรรมดา: padding ซ้าย/ขวา กลายเป็นช่องว่างในตาราง (ย่อหน้าตรงตำแหน่งเดิม)
  const own = decorated(cs);
  const pl = own ? parseFloat(cs.paddingLeft) : 0;
  const pr = own ? parseFloat(cs.paddingRight) : 0;
  const left = box.left + parseFloat(cs.borderLeftWidth) + pl;
  const width = box.width - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth) - pl - pr;
  const va = valign(cs);
  const out: Block[] = [];
  let prev: number | null = null;
  for (const row of lines(kids.flatMap(expand))) {
    if (prev !== null && top(row) - prev > 1.5) out.push(spacer(top(row) - prev));
    prev = bottom(row);
    let cur = left;
    const cols: number[] = [];
    const cells: Cell[] = [];
    for (const k of row) {
      const g = k.rect.left - cur;
      if (g > 0.5) {
        cols.push(g);
        cells.push({ w: g, blocks: [spacer(1)], valign: va, borders: [] });
      }
      // ข้อความที่ล้นกล่อง (white-space:nowrap) ใช้ความกว้างจริงของตัวอักษร
      let w = k.rect.width;
      let cw = w; // ความกว้างของตัวอักษรจริง (ช่องป้ายที่กำหนดความกว้างตายตัว มักกว้างกว่าตัวอักษร)
      if (k.node.nodeType === Node.ELEMENT_NODE && !decorated(css(k.node as Element))) {
        const range = document.createRange();
        range.selectNodeContents(k.node);
        cw = range.getBoundingClientRect().width;
        w = Math.max(w, cw);
      }
      cur = Math.max(cur, k.rect.left + w);
      if (k.node.nodeType === Node.ELEMENT_NODE && decorated(css(k.node as Element)) && !glyph(k.node as Element)) cells.push(cellOf(k.node as Element, w, va));
      else {
        const bs = blocksOfNode(k);
        // ช่องแคบ: ช่องว่างหัว/ท้ายข้อความ (เช่น " )") ทำให้ Word ตัดบรรทัด → ตัดทิ้ง
        if (k.node.nodeType === Node.TEXT_NODE)
          bs.forEach((bk) => {
            if (bk.k !== 'p') return;
            const f = bk.runs[0];
            const l = bk.runs[bk.runs.length - 1];
            if (f?.k === 'text') f.text = f.text.replace(/^\s+/, '');
            if (l?.k === 'text') l.text = l.text.replace(/\s+$/, '');
          });
        cells.push({ w, blocks: bs, valign: va, borders: [], cw });
      }
      cols.push(w);
    }
    const rest = left + width - cur;
    if (rest > 0.5) {
      cols.push(rest);
      cells.push({ w: rest, blocks: [spacer(1)], valign: va, borders: [] });
    }
    // เผื่อความกว้าง: ฟอนต์ใน Word อาจกว้างกว่าบนเว็บ → ข้อความตัดบรรทัด
    // 1) ช่องว่างหลังช่องข้อความ (ไม่มีเส้นขอบ) รวมเข้าไปในช่องข้อความ
    const isText = (c: Cell) => !c.borders.length && !c.shade && c.blocks.some((bk) => bk.k === 'p' && bk.runs.length);
    const isGap = (c: Cell) => !c.borders.length && !c.shade && c.blocks.every((bk) => bk.k === 'p' && !bk.runs.length);
    for (let i = 0; i < cells.length - 1; i++) {
      if (isText(cells[i]) && isGap(cells[i + 1])) {
        cells[i].w += cells[i + 1].w;
        cols[i] += cols[i + 1];
        cells.splice(i + 1, 1);
        cols.splice(i + 1, 1);
      }
    }
    // 2) ช่องข้อความ ยืมความกว้าง ~22% (ตัวหนา ~30%) จากช่องที่ไม่ใช่ข้อความที่กว้างที่สุด (เช่น เส้นประให้กรอก) — ไม่ยืมจากช่องข้อความด้วยกัน
    const want = cells.map((c) => {
      if (!isText(c)) return 0;
      // ช่องที่มีที่ว่างเหลือพอ (เช่น ป้ายกว้างตายตัว 146px) ไม่ต้องยืม → เส้นประทุกแถวเริ่มตรงกัน
      const bold = c.blocks.some((bk) => bk.k === 'p' && bk.runs.some((rn) => rn.k === 'text' && rn.b));
      const cw = c.cw ?? c.w;
      const desired = Math.min(bold ? 64 : 48, Math.max(8, cw * (bold ? 0.3 : 0.22)));
      return Math.max(0, desired - (c.w - cw)); // ยืมเฉพาะส่วนที่ขาด
    });
    // ผู้ให้ยืม: ช่องที่ไม่ใช่ข้อความ (ช่องว่าง / เส้นประให้กรอก) ที่มีที่เหลือมากที่สุด (ประเมินความกว้างข้อความในช่องคร่าว ๆ)
    const spare = (c: Cell) => {
      const est = c.blocks.reduce((t, bk) => t + (bk.k === 'p' ? bk.runs.reduce((u, rn) => u + (rn.k === 'text' ? rn.text.trim().length * (rn.sz / 1.5) * 0.55 : 0), 0) : 0), 0);
      return c.w - est - 12;
    };
    // ยืมจากช่องทางขวาที่ติดกันเท่านั้น (ช่องว่าง / เส้นประให้กรอก) — ตำแหน่งเริ่มของทุกช่องจึงยังตรงกับบนเว็บ
    // ห้ามยืมจากช่องว่างด้านซ้าย (ย่อหน้า) และช่องที่มีเส้นแนวตั้ง (คอลัมน์ ✓) ไม่งั้นเส้นแบ่งคอลัมน์ไม่ตรงหัวตาราง
    const canGive = (d?: Cell) => !!d && !isText(d) && !d.borders.some((bd) => bd.startsWith('<w:left') || bd.startsWith('<w:right')) && spare(d) > 8;
    cells.forEach((c, i) => {
      if (!want[i]) return;
      // ขวาก่อน (ตำแหน่งเริ่มของช่องถัดไปเลื่อนนิดเดียว) · ไม่มี → ยืมปลายเส้นประทางซ้าย (เช่น หน่วย kg, /เดือน) จุดเริ่มเส้นประยังตรงกัน
      let l = i - 1;
      while (l > 0 && isGap(cells[l]) && spare(cells[l]) <= 8) l--;
      const j = canGive(cells[i + 1]) ? i + 1 : l > 0 && canGive(cells[l]) ? l : -1;
      if (j < 0) return;
      const give = Math.min(want[i], spare(cells[j]) - 8);
      if (give <= 0) return;
      c.w += give;
      cols[i] += give;
      cells[j].w -= give;
      cols[j] -= give;
    });
    // แถวสั้นห้ามแยกข้ามหน้า · แถวสูง (เช่น ตาราง 2 ฝั่งเคียงกัน) ให้แยกได้ ไม่งั้นจะถูกดันไปหน้าถัดไปทั้งก้อน
    out.push({ k: 't', cols, rows: [cells], box: bottom(row) - top(row) > 150, heights: [bottom(row) - top(row)] });
  }
  return out;
}

// ---------------------------------------------------------------- XML
function runXml(r: Run): string {
  if (r.k === 'br') return '<w:r><w:br/></w:r>';
  if (r.k === 'img') {
    const cx = emu(r.w);
    const cy = emu(r.h);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${r.id}" name="Picture ${r.id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${r.id}" name="image${r.id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${r.rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }
  const f = r.font ? `<w:rFonts w:ascii="${r.font}" w:hAnsi="${r.font}" w:cs="${r.font}" w:eastAsia="${r.font}"/>` : '';
  const pr = `<w:rPr>${f}${r.b ? '<w:b/><w:bCs/>' : ''}${r.i ? '<w:i/><w:iCs/>' : ''}<w:color w:val="${r.color}"/><w:sz w:val="${r.sz}"/><w:szCs w:val="${r.sz}"/></w:rPr>`;
  return `<w:r>${pr}<w:t xml:space="preserve">${x(r.text)}</w:t></w:r>`;
}
function paraXml(p: Para): string {
  if (p.exact !== undefined) return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${Math.max(20, tw(p.exact))}" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>`;
  const jcx = (p.ind || p.indR ? `<w:ind w:left="${tw(p.ind ?? 0)}" w:right="${tw(p.indR ?? 0)}"/>` : '') + (p.align ? `<w:jc w:val="${p.align}"/>` : '');
  // มีรูป → ความสูงอัตโนมัติ · ข้อความ → ระยะบรรทัดคงที่เท่าบนเว็บ (หน้ากระดาษยาวเท่ากัน)
  const hasImg = p.runs.some((r) => r.k === 'img');
  const sp = p.lh && !hasImg ? `w:line="${tw(p.lh)}" w:lineRule="exact"` : 'w:line="240" w:lineRule="auto"';
  // หัวข้อ (ตัวหนาทั้งย่อหน้า) อยู่หน้าเดียวกับเนื้อหาถัดไป ไม่ค้างท้ายหน้า
  const head = p.runs.length > 0 && p.runs.every((r) => r.k === 'text' && (r.b || !r.text.trim()));
  return `<w:p><w:pPr>${head ? '<w:keepNext/>' : ''}<w:spacing w:before="${tw(p.before ?? 0)}" w:after="${tw(p.after ?? 0)}" ${sp}/>${jcx}</w:pPr>${p.runs.map(runXml).join('')}</w:p>`;
}
function tblXml(t: Tbl): string {
  const grid = t.cols.map((c) => `<w:gridCol w:w="${tw(c)}"/>`).join('');
  const total = t.cols.reduce((s, c) => s + tw(c), 0);
  const rows = t.rows
    .map(
      (row, ri) =>
        `<w:tr><w:trPr>${t.box ? '' : '<w:cantSplit/>'}${t.heights?.[ri] ? `<w:trHeight w:val="${tw(t.heights[ri])}" w:hRule="atLeast"/>` : ''}</w:trPr>${row
          .map((c) => {
            const b = c.borders.length ? `<w:tcBorders>${c.borders.join('')}</w:tcBorders>` : '';
            const shd = c.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.shade}"/>` : '';
            // padding บน/ล่าง → ระยะก่อน/หลังย่อหน้า (LibreOffice ใช้ระยะขอบบนของช่องเดียวกับทั้งแถว ทำให้แถวสูงเกิน)
            //  (ถ้าย่อหน้าแรก/สุดท้ายเป็นตาราง คงไว้เป็นระยะขอบของช่องตามเดิม)
            const blocks = c.blocks.length ? c.blocks : [spacer(1)];
            const pT = c.pad && c.pad[0] > 0.5 && blocks[0].k === 'p' ? c.pad[0] : 0;
            const pB = c.pad && c.pad[2] > 0.5 && blocks[blocks.length - 1].k === 'p' ? c.pad[2] : 0;
            const mar = c.pad ? `<w:tcMar><w:top w:w="${pT ? 0 : tw(c.pad[0])}" w:type="dxa"/><w:left w:w="${tw(c.pad[3])}" w:type="dxa"/><w:bottom w:w="${pB ? 0 : tw(c.pad[2])}" w:type="dxa"/><w:right w:w="${tw(c.pad[1])}" w:type="dxa"/></w:tcMar>` : '';
            // ตารางซ้อนต้องแคบกว่าช่องแม่ (หักเส้นขอบซ้าย/ขวา + เผื่อ) ไม่งั้น Word ดันเส้นขอบขวาหลุด/ไม่แสดง
            const bpx = (side: string) => {
              const m = c.borders.find((bd) => bd.startsWith(`<w:${side}`))?.match(/w:sz="(\d+)"/);
              return m ? (Number(m[1]) / 8) * (4 / 3) : 0;
            };
            const inner = c.w - (c.pad ? c.pad[1] + c.pad[3] : 0) - bpx('left') - bpx('right') - 1.5;
            const body = blocksXml([...(pT ? [spacer(pT)] : []), ...blocks, ...(pB ? [spacer(pB)] : [])], inner);
            const endP = c.blocks.length && c.blocks[c.blocks.length - 1].k === 't' ? paraXml(spacer(1)) : '';
            const span = (c.span && c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : '') + (c.vm ? `<w:vMerge${c.vm === 'restart' ? ' w:val="restart"' : ''}/>` : '');
            return `<w:tc><w:tcPr><w:tcW w:w="${tw(c.w)}" w:type="dxa"/>${span}${b}${shd}${mar}<w:vAlign w:val="${c.valign}"/></w:tcPr>${body}${endP}</w:tc>`;
          })
          .join('')}</w:tr>`,
    )
    .join('');
  const none = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="nil"/>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:jc w:val="left"/><w:tblInd w:w="0" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${none}</w:tblBorders><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0000"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rows}</w:tbl>`;
}
/** ตารางที่ติดกันและแบ่งคอลัมน์เหมือนกัน → รวมเป็นตารางเดียว
 *  ไม่งั้นโปรแกรมอ่าน .docx บางตัวเว้นช่องระหว่างตาราง ทำให้เส้นขอบแนวตั้งขาดเป็นช่วง ๆ */
function mergeTables(bs: Block[]): Block[] {
  const out: Block[] = [];
  const same = (p: Tbl, q: Tbl) => p.cols.length === q.cols.length && p.cols.every((c, i) => Math.abs(c - q.cols[i]) < 1) && [p, q].every((t) => t.rows.every((r) => r.length === t.cols.length));
  for (const b of bs) {
    const prev = out[out.length - 1];
    if (b.k === 't' && prev && prev.k === 't' && same(prev, b)) {
      out[out.length - 1] = { ...prev, rows: [...prev.rows, ...b.rows], box: prev.box || b.box, heights: [...(prev.heights ?? prev.rows.map(() => 0)), ...(b.heights ?? b.rows.map(() => 0))] };
    } else out.push(b);
  }
  return out;
}

/** ระยะเว้น (ย่อหน้าว่างความสูงคงที่) → ย้ายไปเป็นระยะก่อน/หลังของย่อหน้าข้างเคียง
 *  ย่อหน้าว่างเล็ก ๆ บางโปรแกรม (LibreOffice) ขยายให้สูงขึ้นเอง ทำให้แถวสูงกว่าบนเว็บและหน้าล้น */
function foldSpacers(bs: Block[]): Block[] {
  const out: Block[] = [];
  const isSp = (b?: Block): b is Para => !!b && b.k === 'p' && b.exact !== undefined && !b.runs.length;
  const isTxt = (b?: Block): b is Para => !!b && b.k === 'p' && b.exact === undefined;
  let carry = 0;
  for (let i = 0; i < bs.length; i++) {
    const b = bs[i];
    if (isSp(b) && bs.length > 1) {
      carry += b.exact!;
      if (isTxt(bs[i + 1]) || isSp(bs[i + 1])) continue;
      const prev = out[out.length - 1];
      if (isTxt(prev)) prev.after = (prev.after ?? 0) + carry;
      else out.push(spacer(carry));
      carry = 0;
      continue;
    }
    if (carry && isTxt(b)) {
      out.push({ ...b, before: (b.before ?? 0) + carry });
      carry = 0;
      continue;
    }
    out.push(b);
  }
  return out;
}

/** ย่อตารางให้กว้างไม่เกิน avail (px) — ย่อทุกคอลัมน์ตามสัดส่วน */
function fitWidth(t: Tbl, avail: number): Tbl {
  const sum = t.cols.reduce((a, b) => a + b, 0);
  if (sum <= avail) return t;
  const f = avail / sum;
  return { ...t, cols: t.cols.map((c) => c * f), rows: t.rows.map((r) => r.map((c) => ({ ...c, w: c.w * f }))) };
}
function blocksXml(input: Block[], avail?: number): string {
  let out = '';
  const bs = foldSpacers(mergeTables(input));
  bs.forEach((b, i) => {
    // ขึ้นหน้าใหม่ด้วย pageBreakBefore (ย่อหน้าเล็กมาก) — ถ้าหน้าก่อนเต็มพอดี จะไม่เกิดหน้าว่าง
    if (b.k === 'page') out += '<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>';
    else if (b.k === 'p') out += paraXml(b);
    else {
      // ตารางที่ติดกัน (แถวที่ชิดกันบนเว็บ) ปล่อยให้ต่อกันเป็นตารางเดียว เส้นขอบแนวตั้งจะต่อเนื่องเหมือนบนเว็บ
      void i;
      out += tblXml(avail ? fitWidth(b, avail) : b);
    }
  });
  return out;
}

// ---------------------------------------------------------------- ไฟล์ docx (zip แบบไม่บีบอัด)
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(d: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zip(files: { name: string; data: Uint8Array }[]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true); // UTF-8 names
    lh.setUint16(8, 0, true); // stored
    lh.setUint32(14, crc, true);
    lh.setUint32(18, f.data.length, true);
    lh.setUint32(22, f.data.length, true);
    lh.setUint16(26, name.length, true);
    parts.push(new Uint8Array(lh.buffer), name, f.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, f.data.length, true);
    ch.setUint32(24, f.data.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + f.data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

function packDocx(body: string): Blob {
  const enc = new TextEncoder();
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
  const sect = `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${MARGIN.top * 15}" w:right="${MARGIN.right * 15}" w:bottom="${MARGIN.bottom * 15}" w:left="${MARGIN.left * 15}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}${sect}</w:body></w:document>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}" w:eastAsia="${FONT}"/><w:sz w:val="26"/><w:szCs w:val="26"/><w:noProof/><w:lang w:val="en-US" w:bidi="th-TH"/><w:lang w:val="en-US" w:bidi="th-TH"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>${media.map((m) => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`).join('')}</Relationships>`;
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>`;
  // โหมดเอกสาร Word 2013+ (ไม่เปิดแบบ Compatibility Mode ที่จัดตารางต่างออกไป)
  // ไม่แสดงเส้นแดง/เส้นน้ำเงินตรวจคำสะกด (ชื่อคน ศัพท์แพทย์ ไทยปนอังกฤษ ถูกขีดเกือบทุกคำ) + noProof ใน docDefaults
  const settings = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:hideSpellingErrors/><w:hideGrammaticalErrors/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;
  const root = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return zip([
    { name: '[Content_Types].xml', data: enc.encode(types) },
    { name: '_rels/.rels', data: enc.encode(root) },
    { name: 'word/document.xml', data: enc.encode(doc) },
    { name: 'word/styles.xml', data: enc.encode(styles) },
    { name: 'word/settings.xml', data: enc.encode(settings) },
    { name: 'word/_rels/document.xml.rels', data: enc.encode(rels) },
    ...media.map((m) => ({ name: `word/media/${m.name}`, data: m.data })),
  ]);
}

/** ขนาดตัวอักษรในไฟล์ Word = ขนาดบนเว็บ × MIN_PT/13 (ยกเว้นโลโก้ + ชื่อโรงพยาบาลมุมซ้ายบน)
 *  ขยายตัวอักษรในสำเนาก่อนวัดตำแหน่ง → browser จัดบรรทัด / ความสูงแถวใหม่ตามขนาดจริงที่จะออกใน Word
 *  (บนเว็บ 13px = ข้อความปกติ → 13pt · หัวข้อขยายตามสัดส่วน) */
const MIN_PT = 13; // ขนาดตามแบบบนเว็บ (13px → 13pt) — ผู้ใช้เลือกแล้ว ไม่ขยาย
const BODY_PX = 13;
function enlargeFonts(root: HTMLElement) {
  const els = [...root.querySelectorAll<HTMLElement>('*')].filter((e) => !e.closest('[data-brand]') && !(e instanceof SVGElement));
  const sizes = els.map((e) => parseFloat(getComputedStyle(e).fontSize) || BODY_PX);
  els.forEach((e, i) => {
    const px = (sizes[i] * MIN_PT) / BODY_PX;
    e.style.fontSize = `${Math.round(px * 2) / 2}px`;
  });
  // ข้อความสั้นที่ไม่ได้ยืด (หน่วย kg, /เดือน, /min, หัวมุมขวา) ห้ามตัดบรรทัด → ให้เส้นประข้าง ๆ หดแทน
  els.forEach((e) => {
    const p = e.parentElement;
    if (!p || e.children.length || e.style.width) return;
    const pc = getComputedStyle(p);
    const c = getComputedStyle(e);
    if (!pc.display.includes('flex') || pc.flexDirection.startsWith('column') || c.flexGrow !== '0' || decorated(c)) return;
    if ((e.textContent ?? '').trim().length > 40) return;
    e.style.whiteSpace = 'nowrap';
    e.style.flexShrink = '0';
  });
  // ช่องตารางที่ข้อความสั้น (วันที่ 15/09/69, ค่า Lab) ห้ามตัดกลางคำ → ตารางขยายคอลัมน์นั้นแทน
  root.querySelectorAll<HTMLElement>('td, th').forEach((td) => {
    const t = (td.textContent ?? '').trim();
    if (t && t.length <= 16 && !t.includes(' ')) td.style.whiteSpace = 'nowrap';
  });
  const textW = (c: Element) => {
    const rg = document.createRange();
    rg.selectNodeContents(c);
    return rg.getBoundingClientRect().width;
  };
  // ตาราง table-layout:fixed — คอลัมน์ที่ข้อความสั้นล้น ขยายออก แล้วลดคอลัมน์ที่เหลือที่ว่างมากที่สุด (เช่น ผล / comment)
  root.querySelectorAll<HTMLTableElement>('table').forEach((t) => {
    const cols = [...t.querySelectorAll<HTMLTableColElement>('colgroup > col')];
    if (!cols.length || getComputedStyle(t).tableLayout !== 'fixed') return;
    const rows = [...t.rows];
    const first = rows.find((r) => r.cells.length === cols.length);
    if (!first) return;
    const w = [...first.cells].map((c) => c.getBoundingClientRect().width);
    const need = w.map(() => 0);
    rows.forEach((r) => {
      if (r.cells.length !== cols.length) return;
      [...r.cells].forEach((c, i) => {
        if (c.style.whiteSpace === 'nowrap') need[i] = Math.max(need[i], textW(c) * 1.12 + 4 + parseFloat(getComputedStyle(c).paddingLeft) + parseFloat(getComputedStyle(c).paddingRight)); // เผื่อฟอนต์ Word กว้างกว่า
      });
    });
    const deficit = need.reduce((sum, n, i) => sum + Math.max(0, n - w[i]), 0);
    if (deficit <= 0) return;
    // หักจากคอลัมน์ที่มีที่ว่างเหลือ ไล่จากที่เหลือมากสุด (ได้เท่าที่มี)
    const nw = w.map((x, i) => Math.max(x, need[i]));
    let left = deficit;
    [...w.keys()].sort((a, b) => (w[b] - need[b]) - (w[a] - need[a])).forEach((i) => {
      const take = Math.min(left, Math.max(0, w[i] - need[i]));
      nw[i] -= take;
      left -= take;
    });
    const scale = w.reduce((a, b) => a + b, 0) / nw.reduce((a, b) => a + b, 0); // ไม่พอ → ย่อทั้งแถวให้เท่าความกว้างเดิม
    cols.forEach((col, i) => (col.style.width = `${nw[i] * scale}px`));
  });
}

/** ตัวอักษรใหญ่ขึ้นทำให้หน้าเกิน A4 เล็กน้อย (เหลือ 1–2 บรรทัดไปหน้าใหม่) → ลดระยะว่างระหว่างส่วนในหน้านั้นแทน */
function fitPage(page: HTMLElement): Block[] {
  const avail = 16838 / 15 - MARGIN.top - MARGIN.bottom - 45; // เผื่อ: Word จัดตารางสูงกว่า browser เล็กน้อย
  const usedH = () => {
    const kids = [...page.children].map((c) => c.getBoundingClientRect()).filter((r) => r.height);
    return kids.length ? Math.max(...kids.map((r) => r.bottom)) - Math.min(...kids.map((r) => r.top)) : 0;
  };
  const spacers = (bs: Block[]) => bs.filter((b): b is Para => b.k === 'p' && b.exact !== undefined && !b.runs.length);
  const sum = (sp: Para[]) => sp.reduce((t, b) => t + b.exact!, 0);
  let bs = blocksOf(page);
  // ลดระยะว่างอย่างเดียวไม่พอ → ลดตัวอักษรของหน้านั้นทีละนิด (ไม่ต่ำกว่า 13pt) แล้วจัดใหม่
  const els = [...page.querySelectorAll<HTMLElement>('*')].filter((e) => !e.closest('[data-brand]') && e.style.fontSize);
  const base = els.map((e) => parseFloat(e.style.fontSize));
  for (let f = 0.97; usedH() - avail > sum(spacers(bs)) * 0.65 && f >= 13 / MIN_PT - 0.001; f -= 0.03) {
    els.forEach((e, i) => (e.style.fontSize = `${Math.round(base[i] * f * 2) / 2}px`));
    bs = blocksOf(page);
  }
  const over = usedH() - avail;
  const sp = spacers(bs);
  const total = sum(sp);
  if (over > 0 && total) {
    const k = Math.max(0.35, (total - over) / total);
    sp.forEach((b) => (b.exact = b.exact! * k));
  }
  return bs;
}

/** เนื้อหาใน PrintArea → ไฟล์ .docx */
export function buildDocx(src: HTMLElement): Blob {
  media = [];
  imgSeq = 0;
  const host = document.createElement('div');
  // วางนอกจอแต่ให้ browser จัดหน้าจริง (display:none วัดขนาดไม่ได้)
  host.style.cssText = `position:absolute;left:-30000px;top:0;width:${PAGE_W}px;visibility:hidden;pointer-events:none`;
  host.innerHTML = src.innerHTML;
  document.body.appendChild(host);
  try {
    enlargeFonts(host);
    const pages = [...host.querySelectorAll<HTMLElement>('.a4-page')];
    const blocks: Block[] = [];
    if (pages.length) {
      SCALE = 1;
      pages.forEach((p, i) => {
        if (i) blocks.push({ k: 'page' });
        blocks.push(...fitPage(p));
      });
    } else {
      // เนื้อหาที่ไม่ใช่หน้ากระดาษ (เช่น รายงาน) — ย่อให้พอดีความกว้างหน้า
      host.style.width = 'auto';
      SCALE = Math.min(1, CONTENT_W / Math.max(1, host.getBoundingClientRect().width));
      blocks.push(...blocksOf(host));
    }
    return packDocx(blocksXml(blocks, 11906 / 15 - MARGIN.left - MARGIN.right - 1));
  } finally {
    host.remove();
    SCALE = 1;
  }
}

/** โหลดรูปทุกรูปในเนื้อหาเป็น PNG (data URI) ก่อน — Word ต้องฝังรูปไว้ในไฟล์ อ้าง URL ไม่ได้ */
async function toPng(url: string): Promise<string | null> {
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const g = c.getContext('2d');
    if (!g || !c.width) return null;
    g.drawImage(im, 0, 0);
    return c.toDataURL('image/png');
  } catch {
    return null;
  }
}
export async function buildDocxAsync(src: HTMLElement): Promise<Blob> {
  const urls = [...new Set([...src.querySelectorAll('img')].map((i) => i.src))].filter((u) => u && !/^data:image\/(png|jpe?g);base64,./.test(u));
  imgData = new Map();
  for (const u of urls) {
    const d = await toPng(u);
    if (d) imgData.set(u, d);
  }
  try {
    return buildDocx(src);
  } finally {
    imgData = new Map();
  }
}
