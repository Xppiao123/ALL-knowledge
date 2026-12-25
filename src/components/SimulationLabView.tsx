import React, { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, Search, StepForward } from 'lucide-react';
import { SimulationId } from '../types/atlas';
import {
  EVOLUTION_CASES,
  EvolutionCasePreset,
  MOLECULE_PRESETS,
  MoleculePreset,
  SOCIAL_SCENARIOS,
  SocialScenarioPreset,
} from '../data/simulationCatalog';
import {
  classifyChemicalBond,
  computeSocialCohesionMetrics,
  createInitialEvolutionState,
  stepEvolutionPopulation,
} from '../utils/knowledgeLogic';

interface SimulationLabViewProps {
  activeSimulation: SimulationId;
  onSelectSimulation: (id: SimulationId) => void;
  onJumpToConcept: (conceptId: string) => void;
}

// Deterministic seed angles for 24 social agents so positions are reproducible and jitter-free
const AGENT_SEEDS = Array.from({ length: 24 }, (_, idx) => ({
  id: idx,
  angle: ((idx * 137.5) % 360) * (Math.PI / 180),
  radiusJitter: 0.55 + ((idx * 37) % 45) / 100,
  group3: idx % 3,
  group7: idx % 7,
}));

const CLUSTER_CENTERS_3 = [
  { x: 165, y: 120 },
  { x: 430, y: 125 },
  { x: 300, y: 268 },
];

const CLUSTER_CENTERS_7 = [
  { x: 95, y: 78 },
  { x: 295, y: 65 },
  { x: 495, y: 82 },
  { x: 115, y: 215 },
  { x: 300, y: 195 },
  { x: 485, y: 225 },
  { x: 295, y: 310 },
];

const EVO_CATEGORIES: Array<'全部' | EvolutionCasePreset['category']> = [
  '全部',
  '岛屿辐射',
  '工业与气候',
  '军备竞赛',
  '驯化与共生',
  '极端生态',
];

const MOL_CATEGORIES: Array<'全部' | MoleculePreset['category']> = [
  '全部',
  '无机小分子',
  '酸碱与盐类',
  '有机与生命',
  '晶体与材料',
  '能源与工业',
];

const SOC_REGIONS: Array<'全部' | SocialScenarioPreset['region']> = [
  '全部',
  '东亚',
  '欧洲与地中海',
  '西亚与中亚',
  '美洲与全球',
];

