import {
  ChemicalBondAnalysis,
  ConceptCard,
  CrossBridge,
  DisciplineId,
  EvolutionParams,
  EvolutionState,
  GraphEdge,
  HistoryMilestone,
  MasteryStatus,
  MotifId,
  SocialCohesionMetrics,
} from '../types/atlas';

const VALID_DISCIPLINES: DisciplineId[] = [
  'biology',
  'chemistry',
  'sociology',
  'history',
  'systems',
];

const VALID_MOTIFS: MotifId[] = [
  'aggregation',
  'evolution',
  'equilibrium',
  'diffusion',
];

const VALID_MASTERY: MasteryStatus[] = ['learning', 'mastered', 'review'];

export interface ConceptFilterOptions {
  discipline: DisciplineId | 'all';
  motif: MotifId | 'all';
  mastery?: MasteryStatus | 'all';
  searchQuery?: string;
}

export function filterConcepts(
  concepts: ConceptCard[],
  filters: ConceptFilterOptions
): ConceptCard[] {
  const query = (filters.searchQuery ?? '').trim().toLowerCase();
  return concepts.filter((card) => {
    if (filters.discipline !== 'all' && card.discipline !== filters.discipline) {
      return false;
    }
    if (filters.motif !== 'all' && card.motif !== filters.motif) {
      return false;
    }
    if (filters.mastery && filters.mastery !== 'all' && card.mastery !== filters.mastery) {
      return false;
    }
    if (!query) return true;
    const haystack = [
      card.title,
      card.englishName,
      card.coreIntuition,
      card.visualSummary,
      card.personalNote,
      ...card.diagramSteps,
      ...card.bridges.map((b) => `${b.targetConcept} ${b.mechanism}`),
      ...card.historyMilestones.map((m) => `${m.era} ${m.event}`),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });
}

/**
 * Finds the shortest conceptual path between two concept nodes across disciplines (BFS).
 */
export function findCrossDisciplinaryPath(
  edges: GraphEdge[],
  startId: string,
  targetId: string
): string[] {
  if (!startId || !targetId) return [];
  if (startId === targetId) return [startId];

  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    if (!adjacency.has(edge.source)) adjacency.set(edge.source, []);
    if (!adjacency.has(edge.target)) adjacency.set(edge.target, []);
    adjacency.get(edge.source)!.push(edge.target);
    adjacency.get(edge.target)!.push(edge.source);
  }

  const visited = new Set<string>([startId]);
  const queue: string[][] = [[startId]];

  while (queue.length > 0) {
    const path = queue.shift()!;
    const current = path[path.length - 1];
    const neighbors = adjacency.get(current) ?? [];
    for (const next of neighbors) {
      if (next === targetId) {
        return [...path, next];
      }
      if (!visited.has(next)) {
        visited.add(next);
        queue.push([...path, next]);
      }
    }
  }

  return [];
}

export interface ConstellationNode {
  card: ConceptCard;
  x: number;
  y: number;
  hop: 0 | 1 | 2;
}

export interface FocusedConstellation {
  nodes: ConstellationNode[];
  edges: GraphEdge[];
  totalDirectNeighbors: number;
}

/**
 * Builds a clean, collision-free radial constellation centered on `centerId`
 * so a 200+ node knowledge atlas remains crisp and legible on desktop and mobile.
 */
