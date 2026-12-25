import {
  ConceptCard,
  DisciplineId,
  DisciplineMeta,
  GraphEdge,
  MotifId,
  MotifMeta,
} from '../types/atlas';
import { BIOLOGY_SPECS, hydrateDisciplineConcepts } from './conceptsBiology';
import { CHEMISTRY_SPECS } from './conceptsChemistry';
import { SOCIOLOGY_SPECS } from './conceptsSociology';
import { HISTORY_SPECS } from './conceptsHistory';
import { SYSTEMS_SPECS } from './conceptsSystems';

export { HISTORICAL_ERAS } from './historicalCatalog';

export const DISCIPLINE_META: Record<DisciplineId, DisciplineMeta> = {
  biology: {
    id: 'biology',
    label: '生物学',
    english: 'Biology',
    color: '#059669',
    softBg: '#ECFDF5',
    borderColor: '#A7F3D0',
    illustration: '/src/assets/images/atlas_evolution_tree_1798179247450.jpg',
  },
  chemistry: {
    id: 'chemistry',
    label: '化学',
    english: 'Chemistry',
    color: '#0284C7',
    softBg: '#F0F9FF',
    borderColor: '#BAE6FD',
    illustration: '/src/assets/images/atlas_molecular_bonds_1798179247046.jpg',
  },
  sociology: {
    id: 'sociology',
    label: '社会学',
    english: 'Sociology',
    color: '#B45309',
    softBg: '#FFFBEB',
    borderColor: '#FDE68A',
    illustration: '/src/assets/images/atlas_social_cohesion_1798179248204.jpg',
  },
  history: {
    id: 'history',
    label: '历史学',
    english: 'History',
    color: '#9F1239',
    softBg: '#FFF1F2',
    borderColor: '#FECDD3',
    illustration: '/src/assets/images/atlas_history_strata_1798179248475.jpg',
  },
  systems: {
    id: 'systems',
    label: '系统科学',
    english: 'Systems',
    color: '#4338CA',
    softBg: '#EEF2FF',
    borderColor: '#C7D2FE',
  },
};

export const MOTIF_META: Record<MotifId, MotifMeta> = {
  aggregation: {
    id: 'aggregation',
    label: '聚合与分化',
    subtitle: '个体如何结合成整体，又在何种张力下裂解重组',
    formulaHint: 'ΔG = ΔH − TΔS',
  },
  evolution: {
    id: 'evolution',
    label: '演化与选择',
    subtitle: '变异在环境筛选中保留优势路径并不断分叉',
    formulaHint: 'Δp = s · p(1 − p)',
  },
  equilibrium: {
    id: 'equilibrium',
    label: '平衡与振荡',
    subtitle: '正负反馈相互牵制，系统在稳态与相变间摆动',
    formulaHint: 'A + B ⇌ AB',
  },
  diffusion: {
    id: 'diffusion',
    label: '扩散与网络',
    subtitle: '物质、制度与观念沿梯度与节点网络向外传播',
    formulaHint: 'J = −D · (∂C / ∂x)',
  },
};

const BIO_CONCEPTS = hydrateDisciplineConcepts('biology', BIOLOGY_SPECS, 0);
const CHEM_CONCEPTS = hydrateDisciplineConcepts('chemistry', CHEMISTRY_SPECS, 1);
const SOC_CONCEPTS = hydrateDisciplineConcepts('sociology', SOCIOLOGY_SPECS, 2);
const HIST_CONCEPTS = hydrateDisciplineConcepts('history', HISTORY_SPECS, 3);
const SYS_CONCEPTS = hydrateDisciplineConcepts('systems', SYSTEMS_SPECS, 4);

export const SEED_CONCEPTS: ConceptCard[] = [
  ...BIO_CONCEPTS,
  ...CHEM_CONCEPTS,
  ...SOC_CONCEPTS,
  ...HIST_CONCEPTS,
  ...SYS_CONCEPTS,
];

function buildSeedEdges(concepts: ConceptCard[]): GraphEdge[] {
  const byId = new Map<string, ConceptCard>(concepts.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const edges: GraphEdge[] = [];

  const addEdge = (source: string, target: string, relationLabel: string, motif: MotifId) => {
    if (!byId.has(source) || !byId.has(target) || source === target) return;
    const key = source < target ? `${source}::${target}` : `${target}::${source}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ source, target, relationLabel, motif });
  };

  // 1. Primary cross-disciplinary bridge edges declared by each concept
  for (const card of concepts) {
    for (const bridge of card.bridges) {
      if (bridge.targetId && byId.has(bridge.targetId)) {
        const shortLabel = bridge.mechanism.slice(0, 14).replace(/[，。；：、]+$/, '');
        addEdge(card.id, bridge.targetId, shortLabel || '跨学科同构', card.motif);
      }
    }
  }

  // 2. Ensure every discipline's concepts also link cleanly to their discipline anchor hub
  //    so all 200 nodes belong to a single connected graph with fast BFS pathfinding.
  const hubsByDiscipline: Record<DisciplineId, string> = {
    biology: 'natural-selection',
    chemistry: 'covalent-bonding',
    sociology: 'social-cohesion',
    history: 'dynastic-cycle',
    systems: 'negative-feedback',
  };

  // Guarantee fallback if a hub ID differs slightly
  for (const disc of Object.keys(hubsByDiscipline) as DisciplineId[]) {
    if (!byId.has(hubsByDiscipline[disc])) {
      const firstOfDisc = concepts.find((c) => c.discipline === disc);
      if (firstOfDisc) hubsByDiscipline[disc] = firstOfDisc.id;
    }
  }

  // Connect any low-degree node (< 2 edges) to its discipline hub and a same-motif cross-discipline peer
  const degree = new Map<string, number>();
  for (const e of edges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }

  const motifAnchors: Record<MotifId, string[]> = {
    aggregation: [],
    evolution: [],
    equilibrium: [],
    diffusion: [],
  };
  for (const card of concepts) {
    if (motifAnchors[card.motif].length < 5) {
      motifAnchors[card.motif].push(card.id);
    }
  }

  for (const card of concepts) {
    const deg = degree.get(card.id) ?? 0;
    const discHub = hubsByDiscipline[card.discipline];
    if (deg < 2 && discHub && discHub !== card.id) {
      addEdge(card.id, discHub, '学科脉络关联', card.motif);
      degree.set(card.id, (degree.get(card.id) ?? 0) + 1);
    }
    if ((degree.get(card.id) ?? 0) < 2) {
      const peer = motifAnchors[card.motif].find((pid) => {
        const pCard = byId.get(pid);
        return pCard && pCard.discipline !== card.discipline;
      });
      if (peer) {
        addEdge(card.id, peer, `${MOTIF_META[card.motif].label}同构`, card.motif);
      }
    }
  }

  return edges;
}

export const SEED_EDGES: GraphEdge[] = buildSeedEdges(SEED_CONCEPTS);