export const SimulationLabView: React.FC<SimulationLabViewProps> = ({
  activeSimulation,
  onSelectSimulation,
  onJumpToConcept,
}) => {
  // --- Lab 1: Evolution State (40 authentic cases) ---
  const [selectedEvoCaseId, setSelectedEvoCaseId] = useState(EVOLUTION_CASES[0].id);
  const [evoCategory, setEvoCategory] = useState<'全部' | EvolutionCasePreset['category']>('全部');
  const [evoQuery, setEvoQuery] = useState('');
  const [evoState, setEvoState] = useState(() => createInitialEvolutionState());
  const [selectionPressure, setSelectionPressure] = useState(EVOLUTION_CASES[0].selectionPressure);
  const [targetTrait, setTargetTrait] = useState(EVOLUTION_CASES[0].targetTrait);
  const [mutationRate, setMutationRate] = useState(EVOLUTION_CASES[0].mutationRate);
  const [geographicIsolation, setGeographicIsolation] = useState(
    EVOLUTION_CASES[0].geographicIsolation
  );
  const [evoPlaying, setEvoPlaying] = useState(false);

  // --- Lab 2: Chemistry State (50 authentic compounds & materials) ---
  const [selectedMoleculeId, setSelectedMoleculeId] = useState(MOLECULE_PRESETS[0].id);
  const [molCategory, setMolCategory] = useState<'全部' | MoleculePreset['category']>('全部');
  const [molQuery, setMolQuery] = useState('');
  const [deltaEN, setDeltaEN] = useState(MOLECULE_PRESETS[0].deltaEN);
  const [temperatureK, setTemperatureK] = useState(320);
  const [chemTick, setChemTick] = useState(0);
  const [chemPlaying, setChemPlaying] = useState(true);

  // --- Lab 3: Society & History Cohesion State (40 historical regimes) ---
  const [selectedSocialId, setSelectedSocialId] = useState(SOCIAL_SCENARIOS[0].id);
  const [socRegion, setSocRegion] = useState<'全部' | SocialScenarioPreset['region']>('全部');
  const [socQuery, setSocQuery] = useState('');
  const [commEfficiency, setCommEfficiency] = useState(SOCIAL_SCENARIOS[0].commEfficiency);
  const [resourceEquity, setResourceEquity] = useState(SOCIAL_SCENARIOS[0].resourceEquity);
  const [externalPressure, setExternalPressure] = useState(SOCIAL_SCENARIOS[0].externalPressure);
  const [cohesionHistory, setCohesionHistory] = useState<number[]>([72, 74, 75, 76, 75, 74]);

  // Filtered object lists
  const filteredEvoCases = useMemo(() => {
    const q = evoQuery.trim().toLowerCase();
    return EVOLUTION_CASES.filter((c) => {
      if (evoCategory !== '全部' && c.category !== evoCategory) return false;
      if (!q) return true;
      return `${c.name} ${c.region} ${c.summary}`.toLowerCase().includes(q);
    });
  }, [evoCategory, evoQuery]);

  const filteredMolecules = useMemo(() => {
    const q = molQuery.trim().toLowerCase();
    return MOLECULE_PRESETS.filter((m) => {
      if (molCategory !== '全部' && m.category !== molCategory) return false;
      if (!q) return true;
      return `${m.formula} ${m.name} ${m.realWorldUse}`.toLowerCase().includes(q);
    });
  }, [molCategory, molQuery]);

  const filteredSocialScenarios = useMemo(() => {
    const q = socQuery.trim().toLowerCase();
    return SOCIAL_SCENARIOS.filter((s) => {
      if (socRegion !== '全部' && s.region !== socRegion) return false;
      if (!q) return true;
      return `${s.name} ${s.era} ${s.summary}`.toLowerCase().includes(q);
    });
  }, [socRegion, socQuery]);

  const activeEvoCase = useMemo(
    () => EVOLUTION_CASES.find((c) => c.id === selectedEvoCaseId) ?? EVOLUTION_CASES[0],
    [selectedEvoCaseId]
  );

  const activeMolecule = useMemo(
    () => MOLECULE_PRESETS.find((m) => m.id === selectedMoleculeId) ?? MOLECULE_PRESETS[0],
    [selectedMoleculeId]
  );

  const activeSocialScenario = useMemo(
    () => SOCIAL_SCENARIOS.find((s) => s.id === selectedSocialId) ?? SOCIAL_SCENARIOS[0],
    [selectedSocialId]
  );

  // Evolution playback timer
  useEffect(() => {
    if (!evoPlaying || activeSimulation !== 'evolution') return;
    const timer = window.setInterval(() => {
      setEvoState((prev) =>
        stepEvolutionPopulation(prev, {
          selectionPressure,
          targetTrait,
          mutationRate,
          geographicIsolation,
        })
      );
    }, 650);
    return () => window.clearInterval(timer);
  }, [evoPlaying, activeSimulation, selectionPressure, targetTrait, mutationRate, geographicIsolation]);

  // Subtle animation tick for chemistry orbital / thermal vibration
  useEffect(() => {
    if (!chemPlaying || activeSimulation !== 'chemistry') return;
    const timer = window.setInterval(() => {
      setChemTick((t) => (t + 1) % 360);
    }, 80);
    return () => window.clearInterval(timer);
  }, [chemPlaying, activeSimulation]);

  const bondAnalysis = useMemo(
    () => classifyChemicalBond(deltaEN, temperatureK, activeMolecule.bondEnergyKj),
    [deltaEN, temperatureK, activeMolecule.bondEnergyKj]
  );

  const socialMetrics = useMemo(
    () => computeSocialCohesionMetrics(commEfficiency, resourceEquity, externalPressure),
    [commEfficiency, resourceEquity, externalPressure]
  );

  // Track cohesion trajectory when sliders change
  useEffect(() => {
    setCohesionHistory((prev) => {
      if (prev[prev.length - 1] === socialMetrics.cohesionIndex) return prev;
      return [...prev.slice(-15), socialMetrics.cohesionIndex];
    });
  }, [socialMetrics.cohesionIndex]);

  const handleSelectEvoCase = (preset: EvolutionCasePreset) => {
    setSelectedEvoCaseId(preset.id);
    setSelectionPressure(preset.selectionPressure);
    setTargetTrait(preset.targetTrait);
    setMutationRate(preset.mutationRate);
    setGeographicIsolation(preset.geographicIsolation);
    setEvoPlaying(false);
    setEvoState(createInitialEvolutionState());
  };

  const handleSelectMolecule = (preset: MoleculePreset) => {
    setSelectedMoleculeId(preset.id);
    setDeltaEN(preset.deltaEN);
  };

  const handleSelectSocialScenario = (preset: SocialScenarioPreset) => {
    setSelectedSocialId(preset.id);
    setCommEfficiency(preset.commEfficiency);
    setResourceEquity(preset.resourceEquity);
    setExternalPressure(preset.externalPressure);
  };

  // Compute agent coordinates smoothly based on social cohesion phase
  const socialAgents = useMemo(() => {
    return AGENT_SEEDS.map((seed) => {
      if (socialMetrics.phaseCode === 'unified') {
        const r = (100 - socialMetrics.cohesionIndex) * 1.15 + 24 * seed.radiusJitter;
        return {
          id: seed.id,
          group: 0,
          x: 300 + Math.cos(seed.angle) * r,
          y: 182 + Math.sin(seed.angle) * r * 0.82,
        };
      }
      if (socialMetrics.phaseCode === 'federated') {
        const center = CLUSTER_CENTERS_3[seed.group3];
        const r = 34 * seed.radiusJitter + (68 - socialMetrics.cohesionIndex) * 0.45;
        return {
          id: seed.id,
          group: seed.group3,
          x: center.x + Math.cos(seed.angle) * r,
          y: center.y + Math.sin(seed.angle) * r,
        };
      }
      const center = CLUSTER_CENTERS_7[seed.group7];
      const r = 22 * seed.radiusJitter + (38 - socialMetrics.cohesionIndex) * 0.4;
      return {
        id: seed.id,
        group: seed.group7,
        x: Math.max(24, Math.min(576, center.x + Math.cos(seed.angle) * r)),
        y: Math.max(24, Math.min(340, center.y + Math.sin(seed.angle) * r)),
      };
    });
  }, [socialMetrics]);

  // Thermal vibration offset for chemistry atoms
  const vibAmp =
    bondAnalysis.stateCode === 'dissociated'
      ? 0
      : bondAnalysis.stateCode === 'excited'
      ? 6
      : 1.5;
  const vibX = Math.sin(chemTick * 0.65) * vibAmp;
  const vibY = Math.cos(chemTick * 0.85) * vibAmp;
  const sepDistance =
    bondAnalysis.stateCode === 'dissociated'
      ? 144
      : bondAnalysis.stateCode === 'excited'
      ? 104
      : 84;

  const electronBias = Math.min(0.88, 0.5 + (deltaEN / 3.2) * 0.4);
  const orbitAngle = (chemTick * 7 * Math.PI) / 180;

  return (
    <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      {/* Header + Lab Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1.5 tabular-nums">
            动态模型实验室 · 共 {EVOLUTION_CASES.length + MOLECULE_PRESETS.length + SOCIAL_SCENARIOS.length} 个真实可操控实验对象
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            把进化分支、化学键合与社会聚散变成可操控的活模型
          </h1>
        </div>

        <div
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80"
          role="tablist"
          aria-label="动态模型选择"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSimulation === 'evolution'}
            onClick={() => onSelectSimulation('evolution')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeSimulation === 'evolution'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            01. 进化论 ({EVOLUTION_CASES.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSimulation === 'chemistry'}
            onClick={() => onSelectSimulation('chemistry')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeSimulation === 'chemistry'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            02. 化学化合物 ({MOLECULE_PRESETS.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSimulation === 'society'}
            onClick={() => onSelectSimulation('society')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeSimulation === 'society'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            03. 社会与历史 ({SOCIAL_SCENARIOS.length})
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* LAB 1: EVOLUTION & NATURAL SELECTION (40 CASES)                   */}
      {/* ================================================================= */}
      {activeSimulation === 'evolution' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Stage */}
          <div className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-[#059669]">
                  {activeEvoCase.name} · {activeEvoCase.region}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-900">
                  第 {evoState.generation} 代
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-700">
                  分支 {evoState.branches} 支
                </span>
              </div>
              <span className="text-xs font-medium text-slate-700">
                {evoState.branches >= 2
                  ? '● 物种分化（双峰适应辐射）'
                  : selectionPressure >= 50
                  ? '▲ 强定向筛选中'
                  : '○ 缓和中性漂变'}
              </span>
            </div>

            <div className="p-5 space-y-5 bg-[#F8FAFC]">
              {/* Trait Distribution Histogram */}
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-semibold text-slate-800">
                    性状分布（0 {activeEvoCase.traitLowLabel} → 10 {activeEvoCase.traitHighLabel}）
                  </p>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    均值 {evoState.meanTrait.toFixed(1)} · 多样性 {evoState.diversityIndex}%
                  </span>
                </div>

                <svg
                  data-testid="evolution-stage-svg"
                  viewBox="0 0 600 240"
                  className="w-full h-auto block"
                  role="img"
                  aria-label="自然选择种群性状分布与物种分叉图"
                >
                  {[40, 90, 140, 190].map((y) => (
                    <line
                      key={y}
                      x1="36"
                      y1={y}
                      x2="580"
                      y2={y}
                      stroke="#E2E8F0"
                      strokeWidth="1"
                    />
                  ))}

                  {geographicIsolation && (
                    <g>
                      <rect
                        x="286"
                        y="24"
                        width="32"
                        height="176"
                        fill="#FEF3C7"
                        fillOpacity="0.65"
                      />
                      <line
                        x1="302"
                        y1="24"
                        x2="302"
                        y2="200"
                        stroke="#D97706"
                        strokeWidth="2"
                        strokeDasharray="5 4"
                      />
                      <text
                        x="302"
                        y="18"
                        textAnchor="middle"
                        fontSize="10"
                        fill="#B45309"
                        fontWeight="600"
                      >
                        海峡 / 生态隔离屏障
                      </text>
                    </g>
                  )}

                  {!geographicIsolation && (
                    <g>
                      <line
                        x1={60 + targetTrait * 48}
                        y1="24"
                        x2={60 + targetTrait * 48}
                        y2="200"
                        stroke="#0369A1"
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                      />
                      <text
                        x={60 + targetTrait * 48}
                        y="17"
                        textAnchor="middle"
                        fontSize="10"
                        fill="#0369A1"
                        fontWeight="600"
                      >
                        最优生态位 ({targetTrait})
                      </text>
                    </g>
                  )}

                  {evoState.bins.map((val, idx) => {
                    const barHeight = Math.min(162, val * 3.8);
                    const x = 44 + idx * 48;
                    const y = 200 - barHeight;
                    const fillColor = geographicIsolation
                      ? idx < 5
                        ? '#059669'
                        : idx > 5
                        ? '#0284C7'
                        : '#94A3B8'
                      : '#059669';
                    return (
                      <g key={idx}>
                        <rect
                          x={x}
                          y={y}
                          width="32"
                          height={Math.max(2, barHeight)}
                          rx="4"
                          fill={fillColor}
                          fillOpacity="0.86"
                          className="transition-all duration-300"
                        />
                        <text
                          x={x + 16}
                          y="218"
                          textAnchor="middle"
                          fontSize="10"
                          fontFamily="IBM Plex Mono, monospace"
                          fill="#64748B"
                        >
                          {idx}
                        </text>
                        {val >= 6 && (
                          <text
                            x={x + 16}
                            y={Math.max(36, y - 5)}
                            textAnchor="middle"
                            fontSize="9"
                            fontFamily="IBM Plex Mono, monospace"
                            fill="#334155"
                          >
                            {Math.round(val)}%
                          </text>
                        )}
                      </g>
                    );
                  })}

                  <line x1="36" y1="200" x2="580" y2="200" stroke="#94A3B8" strokeWidth="1.5" />
                </svg>
              </div>

              {/* Cladogram + Case Context & Editorial Plate */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-800">
                    实时演化树拓扑 · {activeEvoCase.category}
                  </p>
                  <svg
                    viewBox="0 0 280 120"
                    className="w-full h-auto block"
                    aria-label="物种分支演化树示意"
                  >
                    <path d="M 24 60 L 92 60" stroke="#0F172A" strokeWidth="2.5" fill="none" />
                    <circle cx="24" cy="60" r="4" fill="#0F172A" />
                    <text x="14" y="79" fontSize="9" fill="#64748B">
                      共同祖先
                    </text>

                    {evoState.branches === 1 ? (
                      <>
                        <path
                          d={`M 92 60 C 142 60, 178 ${104 - evoState.meanTrait * 8.5}, 242 ${
                            104 - evoState.meanTrait * 8.5
                          }`}
                          stroke="#059669"
                          strokeWidth="2.5"
                          fill="none"
                        />
                        <circle
                          cx="242"
                          cy={104 - evoState.meanTrait * 8.5}
                          r="5"
                          fill="#059669"
                        />
                        <text
                          x="160"
                          y={Math.max(16, 96 - evoState.meanTrait * 8.5)}
                          fontSize="10"
                          fill="#059669"
                          fontWeight="600"
                        >
                          单支定向演化
                        </text>
                      </>
                    ) : (
                      <>
                        <path
                          d="M 92 60 C 132 60, 162 24, 242 22"
                          stroke="#059669"
                          strokeWidth="2.5"
                          fill="none"
                        />
                        <path
                          d="M 92 60 C 132 60, 162 96, 242 98"
                          stroke="#0284C7"
                          strokeWidth="2.5"
                          fill="none"
                        />
                        <circle cx="242" cy="22" r="5" fill="#059669" />
                        <circle cx="242" cy="98" r="5" fill="#0284C7" />
                        <text x="150" y="15" fontSize="9.5" fill="#059669" fontWeight="600">
                          A：{activeEvoCase.traitLowLabel.slice(0, 7)}
                        </text>
                        <text x="150" y="114" fontSize="9.5" fill="#0284C7" fontWeight="600">
                          B：{activeEvoCase.traitHighLabel.slice(0, 7)}
                        </text>
                      </>
                    )}
                  </svg>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-100">
                    {activeEvoCase.summary}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden min-h-[168px]">
                  <img
                    src="/src/assets/images/atlas_evolution_tree_1798179247450.jpg"
                    alt="达尔文地雀喙型适应辐射科学版画"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Control Deck + 40-Case Selector */}
          <div className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  演化案例库（{filteredEvoCases.length} / {EVOLUTION_CASES.length}）
                </h2>
                <span className="text-[11px] text-slate-500">点击即加载生态参数</span>
              </div>

              <div className="flex flex-wrap gap-1">
                {EVO_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setEvoCategory(cat)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      evoCategory === cat
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={evoQuery}
                  onChange={(e) => setEvoQuery(e.target.value)}
                  placeholder="筛选物种或案例（如 孔雀、鲸、耐药、玉米）..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-md focus:outline-none focus:border-[#0369A1]"
                />
              </div>

              <div
                className="max-h-44 overflow-y-auto grid grid-cols-1 gap-1.5 pr-1"
                role="listbox"
                aria-label="演化案例选择列表"
              >
                {filteredEvoCases.map((preset) => {
                  const isSelected = preset.id === activeEvoCase.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectEvoCase(preset)}
                      aria-selected={isSelected}
                      className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-[#F8FAFC] text-slate-800 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{preset.name}</span>
                        <span
                          className={`text-[10px] shrink-0 ${
                            isSelected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {preset.region}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Playback controls */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEvoPlaying((p) => !p)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                {evoPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    暂停演化
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    连续演化
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  setEvoState((prev) =>
                    stepEvolutionPopulation(prev, {
                      selectionPressure,
                      targetTrait,
                      mutationRate,
                      geographicIsolation,
                    })
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
              >
                <StepForward className="w-3.5 h-3.5" aria-hidden="true" />
                推进一代
              </button>
              <button
                type="button"
                onClick={() => {
                  setEvoPlaying(false);
                  setEvoState(createInitialEvolutionState());
                }}
                aria-label="重置演化种群"
                className="p-2 text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Sliders */}
            <div className="space-y-3.5 pt-2 border-t border-slate-100">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="evo-pressure" className="font-medium text-slate-700">
                    环境选择压
                  </label>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {selectionPressure}%
                  </span>
                </div>
                <input
                  id="evo-pressure"
                  type="range"
                  min={0}
                  max={100}
                  value={selectionPressure}
                  onChange={(e) => setSelectionPressure(Number(e.target.value))}
                  className="w-full atlas-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="evo-target" className="font-medium text-slate-700">
                    最优生态位性状（0—10）
                  </label>
                  <span className="font-mono text-slate-900 tabular-nums">{targetTrait}</span>
                </div>
                <input
                  id="evo-target"
                  type="range"
                  min={0}
                  max={10}
                  disabled={geographicIsolation}
                  value={targetTrait}
                  onChange={(e) => setTargetTrait(Number(e.target.value))}
                  className="w-full atlas-slider disabled:opacity-40"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="evo-mutation" className="font-medium text-slate-700">
                    基因随机突变率
                  </label>
                  <span className="font-mono text-slate-900 tabular-nums">{mutationRate}%</span>
                </div>
                <input
                  id="evo-mutation"
                  type="range"
                  min={1}
                  max={30}
                  value={mutationRate}
                  onChange={(e) => setMutationRate(Number(e.target.value))}
                  className="w-full atlas-slider"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <label
                    htmlFor="evo-isolation-toggle"
                    className="text-xs font-medium text-slate-800 block"
                  >
                    地理隔离屏障（阻断基因流）
                  </label>
                  <span className="text-[11px] text-slate-500">
                    模拟岛屿分割，诱发双峰物种分叉
                  </span>
                </div>
                <input
                  id="evo-isolation-toggle"
                  type="checkbox"
                  checked={geographicIsolation}
                  onChange={(e) => setGeographicIsolation(e.target.checked)}
                  className="w-4 h-4 accent-[#0369A1] cursor-pointer"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => onJumpToConcept(activeEvoCase.conceptId)}
                className="text-xs font-medium text-[#0369A1] hover:underline cursor-pointer"
              >
                在 200 节点图谱中查看该案例核心概念 →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* LAB 2: CHEMICAL COMPOUNDS & BONDING (50 COMPOUNDS)                */}
      {/* ================================================================= */}
      {activeSimulation === 'chemistry' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Stage */}
          <div className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-[#0284C7]">
                  {activeMolecule.name} ({activeMolecule.formula})
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-800">{bondAnalysis.bondTypeLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-600">
                  键能 {activeMolecule.bondEnergyKj} kJ/mol
                </span>
              </div>
              <span
                className={`text-xs font-semibold ${
                  bondAnalysis.stateCode === 'dissociated'
                    ? 'text-rose-700'
                    : bondAnalysis.stateCode === 'excited'
                    ? 'text-amber-700'
                    : 'text-[#059669]'
                }`}
              >
                {bondAnalysis.stateCode === 'dissociated'
                  ? '✕ 键裂解离'
                  : bondAnalysis.stateCode === 'excited'
                  ? '▲ 热振激活'
                  : '● 稳态成键'}
              </span>
            </div>

            <div className="p-5 space-y-5 bg-[#F8FAFC]">
              {/* Interactive Molecule SVG Canvas */}
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-semibold text-slate-800">
                    电子云偏向、空间构型与热振解离动态视图
                  </p>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    热能/键能比 = {bondAnalysis.thermalRatio.toFixed(2)}
                  </span>
                </div>

                <svg
                  data-testid="chemistry-stage-svg"
                  viewBox="0 0 600 270"
                  className="w-full h-auto block"
                  role="img"
                  aria-label="化学分子成键与电子云分布动态图"
                >
                  <circle
                    cx="300"
                    cy="135"
                    r="112"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeDasharray="4 4"
                  />

                  {/* BENT */}
                  {activeMolecule.geometry === 'bent' && (
                    <>
                      {[
                        { dx: -sepDistance * 0.85, dy: sepDistance * 0.52 },
                        { dx: sepDistance * 0.85, dy: sepDistance * 0.52 },
                      ].map((pt, i) => {
                        const x2 = 300 + pt.dx + (i === 0 ? -vibX : vibX);
                        const y2 = 122 + pt.dy + vibY;
                        const eX =
                          300 + pt.dx * (1 - electronBias) + Math.cos(orbitAngle + i * 2) * 8;
                        const eY =
                          122 + pt.dy * (1 - electronBias) + Math.sin(orbitAngle + i * 2) * 8;
                        return (
                          <g key={i}>
                            <line
                              x1={300 + vibX * 0.3}
                              y1={122 - vibY * 0.3}
                              x2={x2}
                              y2={y2}
                              stroke={
                                bondAnalysis.stateCode === 'dissociated' ? '#CBD5E1' : '#0284C7'
                              }
                              strokeWidth={bondAnalysis.stateCode === 'dissociated' ? 1.5 : 4}
                              strokeDasharray={
                                bondAnalysis.stateCode === 'dissociated' ? '5 5' : 'none'
                              }
                            />
                            <circle cx={eX} cy={eY} r="4.5" fill="#0369A1" />
                            <circle cx={eX + 8} cy={eY - 4} r="4.5" fill="#38BDF8" />
                            <circle
                              cx={x2}
                              cy={y2}
                              r="22"
                              fill="#F0F9FF"
                              stroke="#0284C7"
                              strokeWidth="2"
                            />
                            <text
                              x={x2}
                              y={y2 + 5}
                              textAnchor="middle"
                              fontSize="13"
                              fontWeight="600"
                              fill="#0F172A"
                            >
                              {activeMolecule.outerAtom}
                            </text>
                          </g>
                        );
                      })}
                      <circle cx={300 + vibX * 0.3} cy={122 - vibY * 0.3} r="32" fill="#0284C7" />
                      <text
                        x={300 + vibX * 0.3}
                        y={128 - vibY * 0.3}
                        textAnchor="middle"
                        fontSize="15"
                        fontWeight="700"
                        fill="#FFFFFF"
                      >
                        {activeMolecule.centerAtom}
                      </text>
                    </>
                  )}

                  {/* LINEAR */}
                  {activeMolecule.geometry === 'linear' && (
                    <>
                      {[-1, 1].map((dir, i) => {
                        const x2 = 300 + dir * (sepDistance + 22) + dir * vibX;
                        const y2 = 135 + (i === 0 ? vibY : -vibY);
                        const eX = 300 + dir * (sepDistance + 22) * electronBias;
                        return (
                          <g key={dir}>
                            <line
                              x1={300}
                              y1={129}
                              x2={x2}
                              y2={y2 - 6}
                              stroke={
                                bondAnalysis.stateCode === 'dissociated' ? '#CBD5E1' : '#0284C7'
                              }
                              strokeWidth={bondAnalysis.stateCode === 'dissociated' ? 1.5 : 3}
                              strokeDasharray={
                                bondAnalysis.stateCode === 'dissociated' ? '5 5' : 'none'
                              }
                            />
                            <line
                              x1={300}
                              y1={141}
                              x2={x2}
                              y2={y2 + 6}
                              stroke={
                                bondAnalysis.stateCode === 'dissociated' ? '#CBD5E1' : '#0284C7'
                              }
                              strokeWidth={bondAnalysis.stateCode === 'dissociated' ? 1.5 : 3}
                              strokeDasharray={
                                bondAnalysis.stateCode === 'dissociated' ? '5 5' : 'none'
                              }
                            />
                            <circle
                              cx={eX + Math.cos(orbitAngle) * 5}
                              cy={128 + Math.sin(orbitAngle) * 5}
                              r="4"
                              fill="#0369A1"
                            />
                            <circle
                              cx={eX - Math.cos(orbitAngle) * 5}
                              cy={142 - Math.sin(orbitAngle) * 5}
                              r="4"
                              fill="#38BDF8"
                            />
                            <circle
                              cx={x2}
                              cy={y2}
                              r="26"
                              fill="#F0F9FF"
                              stroke="#0284C7"
                              strokeWidth="2"
                            />
                            <text
                              x={x2}
                              y={y2 + 5}
                              textAnchor="middle"
                              fontSize="13"
                              fontWeight="600"
                              fill="#0F172A"
                            >
                              {activeMolecule.outerAtom}
                            </text>
                          </g>
                        );
                      })}
                      <circle cx="300" cy="135" r="28" fill="#0F172A" />
                      <text
                        x="300"
                        y="141"
                        textAnchor="middle"
                        fontSize="14"
                        fontWeight="700"
                        fill="#FFFFFF"
                      >
                        {activeMolecule.centerAtom}
                      </text>
                    </>
                  )}

                  {/* IONIC */}
                  {activeMolecule.geometry === 'ionic' && (
                    <>
                      <line
                        x1={300 - sepDistance * 0.72 - vibX}
                        y1={135 + vibY}
                        x2={300 + sepDistance * 0.72 + vibX}
                        y2={135 - vibY}
                        stroke={bondAnalysis.stateCode === 'dissociated' ? '#CBD5E1' : '#D97706'}
                        strokeWidth="2.5"
                        strokeDasharray="6 4"
                      />
                      <circle
                        cx={300 - sepDistance * 0.72 - vibX}
                        cy={135 + vibY}
                        r="31"
                        fill="#0F172A"
                      />
                      <text
                        x={300 - sepDistance * 0.72 - vibX}
                        y={140 + vibY}
                        textAnchor="middle"
                        fontSize="12.5"
                        fontWeight="700"
                        fill="#FFFFFF"
                      >
                        {activeMolecule.centerAtom}
                      </text>
                      <circle
                        cx={300 + sepDistance * 0.72 + vibX}
                        cy={135 - vibY}
                        r="48"
                        fill="#BAE6FD"
                        fillOpacity="0.35"
                        stroke="#0284C7"
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={300 + sepDistance * 0.72 + vibX}
                        cy={135 - vibY}
                        r="34"
                        fill="#0284C7"
                      />
                      <text
                        x={300 + sepDistance * 0.72 + vibX}
                        y={140 - vibY}
                        textAnchor="middle"
                        fontSize="12.5"
                        fontWeight="700"
                        fill="#FFFFFF"
                      >
                        {activeMolecule.outerAtom}
                      </text>
                      <circle
                        cx={300 + sepDistance * 0.72 + vibX + Math.cos(orbitAngle) * 44}
                        cy={135 - vibY + Math.sin(orbitAngle) * 44}
                        r="5"
                        fill="#D97706"
                      />
                    </>
                  )}

                  {/* TETRAHEDRAL */}
                  {activeMolecule.geometry === 'tetrahedral' && (
                    <>
                      {[
                        { dx: 0, dy: -sepDistance * 0.88 },
                        { dx: -sepDistance * 0.85, dy: sepDistance * 0.45 },
                        { dx: sepDistance * 0.85, dy: sepDistance * 0.45 },
                        { dx: sepDistance * 0.48, dy: -sepDistance * 0.32 },
                      ].map((pt, i) => {
                        const x2 = 300 + pt.dx + (i % 2 === 0 ? vibX : -vibX);
                        const y2 = 140 + pt.dy + (i % 2 === 0 ? vibY : -vibY);
                        return (
                          <g key={i}>
                            <line
                              x1="300"
                              y1="140"
                              x2={x2}
                              y2={y2}
                              stroke={
                                bondAnalysis.stateCode === 'dissociated' ? '#CBD5E1' : '#059669'
                              }
                              strokeWidth={bondAnalysis.stateCode === 'dissociated' ? 1.5 : 3}
                              strokeDasharray={
                                bondAnalysis.stateCode === 'dissociated' ? '5 5' : 'none'
                              }
                            />
                            <circle
                              cx={300 + pt.dx * 0.5 + Math.cos(orbitAngle + i) * 5}
                              cy={140 + pt.dy * 0.5 + Math.sin(orbitAngle + i) * 5}
                              r="4"
                              fill="#059669"
                            />
                            <circle
                              cx={x2}
                              cy={y2}
                              r="19"
                              fill="#ECFDF5"
                              stroke="#059669"
                              strokeWidth="2"
                            />
                            <text
                              x={x2}
                              y={y2 + 5}
                              textAnchor="middle"
                              fontSize="12"
                              fontWeight="600"
                              fill="#0F172A"
                            >
                              {activeMolecule.outerAtom}
                            </text>
                          </g>
                        );
                      })}
                      <circle cx="300" cy="140" r="26" fill="#0F172A" />
                      <text
                        x="300"
                        y="145"
                        textAnchor="middle"
                        fontSize="14"
                        fontWeight="700"
                        fill="#FFFFFF"
                      >
                        {activeMolecule.centerAtom}
                      </text>
                    </>
                  )}

                  {/* RING (Aromatic / Cyclic / Biomolecule / Graphene hexagon) */}
                  {activeMolecule.geometry === 'ring' && (
                    <>
                      {/* Delocalized inner resonance ring */}
                      <circle
                        cx="300"
                        cy="130"
                        r={Math.min(48, sepDistance * 0.4)}
                        fill="none"
                        stroke={bondAnalysis.stateCode === 'dissociated' ? '#CBD5E1' : '#4338CA'}
                        strokeWidth="2.4"
                        strokeDasharray="6 4"
                      />
                      {[0, 1, 2, 3, 4, 5].map((idx) => {
                        const a1 = (idx * 60 - 90) * (Math.PI / 180);
                        const a2 = ((idx + 1) * 60 - 90) * (Math.PI / 180);
                        const rRing = Math.min(76, sepDistance * 0.72);
                        const rOuter = rRing + 34;
                        const x1 = 300 + Math.cos(a1) * rRing + (idx % 2 === 0 ? vibX * 0.45 : -vibX * 0.45);
                        const y1 = 130 + Math.sin(a1) * rRing + (idx % 2 === 0 ? vibY * 0.45 : -vibY * 0.45);
                        const x2 = 300 + Math.cos(a2) * rRing + ((idx + 1) % 2 === 0 ? vibX * 0.45 : -vibX * 0.45);
                        const y2 = 130 + Math.sin(a2) * rRing + ((idx + 1) % 2 === 0 ? vibY * 0.45 : -vibY * 0.45);
                        const ox = 300 + Math.cos(a1) * rOuter + (idx % 2 === 0 ? vibX * 0.7 : -vibX * 0.7);
                        const oy = 130 + Math.sin(a1) * rOuter + (idx % 2 === 0 ? vibY * 0.7 : -vibY * 0.7);
                        const showOuter = activeMolecule.outerAtom !== activeMolecule.centerAtom;
                        return (
                          <g key={idx}>
                            {showOuter && (
                              <>
                                <line
                                  x1={x1}
                                  y1={y1}
                                  x2={ox}
                                  y2={oy}
                                  stroke="#94A3B8"
                                  strokeWidth="1.8"
                                  strokeDasharray={bondAnalysis.stateCode === 'dissociated' ? '3 3' : 'none'}
                                />
                                <circle cx={ox} cy={oy} r="11" fill="#F0F9FF" stroke="#0284C7" strokeWidth="1.5" />
                                <text
                                  x={ox}
                                  y={oy + 3.5}
                                  textAnchor="middle"
                                  fontSize="9.5"
                                  fontWeight="600"
                                  fill="#0F172A"
                                >
                                  {activeMolecule.outerAtom}
                                </text>
                              </>
                            )}
                            <line
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke={bondAnalysis.stateCode === 'dissociated' ? '#CBD5E1' : '#0284C7'}
                              strokeWidth={bondAnalysis.stateCode === 'dissociated' ? 1.5 : 3.2}
                              strokeDasharray={bondAnalysis.stateCode === 'dissociated' ? '4 4' : 'none'}
                            />
                            <circle cx={x1} cy={y1} r="15" fill="#0F172A" />
                            <text
                              x={x1}
                              y={y1 + 4.5}
                              textAnchor="middle"
                              fontSize="11.5"
                              fontWeight="700"
                              fill="#FFFFFF"
                            >
                              {activeMolecule.centerAtom}
                            </text>
                          </g>
                        );
                      })}
                      {/* Delocalized orbiting pi electrons */}
                      {[0, 2, 4].map((offset) => (
                        <circle
                          key={offset}
                          cx={300 + Math.cos(orbitAngle + offset) * Math.min(48, sepDistance * 0.4)}
                          cy={130 + Math.sin(orbitAngle + offset) * Math.min(48, sepDistance * 0.4)}
                          r="4.2"
                          fill="#4338CA"
                        />
                      ))}
                    </>
                  )}

                  {/* LATTICE (3D Covalent / Metallic / Semiconductor Crystal Grid) */}
                  {activeMolecule.geometry === 'lattice' && (
                    <>
                      {[-1, 0, 1].map((row) =>
                        [-1, 0, 1].map((col) => {
                          const spacing = Math.min(82, sepDistance * 0.72);
                          const cx = 300 + col * spacing + (row % 2 === 0 ? vibX * 0.4 : -vibX * 0.4);
                          const cy = 130 + row * (spacing * 0.74) + (col % 2 === 0 ? vibY * 0.4 : -vibY * 0.4);
                          const isCenterType = (row + col) % 2 === 0;
                          return (
                            <g key={`${row}-${col}`}>
                              {col < 1 && (
                                <line
                                  x1={cx}
                                  y1={cy}
                                  x2={cx + spacing}
                                  y2={cy}
                                  stroke={bondAnalysis.stateCode === 'dissociated' ? '#CBD5E1' : '#0284C7'}
                                  strokeWidth={bondAnalysis.stateCode === 'dissociated' ? 1.2 : 2.6}
                                  strokeDasharray={bondAnalysis.stateCode === 'dissociated' ? '4 4' : 'none'}
                                />
                              )}
                              {row < 1 && (
                                <line
                                  x1={cx}
                                  y1={cy}
                                  x2={cx}
                                  y2={cy + spacing * 0.74}
                                  stroke={bondAnalysis.stateCode === 'dissociated' ? '#CBD5E1' : '#0284C7'}
                                  strokeWidth={bondAnalysis.stateCode === 'dissociated' ? 1.2 : 2.6}
                                  strokeDasharray={bondAnalysis.stateCode === 'dissociated' ? '4 4' : 'none'}
                                />
                              )}
                              <circle
                                cx={cx}
                                cy={cy}
                                r={isCenterType ? 17 : 15}
                                fill={isCenterType ? '#0F172A' : '#0284C7'}
                              />
                              <text
                                x={cx}
                                y={cy + 4}
                                textAnchor="middle"
                                fontSize="10.5"
                                fontWeight="700"
                                fill="#FFFFFF"
                              >
                                {isCenterType ? activeMolecule.centerAtom : activeMolecule.outerAtom}
                              </text>
                            </g>
                          );
                        })
                      )}
                    </>
                  )}

                  <text x="300" y="256" textAnchor="middle" fontSize="11" fill="#475569">
                    {activeMolecule.angleNote}
                  </text>
                </svg>
              </div>

              {/* Bottom Explanation + Illustration */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-900">
                    现实角色与键合机制（ΔEN = {deltaEN.toFixed(2)}）
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {activeMolecule.realWorldUse}
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed pt-1 border-t border-slate-100">
                    {bondAnalysis.electronBehavior}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden min-h-[144px]">
                  <img
                    src="/src/assets/images/atlas_molecular_bonds_1798179247046.jpg"
                    alt="共价键与氯化钠离子晶格结构图谱"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Control Deck + 50-Compound Library */}
          <div className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  化合物与材料库（{filteredMolecules.length} / {MOLECULE_PRESETS.length}）
                </h2>
                <span className="text-[11px] text-slate-500">支持化学式与中文检索</span>
              </div>

              <div className="flex flex-wrap gap-1">
                {MOL_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMolCategory(cat)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      molCategory === cat
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={molQuery}
                  onChange={(e) => setMolQuery(e.target.value)}
                  placeholder="检索化合物（如 苯环、ATP、金刚石、锂电池）..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-md focus:outline-none focus:border-[#0369A1]"
                />
              </div>

              <div
                className="max-h-48 overflow-y-auto grid grid-cols-2 gap-1.5 pr-1"
                role="listbox"
                aria-label="化合物模板选择"
              >
                {filteredMolecules.map((preset) => {
                  const isSelected = preset.id === activeMolecule.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectMolecule(preset)}
                      aria-selected={isSelected}
                      className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-[#F8FAFC] text-slate-800 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <span className="block font-mono text-xs font-semibold truncate">
                        {preset.formula}
                      </span>
                      <span
                        className={`block text-[11px] truncate ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {preset.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-3.5 pt-3 border-t border-slate-100">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="chem-en" className="font-medium text-slate-700">
                    电负性差 (ΔEN)
                  </label>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {deltaEN.toFixed(2)}
                  </span>
                </div>
                <input
                  id="chem-en"
                  type="range"
                  min={0}
                  max={3.2}
                  step={0.05}
                  value={deltaEN}
                  onChange={(e) => setDeltaEN(Number(e.target.value))}
                  className="w-full atlas-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="chem-temp" className="font-medium text-slate-700">
                    系统热能温度 (T)
                  </label>
                  <span className="font-mono text-slate-900 tabular-nums">{temperatureK} K</span>
                </div>
                <input
                  id="chem-temp"
                  type="range"
                  min={200}
                  max={2200}
                  step={20}
                  value={temperatureK}
                  onChange={(e) => setTemperatureK(Number(e.target.value))}
                  className="w-full atlas-slider"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setChemPlaying((p) => !p)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  {chemPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      暂停电子动画
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      继续电子动画
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTemperatureK(320);
                    setDeltaEN(activeMolecule.deltaEN);
                  }}
                  aria-label="重置化学参数"
                  className="p-2 text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Cross-Disciplinary Insight */}
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <p className="text-xs text-slate-600 leading-relaxed">
                {bondAnalysis.socialParallel}
              </p>
              <button
                type="button"
                onClick={() => onJumpToConcept(activeMolecule.conceptId)}
                className="text-xs font-medium text-[#0369A1] hover:underline cursor-pointer"
              >
                在图谱中查看该化合物关联概念 →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* LAB 3: SOCIAL COHESION & HISTORICAL REGIMES (40 SCENARIOS)        */}
      {/* ================================================================= */}
      {activeSimulation === 'society' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Stage */}
          <div className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-[#B45309]">
                  {activeSocialScenario.name} ({activeSocialScenario.era})
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-900">
                  凝聚指数 {socialMetrics.cohesionIndex} / 100
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-700">
                  权力中心 {socialMetrics.clusterCount} 个
                </span>
              </div>
              <span
                className={`text-xs font-semibold ${
                  socialMetrics.phaseCode === 'unified'
                    ? 'text-[#059669]'
                    : socialMetrics.phaseCode === 'federated'
                    ? 'text-[#B45309]'
                    : 'text-rose-700'
                }`}
              >
                {socialMetrics.phaseCode === 'unified'
                  ? '● '
                  : socialMetrics.phaseCode === 'federated'
                  ? '▲ '
                  : '✕ '}
                {socialMetrics.phaseLabel}
              </span>
            </div>

            <div className="p-5 space-y-5 bg-[#F8FAFC]">
              {/* Spatial Settlement Clustering SVG */}
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-semibold text-slate-800">
                    24 个聚落单元的空间聚散与交通联结网络
                  </p>
                  <span className="text-xs text-slate-500">
                    {activeSocialScenario.region} · 连线代表信任与商贸通达路径
                  </span>
                </div>

                <svg
                  data-testid="society-stage-svg"
                  viewBox="0 0 600 360"
                  className="w-full h-auto block bg-[#F8FAFC] rounded-md border border-slate-100"
                  role="img"
                  aria-label="社会聚落凝聚与分裂动力学地图"
                >
                  <circle
                    cx="300"
                    cy="182"
                    r="140"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeDasharray="3 4"
                  />
                  <circle
                    cx="300"
                    cy="182"
                    r="82"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeDasharray="3 4"
                  />

                  {socialAgents.map((a, i) =>
                    socialAgents.slice(i + 1).map((b) => {
                      const dist = Math.hypot(a.x - b.x, a.y - b.y);
                      const maxLinkDist =
                        socialMetrics.phaseCode === 'unified'
                          ? 95
                          : socialMetrics.phaseCode === 'federated'
                          ? 78
                          : 54;
                      if (a.group !== b.group || dist > maxLinkDist) return null;
                      return (
                        <line
                          key={`${a.id}-${b.id}`}
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke={
                            socialMetrics.phaseCode === 'unified'
                              ? '#0369A1'
                              : socialMetrics.phaseCode === 'federated'
                              ? '#B45309'
                              : '#9F1239'
                          }
                          strokeOpacity="0.32"
                          strokeWidth="1.25"
                        />
                      );
                    })
                  )}

                  {socialMetrics.phaseCode === 'unified' && (
                    <circle
                      cx="300"
                      cy="182"
                      r="20"
                      fill="#0369A1"
                      fillOpacity="0.12"
                      stroke="#0369A1"
                      strokeWidth="1.5"
                    />
                  )}
                  {socialMetrics.phaseCode === 'federated' &&
                    CLUSTER_CENTERS_3.map((c, idx) => (
                      <circle
                        key={idx}
                        cx={c.x}
                        cy={c.y}
                        r="16"
                        fill="#B45309"
                        fillOpacity="0.1"
                        stroke="#B45309"
                        strokeWidth="1.2"
                      />
                    ))}

                  {socialAgents.map((agent) => {
                    const fill =
                      socialMetrics.phaseCode === 'unified'
                        ? '#0369A1'
                        : socialMetrics.phaseCode === 'federated'
                        ? '#B45309'
                        : '#9F1239';
                    return (
                      <circle
                        key={agent.id}
                        cx={agent.x}
                        cy={agent.y}
                        r="6.5"
                        fill={fill}
                        stroke="#FFFFFF"
                        strokeWidth="1.8"
                        className="transition-all duration-500"
                      />
                    );
                  })}
                </svg>
              </div>

              {/* Cohesion Trajectory Curve + Context & Plate */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-800">凝聚指数演化波形</p>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      68统一 / 38割据
                    </span>
                  </div>
                  <svg
                    viewBox="0 0 280 90"
                    className="w-full h-auto block"
                    aria-label="凝聚指数历史变化曲线"
                  >
                    <line x1="0" y1="28" x2="280" y2="28" stroke="#A7F3D0" strokeDasharray="3 3" />
                    <line x1="0" y1="56" x2="280" y2="56" stroke="#FECDD3" strokeDasharray="3 3" />
                    <polyline
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth="2.2"
                      points={cohesionHistory
                        .map((val, idx) => {
                          const x =
                            cohesionHistory.length > 1
                              ? (idx / (cohesionHistory.length - 1)) * 266 + 7
                              : 140;
                          const y = 84 - (val / 100) * 76;
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />
                  </svg>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-100">
                    {activeSocialScenario.summary}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden min-h-[144px]">
                  <img
                    src="/src/assets/images/atlas_social_cohesion_1798179248204.jpg"
                    alt="人类聚落与商贸凝聚网络版画地图"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Control Deck + 40-Regime Library */}
          <div className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  历史与社会样本库（{filteredSocialScenarios.length} / {SOCIAL_SCENARIOS.length}）
                </h2>
                <span className="text-[11px] text-slate-500">跨文明政体对照</span>
              </div>

              <div className="flex flex-wrap gap-1">
                {SOC_REGIONS.map((reg) => (
                  <button
                    key={reg}
                    type="button"
                    onClick={() => setSocRegion(reg)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      socRegion === reg
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {reg}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={socQuery}
                  onChange={(e) => setSocQuery(e.target.value)}
                  placeholder="检索朝代或共同体（如 罗马、盛唐、汉萨、印加）..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-md focus:outline-none focus:border-[#0369A1]"
                />
              </div>

              <div
                className="max-h-48 overflow-y-auto grid grid-cols-1 gap-1.5 pr-1"
                role="listbox"
                aria-label="历史情境预设"
              >
                {filteredSocialScenarios.map((preset) => {
                  const isSelected = preset.id === activeSocialScenario.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectSocialScenario(preset)}
                      aria-selected={isSelected}
                      className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-[#F8FAFC] text-slate-800 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{preset.name}</span>
                        <span
                          className={`text-[10px] font-mono shrink-0 ${
                            isSelected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {preset.era}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-3.5 pt-3 border-t border-slate-100">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="soc-comm" className="font-medium text-slate-700">
                    交通与信息通达效率
                  </label>
                  <span className="font-mono text-slate-900 tabular-nums">{commEfficiency}%</span>
                </div>
                <input
                  id="soc-comm"
                  type="range"
                  min={10}
                  max={100}
                  value={commEfficiency}
                  onChange={(e) => setCommEfficiency(Number(e.target.value))}
                  className="w-full atlas-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="soc-equity" className="font-medium text-slate-700">
                    资源分配均衡度
                  </label>
                  <span className="font-mono text-slate-900 tabular-nums">{resourceEquity}%</span>
                </div>
                <input
                  id="soc-equity"
                  type="range"
                  min={10}
                  max={100}
                  value={resourceEquity}
                  onChange={(e) => setResourceEquity(Number(e.target.value))}
                  className="w-full atlas-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="soc-ext" className="font-medium text-slate-700">
                    外部冲击压力（适度凝聚 · 过载崩解）
                  </label>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {externalPressure}%
                  </span>
                </div>
                <input
                  id="soc-ext"
                  type="range"
                  min={0}
                  max={100}
                  value={externalPressure}
                  onChange={(e) => setExternalPressure(Number(e.target.value))}
                  className="w-full atlas-slider"
                />
              </div>
            </div>

            {/* Dual Parallels */}
            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              <p className="text-xs text-slate-600 leading-relaxed">
                <strong className="text-slate-900">化学相变同构：</strong>
                {socialMetrics.chemistryParallel}
              </p>
              <button
                type="button"
                onClick={() => onJumpToConcept(activeSocialScenario.conceptId)}
                className="text-xs font-medium text-[#0369A1] hover:underline cursor-pointer"
              >
                在图谱中查看该历史样本对应概念 →
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