export function buildFocusedConstellation(
  concepts: ConceptCard[],
  edges: GraphEdge[],
  centerId: string,
  maxNeighbors = 14
): FocusedConstellation {
  const byId = new Map<string, ConceptCard>(concepts.map((c) => [c.id, c]));
  const center = byId.get(centerId) ?? concepts[0];
  if (!center) {
    return { nodes: [], edges: [], totalDirectNeighbors: 0 };
  }

  // Build adjacency within the currently filtered concept set
  const adj = new Map<string, Set<string>>();
  for (const e of edges) {
    if (!byId.has(e.source) || !byId.has(e.target)) continue;
    if (!adj.has(e.source)) adj.set(e.source, new Set());
    if (!adj.has(e.target)) adj.set(e.target, new Set());
    adj.get(e.source)!.add(e.target);
    adj.get(e.target)!.add(e.source);
  }

  const directIds = Array.from(adj.get(center.id) ?? []).filter((id) => id !== center.id);
  // Prioritize cross-disciplinary direct neighbors first for richer visual contrast
  directIds.sort((a, b) => {
    const ca = byId.get(a)!;
    const cb = byId.get(b)!;
    const aCross = ca.discipline !== center.discipline ? 0 : 1;
    const bCross = cb.discipline !== center.discipline ? 0 : 1;
    if (aCross !== bCross) return aCross - bCross;
    return ca.discipline.localeCompare(cb.discipline);
  });

  const ring1Ids = directIds.slice(0, Math.min(8, maxNeighbors));
  const included = new Set<string>([center.id, ...ring1Ids]);

  // Fill outer ring with remaining direct neighbors + 2-hop neighbors + same-motif peers
  const ring2Candidates: string[] = [...directIds.slice(ring1Ids.length)];
  for (const r1 of ring1Ids) {
    for (const hop2 of adj.get(r1) ?? []) {
      if (!included.has(hop2) && !ring2Candidates.includes(hop2)) {
        ring2Candidates.push(hop2);
      }
    }
  }
  if (ring1Ids.length + ring2Candidates.length < Math.min(maxNeighbors, concepts.length - 1)) {
    for (const c of concepts) {
      if (!included.has(c.id) && !ring2Candidates.includes(c.id) && c.motif === center.motif) {
        ring2Candidates.push(c.id);
      }
    }
  }
  if (ring1Ids.length + ring2Candidates.length < Math.min(maxNeighbors, concepts.length - 1)) {
    for (const c of concepts) {
      if (!included.has(c.id) && !ring2Candidates.includes(c.id)) {
        ring2Candidates.push(c.id);
      }
    }
  }

  const ring2Slots = Math.max(0, maxNeighbors - ring1Ids.length);
  const ring2Ids = ring2Candidates.slice(0, ring2Slots);
  for (const id of ring2Ids) included.add(id);

  const nodes: ConstellationNode[] = [
    { card: center, x: 50, y: 50, hop: 0 },
  ];

  // Place Ring 1 on a wide ellipse (rx=26, ry=23) to maximize label separation
  ring1Ids.forEach((id, idx) => {
    const angle = (idx / Math.max(1, ring1Ids.length)) * Math.PI * 2 - Math.PI / 2;
    const x = Number((50 + Math.cos(angle) * 25.5).toFixed(1));
    const y = Number((50 + Math.sin(angle) * 23).toFixed(1));
    nodes.push({ card: byId.get(id)!, x, y, hop: 1 });
  });

  // Place Ring 2 staggered on outer ellipse (rx=41.5, ry=39)
  const stagger = ring2Ids.length > 0 ? Math.PI / ring2Ids.length : 0;
  ring2Ids.forEach((id, idx) => {
    const angle = (idx / Math.max(1, ring2Ids.length)) * Math.PI * 2 - Math.PI / 2 + stagger;
    const x = Number(Math.max(8, Math.min(92, 50 + Math.cos(angle) * 41.5)).toFixed(1));
    const y = Number(Math.max(9, Math.min(91, 50 + Math.sin(angle) * 39)).toFixed(1));
    nodes.push({ card: byId.get(id)!, x, y, hop: 2 });
  });

  const visibleEdges = edges.filter((e) => included.has(e.source) && included.has(e.target));

  return {
    nodes,
    edges: visibleEdges,
    totalDirectNeighbors: directIds.length,
  };
}

/**
 * Pure deterministic evolution step: applies directional or disruptive selection + mutation diffusion.
 */
export function createInitialEvolutionState(): EvolutionState {
  // Symmetric bell curve centered at bin 5
  const bins = [2, 5, 10, 16, 22, 26, 22, 16, 10, 5, 2];
  return computeEvolutionStats(0, bins, 1);
}

