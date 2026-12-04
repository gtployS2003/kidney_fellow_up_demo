import type { PersonRef } from '@/types';
import type { OpdCardVisit } from '@/services/api/imedApi';
import type { OpdNote } from '@/services/api/opdNoteApi';
import { OpdCardSheet } from './OpdCardSheet';
import { Page } from './Sheet';

/**
 * OPD card Kidney Transplantation (Nephro) — 2 หน้า A4 ตามแบบฟอร์ม Word ของหน้างาน (ใช้ทั้งผู้รับและผู้บริจาค)
 * หน้า 1: ข้อมูลผู้ป่วย → Lab · หน้า 2: ยา → Additional treatment · ใช้สำหรับ Preview / พิมพ์ / Export
 */
export function OpdCardPaper({ p, v, note, social }: { p: PersonRef; v: OpdCardVisit; note?: OpdNote | null; social?: string }) {
  return (
    <div className="paper-stack">
      <Page gap={6}>
        <OpdCardSheet p={p} v={v} note={note} part={1} social={social} />
      </Page>
      <Page gap={6}>
        <OpdCardSheet p={p} v={v} note={note} part={2} />
      </Page>
    </div>
  );
}
