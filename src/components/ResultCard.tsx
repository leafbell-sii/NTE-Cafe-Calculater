import { useEffect, useMemo, useState } from 'react';
import type { Food, GameData, Staff, Tag, Trend } from '../types';
import { calculate, type Receipt, type SortBy } from '../logic/calc';
import { characterOrderMap, compareCharacter, groupByGrade } from '../logic/characters';
import { swapLines } from '../logic/optimize';
import { trendHits } from '../logic/trends';
import { fmt2, pct2 } from '../format';
import { ReceiptView } from './Receipt';
import { Portrait } from './Portrait';

interface Props {
  data: GameData;
  trend: Trend;
  popularity: number;
  maneki: boolean;
  /** 최적화 정렬 기준. 순위 비율·차이도 이 값 기준 (기본: 순수익) */
  sortBy?: SortBy;
  menu: Food[];
  staff: Staff[];
  rank?: number;
  /** 카드 안에 표시할 최적화 메타 정보 (예: "14명 중 10명 선택 · 74ms") */
  meta?: string;
  alternatives?: Staff[][];
  featured?: boolean;
  /** 처음엔 한 줄 요약으로 접어 둠 */
  collapsible?: boolean;
  /** 접힌 행에서 차이를 보여줄 기준(1위) 조합 */
  base?: { menu: Food[]; staff: Staff[]; score: number };
  /** 바뀌면 접힌 카드의 펼침 상태를 초기화한다 */
  resetKey?: string;
}

const diff = <T,>(a: T[], b: T[], key: (x: T) => string) => {
  const bk = new Set(b.map(key));
  return a.filter((x) => !bk.has(key(x)));
};

const TAG_CLASS: Record<Tag, string> = { '메인 메뉴': 'tag-main', 디저트: 'tag-dessert', 음료: 'tag-drink' };

export const staffLabel = (s: Staff) => `${s.character.name} Lv${s.level}`;

const scoreOf = (r: Receipt, sortBy: SortBy) => (sortBy === 'net' ? r.net : r.revenue);