function computeEvolutionStats(
  generation: number,
  rawBins: number[],
  branches: number
): EvolutionState {
  const total = rawBins.reduce((sum, v) => sum + v, 0) || 1;
  const normalized = rawBins.map((v) => Math.max(0, Number(((v / total) * 100).toFixed(2))));

  let meanTrait = 0;
  let shannon = 0;
  for (let i = 0; i < normalized.length; i++) {
    const p = normalized[i] / 100;
    meanTrait += i * p;
    if (p > 0.0001) {
      shannon -= p * Math.log(p);
    }
  }
  const maxEntropy = Math.log(normalized.length);
  const diversityIndex = Math.round((shannon / maxEntropy) * 100);

  return {
    generation,
    bins: normalized,
    branches,
    meanTrait: Number(meanTrait.toFixed(2)),
    diversityIndex,
  };
}

export function stepEvolutionPopulation(
  state: EvolutionState,
  params: EvolutionParams
): EvolutionState {
  const pressure = Math.max(0, Math.min(100, params.selectionPressure)) / 100;
  const mutation = Math.max(1, Math.min(30, params.mutationRate)) / 100;
  const target = Math.max(0, Math.min(10, params.targetTrait));
  const nextBins = new Array<number>(state.bins.length).fill(0);

  // 1. Fitness weighting
  const afterSelection = state.bins.map((count, binIdx) => {
    let fitness = 1;
    if (params.geographicIsolation) {
      // Disruptive bimodal selection: favors two diverging niches (left niche near 1.5, right niche near 8.5)
      const distLeft = Math.abs(binIdx - 1.5);
      const distRight = Math.abs(binIdx - 8.5);
      const bestDist = Math.min(distLeft, distRight);
      // Penalty in middle valley when isolated
      const valleyPenalty = binIdx >= 4 && binIdx <= 6 ? 0.55 * pressure : 0;
      fitness = Math.max(0.08, 1 + pressure * (1.2 - bestDist * 0.25) - valleyPenalty);
    } else {
      const dist = Math.abs(binIdx - target);
      fitness = Math.max(0.08, 1 + pressure * (1.15 - dist * 0.22));
    }
    return count * fitness;
  });

  // 2. Mutation spread to adjacent bins (blocked across center barrier if geographic isolation is on)
  for (let i = 0; i < afterSelection.length; i++) {
    const base = afterSelection[i];
    const stay = base * (1 - mutation);
    const spread = (base * mutation) / 2;
    nextBins[i] += stay;

    const leftIdx = i - 1;
    const rightIdx = i + 1;
    const crossBarrierLeft = params.geographicIsolation && i === 5 && leftIdx === 4;
    const crossBarrierRight = params.geographicIsolation && i === 5 && rightIdx === 6;

    if (leftIdx >= 0 && !crossBarrierLeft) {
      nextBins[leftIdx] += spread;
    } else {
      nextBins[i] += spread;
    }

    if (rightIdx < afterSelection.length && !crossBarrierRight) {
      nextBins[rightIdx] += spread;
    } else {
      nextBins[i] += spread;
    }
  }

  // Detect bimodal speciation branching
  const leftMass = nextBins.slice(0, 4).reduce((s, v) => s + v, 0);
  const midMass = nextBins.slice(4, 7).reduce((s, v) => s + v, 0);
  const rightMass = nextBins.slice(7).reduce((s, v) => s + v, 0);
  const totalMass = leftMass + midMass + rightMass || 1;
  const isSplit =
    params.geographicIsolation &&
    leftMass / totalMass > 0.28 &&
    rightMass / totalMass > 0.28 &&
    midMass / totalMass < 0.28;

  const branches = isSplit ? Math.min(4, Math.max(2, state.branches + (state.generation % 4 === 0 ? 1 : 0))) : 1;

  return computeEvolutionStats(state.generation + 1, nextBins, branches);
}

/**
 * Pure chemistry model: classifies chemical bond character by Pauling ΔEN and evaluates thermal stability.
 */
