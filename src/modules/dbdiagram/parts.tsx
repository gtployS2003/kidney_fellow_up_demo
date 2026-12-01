import { ArrowRight } from 'lucide-react';
import { GROUPS, RELATIONS, TABLES, type DbRelation, type DbTable } from './data';

export const byId = Object.fromEntries(TABLES.map((t) => [t.id, t])) as Record<string, DbTable>;
export const groupOf = Object.fromEntries(GROUPS.map((g) => [g.id, g]));
/** ความสัมพันธ์ที่ตารางนี้เกี่ยวข้อง (เป็นตารางแม่หรือตารางลูก) */
export const relOf = (id: string) => RELATIONS.filter((r) => r.child === id || r.parent === id);

export function Detail({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <p className="mb-0.5 text-xs font-bold text-slate-400">{title}</p>
      <p className="text-sm leading-6 text-slate-700">{text}</p>
    </div>
  );
}

export function RelList({ title, rels, self, onPick }: { title: string; rels: DbRelation[]; self: string; onPick: (id: string) => void }) {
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
export function RelTable({ rels, onPick }: { rels: DbRelation[]; onPick: (id: string) => void }) {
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
