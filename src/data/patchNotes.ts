import { z } from 'zod';
import patchNotesJson from './patchNotes.json';

export const patchNoteSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '날짜는 YYYY-MM-DD 형식이어야 합니다'),
  title: z.string().min(1, '제목은 비어 있을 수 없습니다'),
  items: z.array(z.string().min(1, '항목은 비어 있을 수 없습니다')).min(1, '항목이 최소 1개 필요합니다'),
});

export type PatchNote = z.infer<typeof patchNoteSchema>;

export const patchNotesSchema = z.array(patchNoteSchema).min(1);

export function loadPatchNotes(raw: unknown = patchNotesJson): PatchNote[] {
  return patchNotesSchema.parse(raw);
}

export const PATCH_NOTES: PatchNote[] = loadPatchNotes();