export function classifyChemicalBond(
  deltaEN: number,
  temperatureK: number,
  bondEnergyKj: number
): ChemicalBondAnalysis {
  const clampedEN = Math.max(0, Math.min(3.5, deltaEN));
  const clampedTemp = Math.max(100, Math.min(3000, temperatureK));
  const safeBondEnergy = Math.max(50, bondEnergyKj);

  let bondType: ChemicalBondAnalysis['bondType'] = 'nonpolar_covalent';
  let bondTypeLabel = '非极性共价键';
  let electronBehavior = '双方对电子引力接近，价电子在两核之间对称共享。';

  if (clampedEN >= 1.7) {
    bondType = 'ionic';
    bondTypeLabel = '离子键';
    electronBehavior = '电负性悬殊，电子几乎完全转移至强势原子，形成正负离子静电晶格。';
  } else if (clampedEN >= 0.4) {
    bondType = 'polar_covalent';
    bondTypeLabel = '极性共价键';
    electronBehavior = '电子对仍被共享，但显著偏向电负性更高一侧，产生分子极性与偶极引力。';
  }

  // Effective thermal agitation ratio relative to bond dissociation threshold
  const dissociationTempK = safeBondEnergy * 2.85;
  const thermalRatio = Number((clampedTemp / dissociationTempK).toFixed(2));

  let stateCode: ChemicalBondAnalysis['stateCode'] = 'stable';
  let stateLabel: ChemicalBondAnalysis['stateLabel'] = '稳态成键';
  let socialParallel = '高信任稳态：共享收益远高于内耗成本，个体紧密结合为新整体。';

  if (thermalRatio >= 1.0) {
    stateCode = 'dissociated';
    stateLabel = '键裂解离';
    socialParallel = '社会解离相变：热噪声/摩擦能量突破制度键能，大共同体瓦解为游离碎片。';
  } else if (thermalRatio >= 0.65) {
    stateCode = 'excited';
    stateLabel = '热振激活';
    socialParallel = '临界重组窗口：原有键合剧烈震荡，系统随时可能打破旧结构并与其他单元重组。';
  }

  return {
    bondType,
    bondTypeLabel,
    electronBehavior,
    thermalRatio,
    stateLabel,
    stateCode,
    socialParallel,
  };
}

/**
 * Pure social cohesion & historical unification/fragmentation dynamics model.
 */
export function computeSocialCohesionMetrics(
  commEfficiency: number, // 10..100
  resourceEquity: number, // 10..100
  externalPressure: number // 0..100
): SocialCohesionMetrics {
  const comm = Math.max(0, Math.min(100, commEfficiency));
  const equity = Math.max(0, Math.min(100, resourceEquity));
  const ext = Math.max(0, Math.min(100, externalPressure));

  // Moderate external pressure boosts rallying cohesion (inverted U), extreme shock breaks institutions
  const pressureEffect = ext <= 50 ? ext * 0.28 : 14 - (ext - 50) * 0.65;
  const rawScore = comm * 0.46 + equity * 0.48 + pressureEffect;
  const cohesionIndex = Math.max(0, Math.min(100, Math.round(rawScore)));

  if (cohesionIndex >= 68) {
    return {
      cohesionIndex,
      phaseCode: 'unified',
      phaseLabel: '高度凝聚 · 大一统态',
      clusterCount: 1,
      historicalParallel: '类似秦汉郡县或盛唐气象：驿道畅通、税赋尚均，广袤领土凝聚为统一秩序。',
      chemistryParallel: '对应低温晶格态：结合能主导，局部扰动迅速被整体晶格吸收。',
    };
  }

  if (cohesionIndex >= 38) {
    return {
      cohesionIndex,
      phaseCode: 'federated',
      phaseLabel: '弹性均衡 · 城邦联邦态',
      clusterCount: 3,
      historicalParallel: '类似春秋列国、希腊城邦或汉萨同盟：多中心并立竞争，文化创新活跃但易生博弈。',
      chemistryParallel: '对应液态流动相：局部短程有序（子社群紧密），宏观可自由重组流动。',
    };
  }

  return {
    cohesionIndex,
    phaseCode: 'fragmented',
    phaseLabel: '离散失范 · 割据裂变态',
    clusterCount: 7,
    historicalParallel: '类似西罗马解体、五代十国或王朝末世：信息阻塞与兼并失衡叠加，共同体碎裂为割据孤岛。',
    chemistryParallel: '对应高温气态解离：离散熵压倒结合能，单元各自为战直至能量耗散后重新凝聚。',
  };
}

