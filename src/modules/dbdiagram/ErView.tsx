import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Info, KeyRound, Link2, Maximize2, Minus, Plus, Search, X } from 'lucide-react';
import { GROUPS, RELATIONS, TABLES, type DbCol, type DbRelation, type DbTable } from './data';
import { Detail, RelList, byId, groupOf, relOf } from './parts';
import { cn } from '@/lib/format';
import { Segmented } from '@/components/ui/Segmented';

/* ---------- ER Diagram (crow's foot) · ซูม/เลื่อนได้ · พอดีหน้าจอ ไม่ต้องเลื่อนหน้า ---------- */

const EW = 236; // ความกว้างตาราง
const HEAD_H = 38;
const ROW_H = 20;
const FOOT_H = 20;
const COL_STEP = 310; // ระยะห่างคอลัมน์ (ช่องว่างระหว่างตาราง 74px ใช้เดินเส้น)
const V_GAP = 30;
const ORIGIN = 40;

/** ตำแหน่งตาราง: แต่ละคอลัมน์เรียงจากบนลงล่าง */
const LAYOUT: string[][] = [
  ['AppUser', 'StepMaster', 'Lookup', 'Article', 'ArticleTodo'],
  ['PersonStep', 'MatchAttempt', 'RedCrossSendRound', 'RedCrossSendItem'],
  ['LineAccount', 'FluidLog', 'BpLog', 'MedIntakeLog', 'NotifySetting', 'NotifyMedTime'],
  ['Person', 'PersonIntendedDonor', 'ChecklistDecision'],
  ['Form', 'EvalItem', 'ChecklistItem'],
  ['FormItem', 'FormMed', 'FormCurrentTx', 'FormHistory', 'FormPhysical', 'FormPlan', 'FormPreMrb', 'FormMrb', 'FormSurgery', 'FormRcDonor'],
  ['FormMrbPlan', 'FormMrbDsa', 'FormHlaMismatch', 'FormSurgeryCr', 'RcDonorHla'],
  ['LabItem', 'ImedLabMap', 'DrugItem', 'ImedDrugMap', 'DrugTargetRange'],
];

/** โหมดทุกคอลัมน์: ตารางสูงขึ้นมาก จึงกระจายเป็นหลายคอลัมน์ให้ภาพไม่ยาวเกิน */
const LAYOUT_ALL: string[][] = [
  ['AppUser', 'StepMaster', 'Lookup'],
  ['PersonStep', 'MatchAttempt', 'RedCrossSendRound', 'RedCrossSendItem'],
  ['LineAccount', 'FluidLog', 'BpLog', 'MedIntakeLog', 'NotifySetting', 'NotifyMedTime'],
  ['Person', 'PersonIntendedDonor'],
  ['Form', 'EvalItem', 'ChecklistDecision', 'ChecklistItem', 'Article', 'ArticleTodo'],
  ['FormItem', 'FormMed', 'FormHistory', 'FormPlan', 'FormPreMrb', 'FormPhysical'],
  ['FormCurrentTx', 'FormRcDonor', 'RcDonorHla'],
  ['FormMrb', 'FormMrbPlan', 'FormMrbDsa', 'FormHlaMismatch'],
  ['FormSurgery', 'FormSurgeryCr', 'LabItem', 'ImedLabMap'],
  ['DrugItem', 'ImedDrugMap', 'DrugTargetRange'],
];

interface Ent {
  t: DbTable;
  x: number;
  y: number;
  h: number;
  rows: DbCol[];
  hidden: number;
}

/** คอลัมน์ที่ใช้ในความสัมพันธ์ (แสดงเสมอในโหมดคีย์) */
const relCols: Record<string, Set<string>> = {};
RELATIONS.forEach((r) => {
  (relCols[r.child] ||= new Set()).add(r.childCol);
  (relCols[r.parent] ||= new Set()).add(r.parentCol);
});

function buildLayout(all: boolean) {
  const ents: Record<string, Ent> = {};
  const lay = all ? LAYOUT_ALL : LAYOUT;
  lay.forEach((ids, ci) => {
    let y = ORIGIN;
    ids.forEach((id) => {
      const t = byId[id];
      const rows = all ? t.cols : t.cols.filter((c) => c.key || relCols[id]?.has(c.name));
      const hidden = t.cols.length - rows.length;
      const h = HEAD_H + rows.length * ROW_H + (hidden ? FOOT_H : 0) + 6;
      ents[id] = { t, x: ORIGIN + ci * COL_STEP, y, h, rows, hidden };
      y += h + V_GAP;
    });
  });
  const w = ORIGIN * 2 + (lay.length - 1) * COL_STEP + EW;
  const h = Math.max(...Object.values(ents).map((e) => e.y + e.h)) + ORIGIN;
  return { ents, w, h };
}

