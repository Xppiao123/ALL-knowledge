import test from 'node:test';
import assert from 'node:assert/strict';
import { HISTORICAL_ERAS, SEED_CONCEPTS, SEED_EDGES } from '../data/seedConcepts';
import {
  EVOLUTION_CASES,
  MOLECULE_PRESETS,
  SOCIAL_SCENARIOS,
} from '../data/simulationCatalog';
import {
  buildFocusedConstellation,
  classifyChemicalBond,
  computeSocialCohesionMetrics,
  createInitialEvolutionState,
  decodeBridgeTerm,
  decodeMilestone,
  encodeBridgeTerm,
  encodeMilestone,
  filterConcepts,
  findCrossDisciplinaryPath,
  sanitizeCardForFirestore,
  sanitizeId,
  stepEvolutionPopulation,
} from './knowledgeLogic';
import {
  buildAtlasJson,
  buildAtlasMarkdown,
  buildCardsCsv,
} from './exportAtlas';

test('SEED_CONCEPTS contains exactly 200 unique authentic cross-disciplinary concepts (40 per discipline)', () => {
  assert.equal(SEED_CONCEPTS.length, 200);
  const ids = new Set(SEED_CONCEPTS.map((c) => c.id));
  assert.equal(ids.size, 200, 'All 200 concept IDs must be unique');

  const counts = new Map<string, number>();
  for (const c of SEED_CONCEPTS) {
    counts.set(c.discipline, (counts.get(c.discipline) ?? 0) + 1);
  }
  assert.equal(counts.get('biology'), 40);
  assert.equal(counts.get('chemistry'), 40);
  assert.equal(counts.get('sociology'), 40);
  assert.equal(counts.get('history'), 40);
  assert.equal(counts.get('systems'), 40);
});

test('Simulation and Historical catalogs contain rich expanded object counts with valid concept links', () => {
  assert.equal(EVOLUTION_CASES.length, 40);
  assert.equal(MOLECULE_PRESETS.length, 50);
  assert.equal(SOCIAL_SCENARIOS.length, 40);
  assert.equal(HISTORICAL_ERAS.length, 8);

  const totalHistoricalEvents = HISTORICAL_ERAS.reduce(
    (sum, era) => sum + era.tracks.reduce((tSum, tr) => tSum + (tr.events?.length ?? 0), 0),
    0
  );
  assert.ok(totalHistoricalEvents >= 80, `Expected >= 80 historical events, got ${totalHistoricalEvents}`);

  // Verify every conceptId referenced by simulations & history exists in the 200-concept atlas
  const validIds = new Set(SEED_CONCEPTS.map((c) => c.id));
  const missing: string[] = [];
  for (const e of EVOLUTION_CASES) {
    if (!validIds.has(e.conceptId)) missing.push(`evolution:${e.id}->${e.conceptId}`);
  }
  for (const m of MOLECULE_PRESETS) {
    if (!validIds.has(m.conceptId)) missing.push(`molecule:${m.id}->${m.conceptId}`);
  }
  for (const s of SOCIAL_SCENARIOS) {
    if (!validIds.has(s.conceptId)) missing.push(`social:${s.id}->${s.conceptId}`);
  }
  for (const era of HISTORICAL_ERAS) {
    for (const track of era.tracks) {
      if (!validIds.has(track.conceptId)) missing.push(`history:${era.id}:${track.discipline}->${track.conceptId}`);
    }
  }
  assert.deepEqual(missing, [], `Broken conceptId references: ${missing.join(', ')}`);
});

test('filterConcepts filters by discipline, motif, mastery, and search query', () => {
  const chemOnly = filterConcepts(SEED_CONCEPTS, { discipline: 'chemistry', motif: 'all' });
  assert.equal(chemOnly.length, 40);
  assert.ok(chemOnly.every((c) => c.discipline === 'chemistry'));

  const aggregationOnly = filterConcepts(SEED_CONCEPTS, { discipline: 'all', motif: 'aggregation' });
  assert.ok(aggregationOnly.length >= 25);
  assert.ok(aggregationOnly.every((c) => c.motif === 'aggregation'));

  const searchResult = filterConcepts(SEED_CONCEPTS, {
    discipline: 'all',
    motif: 'all',
    searchQuery: '达尔文',
  });
  assert.ok(searchResult.some((c) => c.id === 'natural-selection'));
});

test('findCrossDisciplinaryPath connects Biology to History across the 200-node graph', () => {
  const path = findCrossDisciplinaryPath(SEED_EDGES, 'natural-selection', 'dynastic-cycle');
  assert.equal(path[0], 'natural-selection');
  assert.equal(path[path.length - 1], 'dynastic-cycle');
  assert.ok(path.length >= 2 && path.length <= 6);

  const sameNode = findCrossDisciplinaryPath(SEED_EDGES, 'natural-selection', 'natural-selection');
  assert.deepEqual(sameNode, ['natural-selection']);
});

test('buildFocusedConstellation centers active node at (50, 50) with bounded radial neighbors', () => {
  const constellation = buildFocusedConstellation(SEED_CONCEPTS, SEED_EDGES, 'natural-selection', 14);
  assert.equal(constellation.nodes[0].card.id, 'natural-selection');
  assert.equal(constellation.nodes[0].x, 50);
  assert.equal(constellation.nodes[0].y, 50);
  assert.equal(constellation.nodes.length, 15);
  assert.ok(constellation.edges.length >= 3);
});

