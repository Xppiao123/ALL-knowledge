import { DISCIPLINE_META, MOTIF_META } from '../data/seedConcepts';
import {
  EvolutionCasePreset,
  MoleculePreset,
  SocialScenarioPreset,
} from '../data/simulationCatalog';
import { ConceptCard, DisciplineId, HistoricalEra, MasteryStatus } from '../types/atlas';

const MASTERY_CN: Record<MasteryStatus, string> = {
  learning: '探索中',
  mastered: '已贯通',
  review: '待复习',
};

const DISCIPLINE_ORDER: DisciplineId[] = [
  'biology',
  'chemistry',
  'sociology',
  'history',
  'systems',
];

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (/[",\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Generates an Excel/Anki/Notion-ready UTF-8 BOM CSV of concept cards.
 */
export function buildCardsCsv(concepts: ConceptCard[]): string {
  const headers = [
    '编号',
    '术语名称',
    '英文名称',
    '所属学科',
    '底层母题',
    '掌握状态',
    '核心直觉',
    '视觉图解',
    '关键步骤',
    '跨学科同构桥梁',
    '历史脉络',
    '个人笔记',
  ];

  const rows = concepts.map((card) => {
    const disc = DISCIPLINE_META[card.discipline]?.label ?? card.discipline;
    const motif = MOTIF_META[card.motif]?.label ?? card.motif;
    const mastery = MASTERY_CN[card.mastery] ?? card.mastery;
    const steps = card.diagramSteps.join(' -> ');
    const bridges = card.bridges
      .map((b) => `[${DISCIPLINE_META[b.discipline]?.label ?? b.discipline}] ${b.targetConcept}：${b.mechanism}`)
      .join(' | ');
    const milestones = card.historyMilestones
      .map((m) => `${m.era} ${m.event}`)
      .join(' | ');

    return [
      card.id,
      card.title,
      card.englishName,
      disc,
      motif,
      mastery,
      card.coreIntuition,
      card.visualSummary,
      steps,
      bridges,
      milestones,
      card.personalNote,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  // Prepend UTF-8 BOM so Microsoft Excel / WPS opens Chinese characters cleanly
  return `\uFEFF${headers.map(escapeCsvCell).join(',')}\n${rows.join('\n')}`;
}

/**
 * Generates a structured Chinese Markdown handbook of the knowledge atlas.
 */
export function buildAtlasMarkdown(options: {
  concepts: ConceptCard[];
  eras?: HistoricalEra[];
  evoCases?: EvolutionCasePreset[];
  molecules?: MoleculePreset[];
  socialScenarios?: SocialScenarioPreset[];
  includeExtras?: boolean;
}): string {
  const {
    concepts,
    eras = [],
    evoCases = [],
    molecules = [],
    socialScenarios = [],
    includeExtras = true,
  } = options;

  const lines: string[] = [
    '# 万象图谱 · 跨学科视觉学习手册',
    '',
    `> 导出时间：${new Date().toISOString().slice(0, 10)} · 共收录 ${concepts.length} 个跨学科概念`,
    '',
  ];

  for (const discId of DISCIPLINE_ORDER) {
    const group = concepts.filter((c) => c.discipline === discId);
    if (group.length === 0) continue;
    const meta = DISCIPLINE_META[discId];
    lines.push(`## ${meta.label} (${meta.english}) · ${group.length} 项`, '');

    for (const card of group) {
      const motifLabel = MOTIF_META[card.motif]?.label ?? card.motif;
      lines.push(`### ${card.title}${card.englishName ? `（${card.englishName}）` : ''}`);
      lines.push(`- **底层母题**：${motifLabel} · **状态**：${MASTERY_CN[card.mastery]}`);
      lines.push(`- **核心直觉**：${card.coreIntuition}`);
      if (card.visualSummary) {
        lines.push(`- **视觉画面**：${card.visualSummary}`);
      }
      if (card.diagramSteps.length > 0) {
        lines.push(`- **演进结构**：${card.diagramSteps.join(' → ')}`);
      }
      if (card.bridges.length > 0) {
        lines.push('- **跨学科同构**：');
        for (const b of card.bridges) {
          const bDisc = DISCIPLINE_META[b.discipline]?.label ?? b.discipline;
          lines.push(`  - [${bDisc}] ${b.targetConcept}：${b.mechanism}`);
        }
      }
      if (card.historyMilestones.length > 0) {
        lines.push(
          `- **历史坐标**：${card.historyMilestones.map((m) => `${m.era} ${m.event}`).join('；')}`
        );
      }
      if (card.personalNote.trim()) {
        lines.push(`- **我的笔记**：${card.personalNote.trim()}`);
      }
      lines.push('');
    }
  }

  if (includeExtras && eras.length > 0) {
    lines.push(`## 跨学科历史同步脉络（${eras.length} 大纪元）`, '');
    for (const era of eras) {
      lines.push(`### ${era.period} · ${era.title}`);
      lines.push(era.summary, '');
      for (const track of era.tracks) {
        const disc = DISCIPLINE_META[track.discipline]?.label ?? track.discipline;
        lines.push(`- **${disc}｜${track.headline}**：${track.detail}`);
        for (const ev of track.events ?? []) {
          lines.push(`  - \`${ev.year}\` ${ev.title} — ${ev.note}`);
        }
      }
      lines.push('');
    }
  }

  if (includeExtras && (evoCases.length > 0 || molecules.length > 0 || socialScenarios.length > 0)) {
    lines.push('## 动态模型实验室样本目录', '');
    if (evoCases.length > 0) {
      lines.push(`### 生物演化案例（${evoCases.length} 项）`);
      for (const e of evoCases) {
        lines.push(`- **${e.name}**（${e.region} · ${e.category}）：${e.summary}`);
      }
      lines.push('');
    }
    if (molecules.length > 0) {
      lines.push(`### 化学化合物与材料（${molecules.length} 项）`);
      for (const m of molecules) {
        lines.push(
          `- **${m.formula} ${m.name}**（${m.category} · ΔEN=${m.deltaEN} · 键能 ${m.bondEnergyKj} kJ/mol）：${m.realWorldUse}`
        );
      }
      lines.push('');
    }
    if (socialScenarios.length > 0) {
      lines.push(`### 历史与社会聚散样本（${socialScenarios.length} 项）`);
      for (const s of socialScenarios) {
        lines.push(`- **${s.name}**（${s.era} · ${s.region}）：${s.summary}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

/**
 * Generates a full structured JSON export payload.
 */
export function buildAtlasJson(options: {
  concepts: ConceptCard[];
  eras?: HistoricalEra[];
  evoCases?: EvolutionCasePreset[];
  molecules?: MoleculePreset[];
  socialScenarios?: SocialScenarioPreset[];
  includeExtras?: boolean;
}): string {
  const {
    concepts,
    eras = [],
    evoCases = [],
    molecules = [],
    socialScenarios = [],
    includeExtras = true,
  } = options;

  const payload = {
    app: '万象图谱 · Polymath Atlas',
    exportedAt: new Date().toISOString(),
    counts: {
      concepts: concepts.length,
      historicalEras: includeExtras ? eras.length : 0,
      evolutionCases: includeExtras ? evoCases.length : 0,
      molecules: includeExtras ? molecules.length : 0,
      socialScenarios: includeExtras ? socialScenarios.length : 0,
    },
    concepts,
    ...(includeExtras
      ? {
          historicalEras: eras,
          simulations: {
            evolutionCases: evoCases,
            molecules,
            socialScenarios,
          },
        }
      : {}),
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Triggers a clean browser file download using Blob + ObjectURL.
 */
export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
