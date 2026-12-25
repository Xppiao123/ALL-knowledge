import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  FlaskConical,
  GitBranch,
  Globe2,
  Orbit,
  Search,
  X,
} from 'lucide-react';
import { DISCIPLINE_META, MOTIF_META } from '../data/seedConcepts';
import {
  ConceptCard,
  DisciplineId,
  GraphEdge,
  MasteryStatus,
  MotifId,
  SimulationId,
} from '../types/atlas';
import {
  buildFocusedConstellation,
  filterConcepts,
  findCrossDisciplinaryPath,
} from '../utils/knowledgeLogic';
import { ConceptSchematicSvg } from './ConceptSchematicSvg';

interface ConceptGraphViewProps {
  concepts: ConceptCard[];
  edges: GraphEdge[];
  selectedConceptId: string;
  onSelectConcept: (id: string) => void;
  onOpenSimulation: (simId: SimulationId) => void;
  onOpenCardInBox: (conceptId: string) => void;
  onOpenDecoder: () => void;
}

const MASTERY_LABEL: Record<MasteryStatus, string> = {
  learning: '探索中',
  mastered: '已贯通',
  review: '待复习',
};

const DISCIPLINE_ORDER: Array<DisciplineId | 'all'> = [
  'all',
  'biology',
  'chemistry',
  'sociology',
  'history',
  'systems',
];

const MOTIF_ORDER: Array<MotifId | 'all'> = [
  'all',
  'aggregation',
  'evolution',
  'equilibrium',
  'diffusion',
];