test('stepEvolutionPopulation shifts mean trait toward directional target', () => {
  let state = createInitialEvolutionState();
  const initialMean = state.meanTrait;
  for (let i = 0; i < 8; i++) {
    state = stepEvolutionPopulation(state, {
      selectionPressure: 85,
      targetTrait: 9,
      mutationRate: 10,
      geographicIsolation: false,
    });
  }
  assert.equal(state.generation, 8);
  assert.ok(state.meanTrait > initialMean + 1.5, `Expected mean trait to shift upward, got ${state.meanTrait}`);
});

test('stepEvolutionPopulation splits population into branches under geographic isolation', () => {
  let state = createInitialEvolutionState();
  for (let i = 0; i < 12; i++) {
    state = stepEvolutionPopulation(state, {
      selectionPressure: 90,
      targetTrait: 5,
      mutationRate: 8,
      geographicIsolation: true,
    });
  }
  assert.ok(state.branches >= 2, `Expected speciation branching >= 2, got ${state.branches}`);
});

test('classifyChemicalBond identifies covalent vs polar vs ionic and thermal dissociation', () => {
  const nonpolar = classifyChemicalBond(0.2, 300, 400);
  assert.equal(nonpolar.bondType, 'nonpolar_covalent');
  assert.equal(nonpolar.stateCode, 'stable');

  const polar = classifyChemicalBond(1.2, 900, 460);
  assert.equal(polar.bondType, 'polar_covalent');
  assert.equal(polar.stateCode, 'excited');

  const ionicHot = classifyChemicalBond(2.3, 1600, 410);
  assert.equal(ionicHot.bondType, 'ionic');
  assert.equal(ionicHot.stateCode, 'dissociated');
});

test('computeSocialCohesionMetrics transitions across unified, federated, and fragmented phases', () => {
  const unified = computeSocialCohesionMetrics(90, 85, 30);
  assert.equal(unified.phaseCode, 'unified');
  assert.equal(unified.clusterCount, 1);

  const federated = computeSocialCohesionMetrics(55, 55, 20);
  assert.equal(federated.phaseCode, 'federated');
  assert.equal(federated.clusterCount, 3);

  const fragmented = computeSocialCohesionMetrics(20, 20, 90);
  assert.equal(fragmented.phaseCode, 'fragmented');
  assert.equal(fragmented.clusterCount, 7);
});

test('sanitizeCardForFirestore enforces schema bounds, ID regex, and lossless bridge/milestone encoding', () => {
  const dirtyCard = {
    ...SEED_CONCEPTS[0],
    id: 'bad id / with spaces!!',
    title: 'A'.repeat(120),
    personalNote: 'N'.repeat(2000),
    diagramSteps: Array.from({ length: 12 }, (_, i) => `Step ${i}`),
  };

  const sanitized = sanitizeCardForFirestore(dirtyCard, 'user_123');
  assert.match(sanitized.id, /^[a-zA-Z0-9_\-]+$/);
  assert.ok(sanitized.id.length <= 80);
  assert.equal(sanitized.title.length, 80);
  assert.equal(sanitized.personalNote.length, 1500);
  assert.equal(sanitized.diagramSteps.length, 8);
  assert.equal(sanitized.ownerId, 'user_123');

  const bridgeEncoded = encodeBridgeTerm({
    discipline: 'chemistry',
    targetConcept: '共价键',
    mechanism: '电子共享降低体系能量',
  });
  const bridgeDecoded = decodeBridgeTerm(bridgeEncoded);
  assert.equal(bridgeDecoded.discipline, 'chemistry');
  assert.equal(bridgeDecoded.targetConcept, '共价键');
  assert.equal(bridgeDecoded.mechanism, '电子共享降低体系能量');

  const milestoneEncoded = encodeMilestone({ era: '1859年', event: '《物种起源》出版' });
  const milestoneDecoded = decodeMilestone(milestoneEncoded);
  assert.equal(milestoneDecoded.era, '1859年');
  assert.equal(milestoneDecoded.event, '《物种起源》出版');

  assert.match(sanitizeId('   '), /^card-\d+$/);
});

test('exportAtlas generates complete Markdown handbook, UTF-8 BOM CSV, and JSON backup', () => {
  const csv = buildCardsCsv(SEED_CONCEPTS);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV should start with UTF-8 BOM for Excel compatibility');
  const csvLines = csv.trim().split('\n');
  assert.equal(csvLines.length, 201, 'CSV should have 1 header row + 200 concept rows');

  const md = buildAtlasMarkdown({
    concepts: SEED_CONCEPTS,
    eras: HISTORICAL_ERAS,
    evoCases: EVOLUTION_CASES,
    molecules: MOLECULE_PRESETS,
    socialScenarios: SOCIAL_SCENARIOS,
    includeExtras: true,
  });
  assert.ok(md.includes('共收录 200 个跨学科概念'));
  assert.ok(md.includes('跨学科历史同步脉络（8 大纪元）'));
  assert.ok(md.includes('生物演化案例（40 项）'));
  assert.ok(md.includes('化学化合物与材料（50 项）'));
  assert.ok(md.includes('历史与社会聚散样本（40 项）'));

  const jsonStr = buildAtlasJson({
    concepts: SEED_CONCEPTS,
    eras: HISTORICAL_ERAS,
    evoCases: EVOLUTION_CASES,
    molecules: MOLECULE_PRESETS,
    socialScenarios: SOCIAL_SCENARIOS,
    includeExtras: true,
  });
  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.counts.concepts, 200);
  assert.equal(parsed.counts.historicalEras, 8);
  assert.equal(parsed.counts.molecules, 50);
});
