import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { DISCIPLINE_META, HISTORICAL_ERAS, MOTIF_META } from '../data/seedConcepts';

interface HistoricalTimelineViewProps {
  onJumpToConcept: (conceptId: string) => void;
}

export const HistoricalTimelineView: React.FC<HistoricalTimelineViewProps> = ({
  onJumpToConcept,
}) => {
  const [selectedEraId, setSelectedEraId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [bannerFailed, setBannerFailed] = useState(false);

  const totalEventsCount = useMemo(
    () =>
      HISTORICAL_ERAS.reduce(
        (sum, era) => sum + era.tracks.reduce((tSum, tr) => tSum + (tr.events?.length ?? 0), 0),
        0
      ),
    []
  );

  const visibleEras = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return HISTORICAL_ERAS.filter((era) => {
      if (selectedEraId !== 'all' && era.id !== selectedEraId) return false;
      if (!q) return true;
      const blob = [
        era.period,
        era.title,
        era.summary,
        ...era.tracks.flatMap((t) => [
          t.headline,
          t.detail,
          ...(t.events ?? []).map((ev) => `${ev.year} ${ev.title} ${ev.note}`),
        ]),
      ]
        .join(' ')
        .toLowerCase();
      return blob.includes(q);
    });
  }, [selectedEraId, searchQuery]);

  return (
    <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      {/* Header Split with Museum Strata Illustration */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-slate-500 mb-1.5 tabular-nums">
              跨学科同步史 · {HISTORICAL_ERAS.length} 大文明纪元 · {totalEventsCount} 个同步坐标事件
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              把历史王朝、社会聚散与科学革命放在同一条时间轴上对照
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mt-3 max-w-xl">
              学科分裂往往源于课本按科目割裂了时间。把同一时代的帝国兴衰、社会结构与化学、生物突破并排对照，你会立刻看见文明共振的底层脉络。
            </p>
          </div>

          <div className="space-y-3">
            {/* Era Selector Segmented Buttons */}
            <div
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80"
              role="group"
              aria-label="历史时期筛选"
            >
              <button
                type="button"
                onClick={() => setSelectedEraId('all')}
                aria-pressed={selectedEraId === 'all'}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedEraId === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                全部八纪
              </button>
              {HISTORICAL_ERAS.map((era, idx) => (
                <button
                  key={era.id}
                  type="button"
                  onClick={() => setSelectedEraId(era.id)}
                  aria-pressed={selectedEraId === era.id}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    selectedEraId === era.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  0{idx + 1}. {era.title.split(/[、，与]/)[0]}
                </button>
              ))}
            </div>

            {/* Event Search Input */}
            <div className="relative max-w-md">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="history-search-input" className="sr-only">
                搜索历史同步事件
              </label>
              <input
                id="history-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="检索人物、王朝、发明或发现（如 拉瓦锡、黑死病、交子、DNA）..."
                className="w-full pl-8 pr-8 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0369A1]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="清空历史搜索"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#F8FAFC] border-t lg:border-t-0 lg:border-l border-slate-200 min-h-[220px]">
          {!bannerFailed ? (
            <img
              src="/src/assets/images/atlas_history_strata_1798179248475.jpg"
              alt="人类文明历史地层与科技演进横截面插画"
              referrerPolicy="no-referrer"
              onError={() => setBannerFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-8 text-xs text-slate-500">
              文明演进四层时间剖面
            </div>
          )}
        </div>
      </div>

      {/* Synchronized Multi-Discipline Era Blocks */}
      {visibleEras.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800">
            未在同步时间轴中找到匹配“{searchQuery}”的事件
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedEraId('all');
            }}
            className="text-xs font-medium text-[#0369A1] hover:underline cursor-pointer"
          >
            重置筛选查看全部八大纪元
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {visibleEras.map((era) => {
            const globalIndex = HISTORICAL_ERAS.findIndex((e) => e.id === era.id);
            const motif = MOTIF_META[era.dominantMotif];
            return (
              <article
                key={era.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                {/* Era Header */}
                <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-2 bg-[#F8FAFC]/60">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                      <span className="font-mono font-medium text-slate-700 tabular-nums">
                        0{globalIndex + 1}. {era.period}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>主导母题：{motif.label}</span>
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900">{era.title}</h2>
                  </div>
                  <p className="text-xs text-slate-600 max-w-md leading-relaxed">
                    {era.summary}
                  </p>
                </div>

                {/* 4 Parallel Discipline Tracks */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200">
                  {era.tracks.map((track) => {
                    const disc = DISCIPLINE_META[track.discipline];
                    return (
                      <div
                        key={`${era.id}-${track.discipline}`}
                        className="p-5 flex flex-col justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                      >
                        <div className="space-y-3">
                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold" style={{ color: disc.color }}>
                              {disc.label}
                            </p>
                            <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                              {track.headline}
                            </h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {track.detail}
                            </p>
                          </div>

                          {/* Synchronized Dated Events inside each track */}
                          {track.events && track.events.length > 0 && (
                            <ul className="pt-2.5 border-t border-slate-100 space-y-2">
                              {track.events.map((ev, eIdx) => (
                                <li key={`${ev.year}-${eIdx}`} className="text-[11px] leading-snug">
                                  <span className="font-mono font-semibold text-slate-700 tabular-nums">
                                    {ev.year}
                                  </span>
                                  <span className="text-slate-400 mx-1">·</span>
                                  <span className="font-medium text-slate-900">{ev.title}</span>
                                  <p className="text-slate-500 mt-0.5 leading-relaxed">{ev.note}</p>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div>
                          <button
                            type="button"
                            onClick={() => onJumpToConcept(track.conceptId)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#0369A1] hover:underline cursor-pointer"
                          >
                            在图谱中查看关联概念
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
