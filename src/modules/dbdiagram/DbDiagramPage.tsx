import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Database, Eye, EyeOff, Info, KeyRound, Link2, MousePointerClick, Search, X } from 'lucide-react';
import { GROUPS, IMED_APIS, RELATIONS, TABLES, type DbRelation, type DbTable } from './data';
import { cn } from '@/lib/format';

const COL_X = [40, 400, 760];
const COL_W = 320;
const TOP = 70;
const CARD_H = 44;
const GAP = 8;
const HEAD = 36;
const PAD = 12;
const PKG_GAP = 22;
const W = 1120;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const byId = Object.fromEntries(TABLES.map((t) => [t.id, t])) as Record<string, DbTable>;
const groupOf = Object.fromEntries(GROUPS.map((g) => [g.id, g]));
/** ความสัมพันธ์ที่ตารางนี้เกี่ยวข้อง (เป็นตารางแม่หรือตารางลูก) */
const relOf = (id: string) => RELATIONS.filter((r) => r.child === id || r.parent === id);
/** ตารางที่ต้องใช้คู่กับ API ของ iMed */
const IMED_LINK = ['Person', 'TestImedItem', 'ImedLabMap', 'ImedDrugMap'];

/** Database Diagram (schema kt ใน DB iMed) + data dictionary — คลิกตารางเพื่อดูว่าทำหน้าที่อะไร มีไว้ทำไม ใช้ตอนไหน */
export default function DbDiagramPage() {
  const [sel, setSel] = useState<DbTable | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [showAll, setShowAll] = useState(true);
  const [tab, setTab] = useState<'tables' | 'relations'>('tables');

  const layout = useMemo(() => {
    const yCol = [TOP, TOP, TOP];
    const cards: Record<string, Box> = {};
    const pkgs = GROUPS.map((g) => {
      const ts = TABLES.filter((t) => t.group === g.id);
      const h = HEAD + ts.length * (CARD_H + GAP) - GAP + PAD;
      const box: Box = { x: COL_X[g.col], y: yCol[g.col], w: COL_W, h };
      yCol[g.col] += h + PKG_GAP;
      ts.forEach((t, i) => (cards[t.id] = { x: box.x + 12, y: box.y + HEAD + i * (CARD_H + GAP), w: box.w - 24, h: CARD_H }));
      return { g, box, ts };
    });
    return { pkgs, cards, bottom: Math.max(...yCol) - PKG_GAP };
  }, []);

  const apiY = layout.bottom + 70;
  const H = apiY + 96;
  const focus = hover ?? sel?.id ?? null;
  const focusRels = focus ? relOf(focus) : [];
  const related = useMemo(() => (focus ? new Set([focus, ...relOf(focus).flatMap((r) => [r.child, r.parent])]) : null), [focus]);
  const edges = focus ? focusRels : showAll ? RELATIONS : [];

  /** เส้นความสัมพันธ์: จากขอบตารางลูก (child) → ขอบตารางแม่ (parent) · คืนจุดปลายไว้วาง cardinality */
  const path = (a: Box, b: Box) => {
    const ay = a.y + a.h / 2;
    const by = b.y + b.h / 2;
    if (Math.abs(a.x - b.x) < 10) {
      const x = a.x - 2;
      return { d: `M${x} ${ay} C${x - 46} ${ay} ${x - 46} ${by} ${x} ${by}`, c: { x: x - 6, y: ay - 5, end: 'end' as const }, p: { x: x - 6, y: by - 5, end: 'end' as const } };
    }
    const right = a.x < b.x;
    const [x1, x2] = right ? [a.x + a.w, b.x] : [a.x, b.x + b.w];
    const mx = (x1 + x2) / 2;
    return { d: `M${x1} ${ay} C${mx} ${ay} ${mx} ${by} ${x2} ${by}`, c: { x: x1 + (right ? 5 : -5), y: ay - 5, end: right ? ('start' as const) : ('end' as const) }, p: { x: x2 + (right ? -9 : 9), y: by - 5, end: right ? ('end' as const) : ('start' as const) } };
  };
  const sides = (r: DbRelation) => r.card.split(' : ') as [string, string];

  const list = TABLES.filter((t) => !q || (t.id + t.label + t.purpose).toLowerCase().includes(q.toLowerCase()));
  const pick = (id: string) => setSel(sel?.id === id ? null : byId[id]);

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-6 py-3 backdrop-blur">
        <Link to="/" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="หน้าแรก">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-sky-100 text-sky-700">
          <Database className="h-5 w-5" />
        </span>
        <div className="flex-1">
          <p className="font-bold">Database Diagram · schema kt (ในฐานข้อมูล iMed)</p>
          <p className="text-xs text-slate-500">
            v4 · {TABLES.length} ตาราง · {TABLES.reduce((s, t) => s + t.cols.length, 0)} คอลัมน์ · อ่าน/บันทึกผ่าน API เท่านั้น · ข้อมูลที่ iMed มีอยู่แล้วไม่เก็บซ้ำ
          </p>
        </div>
        <span className="hidden items-center gap-1.5 text-xs text-slate-500 md:flex">
          <MousePointerClick className="h-4 w-4" /> คลิกตารางเพื่อดู data dictionary
        </span>
      </header>

      <div className="mx-auto flex max-w-[1500px] flex-col gap-5 p-6">
        <div className="grid gap-5 xl:grid-cols-[1fr_400px]">
          <div className="relative overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4">
            <button type="button" onClick={() => setShowAll((v) => !v)} className="absolute right-6 top-14 z-[1] flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50">
              {showAll ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showAll ? 'ซ่อนเส้นความสัมพันธ์ทั้งหมด' : 'แสดงเส้นความสัมพันธ์ทั้งหมด'}
            </button>
            <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[900px]" style={{ width: '100%' }} role="img" aria-label="Database diagram">
              <defs>
                <marker id="fk-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0 L10 5 L0 10 z" fill="#2563eb" />
                </marker>
              </defs>
              <text x={COL_X[0]} y={34} fontSize={16} fontWeight={700} fill="#0f172a">
                schema kt
              </text>
              <text x={W - 40} y={34} fontSize={12} fill="#64748b" textAnchor="end">
                เส้นทึบ = FK · เส้นประน้ำเงิน = อ้างอิงแบบ logical · หัวลูกศรชี้ตารางแม่ · 1 / N = cardinality · เส้นประส้ม = ใช้คู่กับ API iMed
              </text>

              {/* เส้นไป iMed API */}
              {IMED_LINK.map((id) => {
                const b = layout.cards[id];
                const on = !focus || focus === id;
                return <path key={id} d={`M${b.x + b.w / 2} ${b.y + b.h} V${apiY - 40}`} stroke={on ? '#fb923c' : '#fed7aa'} strokeWidth={1.3} strokeDasharray="6 5" fill="none" opacity={on ? 0.9 : 0.4} />;
              })}

              {/* กลุ่มตาราง */}
              {layout.pkgs.map(({ g, box, ts }) => (
                <g key={g.id}>
                  <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={14} fill="#f8fafc" stroke={g.color} strokeOpacity={0.45} strokeWidth={1.5} />
                  <rect x={box.x} y={box.y} width={6} height={box.h} rx={3} fill={g.color} />
                  <text x={box.x + 18} y={box.y + 23} fontSize={13} fontWeight={700} fill={g.color}>
                    {g.name}
                  </text>
                  <text x={box.x + box.w - 14} y={box.y + 23} fontSize={11} fill="#94a3b8" textAnchor="end">
                    {ts.length} ตาราง
                  </text>
                  {ts.map((t) => {
                    const b = layout.cards[t.id];
                    const on = sel?.id === t.id;
                    const dim = related && !related.has(t.id);
                    return (
                      <g key={t.id} onClick={() => pick(t.id)} onMouseEnter={() => setHover(t.id)} onMouseLeave={() => setHover(null)} style={{ cursor: 'pointer', transition: 'opacity .2s' }} opacity={dim ? 0.28 : 1}>
                        <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={9} fill={on ? g.color : '#ffffff'} stroke={on || focus === t.id ? g.color : '#e2e8f0'} strokeWidth={on || focus === t.id ? 2 : 1.2} />
                        <text x={b.x + 12} y={b.y + 18} fontSize={12.5} fontWeight={700} fill={on ? '#ffffff' : '#0f172a'} fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
                          {t.id}
                        </text>
                        <text x={b.x + 12} y={b.y + 35} fontSize={11} fill={on ? '#e0e7ff' : '#64748b'}>
                          {t.label}
                        </text>
                        <text x={b.x + b.w - 10} y={b.y + 18} fontSize={10.5} fill={on ? '#e0e7ff' : '#94a3b8'} textAnchor="end">
                          {t.cols.length} col
                        </text>
                      </g>
                    );
                  })}
                </g>
              ))}

              {/* เส้นความสัมพันธ์ (วาดทับ) · ไม่เลือก = ทุกเส้นจาง · เลือก/ชี้ = เฉพาะของตารางนั้น + cardinality */}
              {(() => {
                const seenP = new Set<string>();
                return edges.map((r, i) => {
                  const g = path(layout.cards[r.child], layout.cards[r.parent]);
                  const [ps, cs] = sides(r);
                  // หลายเส้นออกจากจุดเดียวกัน → เลื่อนป้าย cardinality ไม่ให้ทับกัน
                  const nC = edges.slice(0, i).filter((e) => e.child === r.child).length;
                  // ฝั่งตารางแม่: หลายเส้นเข้าจุดเดียวกัน แสดงป้ายครั้งเดียว
                  const pk = `${g.p.x},${g.p.y},${ps}`;
                  const showP = !seenP.has(pk);
                  seenP.add(pk);
                  return (
                    <g key={r.id} pointerEvents="none" opacity={focus ? 1 : 0.22}>
                      <path d={g.d} stroke="#2563eb" strokeWidth={focus ? 1.8 : 1.2} fill="none" strokeDasharray={r.kind === 'logical' ? '5 4' : undefined} markerEnd="url(#fk-arrow)" />
                      {focus && (
                        <>
                          <text x={g.c.x} y={g.c.y} fontSize={11} fontWeight={700} fill="#1d4ed8" textAnchor={g.c.end} paintOrder="stroke" stroke="#ffffff" strokeWidth={3}>
                            {cs}
                          </text>
                          {showP && (
                            <text x={g.p.x} y={g.p.y} fontSize={11} fontWeight={700} fill="#1d4ed8" textAnchor={g.p.end} paintOrder="stroke" stroke="#ffffff" strokeWidth={3}>
                              {ps}
                            </text>
                          )}
                        </>
                      )}
                    </g>
                  );
                });
              })()}

              {/* iMed API */}
              <rect x={COL_X[0]} y={apiY - 40} width={W - 80} height={118} rx={14} fill="#fff7ed" stroke="#fdba74" strokeWidth={1.5} strokeDasharray="6 4" />
              <text x={COL_X[0] + 18} y={apiY - 16} fontSize={13} fontWeight={700} fill="#c2410c">
                «external» iMed API — ไม่เก็บในฐานข้อมูล kt (เรียกสดด้วย token + pid)
              </text>
              {IMED_APIS.map((a, i) => {
                const w = (W - 80 - 36 - 4 * 12) / 5;
                const x = COL_X[0] + 18 + i * (w + 12);
                return (
                  <g key={a.name}>
                    <rect x={x} y={apiY} width={w} height={60} rx={10} fill="#ffffff" stroke="#fed7aa" />
                    <text x={x + w / 2} y={apiY + 25} fontSize={12} fontWeight={700} textAnchor="middle" fill="#0f172a" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
                      {a.name}
                    </text>
                    <text x={x + w / 2} y={apiY + 43} fontSize={10} textAnchor="middle" fill="#64748b">
                      {a.sub}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* รายละเอียดตาราง */}
          <motion.div key={sel?.id ?? 'none'} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="h-fit rounded-2xl border border-slate-200 bg-white p-5 xl:sticky xl:top-20">
            {!sel ? (
              <div className="flex flex-col gap-3 text-sm text-slate-600">
                <p className="flex items-center gap-2 font-bold text-slate-900">
                  <Info className="h-4 w-4 text-primary" /> วิธีอ่านแผนภาพ
                </p>
                <p>• กล่องสี = กลุ่มตาราง · การ์ดในกล่อง = 1 ตาราง (ชื่อตาราง + หน้าที่)</p>
                <p>• เส้นจาง = ความสัมพันธ์ทั้งหมด ({RELATIONS.length} เส้น) · ชี้/คลิกตาราง → แสดงเฉพาะเส้นของตารางนั้นพร้อม cardinality (1 : N, 1 : 0..1) และตารางอื่นจะจางลง</p>
                <p>• เส้นทึบ = มี FOREIGN KEY จริง · เส้นประ = อ้างอิงแบบ logical (เช็คในโค้ด ไม่มี FK) เช่น ค่าใน Lookup, LabKey</p>
                <p>
                  • ทุกตารางอยู่ใน schema <b>kt</b> ของฐานข้อมูล iMed · ระบบอ่าน/บันทึกผ่าน API เท่านั้น
                </p>
                <p>• ข้อมูลที่ iMed มี (Lab, ยา, vital sign, นัดหมาย) ไม่เก็บซ้ำ — เก็บแค่ตาราง map item_id และค่าที่แพทย์ตั้ง</p>
                <p>• ตาราง data dictionary ด้านล่างมีคำอธิบายและตัวอย่างข้อมูลทุกคอลัมน์ · ค่าที่เข้ารหัสแสดงเป็น 0x… → ค่าจริงหลังถอดรหัส</p>
                <p>• pid เก็บแบบเข้ารหัส (PidEnc) + hash ไว้ค้นหา (PidHash) · ข้อมูลส่วนตัวลงท้าย Enc = เข้ารหัส</p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-2">
                  <span className="rounded-full px-2.5 py-0.5 text-xs font-bold text-white" style={{ background: groupOf[sel.group].color }}>
                    {groupOf[sel.group].name}
                  </span>
                  <button type="button" onClick={() => setSel(null)} className="ml-auto text-slate-400 hover:text-slate-600" aria-label="ปิด">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div>
                  <p className="font-mono text-lg font-bold">kt.{sel.id}</p>
                  <p className="text-sm text-slate-500">{sel.label}</p>
                </div>
                <Detail title="ทำหน้าที่อะไร" text={sel.purpose} />
                <Detail title="มีไว้ทำไม" text={sel.why} />
                <Detail title="ใช้ตอนไหน" text={sel.when} />
                <div>
                  <p className="mb-1 text-xs font-bold text-slate-400">หน้าที่ใช้</p>
                  <div className="flex flex-wrap gap-1.5">
                    {sel.usedIn.map((u) => (
                      <span key={u} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                        {u}
                      </span>
                    ))}
                  </div>
                </div>
                <RelList title="อ้างอิงไปที่ (ตารางแม่)" rels={relOf(sel.id).filter((r) => r.child === sel.id)} self={sel.id} onPick={pick} />
                <RelList title="ถูกอ้างอิงโดย (ตารางลูก)" rels={relOf(sel.id).filter((r) => r.parent === sel.id)} self={sel.id} onPick={pick} />
              </div>
            )}
          </motion.div>
        </div>

        {/* Data dictionary */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {sel ? (
            <>
              <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
                <p className="font-bold">
                  Data dictionary · <span className="font-mono">kt.{sel.id}</span> <span className="font-normal text-slate-500">({sel.cols.length} คอลัมน์)</span>
                </p>
                <button type="button" onClick={() => setSel(null)} className="ml-auto text-xs text-slate-500 hover:underline">
                  กลับไปรายการตารางทั้งหมด
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2">#</th>
                      <th className="px-4 py-2">คอลัมน์</th>
                      <th className="px-4 py-2">ชนิดข้อมูล</th>
                      <th className="px-4 py-2">Null</th>
                      <th className="px-4 py-2">Key</th>
                      <th className="px-4 py-2">อ้างอิง</th>
                      <th className="px-4 py-2">ค่าเริ่มต้น</th>
                      <th className="px-4 py-2">คำอธิบาย</th>
                      <th className="px-4 py-2">ตัวอย่างข้อมูล</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sel.cols.map((c, i) => (
                      <tr key={c.name} className="align-top">
                        <td className="px-4 py-2 text-slate-400">{i + 1}</td>
                        <td className="px-4 py-2 font-mono font-semibold">
                          {c.key.includes('PK') && <KeyRound className="mr-1 inline h-3.5 w-3.5 text-amber-500" />}
                          {c.name}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 font-mono text-slate-600">{c.type}</td>
                        <td className="px-4 py-2">{c.nullable ? 'ได้' : <b>ไม่ได้</b>}</td>
                        <td className="px-4 py-2">{c.key && <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-bold', c.key.includes('PK') ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700')}>{c.key}</span>}</td>
                        <td className="px-4 py-2">
                          {c.ref && (
                            <button type="button" onClick={() => pick(c.ref!.split('.')[0])} className="flex items-center gap-1 font-mono text-blue-700 hover:underline">
                              <Link2 className="h-3 w-3" />
                              {c.ref}
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-2 font-mono text-xs text-slate-500">{c.def}</td>
                        <td className="px-4 py-2 text-slate-600">{c.desc}</td>
                        <td className="px-4 py-2">
                          <code className="whitespace-pre-wrap break-all rounded bg-emerald-50 px-1.5 py-0.5 text-[12px] text-emerald-800">{c.example}</code>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-y border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-bold">
                ความสัมพันธ์ของ kt.{sel.id} ({relOf(sel.id).length})
              </p>
              <RelTable rels={relOf(sel.id)} onPick={pick} />
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-5 py-3">
                <div className="flex rounded-lg bg-slate-100 p-1 text-sm">
                  {(
                    [
                      ['tables', `ตารางทั้งหมด (${TABLES.length})`],
                      ['relations', `ความสัมพันธ์ (${RELATIONS.length})`],
                    ] as const
                  ).map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setTab(k)} className={cn('rounded-md px-3 py-1 font-semibold', tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}>
                      {l}
                    </button>
                  ))}
                </div>
                <label className="ml-auto flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
                  <Search className="h-4 w-4 text-slate-400" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาตาราง / หน้าที่" className="w-56 outline-none" />
                </label>
              </div>
              {tab === 'relations' ? (
                <RelTable rels={RELATIONS.filter((r) => !q || (r.child + r.parent + r.childCol + r.desc).toLowerCase().includes(q.toLowerCase()))} onPick={pick} />
              ) : (
                <div className="divide-y divide-slate-100">
                  {GROUPS.map((g) => {
                    const ts = list.filter((t) => t.group === g.id);
                    if (!ts.length) return null;
                    return (
                      <div key={g.id} className="px-5 py-3">
                        <p className="mb-2 text-[13px] font-bold" style={{ color: g.color }}>
                          {g.name}
                        </p>
                        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                          {ts.map((t) => (
                            <button key={t.id} type="button" onClick={() => pick(t.id)} className="rounded-xl border border-slate-200 p-3 text-left hover:border-primary hover:bg-blue-50">
                              <p className="flex items-baseline gap-2">
                                <span className="font-mono text-[13px] font-bold">{t.id}</span>
                                <span className="text-xs text-slate-400">{t.cols.length} คอลัมน์</span>
                              </p>
                              <p className="mt-1 line-clamp-2 text-[12.5px] text-slate-600">{t.purpose}</p>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Detail({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <p className="mb-0.5 text-xs font-bold text-slate-400">{title}</p>
      <p className="text-sm leading-6 text-slate-700">{text}</p>
    </div>
  );
}

function RelList({ title, rels, self, onPick }: { title: string; rels: DbRelation[]; self: string; onPick: (id: string) => void }) {
  if (!rels.length) return null;
  return (
    <div>
      <p className="mb-1 text-xs font-bold text-slate-400">{title}</p>
      <div className="flex flex-col gap-1.5">
        {rels.map((r) => {
          const other = r.child === self ? r.parent : r.child;
          return (
            <button key={r.id} type="button" onClick={() => onPick(other)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-left hover:border-primary hover:bg-blue-50">
              <p className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-mono font-bold text-blue-700">{other}</span>
                <span className="rounded bg-blue-100 px-1.5 font-bold text-blue-700">{r.card}</span>
                {r.kind === 'logical' && <span className="rounded bg-slate-100 px-1.5 text-slate-500">logical</span>}
                <span className="font-mono text-slate-400">via {r.childCol}</span>
              </p>
              <p className="mt-0.5 text-[12px] leading-5 text-slate-600">{r.desc}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** ตารางความสัมพันธ์: ตารางแม่ → ตารางลูก */
function RelTable({ rels, onPick }: { rels: DbRelation[]; onPick: (id: string) => void }) {
  if (!rels.length) return <p className="px-5 py-4 text-sm text-slate-500">ไม่มีความสัมพันธ์</p>;
  const T = ({ id, col }: { id: string; col: string }) => (
    <button type="button" onClick={() => onPick(id)} className="text-left font-mono hover:underline">
      <b className="text-blue-700">{id}</b>
      <span className="text-slate-500">.{col}</span>
    </button>
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[13px]">
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-4 py-2">#</th>
            <th className="px-4 py-2">ตารางแม่ (parent)</th>
            <th className="px-4 py-2" />
            <th className="px-4 py-2">ตารางลูก (child · FK)</th>
            <th className="px-4 py-2">Cardinality</th>
            <th className="px-4 py-2">ชนิด</th>
            <th className="px-4 py-2">ความหมาย</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rels.map((r, i) => (
            <tr key={r.id} className="align-top">
              <td className="px-4 py-2 text-slate-400">{i + 1}</td>
              <td className="px-4 py-2">
                <T id={r.parent} col={r.parentCol} />
              </td>
              <td className="px-1 py-2 text-slate-300">
                <ArrowRight className="h-4 w-4" />
              </td>
              <td className="px-4 py-2">
                <T id={r.child} col={r.childCol} />
              </td>
              <td className="whitespace-nowrap px-4 py-2">
                <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[11px] font-bold text-blue-700">{r.card}</span>
              </td>
              <td className="px-4 py-2">{r.kind === 'fk' ? <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700">FK</span> : <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">logical</span>}</td>
              <td className="px-4 py-2 text-slate-600">{r.desc}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-slate-100 px-5 py-2 text-xs text-slate-500">Cardinality อ่านว่า “ตารางแม่ : ตารางลูก” เช่น 1 : N = แม่ 1 แถวมีลูกได้หลายแถว · 1 : 0..1 = มีลูกได้ไม่เกิน 1 แถว · 0..1 : N = FK ฝั่งลูกว่างได้ · FK = มี FOREIGN KEY จริง · logical = อ้างอิงในโค้ด</p>
    </div>
  );
}
