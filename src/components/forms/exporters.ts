import { buildDocxAsync } from './docx';
/** ส่งออกฟอร์ม — ใช้เนื้อหาจากหน้า Preview (inline style) */

const PRINT_ROOT_ID = 'print-root';

/** พิมพ์ / บันทึกเป็น PDF ผ่านหน้าต่างพิมพ์ของ browser (เลือก “Save as PDF”) */
export function printForm() {
  window.print();
}

/** ส่งออกเป็นไฟล์ Word (.docx) — สร้างจากหน้ากระดาษตามตำแหน่งจริง (ดู buildDocx)
 *  เดิมใช้ไฟล์ HTML นามสกุล .doc แต่ Word ไม่รู้จัก flexbox / SVG ทำให้ฟอร์มเพี้ยนจากแบบ */
export async function exportWord(fileName: string) {
  const el = document.getElementById(PRINT_ROOT_ID);
  if (!el) return;
  const blob = await buildDocxAsync(el);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export { PRINT_ROOT_ID };

/** ดาวน์โหลดตารางเป็น CSV (มี BOM ให้ Excel อ่านภาษาไทยได้) */
export function downloadCsv(fileName: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}