/** y ของแถวคอลัมน์ (ไม่เจอ = กลางหัวตาราง) */
function rowY(e: Ent, col: string) {
  const i = e.rows.findIndex((c) => c.name === col);
  return i < 0 ? e.y + HEAD_H / 2 : e.y + HEAD_H + i * ROW_H + ROW_H / 2;
}

/** สัญลักษณ์ crow's foot ที่ปลายเส้น · s = ทิศที่เส้นออกจากขอบตาราง (+1 ขวา / -1 ซ้าย) */
function End({ x, y, s, kind, color }: { x: number; y: number; s: 1 | -1; kind: string; color: string }) {
  const p = { stroke: color, strokeWidth: 1.4, fill: 'none' };
  if (kind === 'N')
    return (
      <g>
        <path d={`M${x} ${y - 6} L${x + s * 11} ${y} M${x} ${y + 6} L${x + s * 11} ${y} M${x} ${y} L${x + s * 11} ${y}`} {...p} />
        <path d={`M${x + s * 14} ${y - 6} V${y + 6}`} {...p} />
      </g>
    );
  if (kind === '0..1')
    return (
      <g>
        <path d={`M${x + s * 6} ${y - 6} V${y + 6}`} {...p} />
        <circle cx={x + s * 14} cy={y} r={3.6} fill="#ffffff" stroke={color} strokeWidth={1.4} />
      </g>
    );
  return <path d={`M${x + s * 6} ${y - 6} V${y + 6} M${x + s * 11} ${y - 6} V${y + 6}`} {...p} />;
}

interface View {
  x: number;
  y: number;
  k: number;
}