// --- Firestore Encoding & Validation Synchronicity (Matches firebase-blueprint.json) ---

export function encodeBridgeTerm(bridge: CrossBridge): string {
  const cleanDiscipline = VALID_DISCIPLINES.includes(bridge.discipline) ? bridge.discipline : 'systems';
  const cleanConcept = bridge.targetConcept.replace(/::/g, ' ').trim().slice(0, 60);
  const cleanMech = bridge.mechanism.replace(/::/g, ' ').trim().slice(0, 200);
  return `${cleanDiscipline}::${cleanConcept}::${cleanMech}`.slice(0, 295);
}

export function decodeBridgeTerm(encoded: string): CrossBridge {
  const parts = encoded.split('::');
  const rawDisc = parts[0] as DisciplineId;
  const discipline: DisciplineId = VALID_DISCIPLINES.includes(rawDisc) ? rawDisc : 'systems';
  return {
    discipline,
    targetConcept: parts[1] ?? encoded,
    mechanism: parts[2] ?? '',
  };
}

export function encodeMilestone(m: HistoryMilestone): string {
  const era = m.era.replace(/::/g, ' ').trim().slice(0, 40);
  const event = m.event.replace(/::/g, ' ').trim().slice(0, 240);
  return `${era}::${event}`.slice(0, 295);
}

export function decodeMilestone(encoded: string): HistoryMilestone {
  const parts = encoded.split('::');
  return {
    era: parts[0] ?? '',
    event: parts[1] ?? encoded,
  };
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (!cleaned) {
    return `card-${Date.now()}`;
  }
  return cleaned.slice(0, 80);
}

export interface SanitizedFirestoreCard {
  id: string;
  ownerId: string;
  title: string;
  englishName: string;
  discipline: DisciplineId;
  motif: MotifId;
  coreIntuition: string;
  visualSummary: string;
  diagramSteps: string[];
  bridgeTerms: string[];
  historyMilestones: string[];
  personalNote: string;
  mastery: MasteryStatus;
  isCustom: boolean;
}

/**
 * Guarantees every outgoing Firestore mutation strictly matches firebase-blueprint.json & firestore.rules.
 */
export function sanitizeCardForFirestore(
  card: ConceptCard,
  ownerId: string
): SanitizedFirestoreCard {
  const id = sanitizeId(card.id);
  const safeOwnerId = sanitizeId(ownerId);
  const title = card.title.trim().slice(0, 80) || '未命名概念';
  const englishName = (card.englishName ?? '').trim().slice(0, 100);
  const discipline: DisciplineId = VALID_DISCIPLINES.includes(card.discipline)
    ? card.discipline
    : 'systems';
  const motif: MotifId = VALID_MOTIFS.includes(card.motif) ? card.motif : 'aggregation';
  const coreIntuition = card.coreIntuition.trim().slice(0, 600) || '跨学科核心概念';
  const visualSummary = (card.visualSummary ?? '').trim().slice(0, 400);
  const diagramSteps = (card.diagramSteps ?? [])
    .map((s) => String(s).trim().slice(0, 290))
    .filter(Boolean)
    .slice(0, 8);
  const bridgeTerms = (card.bridges ?? []).slice(0, 6).map(encodeBridgeTerm);
  const historyMilestones = (card.historyMilestones ?? []).slice(0, 6).map(encodeMilestone);
  const personalNote = (card.personalNote ?? '').slice(0, 1500);
  const mastery: MasteryStatus = VALID_MASTERY.includes(card.mastery) ? card.mastery : 'learning';

  return {
    id,
    ownerId: safeOwnerId,
    title,
    englishName,
    discipline,
    motif,
    coreIntuition,
    visualSummary,
    diagramSteps,
    bridgeTerms,
    historyMilestones,
    personalNote,
    mastery,
    isCustom: Boolean(card.isCustom),
  };
}
