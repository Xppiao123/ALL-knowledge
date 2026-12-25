export type DisciplineId =
  | 'biology'
  | 'chemistry'
  | 'sociology'
  | 'history'
  | 'systems';

export type MotifId =
  | 'aggregation'
  | 'evolution'
  | 'equilibrium'
  | 'diffusion';

export type MasteryStatus = 'learning' | 'mastered' | 'review';

export type ActiveView = 'graph' | 'simulations' | 'history' | 'cards';

export type SimulationId = 'evolution' | 'chemistry' | 'society';

export interface CrossBridge {
  discipline: DisciplineId;
  targetConcept: string;
  targetId?: string;
  mechanism: string;
}

export interface HistoryMilestone {
  era: string;
  event: string;
}

export interface ConceptCard {
  id: string;
  title: string;
  englishName: string;
  discipline: DisciplineId;
  motif: MotifId;
  coreIntuition: string;
  visualSummary: string;
  diagramSteps: string[];
  bridges: CrossBridge[];
  historyMilestones: HistoryMilestone[];
  relatedIds: string[];
  simulationId?: SimulationId;
  /** Normalized 0..100 coordinates on the concept constellation canvas */
  pos: { x: number; y: number };
  personalNote: string;
  mastery: MasteryStatus;
  isCustom: boolean;
  savedInCloud?: boolean;
}

export interface GraphEdge {
  source: string;
  target: string;
  relationLabel: string;
  motif: MotifId;
}

export interface DisciplineMeta {
  id: DisciplineId;
  label: string;
  english: string;
  color: string;
  softBg: string;
  borderColor: string;
  illustration?: string;
}

export interface MotifMeta {
  id: MotifId;
  label: string;
  subtitle: string;
  formulaHint: string;
}

export interface HistoricalTrackEvent {
  year: string;
  title: string;
  note: string;
}

export interface HistoricalTrackItem {
  discipline: Exclude<DisciplineId, 'systems'>;
  headline: string;
  detail: string;
  conceptId: string;
  events?: HistoricalTrackEvent[];
}

export interface HistoricalEra {
  id: string;
  period: string;
  title: string;
  dominantMotif: MotifId;
  summary: string;
  tracks: HistoricalTrackItem[];
}

export interface EvolutionState {
  generation: number;
  /** 11 trait bins from 0 (slender/generalist) to 10 (heavy/specialized) */
  bins: number[];
  branches: number;
  meanTrait: number;
  diversityIndex: number;
}

export interface EvolutionParams {
  selectionPressure: number; // 0..100
  targetTrait: number; // 0..10
  mutationRate: number; // 1..30
  geographicIsolation: boolean;
}

export interface ChemicalBondAnalysis {
  bondType: 'nonpolar_covalent' | 'polar_covalent' | 'ionic';
  bondTypeLabel: string;
  electronBehavior: string;
  thermalRatio: number; // 0..1.5+
  stateLabel: '稳态成键' | '热振激活' | '键裂解离';
  stateCode: 'stable' | 'excited' | 'dissociated';
  socialParallel: string;
}

export interface SocialCohesionMetrics {
  cohesionIndex: number; // 0..100
  phaseCode: 'unified' | 'federated' | 'fragmented';
  phaseLabel: '高度凝聚 · 大一统态' | '弹性均衡 · 城邦联邦态' | '离散失范 · 割据裂变态';
  clusterCount: number;
  historicalParallel: string;
  chemistryParallel: string;
}