export const ConceptGraphView: React.FC<ConceptGraphViewProps> = ({
  concepts,
  edges,
  selectedConceptId,
  onSelectConcept,
  onOpenSimulation,
  onOpenCardInBox,
  onOpenDecoder,
}) => {
  const [disciplineFilter, setDisciplineFilter] = useState<DisciplineId | 'all'>('all');
  const [motifFilter, setMotifFilter] = useState<MotifId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pathTargetId, setPathTargetId] = useState<string>('');
  const [atlasMode, setAtlasMode] = useState<'constellation' | 'galaxy'>('constellation');
  const [hoveredGalaxyId, setHoveredGalaxyId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});

  const visibleConcepts = useMemo(
    () =>
      filterConcepts(concepts, {
        discipline: disciplineFilter,
        motif: motifFilter,
        searchQuery,
      }),
    [concepts, disciplineFilter, motifFilter, searchQuery]
  );

  const visibleIds = useMemo(() => new Set(visibleConcepts.map((c) => c.id)), [visibleConcepts]);

  const selectedConcept = useMemo(
    () =>
      concepts.find((c) => c.id === selectedConceptId) ??
      visibleConcepts[0] ??
      concepts[0],
    [concepts, selectedConceptId, visibleConcepts]
  );

  const bridgePathIds = useMemo(() => {
    if (!pathTargetId || !selectedConcept) return [];
    return findCrossDisciplinaryPath(edges, selectedConcept.id, pathTargetId);
  }, [edges, selectedConcept, pathTargetId]);

  const pathEdgeSet = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < bridgePathIds.length - 1; i++) {
      const a = bridgePathIds[i];
      const b = bridgePathIds[i + 1];
      set.add(`${a}::${b}`);
      set.add(`${b}::${a}`);
    }
    return set;
  }, [bridgePathIds]);

  const conceptMap = useMemo(() => {
    const map = new Map<string, ConceptCard>();
    concepts.forEach((c) => map.set(c.id, c));
    return map;
  }, [concepts]);

  // Focused radial constellation built from the currently filtered concept pool (or full pool if active node outside filter)
  const constellationPool = useMemo(() => {
    if (!selectedConcept) return visibleConcepts;
    if (visibleIds.has(selectedConcept.id)) return visibleConcepts;
    return [selectedConcept, ...visibleConcepts];
  }, [selectedConcept, visibleConcepts, visibleIds]);

  const focusedConstellation = useMemo(
    () =>
      buildFocusedConstellation(
        constellationPool,
        edges,
        selectedConcept?.id ?? concepts[0]?.id ?? '',
        14
      ),
    [constellationPool, edges, selectedConcept, concepts]
  );

  const constellationPosMap = useMemo(() => {
    const map = new Map<string, { x: number; y: number; hop: 0 | 1 | 2 }>();
    focusedConstellation.nodes.forEach((n) => map.set(n.card.id, { x: n.x, y: n.y, hop: n.hop }));
    return map;
  }, [focusedConstellation]);

  const hoveredGalaxyCard = hoveredGalaxyId ? conceptMap.get(hoveredGalaxyId) ?? null : null;
  const activeMotifInfo = motifFilter !== 'all' ? MOTIF_META[motifFilter] : null;
  const selectedDisciplineMeta = selectedConcept
    ? DISCIPLINE_META[selectedConcept.discipline]
    : null;

  return (
    <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      {/* Compact Editorial Intro + Universal Motif Filter Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500 mb-1.5 tabular-nums">
            跨学科知识拓扑 · 已收录 {concepts.length} 个核心术语（五大学科 × 四大底层母题）
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            用四大底层母题，把全学科术语织成一张图
          </h1>
        </div>

        {/* Universal Motif Segmented Controls */}
        <div
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80"
          role="group"
          aria-label="底层母题筛选"
        >
          {MOTIF_ORDER.map((mId) => {
            const isActive = motifFilter === mId;
            return (
              <button
                key={mId}
                type="button"
                onClick={() => setMotifFilter(mId)}
                aria-pressed={isActive}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mId === 'all' ? '全部母题' : MOTIF_META[mId].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Motif Contextual Strip when filtered */}
      {activeMotifInfo && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white border border-slate-200 rounded-lg">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
            <span className="font-semibold text-slate-900">{activeMotifInfo.label}</span>
            <span className="text-slate-600">{activeMotifInfo.subtitle}</span>
          </div>
          <span className="font-mono text-xs text-[#0369A1] font-medium tabular-nums">
            {activeMotifInfo.formulaHint}
          </span>
        </div>
      )}

      {/* Main Two-Column Workbench: Interactive Multi-Scale Atlas + Concept Inspector */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Stage: Interactive Cross-Disciplinary Graph */}
        <div className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Graph Controls Toolbar */}
          <div className="px-4 py-3 border-b border-slate-200 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Discipline filter buttons */}
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="学科筛选">
                {DISCIPLINE_ORDER.map((dId) => {
                  const isActive = disciplineFilter === dId;
                  const label = dId === 'all' ? '全学科' : DISCIPLINE_META[dId].label;
                  return (
                    <button
                      key={dId}
                      type="button"
                      onClick={() => setDisciplineFilter(dId)}
                      aria-pressed={isActive}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Scale Mode Toggle: Focused Constellation vs 200-Node Galaxy */}
              <div
                className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md border border-slate-200/80 w-fit"
                role="group"
                aria-label="图谱视图模式"
              >
                <button
                  type="button"
                  onClick={() => setAtlasMode('constellation')}
                  aria-pressed={atlasMode === 'constellation'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                    atlasMode === 'constellation'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Orbit className="w-3.5 h-3.5" aria-hidden="true" />
                  聚焦星群
                </button>
                <button
                  type="button"
                  onClick={() => setAtlasMode('galaxy')}
                  aria-pressed={atlasMode === 'galaxy'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                    atlasMode === 'galaxy'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Globe2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {concepts.length}节点全景
                </button>
              </div>
            </div>

            {/* Search Input + Quick Jump Strip */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <label htmlFor="graph-search-input" className="sr-only">
                  搜索图谱概念
                </label>
                <input
                  id="graph-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`在 ${concepts.length} 个术语中检索名称、英文或历史事件...`}
                  className="w-full pl-8 pr-8 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0369A1]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="清空搜索"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                {atlasMode === 'constellation'
                  ? `以「${selectedConcept?.title ?? ''}」为中心 · 筛选命中 ${visibleConcepts.length} / ${concepts.length} 项`
                  : `全景星图 · 高亮 ${visibleConcepts.length} / ${concepts.length} 节点`}
              </p>
            </div>

            {/* Instant Search Quick-Jump Results when typing or filtering */}
            {(searchQuery.trim().length > 0 || disciplineFilter !== 'all') &&
              visibleConcepts.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-1 border-t border-slate-100">
                  <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0 mr-1">
                    快速定位：
                  </span>
                  {visibleConcepts.slice(0, 14).map((c) => {
                    const isActive = c.id === selectedConcept?.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectConcept(c.id)}
                        className={`px-2 py-1 text-[11px] rounded-md border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:border-slate-500'
                        }`}
                      >
                        {c.title}
                      </button>
                    );
                  })}
                  {visibleConcepts.length > 14 && (
                    <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0 px-1">
                      +{visibleConcepts.length - 14} 项
                    </span>
                  )}
                </div>
              )}
          </div>

          {/* Interactive Atlas Canvas */}
          <div className="w-full overflow-x-auto bg-[#F8FAFC]">
            {atlasMode === 'constellation' ? (
              <div
                data-testid="concept-graph-canvas"
                className="relative w-full min-w-[740px] h-[500px] sm:h-[540px] bg-[#F8FAFC] overflow-hidden select-none"
              >
                {/* Architectural Grid + Radial Rings + Edges */}
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 1000 600"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <pattern id="atlas-grid" width="50" height="50" patternUnits="userSpaceOnUse">
                      <path
                        d="M 50 0 L 0 0 0 50"
                        fill="none"
                        stroke="#E2E8F0"
                        strokeWidth="0.8"
                      />
                    </pattern>
                  </defs>
                  <rect width="1000" height="600" fill="url(#atlas-grid)" />

                  {/* Subtle Radial Orbit Guides */}
                  <ellipse
                    cx="500"
                    cy="300"
                    rx="255"
                    ry="138"
                    fill="none"
                    stroke="#CBD5E1"
                    strokeWidth="1"
                    strokeDasharray="4 5"
                  />
                  <ellipse
                    cx="500"
                    cy="300"
                    rx="415"
                    ry="234"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="1"
                    strokeDasharray="3 6"
                  />

                  {/* Edges inside Focused Constellation */}
                  {focusedConstellation.edges.map((edge) => {
                    const p1 = constellationPosMap.get(edge.source);
                    const p2 = constellationPosMap.get(edge.target);
                    if (!p1 || !p2) return null;

                    const isDirectCenter =
                      selectedConcept &&
                      (edge.source === selectedConcept.id || edge.target === selectedConcept.id);
                    const isPathEdge = pathEdgeSet.has(`${edge.source}::${edge.target}`);

                    return (
                      <line
                        key={`${edge.source}-${edge.target}`}
                        x1={p1.x * 10}
                        y1={p1.y * 6}
                        x2={p2.x * 10}
                        y2={p2.y * 6}
                        stroke={
                          isPathEdge
                            ? '#0369A1'
                            : isDirectCenter
                            ? '#334155'
                            : '#CBD5E1'
                        }
                        strokeWidth={isPathEdge ? 3 : isDirectCenter ? 1.8 : 1.1}
                        strokeOpacity={isPathEdge || isDirectCenter ? 0.9 : 0.55}
                        strokeDasharray={isPathEdge || isDirectCenter ? 'none' : '4 4'}
                      />
                    );
                  })}
                </svg>

                {/* Focused Constellation Node Buttons (15 nodes max -> zero overlap) */}
                {focusedConstellation.nodes.map(({ card, x, y, hop }) => {
                  const isSelected = selectedConcept?.id === card.id;
                  const isInPath = bridgePathIds.includes(card.id);
                  const disc = DISCIPLINE_META[card.discipline];

                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => onSelectConcept(card.id)}
                      style={{
                        left: `${x}%`,
                        top: `${y}%`,
                        borderColor: isSelected || isInPath ? disc.color : '#CBD5E1',
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg border text-left transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369A1] ${
                        isSelected
                          ? 'bg-slate-900 text-white shadow-md z-30 scale-105'
                          : isInPath
                          ? 'bg-sky-50 text-slate-900 shadow-sm z-25 ring-2 ring-[#0369A1]/40'
                          : hop === 1
                          ? 'bg-white text-slate-900 shadow-xs z-20 hover:border-slate-900'
                          : 'bg-white/95 text-slate-700 z-10 hover:z-20 hover:border-slate-600'
                      }`}
                    >
                      <span
                        className="block text-[10px] leading-none mb-0.5 font-medium"
                        style={{ color: isSelected ? '#BAE6FD' : disc.color }}
                      >
                        {disc.label}
                      </span>
                      <span className="block text-xs font-semibold whitespace-nowrap leading-tight">
                        {card.title}
                      </span>
                    </button>
                  );
                })}

                {/* Empty search result state */}
                {visibleConcepts.length === 0 && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#F8FAFC]/90 p-6 text-center z-40">
                    <p className="text-sm font-medium text-slate-800 mb-2">
                      当前图谱中暂无匹配“{searchQuery}”的概念
                    </p>
                    <p className="text-xs text-slate-500 mb-4">
                      你可以直接使用术语解码器，把任意陌生学科术语即时加入图谱。
                    </p>
                    <button
                      type="button"
                      onClick={onOpenDecoder}
                      className="px-4 py-2 text-xs font-medium text-white bg-[#0369A1] rounded-lg hover:bg-[#075985] transition-colors cursor-pointer"
                    >
                      解码并收录新术语
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* 200-Node Full Galaxy Overview SVG */
              <div
                data-testid="concept-galaxy-canvas"
                className="relative w-full min-w-[680px] h-[500px] sm:h-[540px] bg-[#F8FAFC] overflow-hidden select-none"
              >
                <svg
                  viewBox="0 0 1000 620"
                  className="w-full h-full block pb-10"
                  role="img"
                  aria-label="200节点全学科知识全景星图"
                >
                  {/* 5 Discipline Sector Guides */}
                  {[0, 1, 2, 3, 4].map((sectorIdx) => {
                    const rad = ((sectorIdx * 72 - 90) * Math.PI) / 180;
                    const x2 = 500 + Math.cos(rad) * 440;
                    const y2 = 285 + Math.sin(rad) * 255;
                    const labelPositions = [
                      { x: 760, y: 42 }, // biology (top-right)
                      { x: 920, y: 390 }, // chemistry (bottom-right)
                      { x: 500, y: 560 }, // sociology (bottom)
                      { x: 85, y: 390 }, // history (bottom-left)
                      { x: 240, y: 42 }, // systems (top-left)
                    ];
                    const pos = labelPositions[sectorIdx];
                    const discIds: DisciplineId[] = [
                      'biology',
                      'chemistry',
                      'sociology',
                      'history',
                      'systems',
                    ];
                    const dMeta = DISCIPLINE_META[discIds[sectorIdx]];
                    return (
                      <g key={sectorIdx}>
                        <line
                          x1="500"
                          y1="285"
                          x2={x2}
                          y2={y2}
                          stroke="#E2E8F0"
                          strokeWidth="1"
                          strokeDasharray="4 4"
                        />
                        <text
                          x={pos.x}
                          y={pos.y}
                          textAnchor="middle"
                          fontSize="12.5"
                          fontWeight="600"
                          fill={dMeta.color}
                          stroke="#F8FAFC"
                          strokeWidth="5"
                          paintOrder="stroke"
                        >
                          {dMeta.label} · 40
                        </text>
                      </g>
                    );
                  })}

                  {/* Background Constellation Edges (lightweight) */}
                  {edges.map((edge) => {
                    const src = conceptMap.get(edge.source);
                    const tgt = conceptMap.get(edge.target);
                    if (!src || !tgt) return null;
                    const isSelectedEdge =
                      selectedConcept &&
                      (edge.source === selectedConcept.id || edge.target === selectedConcept.id);
                    const isPathEdge = pathEdgeSet.has(`${edge.source}::${edge.target}`);
                    if (!isSelectedEdge && !isPathEdge && edges.length > 260) {
                      if ((src.pos.x + tgt.pos.y) % 2 > 1.1) return null;
                    }
                    return (
                      <line
                        key={`${edge.source}-${edge.target}`}
                        x1={src.pos.x * 10}
                        y1={src.pos.y * 5.3 + 20}
                        x2={tgt.pos.x * 10}
                        y2={tgt.pos.y * 5.3 + 20}
                        stroke={
                          isPathEdge
                            ? '#0369A1'
                            : isSelectedEdge
                            ? '#0F172A'
                            : '#CBD5E1'
                        }
                        strokeWidth={isPathEdge ? 2.5 : isSelectedEdge ? 1.5 : 0.7}
                        strokeOpacity={isPathEdge || isSelectedEdge ? 0.9 : 0.35}
                      />
                    );
                  })}

                  {/* All 200+ Interactive Concept Dots */}
                  {concepts.map((concept) => {
                    const isVisible = visibleIds.has(concept.id);
                    const isSelected = selectedConcept?.id === concept.id;
                    const isHovered = hoveredGalaxyId === concept.id;
                    const isInPath = bridgePathIds.includes(concept.id);
                    const disc = DISCIPLINE_META[concept.discipline];
                    const cx = concept.pos.x * 10;
                    const cy = concept.pos.y * 5.3 + 20;
                    const r = isSelected ? 8.5 : isHovered || isInPath ? 6.5 : 4.4;

                    return (
                      <g
                        key={concept.id}
                        className="cursor-pointer"
                        onClick={() => {
                          onSelectConcept(concept.id);
                        }}
                        onMouseEnter={() => setHoveredGalaxyId(concept.id)}
                        onMouseLeave={() => setHoveredGalaxyId(null)}
                      >
                        {isSelected && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r="15"
                            fill={disc.color}
                            fillOpacity="0.16"
                            stroke={disc.color}
                            strokeWidth="1.5"
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill={isSelected ? '#0F172A' : disc.color}
                          fillOpacity={isVisible ? 0.92 : 0.14}
                          stroke="#FFFFFF"
                          strokeWidth={isSelected || isHovered ? 2 : 1}
                        />
                      </g>
                    );
                  })}
                </svg>

                {/* Live Hover / Selected Floating Readout */}
                <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-white/95 border border-slate-200 rounded-lg text-xs">
                  {hoveredGalaxyCard ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="font-semibold whitespace-nowrap"
                        style={{ color: DISCIPLINE_META[hoveredGalaxyCard.discipline].color }}
                      >
                        {DISCIPLINE_META[hoveredGalaxyCard.discipline].label}
                      </span>
                      <span className="font-semibold text-slate-900 truncate">
                        {hoveredGalaxyCard.title}
                      </span>
                      <span className="text-slate-500 hidden sm:inline truncate">
                        · {hoveredGalaxyCard.coreIntuition.slice(0, 36)}…
                      </span>
                    </div>
                  ) : (
                    <span className="text-slate-600">
                      悬停任意星点预览术语，点击即可选中并在右侧展开跨学科映射；切换到“聚焦星群”可查看清晰邻域。
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setAtlasMode('constellation')}
                    className="text-xs font-medium text-[#0369A1] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    聚焦当前节点星群 →
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Bar: Cross-Disciplinary Path Finder */}
          <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <GitBranch className="w-4 h-4 text-[#0369A1] shrink-0" aria-hidden="true" />
              <span className="font-medium text-slate-800 whitespace-nowrap">跨学科路径推演：</span>
              <span className="text-slate-600 truncate max-w-[140px]">
                {selectedConcept?.title}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <label htmlFor="path-target-select" className="sr-only">
                选择目标概念计算跨学科路径
              </label>
              <select
                id="path-target-select"
                value={pathTargetId}
                onChange={(e) => setPathTargetId(e.target.value)}
                className="px-2.5 py-1 text-xs bg-[#F8FAFC] border border-slate-200 rounded-md text-slate-900 max-w-[240px] focus:outline-none focus:border-[#0369A1]"
              >
                <option value="">选择另一个概念查看桥梁...</option>
                {concepts
                  .filter((c) => c.id !== selectedConcept?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      [{DISCIPLINE_META[c.discipline].label}] {c.title}
                    </option>
                  ))}
              </select>
            </div>

            {bridgePathIds.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#0369A1] font-medium">
                {bridgePathIds.map((pid, idx) => {
                  const node = conceptMap.get(pid);
                  return (
                    <React.Fragment key={pid}>
                      <button
                        type="button"
                        onClick={() => onSelectConcept(pid)}
                        className="hover:underline cursor-pointer"
                      >
                        {node?.title ?? pid}
                      </button>
                      {idx < bridgePathIds.length - 1 && (
                        <span className="text-slate-400" aria-hidden="true">
                          →
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setPathTargetId('')}
                  className="ml-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="清除路径高亮"
                >
                  清除
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500 tabular-nums">
                直接关联 {focusedConstellation.totalDirectNeighbors} 个跨学科节点 · 共 {edges.length} 条脉络
              </p>
            )}
          </div>
        </div>

        {/* Right Panel: Selected Concept Inspector */}
        {selectedConcept && selectedDisciplineMeta && (
          <aside
            aria-label="概念详情面板"
            className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            {/* Discipline Editorial Plate Image (if available) */}
            {selectedDisciplineMeta.illustration && !imgFailed[selectedDisciplineMeta.id] ? (
              <div className="relative h-36 w-full bg-[#F8FAFC] border-b border-slate-200 overflow-hidden">
                <img
                  src={selectedDisciplineMeta.illustration}
                  alt={`${selectedDisciplineMeta.label}视觉图谱插画`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setImgFailed((prev) => ({ ...prev, [selectedDisciplineMeta.id]: true }))
                  }
                  className="w-full h-full object-cover object-center"
                />
              </div>
            ) : (
              <div className="h-24 w-full bg-slate-50 border-b border-slate-200 flex items-center px-5">
                <Compass className="w-5 h-5 text-slate-400 mr-2.5" aria-hidden="true" />
                <span className="text-xs font-medium text-slate-600">
                  {selectedDisciplineMeta.label} · {selectedDisciplineMeta.english}
                </span>
              </div>
            )}

            <div className="p-5 sm:p-6 space-y-5">
              {/* Quiet unboxed metadata line */}
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
                  <span className="font-medium" style={{ color: selectedDisciplineMeta.color }}>
                    {selectedDisciplineMeta.label}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{MOTIF_META[selectedConcept.motif].label}</span>
                  <span aria-hidden="true">·</span>
                  <span>{MASTERY_LABEL[selectedConcept.mastery]}</span>
                </div>
                <h2 className="text-xl font-semibold text-slate-900 leading-snug">
                  {selectedConcept.title}
                </h2>
                {selectedConcept.englishName && (
                  <p className="text-xs font-mono text-slate-500 mt-0.5">
                    {selectedConcept.englishName}
                  </p>
                )}
              </div>

              {/* Core Intuition */}
              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-900 mb-1.5">核心直觉</h3>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {selectedConcept.coreIntuition}
                </p>
              </div>

              {/* Visual Diagram + Mental Image */}
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-900">视觉图解与过程结构</h3>
                {selectedConcept.visualSummary && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {selectedConcept.visualSummary}
                  </p>
                )}
                <ConceptSchematicSvg
                  steps={selectedConcept.diagramSteps}
                  discipline={selectedConcept.discipline}
                  compact
                />
              </div>

              {/* Cross-disciplinary Isomorphism Bridges */}
              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
                  跨学科同构映射（点击跳转）
                </h3>
                <div className="space-y-2.5">
                  {selectedConcept.bridges.map((bridge, idx) => {
                    const bMeta = DISCIPLINE_META[bridge.discipline];
                    const canJump = Boolean(
                      bridge.targetId && conceptMap.has(bridge.targetId)
                    );
                    return (
                      <div
                        key={`${bridge.targetConcept}-${idx}`}
                        className="pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-medium" style={{ color: bMeta.color }}>
                            {bMeta.label} · {bridge.targetConcept}
                          </span>
                          {canJump && bridge.targetId && (
                            <button
                              type="button"
                              onClick={() => onSelectConcept(bridge.targetId!)}
                              className="text-xs font-medium text-[#0369A1] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              跳转节点 →
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {bridge.mechanism}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Historical Milestones */}
              {selectedConcept.historyMilestones.length > 0 && (
                <div className="pt-4 border-t border-slate-100">
                  <h3 className="text-xs font-semibold text-slate-900 mb-2">历史演进脉络</h3>
                  <ul className="space-y-2">
                    {selectedConcept.historyMilestones.map((m, i) => (
                      <li key={`${m.era}-${i}`} className="flex items-baseline gap-3 text-xs">
                        <span className="font-mono text-slate-500 whitespace-nowrap shrink-0 tabular-nums w-20">
                          {m.era}
                        </span>
                        <span className="text-slate-700 leading-relaxed">{m.event}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Actions */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2.5">
                {selectedConcept.simulationId && (
                  <button
                    type="button"
                    onClick={() => onOpenSimulation(selectedConcept.simulationId!)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0369A1] rounded-lg hover:bg-[#075985] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                    启动动态模型
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenCardInBox(selectedConcept.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200/80 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  记笔记与复习
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
    </section>
  );
};
