# AGENTS.md

NTE 「별미 카페」 시간당 수익 계산·최적화 정적 웹 앱 (Vite + React + TypeScript + Zod + Vitest, 클라이언트 전용). 모든 응답은 한국어로 작성한다.

## 기준 문서 (Source of Truth)
- `docs/SPEC.md` — 기능·UI·저장/공유 명세
- `docs/gameLogicData.md` — 게임 규칙 및 계산식
- `src/data/*.json` — 게임 데이터 (`src/data/load.ts`에서 Zod로 검증)

## 코드 구조
- `src/data/` — 게임 데이터 JSON 및 Zod 로더(`load.ts`), 패치노트(`patchNotes.json`, `patchNotes.ts`)
- `src/logic/` — 수익 계산(`calc.ts`), 트렌드 생성(`trends.ts`), 캐릭터 정렬(`characters.ts`), 분기 한정 최적화(`optimize.ts`) 및 Web Worker(`optimize.worker.ts`, `optimizeClient.ts`)
- `src/components/` — 모드별 UI(`OptimizeMode.tsx`, `ManualMode.tsx`), 결과/영수증(`ResultCard.tsx`, `Receipt.tsx`), 초상화(`Portrait.tsx`), 패치노트(`PatchNotesModal.tsx`)
- `src/persist.ts`, `src/share.ts` — `localStorage` 자동 저장/복원 및 `#c=` 공유 코드 인코딩/디코딩
- `src/theme.ts`, `src/view.ts` — 테마 및 모바일/컴퓨터 화면 모드 전환

## 주의사항 (필수 제약)
- **공유 링크 호환성**: `#c=` 압축 코드(`src/share.ts`)는 `src/data/*.json`의 항목 순서(인덱스)에 의존한다. 기존 항목의 순서를 절대 바꾸지 말고, 새 항목은 반드시 끝에 추가한다.

## 데이터 추가 체크리스트 (캐릭터·음식)
- 기존 항목 순서를 유지하고 새 항목은 배열 끝에 추가한다.
- 캐릭터는 `grade`(`A` / `S-standard` / `S`)와 동일 등급 내 중복 없는 `order`(1부터 시작)를 지정한다.
- 초상화 원본은 `src/assets/portraits/original_images/{id}.webp`에 두고 `uv run scripts/build_portraits.py`로 `160×192`(5:6, WebP quality 82, 약 8~15KB) 초상화를 생성한다. 크롭 좌표 미세 조정은 `scripts/portraits.json`, 일괄 검수는 `--preview` 옵션을 사용한다. `Portrait.tsx`가 `src/assets/portraits/{id}.webp`를 `id`로 자동 연결한다.
- `npm test`로 Zod 스키마·참조·정렬·초상화 존재 여부를 검증한다.

## 명령어
```bash
npm run dev        # 개발 서버 (포트 5173)
npm test           # Vitest 단위 테스트
npm run typecheck  # TypeScript 타입 검사 (tsc -b)
npm run build      # 프로덕션 빌드 (tsc -b && vite build)
```

## 버전 관리 (Version Control)
- 이 저장소는 Jujutsu(`jj`)를 사용한다. 일반 `git` 명령어 대신 `jj`를 사용하며, 세부 명령어는 `.agents/skills/jujutsu/SKILL.md`를 따른다.
- 작업 단위 완료 시 `jj commit -m "..."`으로 커밋한 뒤 `jj bookmark advance --to @- && jj git push`로 푸시한다. (별도의 `desc` + `new` 분리나 브랜치 규칙은 두지 않는다.)
- 커밋 메시지는 Conventional Commits 형식(`feat(ui): ...`, `fix: ...`, `data: ...`, `docs: ...`) + 한국어 설명을 사용한다.

## 작업 프로세스 (`1 Feature / Fix = 1 Commit`)
현재 작업 범위 밖의 파일은 건드리지 않으며, 사용자에게 보이는 변경이 있는 작업 단위마다 `src/data/patchNotes.json` 맨 위에 패치노트를 기록한다. 유형에 따라 아래 흐름을 따른다.
- **데이터 추가·수정 (`data`)**: `데이터 추가 체크리스트` 확인 → JSON/에셋 반영 → `patchNotes.json` 기록 → `npm test`·`npm run typecheck` 검증 → 커밋·푸시.
- **버그 수정 (`fix`)**: 원인 분석 → (가능하면) 실패하는 회귀 테스트 작성 → 수정 → `patchNotes.json` 기록 → 검증 → 규칙 변경 시 `docs/SPEC.md`·`docs/gameLogicData.md` 반영 → 커밋·푸시.
- **소규모 개선 (`refactor` / `style` / `chore`)**: 구현 → 필요 시 `patchNotes.json`·`docs/SPEC.md` 반영 → 검증 → 커밋·푸시.
- **신규 기능 (`feat`)**: 짧은 설계 합의(목표 · 데이터/공유 링크 `#c=` 영향 · 변경 파일) → 구현 및 단위 테스트 → `patchNotes.json`·`docs/SPEC.md`·`docs/gameLogicData.md` 동기화 → 검증 → 커밋·푸시.


## 검증 및 완료 기준
- 로직(계산·데이터·저장/공유)은 Vitest로 검증한다.
- **완료 조건**: `npm test`와 `npm run typecheck` 통과 필수. 빌드 영향이 큰 변경은 `npm run build`도 확인한다.
- **문서 동기화**: 기능·UI·저장/공유 규칙이나 계산식이 바뀌면 `docs/SPEC.md`·`docs/gameLogicData.md`를 함께 갱신한다.
- UI 변경은 **기계적 판단**(에이전트 직접 검증)과 **시각적 판단**(사용자 스크린샷 확인)으로 분리한다.

### 기계적 판단 — 에이전트 직접 검증
- 대상: 값·문구·계산 결과, 클릭/입력 후 상태 변화, 요소 존재·개수·순서, `localStorage`·URL 공유 코드 반영, 콘솔 에러 없음, 반응형 표시/숨김, 명세된 CSS 값 등 참/거짓 판별 가능 항목.
- 방법: `npm run dev` 실행 후 브라우저/프리뷰 도구로 직접 조작·조회(DOM·콘솔·뷰포트·스타일)한다. 실패 시 수정 후 재검증하며, 통과 전까지 완료로 보지 않는다.
- 보고: 응답에 **자동 검증 결과**(확인 항목·통과 여부·실제 값)를 짧게 적는다. 브라우저 도구가 없는 환경이면 미검증 항목을 명시한다.

### 시각적 판단 — 사용자 확인 요청
- 대상: 레이아웃 균형·여백·색 조합·가독성·글자 잘림/겹침·테마 인상·애니메이션 등 사람의 눈으로만 판단 가능한 항목. (기계적 검증 항목은 중복 기재 금지)
- 방법: 브라우저/프리뷰 도구로 해당 상태를 재현해 스크린샷을 캡처하고, 응답 끝에 아래 형식으로 요청한다. 재현 불가 상태(실기기 전용 등)는 이유와 재현 절차를 적는다.
  - **대상**: 변경된 화면·컴포넌트 (파일 경로 포함)
  - **스크린샷**: 캡처 상태 (입력값·테마·화면 폭)
  - **판단 포인트**: 확인할 구체적 지점 (예: "결과 카드 좌우 여백 균형")
