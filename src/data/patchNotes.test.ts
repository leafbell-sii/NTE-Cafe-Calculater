import { describe, expect, it } from 'vitest';
import { loadPatchNotes, PATCH_NOTES } from './patchNotes';

describe('패치노트 데이터 검증', () => {
  it('patchNotes.json이 스키마를 통과하고 최신 날짜순(내림차순)으로 정렬되어 있다', () => {
    expect(PATCH_NOTES.length).toBeGreaterThan(0);
    for (let i = 1; i < PATCH_NOTES.length; i++) {
      expect(PATCH_NOTES[i - 1].date >= PATCH_NOTES[i].date).toBe(true);
    }
  });

  it('잘못된 날짜 형식이나 빈 항목은 검증에 실패한다', () => {
    expect(() => loadPatchNotes([{ date: '2026/12/24', title: '테스트', items: ['내용'] }])).toThrow();
    expect(() => loadPatchNotes([{ date: '2026-12-24', title: '테스트', items: [] }])).toThrow();
  });
});