export function ResultCard({
  data,
  trend,
  popularity,
  maneki,
  sortBy = 'net',
  menu,
  staff,
  rank,
  meta,
  alternatives = [],
  featured,
  collapsible,
  base,
  resetKey,
}: Props) {
  const sortedStaff = useMemo(
    () => [...staff].sort((a, b) => compareCharacter(a.character, b.character)),
    [staff],
  );
  const staffGroups = useMemo(() => groupByGrade(staff, (s) => s.character), [staff]);
  const receipt = useMemo(
    () =>
      calculate({ menu, ingredients: data.ingredients, staff: sortedStaff, trend, popularity, maneki, constants: data.constants }),
    [menu, sortedStaff, trend, popularity, maneki, data],
  );
  const score = scoreOf(receipt, sortBy);
  const [showAlt, setShowAlt] = useState(false);
  const [open, setOpen] = useState(!collapsible);
  const [showMoneyDetail, setShowMoneyDetail] = useState(false);

  useEffect(() => {
    if (collapsible) setOpen(false);
  }, [collapsible, resetKey]);
  const sortedMenu = useMemo(() => [...menu].sort((a, b) => a.price - b.price), [menu]);
  const order = useMemo(() => characterOrderMap(data.characters), [data]);
  const lines = useMemo(
    () => (showAlt ? swapLines(sortedStaff, alternatives, order) : []),
    [showAlt, sortedStaff, alternatives, order],
  );

  const Tag = rank === undefined ? 'div' : 'li';
  // 1위 수익을 100%로 본 비율 (최적화 결과에만)
  const share = rank === undefined ? undefined : base ? (base.score > 0 ? score / base.score : 1) : 1;

  if (!open) {
    return (
      <Tag className="card row">
        <button className="row-btn" aria-expanded={false} onClick={() => setOpen(true)}>
          {rank !== undefined && <span className="rank">{rank}위</span>}
          <span className="revenue-num">{fmt2(score)}</span>
          {share !== undefined && <span className="share">{pct2(share)}</span>}
          {base && <span className="row-delta">−{fmt2(base.score - score)}</span>}
          <span className="row-menu">{base ? <RowDiff menu={menu} staff={staff} base={base} /> : menu.map((f) => f.name).join(' · ')}</span>
          <span className="chev" aria-hidden>
            ▸
          </span>
        </button>
      </Tag>
    );
  }

  return (
    <Tag className={featured ? 'card featured' : 'card'}>
      <div className="card-head">
        <div className="card-head-row">
          <div className="money-primary">
            {rank !== undefined && <span className="rank">{rank}위</span>}
            <span className="revenue-num">{fmt2(receipt.baseRevenue)}</span>
            <span className="revenue-unit">폰즈/시간 매출</span>
            <button
              type="button"
              className="money-toggle"
              aria-expanded={showMoneyDetail}
              aria-label={showMoneyDetail ? '인기도 적용 매출·식재료·순수익 접기' : '인기도 적용 매출·식재료·순수익 펼치기'}
              onClick={() => setShowMoneyDetail((v) => !v)}
            >
              {showMoneyDetail ? '접기 ▾' : '상세 ▸'}
            </button>
          </div>
          {(meta || share !== undefined || collapsible) && (
            <div className="card-top-right">
              {meta && <span className="card-meta">{meta}</span>}
              {share !== undefined && <span className="share">{pct2(share)}</span>}
              {collapsible && (
                <button className="collapse-btn" aria-expanded onClick={() => setOpen(false)} aria-label="접기">
                  ▾
                </button>
              )}
            </div>
          )}
        </div>
        {showMoneyDetail && (
          <dl className="money-rows">
            <div className="money-row">
              <dt>인기도 적용 매출</dt>
              <dd className="num">{fmt2(receipt.revenue)}</dd>
            </div>
            <div className="money-row neg">
              <dt>식재료</dt>
              <dd className="num">−{fmt2(receipt.ingredientCost)}</dd>
            </div>
            <div className="money-row pos">
              <dt>순수익</dt>
              <dd className="num">{fmt2(receipt.net)}</dd>
            </div>
          </dl>
        )}
      </div>

      <div className="card-body">
        <div className="card-section menu-section">
          <h3>메뉴</h3>
          <ul className="chips menu-list">
            {sortedMenu.length === 0 && <li className="chip muted">없음</li>}
            {sortedMenu.map((f) => (
              <li key={f.id} className={`chip food ${TAG_CLASS[f.tag]}`}>
                <span className="chip-name">{f.name}</span>
                <span className="chip-sub">
                  <span className="chip-tag">{f.tag}</span> · <span className="num">{f.price}</span>
                  <TrendMark trend={trend} food={f} />
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="card-section staff-section">
          <h3>직원 {staff.length > 0 && <span className="count">{staff.length}명</span>}</h3>
          {staff.length === 0 ? (
            <ul className="chips">
              <li className="chip muted">없음</li>
            </ul>
          ) : (
            <div className="staff-groups">
              {staffGroups.map((g) => (
                <div key={g.grade} className="staff-group">
                  <h4 className={`grade-head grade-${g.grade}`}>{g.label}</h4>
                  <ul className="staff-cards">
                    {g.items.map((s) => (
                      <li key={s.character.id} className="staff-card" title={staffLabel(s)}>
                        <Portrait id={s.character.id} name={s.character.name} />
                        <span className="staff-card-name">{s.character.name}</span>
                        <span className="staff-card-lv">Lv{s.level}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card-actions">
        {alternatives.length > 0 && (
          <button className="toggle" aria-expanded={showAlt} onClick={() => setShowAlt(!showAlt)}>
            대체 가능 직원 ({alternatives.length})
          </button>
        )}
      </div>
      {showAlt && (
        <ul className="swap-lines">
          {lines.map((l) => (
            <li key={l.out.map((s) => s.character.id).join(',')}>
              <span className="swap-out">({l.out.map(staffLabel).join(', ')})</span>
              <span className="arrow"> → </span>
              {l.ins.map((g, i) => (
                <span key={i} className="swap-in">
                  {i > 0 && ', '}({g.map(staffLabel).join(', ')})
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}

      <details className="receipt-wrap">
        <summary>
          영수증 <span className="summary-hint">계산 과정</span>
        </summary>
        <ReceiptView receipt={receipt} />
      </details>
    </Tag>
  );
}

/** 1위 대비 바뀐 메뉴·직원만 표시 */
function RowDiff({ menu, staff, base }: { menu: Food[]; staff: Staff[]; base: NonNullable<Props['base']> }) {
  const fid = (f: Food) => f.id;
  const sid = (s: Staff) => `${s.character.id}:${s.level}`;
  const items = [
    ...diff(base.menu, menu, fid).map((f) => ({ k: `m-${f.id}`, out: true, cls: TAG_CLASS[f.tag], text: f.name })),
    ...diff(menu, base.menu, fid).map((f) => ({ k: `m+${f.id}`, out: false, cls: TAG_CLASS[f.tag], text: f.name })),
    ...diff(base.staff, staff, sid)
      .sort((a, b) => compareCharacter(a.character, b.character))
      .map((s) => ({ k: `s-${s.character.id}`, out: true, cls: '', text: staffLabel(s) })),
    ...diff(staff, base.staff, sid)
      .sort((a, b) => compareCharacter(a.character, b.character))
      .map((s) => ({ k: `s+${s.character.id}`, out: false, cls: '', text: staffLabel(s) })),
  ];
  if (items.length === 0) return <>1위와 같은 구성</>;
  return (
    <>
      {items.map((d) => (
        <span key={d.k} className={`diff ${d.out ? 'out' : 'in'} ${d.cls}`}>
          {d.out ? '−' : '+'}
          {d.text}
        </span>
      ))}
    </>
  );
}

function TrendMark({ trend, food }: { trend: Trend; food: Food }) {
  const hits = trendHits(trend, food);
  if (!hits) return null;
  if (trend.match.type !== 'average') return <b className="trend-mark"> ★트렌드</b>;
  const total = trend.match.trends.length;
  return (
    <b className="trend-mark" title={`전체 ${total}개 트렌드 중 ${hits}개에서 트렌드 적용`}>
      {' '}★{hits}/{total}
    </b>
  );
}
