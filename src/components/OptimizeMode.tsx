import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { GameData, Staff, Trend } from '../types';
import type { OptimizeOutput } from '../logic/optimize';
import { OptimizeWorkerClient } from '../logic/optimizeClient';
import { groupByGrade } from '../logic/characters';
import { ResultCard } from './ResultCard';
import { LevelSelect } from './LevelSelect';
import { Portrait } from './Portrait';
import { idMap, isLevel, usePersistentState } from '../persist';

interface Props {
  data: GameData;
  trend: Trend;
  popularity: number;
  maneki: boolean;
  settingsSection: ReactNode;
}

interface ResultSnapshot {
  output: OptimizeOutput;
  trend: Trend;
  popularity: number;
  maneki: boolean;
  ownedCount: number;
  inputKey: string;
}

const INITIAL = 5;
const STEP = 10;
/** 이 시간 이상 계산이 길어질 때만 은은한 계산 중 표시를 켠다 */
const SLOW_INDICATOR_MS = 150;

export function OptimizeMode({ data, trend, popularity, maneki, settingsSection }: Props) {
  const max = data.constants.maxSkillLevel;
  const ids = data.characters.map((c) => c.id);
  const [owned, setOwned] = usePersistentState<Record<string, boolean>>(
    'optimize.owned',
    () => Object.fromEntries(ids.map((id) => [id, true])),
    idMap(ids, (v): v is boolean => typeof v === 'boolean', true),
  );
  const [levels, setLevels] = usePersistentState<Record<string, number>>(
    'optimize.levels',
    () => Object.fromEntries(ids.map((id) => [id, max])),
    idMap(ids, isLevel(max), max),
  );

  const staff: Staff[] = useMemo(
    () => data.characters.filter((c) => owned[c.id]).map((c) => ({ character: c, level: levels[c.id] })),
    [data, owned, levels],
  );

  // 입력이 바뀌면 처음 5개로 되돌림
  const inputKey = `${trend.id}|${popularity}|${maneki}|${staff.map((s) => `${s.character.id}:${s.level}`).join(',')}`;
  const [shownState, setShownState] = useState<{ key: string; count: number }>({ key: inputKey, count: INITIAL });
  const shown = shownState.key === inputKey ? shownState.count : INITIAL;

  // 표시 개수 + 다음 「더 보기」 분량 (SPEC 6.2)
  const k = shown + STEP;

  const clientRef = useRef<OptimizeWorkerClient | null>(null);
  const [snapshot, setSnapshot] = useState<ResultSnapshot | null>(null);
  const [computing, setComputing] = useState(false);

  useEffect(() => {
    const client = new OptimizeWorkerClient();
    clientRef.current = client;
    return () => {
      client.dispose();
      clientRef.current = null;
    };
  }, []);

  useEffect(() => {
    const client = clientRef.current;
    if (!client) return;

    let active = true;
    const timer = window.setTimeout(() => {
      if (active) setComputing(true);
    }, SLOW_INDICATOR_MS);

    client.run(
      {
        foods: data.foods,
        ingredients: data.ingredients,
        sortBy: 'net',
        owned: staff,
        trend,
        popularity,
        maneki,
        constants: data.constants,
        k,
      },
      (output) => {
        if (!active) return;
        window.clearTimeout(timer);
        setComputing(false);
        setSnapshot({
          output,
          trend,
          popularity,
          maneki,
          ownedCount: staff.length,
          inputKey,
        });
      },
      (err) => {
        if (!active) return;
        window.clearTimeout(timer);
        setComputing(false);
        console.error('[최적화]', err);
      },
    );

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [data, staff, trend, popularity, maneki, k, inputKey]);

  const ownedCount = staff.length;
  const groups = snapshot?.output.groups ?? [];
  const activeShown = snapshot && snapshot.inputKey === inputKey ? shown : INITIAL;
  const visible = groups.slice(0, activeShown);
  const metaText = snapshot
    ? `${
        snapshot.ownedCount > data.constants.maxStaff
          ? `${snapshot.ownedCount}명 중 ${data.constants.maxStaff}명 선택`
          : `보유 ${snapshot.ownedCount}명 전원 배치`
      } · ${snapshot.output.stats.elapsedMs.toFixed(0)}ms`
    : undefined;

  const [query, setQuery] = useState('');
  const filteredCharacters = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data.characters;
    const compactQ = q.replace(/\s+/g, '');
    return data.characters.filter(
      (c) => c.name.toLowerCase().replace(/\s+/g, '').includes(compactQ) || c.id.toLowerCase().includes(compactQ),
    );
  }, [data, query]);
  const charGroups = useMemo(() => groupByGrade(filteredCharacters, (c) => c), [filteredCharacters]);
  const setAll = (v: boolean) => setOwned(Object.fromEntries(data.characters.map((c) => [c.id, v])));

  return (
    <>
      <aside className="panel inputs">
        {settingsSection}
        <section className="inputs-divider">
          <div className="section-head char-head">
            <h2>
              보유 캐릭터{' '}
              <span className="count">
                {ownedCount}/{data.characters.length}
              </span>
            </h2>
            <div className="char-search">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="캐릭터 검색"
                aria-label="캐릭터 검색"
              />
              {query && (
                <button
                  type="button"
                  className="char-search-clear"
                  onClick={() => setQuery('')}
                  aria-label="검색어 지우기"
                >
                  ✕
                </button>
              )}
            </div>
            <div className="row-actions">
              <button className="chip-btn" onClick={() => setAll(true)}>
                전체 선택
              </button>
              <button className="chip-btn" onClick={() => setAll(false)}>
                전체 해제
              </button>
            </div>
          </div>
          {charGroups.length === 0 ? (
            <p className="empty-search">일치하는 캐릭터가 없습니다.</p>
          ) : (
            <div className="grade-groups">
              {charGroups.map((g) => (
                <div key={g.grade} className="grade-group">
                  <h3 className={`grade-head grade-${g.grade}`}>{g.label}</h3>
                  <ul className="char-grid">
                    {g.items.map((c) => {
                      const on = !!owned[c.id];
                      return (
                        <li key={c.id} className={on ? `tile tile-${c.grade} on` : `tile tile-${c.grade}`}>
                          <label className="tile-check" title={[c.skillName, ...c.skillText].join('\n')}>
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={on}
                              onChange={(e) => setOwned({ ...owned, [c.id]: e.target.checked })}
                            />
                            <Portrait id={c.id} name={c.name} />
                            <span className="tile-name">{c.name}</span>
                          </label>
                          <LevelSelect
                            className="tile-lv"
                            max={max}
                            value={levels[c.id]}
                            disabled={!on}
                            onChange={(v) => setLevels({ ...levels, [c.id]: v })}
                            label={`${c.name} 레벨`}
                          />
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </aside>

      <section className={computing ? 'results computing' : 'results'} aria-live="polite" aria-busy={computing}>
        {snapshot === null ? null : visible.length === 0 ? (
          <p className="empty">결과가 없습니다.</p>
        ) : (
          <ol className="result-list">
            {visible.map((g, i) => (
              <ResultCard
                key={i}
                data={data}
                trend={snapshot.trend}
                popularity={snapshot.popularity}
                maneki={snapshot.maneki}
                sortBy="net"
                rank={g.rank}
                meta={i === 0 ? metaText : undefined}
                menu={g.menu}
                staff={g.staff}
                alternatives={g.alternatives}
                featured={i === 0}
                collapsible={i > 0}
                base={i > 0 ? groups[0] : undefined}
                resetKey={snapshot.inputKey}
              />
            ))}
          </ol>
        )}
        {snapshot !== null && groups.length > activeShown && (
          <button className="more-btn" onClick={() => setShownState({ key: inputKey, count: shown + STEP })}>
            더 보기 (+{Math.min(STEP, groups.length - activeShown)})
          </button>
        )}
      </section>
    </>
  );
}