export default function ErView() {
  const [all, setAll] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [legend, setLegend] = useState(false);
  const { ents, w, h } = useMemo(() => buildLayout(all), [all]);
  const boxRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const drag = useRef<{ px: number; py: number; vx: number; vy: number; moved: boolean } | null>(null);

  const fit = useCallback(() => {
    const el = boxRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const top = 52; // เว้นที่ให้แถบเครื่องมือด้านบน
    const bottom = 48; // และคำอธิบายสัญลักษณ์ด้านล่าง
    const k = Math.min(width / w, (height - top - bottom) / h, 1.4);
    setView({ k, x: (width - w * k) / 2, y: top + (height - top - bottom - h * k) / 2 });
  }, [w, h]);
  useLayoutEffect(fit, [fit]);
  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit]);

  // ซูมด้วยล้อเมาส์ (รอบตำแหน่งเมาส์) — ต้องเป็น non-passive เพื่อกันหน้าเลื่อน
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const r = el.getBoundingClientRect();
      const mx = ev.clientX - r.left;
      const my = ev.clientY - r.top;
      setView((v) => {
        const k = Math.min(3, Math.max(0.2, v.k * Math.exp(-ev.deltaY * 0.0015)));
        return { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const zoomBy = (f: number) => {
    const el = boxRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    setView((v) => {
      const k = Math.min(3, Math.max(0.2, v.k * f));
      return { k, x: width / 2 - ((width / 2 - v.x) * k) / v.k, y: height / 2 - ((height / 2 - v.y) * k) / v.k };
    });
  };
  /** เลื่อนให้ตารางอยู่กลางจอ */
  const focusOn = (id: string) => {
    const el = boxRef.current;
    const e = ents[id];
    if (!el || !e) return;
    const { width, height } = el.getBoundingClientRect();
    const k = Math.max(view.k, 0.9);
    const visW = width > 900 ? width - 412 : width; // เว้นที่ให้แผงรายละเอียดด้านขวา
    setView({ k, x: visW / 2 - (e.x + EW / 2) * k, y: height / 2 - (e.y + Math.min(e.h, 300) / 2) * k });
  };
  const pick = (id: string, center = false) => {
    setSel((s) => (s === id && !center ? null : id));
    if (center) focusOn(id);
  };

  const onDown = (ev: RPointerEvent) => {
    drag.current = { px: ev.clientX, py: ev.clientY, vx: view.x, vy: view.y, moved: false };
  };
  const onMove = (ev: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = ev.clientX - d.px;
    const dy = ev.clientY - d.py;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 3) {
      d.moved = true;
      (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId); // จับเมาส์เมื่อเริ่มลากจริง (คลิกตารางยังทำงาน)
    }
    if (d.moved) setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
  };
  const onUp = () => {
    setTimeout(() => (drag.current = null), 0);
  };
  const clickEnt = (id: string) => {
    if (drag.current?.moved) return;
    pick(id);
  };

  const focus = hover ?? sel;
  const related = useMemo(() => (focus ? new Set([focus, ...relOf(focus).flatMap((r) => [r.child, r.parent])]) : null), [focus]);

  /** เส้นความสัมพันธ์แบบหักมุม · เดินในช่องว่างข้างตารางแม่ */
  const edges = useMemo(() => {
    const laneCount: Record<string, number> = {};
    return RELATIONS.map((r) => {
      const c = ents[r.child];
      const p = ents[r.parent];
      const [pk, ck] = r.card.split(' : ');
      const cy = rowY(c, r.childCol.split(',')[0].trim());
      const py = rowY(p, r.parentCol.split(',')[0].trim());
      let d: string;
      let cEnd: { x: number; s: 1 | -1 };
      let pEnd: { x: number; s: 1 | -1 };
      if (r.child === r.parent) {
        const x = c.x + EW;
        const y2 = c.y + HEAD_H / 2;
        d = `M${x} ${cy} H${x + 30} V${y2} H${x}`;
        cEnd = { x, s: 1 };
        pEnd = { x, s: 1 };
      } else if (c.x === p.x) {
        const key = `L${p.x}`;
        const n = (laneCount[key] = (laneCount[key] ?? 0) + 1);
        const lx = p.x - 14 - n * 6;
        d = `M${c.x} ${cy} H${lx} V${py} H${p.x}`;
        cEnd = { x: c.x, s: -1 };
        pEnd = { x: p.x, s: -1 };
      } else {
        const right = c.x > p.x; // ลูกอยู่ขวาของแม่
        const px = right ? p.x + EW : p.x;
        const cx = right ? c.x : c.x + EW;
        const key = `${right ? 'R' : 'L'}${p.x}`;
        const n = (laneCount[key] = (laneCount[key] ?? 0) + 1);
        const lx = right ? px + 16 + ((n * 7) % 50) : px - 16 - ((n * 7) % 50);
        d = `M${cx} ${cy} H${lx} V${py} H${px}`;
        cEnd = { x: cx, s: right ? -1 : 1 };
        pEnd = { x: px, s: right ? 1 : -1 };
      }
      return { r, d, c: { ...cEnd, y: cy, kind: ck }, p: { ...pEnd, y: py, kind: pk } };
    });
  }, [ents]);

  const selT = sel ? byId[sel] : null;
  const list = TABLES.filter((t) => !q || (t.id + t.label + t.purpose).toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="flex min-h-0 flex-1 p-4 pt-3">
      <div className="relative min-w-0 flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
        {/* แคนวาส */}
        <div ref={boxRef} className="absolute inset-0 cursor-grab touch-none overflow-hidden bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:22px_22px] active:cursor-grabbing" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <svg width="100%" height="100%" role="img" aria-label="ER diagram" onClick={(ev) => ev.target === ev.currentTarget && !drag.current?.moved && setSel(null)} style={{ fontFamily: '"IBM Plex Sans Thai", "Segoe UI", Tahoma, sans-serif' }}>
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              {/* เส้น (วาดก่อนตาราง) */}
              {edges.map(({ r, d, c, p }) => {
                const on = !focus || r.child === focus || r.parent === focus;
                const color = focus && on ? '#2563eb' : '#94a3b8';
                return (
                  <g key={r.id} opacity={on ? 1 : 0.1}>
                    <path d={d} fill="none" stroke={color} strokeWidth={focus && on ? 1.8 : 1.2} strokeDasharray={r.kind === 'logical' ? '5 4' : undefined} strokeLinejoin="round" />
                    <End {...c} color={color} />
                    <End {...p} color={color} />
                  </g>
                );
              })}
              {/* ตาราง */}
              {Object.values(ents).map((e) => {
                const g = groupOf[e.t.group];
                const dim = related && !related.has(e.t.id);
                const isSel = sel === e.t.id;
                const isHover = hover === e.t.id;
                return (
                  <g key={e.t.id} transform={`translate(${e.x} ${e.y})`} opacity={dim ? 0.25 : 1} style={{ cursor: 'pointer', transition: 'opacity .2s' }} onClick={() => clickEnt(e.t.id)} onMouseEnter={() => setHover(e.t.id)} onMouseLeave={() => setHover(null)}>
                    {(isSel || isHover) && <rect x={-4} y={-4} width={EW + 8} height={e.h + 8} rx={14} fill={g.color} opacity={isSel ? 0.16 : 0.08} />}
                    <rect width={EW} height={e.h} rx={10} fill="#ffffff" stroke={isSel ? g.color : '#e2e8f0'} strokeWidth={isSel ? 2 : 1} filter="drop-shadow(0 1px 2px rgb(15 23 42 / 0.06))" />
                    <path d={`M0 10 a10 10 0 0 1 10 -10 H${EW - 10} a10 10 0 0 1 10 10 V${HEAD_H} H0 Z`} fill={g.color} fillOpacity={0.1} />
                    <line x1={0} x2={EW} y1={HEAD_H} y2={HEAD_H} stroke="#e2e8f0" />
                    <circle cx={13} cy={13} r={3.5} fill={g.color} />
                    <text x={22} y={17} fontSize={12.5} fontWeight={700} fill="#0f172a" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
                      {e.t.id}
                    </text>
                    <text x={EW - 10} y={17} fontSize={10} fill="#94a3b8" textAnchor="end">
                      {e.t.cols.length} คอลัมน์
                    </text>
                    <text x={10} y={31} fontSize={10.5} fontWeight={600} fill={g.color}>
                      {e.t.label}
                    </text>
                    {e.rows.map((c, i) => {
                      const y = HEAD_H + i * ROW_H;
                      const pk = c.key.includes('PK');
                      const fk = c.key.includes('FK');
                      const tag = pk && fk ? 'PF' : pk ? 'PK' : fk ? 'FK' : '';
                      return (
                        <g key={c.name}>
                          {i > 0 && <line x1={8} x2={EW - 8} y1={y} y2={y} stroke="#f1f5f9" />}
                          {tag && (
                            <>
                              <rect x={8} y={y + 4} width={20} height={12} rx={3} fill={pk ? '#fef3c7' : '#dbeafe'} />
                              <text x={18} y={y + 13} fontSize={8} fontWeight={700} fill={pk ? '#b45309' : '#1d4ed8'} textAnchor="middle">
                                {tag}
                              </text>
                            </>
                          )}
                          <text x={34} y={y + 14} fontSize={11} fill="#0f172a" fontWeight={pk ? 700 : 400} fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
                            {c.name.length > 19 ? c.name.slice(0, 18) + '…' : c.name}
                            {c.nullable ? '' : <tspan fill="#e11d48"> *</tspan>}
                          </text>
                          <text x={EW - 10} y={y + 14} fontSize={9.5} fill="#94a3b8" textAnchor="end" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
                            {c.type
                              .replace(' IDENTITY', '')
                              .replace(/\(.*\)/, '')
                              .toLowerCase()}
                          </text>
                        </g>
                      );
                    })}
                    {e.hidden > 0 && (
                      <text x={EW / 2} y={HEAD_H + e.rows.length * ROW_H + 14} fontSize={10} fill="#94a3b8" textAnchor="middle">
                        + อีก {e.hidden} คอลัมน์
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* แถบเครื่องมือ (ลอยบนแคนวาส) */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start gap-2">
          <div className="pointer-events-auto rounded-xl border border-slate-200 bg-white/95 p-1 shadow-card backdrop-blur">
            <Segmented
              size="sm"
              value={all ? 'all' : 'keys'}
              onChange={(v) => setAll(v === 'all')}
              options={[
                { value: 'keys', label: 'เฉพาะคีย์' },
                { value: 'all', label: 'ทุกคอลัมน์' },
              ]}
            />
          </div>
          <div className="pointer-events-auto flex items-center rounded-xl border border-slate-200 bg-white/95 p-1 shadow-card backdrop-blur">
            <button type="button" onClick={() => zoomBy(0.8)} className="grid h-7 w-7 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="ซูมออก">
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-11 text-center text-xs font-semibold tabular-nums text-slate-600">{Math.round(view.k * 100)}%</span>
            <button type="button" onClick={() => zoomBy(1.25)} className="grid h-7 w-7 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="ซูมเข้า">
              <Plus className="h-4 w-4" />
            </button>
            <span className="mx-1 h-5 w-px bg-slate-200" />
            <button type="button" onClick={fit} className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
              <Maximize2 className="h-3.5 w-3.5" /> พอดีจอ
            </button>
          </div>
          {/* ค้นหาตาราง */}
          <div className="pointer-events-auto relative">
            <label className="flex h-9 w-64 items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 text-sm shadow-card backdrop-blur focus-within:border-primary">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาตาราง…" className="w-full bg-transparent outline-none placeholder:text-slate-400" />
              {q && (
                <button type="button" onClick={() => setQ('')} className="text-slate-400 hover:text-slate-600" aria-label="ล้าง">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>
            {q && (
              <div className="absolute left-0 top-11 z-10 max-h-80 w-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-pop">
                {list.length ? (
                  list.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        pick(t.id, true);
                        setQ('');
                      }}
                      onMouseEnter={() => setHover(t.id)}
                      onMouseLeave={() => setHover(null)}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-primary-soft"
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: groupOf[t.group].color }} />
                      <span className="font-mono text-[13px] font-semibold">{t.id}</span>
                      <span className="truncate text-xs text-slate-500">{t.label}</span>
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-2 text-xs text-slate-500">ไม่พบตาราง</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* กลุ่มตาราง + คำอธิบายสัญลักษณ์ (มุมล่างซ้าย · พับได้) */}
        <div className="absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] rounded-xl border border-slate-200 bg-white/95 text-[11.5px] text-slate-600 shadow-card backdrop-blur">
          <button type="button" onClick={() => setLegend((v) => !v)} className="flex w-full items-center gap-2 px-3 py-2 font-semibold text-slate-700">
            <Info className="h-3.5 w-3.5 text-primary" /> คำอธิบายสัญลักษณ์
            <ChevronDown className={cn('ml-auto h-3.5 w-3.5 transition-transform', !legend && '-rotate-90')} />
          </button>
          {legend && (
            <div className="flex flex-col gap-2 border-t border-slate-100 px-3 py-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <LegendEnd kind="1" label="หนึ่ง" />
                <LegendEnd kind="0..1" label="ศูนย์หรือหนึ่ง" />
                <LegendEnd kind="N" label="หลาย" />
                <LegendLine dash={false} label="FK จริง" />
                <LegendLine dash label="อ้างอิงแบบ logical" />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="flex items-center gap-1">
                  <span className="rounded bg-amber-100 px-1 text-[9px] font-bold text-amber-700">PK</span> คีย์หลัก
                </span>
                <span className="flex items-center gap-1">
                  <span className="rounded bg-blue-100 px-1 text-[9px] font-bold text-blue-700">FK</span> คีย์นอก
                </span>
                <span>
                  <b className="text-rose-600">*</b> ห้ามว่าง
                </span>
                <span className="text-slate-400">ลากเพื่อเลื่อน · ล้อเมาส์เพื่อซูม · คลิกตารางเพื่อดูรายละเอียด</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {GROUPS.map((g) => (
                  <span key={g.id} className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium" style={{ background: `${g.color}14`, color: g.color }}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: g.color }} />
                    {g.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* แผงรายละเอียด: เลื่อนออกมาเมื่อคลิกตาราง (ทับแคนวาส ไม่กินพื้นที่) */}
        <AnimatePresence>
          {selT && (
            <motion.aside
              key="panel"
              initial={{ x: 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 40, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="absolute bottom-3 right-3 top-3 flex w-[400px] max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-pop"
            >
              <TablePanel t={selT} onClose={() => setSel(null)} onPick={(id) => pick(id, true)} />
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function LegendEnd({ kind, label }: { kind: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <svg width="30" height="16">
        <path d="M0 8 H30" stroke="#64748b" strokeWidth="1.4" />
        <End x={30} y={8} s={-1} kind={kind} color="#64748b" />
      </svg>
      {label}
    </span>
  );
}

function LegendLine({ dash, label }: { dash: boolean; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <svg width="26" height="8">
        <path d="M0 4 H26" stroke="#64748b" strokeWidth="1.4" strokeDasharray={dash ? '5 4' : undefined} />
      </svg>
      {label}
    </span>
  );
}

/** แผงรายละเอียดตาราง: หน้าที่ + คอลัมน์ (คำอธิบาย/ตัวอย่าง) + ความสัมพันธ์ */
function TablePanel({ t, onClose, onPick }: { t: DbTable; onClose: () => void; onPick: (id: string) => void }) {
  const g = groupOf[t.group];
  const [tab, setTab] = useState<'info' | 'cols' | 'rels'>('info');
  const rels = relOf(t.id);
  useEffect(() => setTab('info'), [t.id]);
  return (
    <>
      <div className="border-b border-slate-200 p-4" style={{ background: `linear-gradient(180deg, ${g.color}14, transparent)` }}>
        <div className="flex items-start gap-2">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-xs font-medium" style={{ background: `${g.color}1f`, color: g.color }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: g.color }} />
              {g.name}
            </span>
            <p className="mt-1.5 font-mono text-lg font-bold">kt.{t.id}</p>
            <p className="text-sm text-slate-500">{t.label}</p>
          </div>
          <button type="button" onClick={onClose} className="ml-auto rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="ปิด">
            <X className="h-4 w-4" />
          </button>
        </div>
        <Segmented
          size="sm"
          className="mt-3 !flex w-full [&>button]:flex-1"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'info', label: 'หน้าที่' },
            { value: 'cols', label: `คอลัมน์ (${t.cols.length})` },
            { value: 'rels', label: `ความสัมพันธ์ (${rels.length})` },
          ]}
        />
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {tab === 'info' && (
          <div className="flex flex-col gap-3">
            <Detail title="ทำหน้าที่อะไร" text={t.purpose} />
            <Detail title="มีไว้ทำไม" text={t.why} />
            <Detail title="ใช้ตอนไหน" text={t.when} />
            <div>
              <p className="mb-1 text-xs font-bold text-slate-400">หน้าที่ใช้</p>
              <div className="flex flex-wrap gap-1.5">
                {t.usedIn.map((u) => (
                  <span key={u} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                    {u}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
        {tab === 'cols' && (
          <div className="flex flex-col divide-y divide-slate-100">
            {t.cols.map((c) => (
              <div key={c.name} className="py-2.5">
                <p className="flex flex-wrap items-center gap-1.5">
                  {c.key.includes('PK') && <KeyRound className="h-3.5 w-3.5 text-amber-500" />}
                  <span className="font-mono text-[13px] font-bold">{c.name}</span>
                  <span className="font-mono text-[11px] text-slate-500">{c.type}</span>
                  {c.key && <span className={cn('rounded px-1.5 text-[10px] font-bold', c.key.includes('PK') ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700')}>{c.key}</span>}
                  {!c.nullable && <span className="rounded bg-rose-50 px-1.5 text-[10px] font-bold text-rose-600">NOT NULL</span>}
                </p>
                {c.ref && (
                  <button type="button" onClick={() => onPick(c.ref!.split('.')[0])} className="mt-0.5 flex items-center gap-1 font-mono text-xs text-blue-700 hover:underline">
                    <Link2 className="h-3 w-3" /> {c.ref}
                  </button>
                )}
                <p className="mt-1 text-[12.5px] leading-5 text-slate-600">{c.desc}</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  ตัวอย่าง <code className="whitespace-pre-wrap break-all rounded bg-emerald-50 px-1.5 py-0.5 text-[11.5px] text-emerald-800">{c.example}</code>
                  {c.def && (
                    <>
                      {' '}
                      · ค่าเริ่มต้น <code className="font-mono">{c.def}</code>
                    </>
                  )}
                </p>
              </div>
            ))}
          </div>
        )}
        {tab === 'rels' && (
          <div className="flex flex-col gap-3">
            <RelList title="อ้างอิงไปที่ (ตารางแม่)" rels={rels.filter((r: DbRelation) => r.child === t.id)} self={t.id} onPick={onPick} />
            <RelList title="ถูกอ้างอิงโดย (ตารางลูก)" rels={rels.filter((r: DbRelation) => r.parent === t.id)} self={t.id} onPick={onPick} />
            {!rels.length && <p className="text-sm text-slate-500">ไม่มีความสัมพันธ์</p>}
          </div>
        )}
      </div>
    </>
  );
}
