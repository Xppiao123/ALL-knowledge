import React, { useEffect, useMemo, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  LogOut,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { DISCIPLINE_META, HISTORICAL_ERAS, MOTIF_META } from '../data/seedConcepts';
import {
  EVOLUTION_CASES,
  MOLECULE_PRESETS,
  SOCIAL_SCENARIOS,
} from '../data/simulationCatalog';
import {
  ConceptCard,
  DisciplineId,
  MasteryStatus,
  MotifId,
} from '../types/atlas';
import {
  buildAtlasJson,
  buildAtlasMarkdown,
  buildCardsCsv,
  triggerFileDownload,
} from '../utils/exportAtlas';
import { filterConcepts, sanitizeId } from '../utils/knowledgeLogic';
import { ConceptSchematicSvg } from './ConceptSchematicSvg';

interface CardBoxViewProps {
  concepts: ConceptCard[];
  focusedCardId: string | null;
  onSelectFocusCard: (id: string | null) => void;
  onUpdateStudyState: (
    cardId: string,
    personalNote: string,
    mastery: MasteryStatus
  ) => Promise<void>;
  onAddManualCard: (card: ConceptCard) => Promise<void>;
  onDeleteCard: (cardId: string) => Promise<void>;
  onJumpToGraph: (cardId: string) => void;
  onOpenDecoder: () => void;
  user: User | null;
  authReady: boolean;
  syncStatusMessage: string;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  autoOpenExport?: boolean;
  onAutoOpenExportHandled?: () => void;
}

const MASTERY_OPTIONS: Array<{ id: MasteryStatus; label: string }> = [
  { id: 'learning', label: '探索中' },
  { id: 'mastered', label: '已贯通' },
  { id: 'review', label: '待复习' },
];

const CARDS_PER_PAGE = 18;

export const CardBoxView: React.FC<CardBoxViewProps> = ({
  concepts,
  focusedCardId,
  onSelectFocusCard,
  onUpdateStudyState,
  onAddManualCard,
  onDeleteCard,
  onJumpToGraph,
  onOpenDecoder,
  user,
  authReady,
  syncStatusMessage,
  onSignInGoogle,
  onSignOut,
  autoOpenExport,
  onAutoOpenExportHandled,
}) => {
  const [disciplineFilter, setDisciplineFilter] = useState<DisciplineId | 'all'>('all');
  const [motifFilter, setMotifFilter] = useState<MotifId | 'all'>('all');
  const [masteryFilter, setMasteryFilter] = useState<MasteryStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [showManualForm, setShowManualForm] = useState(false);
  const [showExportPanel, setShowExportPanel] = useState(Boolean(autoOpenExport));
  const [exportScope, setExportScope] = useState<'all' | 'filtered'>('all');
  const [exportFeedback, setExportFeedback] = useState('');

  useEffect(() => {
    if (autoOpenExport) {
      setShowExportPanel(true);
      onAutoOpenExportHandled?.();
    }
  }, [autoOpenExport, onAutoOpenExportHandled]);

  // Manual creation form state
  const [newTitle, setNewTitle] = useState('');
  const [newEnglish, setNewEnglish] = useState('');
  const [newDiscipline, setNewDiscipline] = useState<DisciplineId>('biology');
  const [newMotif, setNewMotif] = useState<MotifId>('evolution');
  const [newIntuition, setNewIntuition] = useState('');
  const [newVisual, setNewVisual] = useState('');
  const [newNote, setNewNote] = useState('');
  const [formError, setFormError] = useState('');

  // Note editor draft state
  const focusedCard = useMemo(
    () => concepts.find((c) => c.id === focusedCardId) ?? concepts[0] ?? null,
    [concepts, focusedCardId]
  );

  const [draftNote, setDraftNote] = useState(focusedCard?.personalNote ?? '');
  const [draftMastery, setDraftMastery] = useState<MasteryStatus>(
    focusedCard?.mastery ?? 'learning'
  );
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');

  const activeCardId = focusedCard?.id ?? '';
  useEffect(() => {
    if (focusedCard) {
      setDraftNote(focusedCard.personalNote);
      setDraftMastery(focusedCard.mastery);
      setSaveFeedback('');
    }
  }, [activeCardId, focusedCard?.personalNote, focusedCard?.mastery]);

  const filteredCards = useMemo(() => {
    const matched = filterConcepts(concepts, {
      discipline: disciplineFilter,
      motif: motifFilter,
      mastery: masteryFilter,
      searchQuery,
    });
    return [...matched].sort((a, b) => Number(b.isCustom) - Number(a.isCustom));
  }, [concepts, disciplineFilter, motifFilter, masteryFilter, searchQuery]);

  // Reset pagination whenever filters/search change
  useEffect(() => {
    setCurrentPage(1);
  }, [disciplineFilter, motifFilter, masteryFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredCards.length / CARDS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCards = useMemo(() => {
    const start = (safePage - 1) * CARDS_PER_PAGE;
    return filteredCards.slice(start, start + CARDS_PER_PAGE);
  }, [filteredCards, safePage]);

  const masteredCount = useMemo(
    () => concepts.filter((c) => c.mastery === 'mastered').length,
    [concepts]
  );
  const reviewCount = useMemo(
    () => concepts.filter((c) => c.mastery === 'review').length,
    [concepts]
  );

  const handleSaveStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!focusedCard) return;
    setIsSavingNote(true);
    setSaveFeedback('');
    try {
      await onUpdateStudyState(focusedCard.id, draftNote, draftMastery);
      setSaveFeedback(user ? '已同步至云端卡片盒' : '已保存在本地浏览器');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = newTitle.trim();
    const trimmedIntuition = newIntuition.trim();
    if (!trimmedTitle) {
      setFormError('请输入术语或概念标题。');
      return;
    }
    if (!trimmedIntuition) {
      setFormError('请填写一句话核心直觉说明。');
      return;
    }

    setFormError('');
    const id = sanitizeId(`manual-${Date.now().toString(36)}`);
    const newCard: ConceptCard = {
      id,
      title: trimmedTitle.slice(0, 80),
      englishName: newEnglish.trim().slice(0, 100),
      discipline: newDiscipline,
      motif: newMotif,
      coreIntuition: trimmedIntuition.slice(0, 600),
      visualSummary: newVisual.trim().slice(0, 400),
      diagramSteps: ['识别核心变量', '建立视觉意象', '关联跨学科母题'],
      bridges: [],
      historyMilestones: [],
      relatedIds: [concepts[0]?.id].filter(Boolean) as string[],
      pos: {
        x: Math.max(15, Math.min(85, 22 + ((concepts.length * 19) % 62))),
        y: Math.max(15, Math.min(85, 20 + ((concepts.length * 23) % 60))),
      },
      personalNote: newNote.trim().slice(0, 1500),
      mastery: 'learning',
      isCustom: true,
    };

    await onAddManualCard(newCard);
    setNewTitle('');
    setNewEnglish('');
    setNewIntuition('');
    setNewVisual('');
    setNewNote('');
    setShowManualForm(false);
    setCurrentPage(1);
    onSelectFocusCard(newCard.id);
  };

  return (
    <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      {/* Header + Cloud Sync Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1.5 tabular-nums">
            个人通识卡片盒 · 共 {concepts.length} 张卡片 · 已贯通 {masteredCount} · 待复习{' '}
            {reviewCount}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            随时沉淀陌生术语、跨界类比与个人顿悟
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {authReady && user ? (
            <div className="inline-flex items-center gap-2.5 px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-xs">
              <Cloud className="w-4 h-4 text-[#059669]" aria-hidden="true" />
              <span className="font-medium text-slate-800 max-w-[140px] truncate">
                {user.displayName || user.email}
              </span>
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500">{syncStatusMessage || '云端已同步'}</span>
              <button
                type="button"
                onClick={() => void onSignOut()}
                aria-label="退出登录"
                className="ml-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <CloudOff className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              登录 Google 同步云端
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowExportPanel((v) => !v);
              setExportFeedback('');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              showExportPanel
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            导出下载
          </button>

          <button
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            {showManualForm ? '收起新建表单' : '手写新卡片'}
          </button>

          <button
            type="button"
            onClick={onOpenDecoder}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0369A1] rounded-lg hover:bg-[#075985] transition-colors whitespace-nowrap cursor-pointer"
          >
            AI 拆解新术语
          </button>
        </div>
      </div>

      {/* Collapsible Export & Download Panel */}
      {showExportPanel && (
        <div
          data-testid="atlas-export-panel"
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                导出下载跨学科图谱与学习笔记
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                支持离线阅读、导入 Notion / Obsidian / Anki / Excel 或保存完整个人备份。
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80 w-fit">
              <button
                type="button"
                onClick={() => setExportScope('all')}
                aria-pressed={exportScope === 'all'}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  exportScope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                全库 ({concepts.length} 术语 + 模型与史轴)
              </button>
              <button
                type="button"
                onClick={() => setExportScope('filtered')}
                aria-pressed={exportScope === 'filtered'}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  exportScope === 'filtered' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                当前筛选 ({filteredCards.length} 张)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => {
                const targetList = exportScope === 'all' ? concepts : filteredCards;
                const md = buildAtlasMarkdown({
                  concepts: targetList,
                  eras: HISTORICAL_ERAS,
                  evoCases: EVOLUTION_CASES,
                  molecules: MOLECULE_PRESETS,
                  socialScenarios: SOCIAL_SCENARIOS,
                  includeExtras: exportScope === 'all',
                });
                const stamp = new Date().toISOString().slice(0, 10);
                triggerFileDownload(
                  `万象图谱-知识手册-${stamp}.md`,
                  md,
                  'text/markdown;charset=utf-8'
                );
                setExportFeedback(`已开始下载 Markdown 手册（含 ${targetList.length} 个术语）`);
              }}
              className="p-4 text-left bg-[#F8FAFC] border border-slate-200 rounded-lg hover:border-slate-900 transition-colors cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">Markdown 通识手册 (.md)</span>
                <Download className="w-4 h-4 text-[#0369A1]" aria-hidden="true" />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                可直接导入 Obsidian、Notion、Typora 阅读或打印成个人通识书。
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                const targetList = exportScope === 'all' ? concepts : filteredCards;
                const csv = buildCardsCsv(targetList);
                const stamp = new Date().toISOString().slice(0, 10);
                triggerFileDownload(
                  `万象图谱-术语卡片-${stamp}.csv`,
                  csv,
                  'text/csv;charset=utf-8'
                );
                setExportFeedback(`已开始下载 CSV 闪卡表格（含 ${targetList.length} 行，Excel 中文无乱码）`);
              }}
              className="p-4 text-left bg-[#F8FAFC] border border-slate-200 rounded-lg hover:border-slate-900 transition-colors cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">Excel / Anki 表格 (.csv)</span>
                <Download className="w-4 h-4 text-[#0369A1]" aria-hidden="true" />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                内置 UTF-8 BOM，Excel 打开不乱码，一键导入 Anki 制作间隔复习卡片。
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                const targetList = exportScope === 'all' ? concepts : filteredCards;
                const json = buildAtlasJson({
                  concepts: targetList,
                  eras: HISTORICAL_ERAS,
                  evoCases: EVOLUTION_CASES,
                  molecules: MOLECULE_PRESETS,
                  socialScenarios: SOCIAL_SCENARIOS,
                  includeExtras: exportScope === 'all',
                });
                const stamp = new Date().toISOString().slice(0, 10);
                triggerFileDownload(
                  `万象图谱-完整备份-${stamp}.json`,
                  json,
                  'application/json;charset=utf-8'
                );
                setExportFeedback(`已开始下载 JSON 完整结构化数据备份`);
              }}
              className="p-4 text-left bg-[#F8FAFC] border border-slate-200 rounded-lg hover:border-slate-900 transition-colors cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">完整数据备份 (.json)</span>
                <Download className="w-4 h-4 text-[#0369A1]" aria-hidden="true" />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                保留全部 200 术语、跨学科桥梁、130 模型样本、8 大史轴与个人笔记。
              </p>
            </button>
          </div>

          {exportFeedback && (
            <p className="text-xs font-medium text-[#059669]" role="status">
              ✓ {exportFeedback}
            </p>
          )}
        </div>
      )}

      {/* Optional Manual Card Creation Panel */}
      {showManualForm && (
        <form
          onSubmit={handleCreateManual}
          noValidate
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">手写跨学科术语卡片</h2>
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              aria-label="关闭新建卡片表单"
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor="manual-title" className="block text-xs font-medium text-slate-700 mb-1">
                术语名称 *
              </label>
              <input
                id="manual-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="例如：路径依赖"
                className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0369A1]"
              />
            </div>

            <div>
              <label htmlFor="manual-en" className="block text-xs font-medium text-slate-700 mb-1">
                英文对应词（选填）
              </label>
              <input
                id="manual-en"
                type="text"
                value={newEnglish}
                onChange={(e) => setNewEnglish(e.target.value)}
                placeholder="Path Dependence"
                className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0369A1]"
              />
            </div>

            <div>
              <label htmlFor="manual-disc" className="block text-xs font-medium text-slate-700 mb-1">
                所属学科
              </label>
              <select
                id="manual-disc"
                value={newDiscipline}
                onChange={(e) => setNewDiscipline(e.target.value as DisciplineId)}
                className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0369A1]"
              >
                {Object.values(DISCIPLINE_META).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="manual-motif" className="block text-xs font-medium text-slate-700 mb-1">
                关联底层母题
              </label>
              <select
                id="manual-motif"
                value={newMotif}
                onChange={(e) => setNewMotif(e.target.value as MotifId)}
                className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0369A1]"
              >
                {Object.values(MOTIF_META).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="manual-intuition"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                一句话本质直觉 *
              </label>
              <textarea
                id="manual-intuition"
                rows={2}
                value={newIntuition}
                onChange={(e) => setNewIntuition(e.target.value)}
                placeholder="用自己的话解释这个术语的核心原理..."
                className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0369A1]"
              />
            </div>
            <div>
              <label htmlFor="manual-visual" className="block text-xs font-medium text-slate-700 mb-1">
                脑海中的视觉画面（选填）
              </label>
              <textarea
                id="manual-visual"
                rows={2}
                value={newVisual}
                onChange={(e) => setNewVisual(e.target.value)}
                placeholder="如何用图像、箭头或物理类比记住它..."
                className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0369A1]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="manual-note" className="block text-xs font-medium text-slate-700 mb-1">
              个人跨学科笔记（选填）
            </label>
            <input
              id="manual-note"
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="它让你想到了哪段历史或哪种化学/生物现象？"
              className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0369A1]"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              保存至卡片盒
            </button>
          </div>
        </form>
      )}

      {/* Filters Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80">
            <button
              type="button"
              onClick={() => setMasteryFilter('all')}
              aria-pressed={masteryFilter === 'all'}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                masteryFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              全部状态
            </button>
            {MASTERY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMasteryFilter(opt.id)}
                aria-pressed={masteryFilter === opt.id}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  masteryFilter === opt.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label htmlFor="cardbox-disc-filter" className="sr-only">
            按学科筛选卡片
          </label>
          <select
            id="cardbox-disc-filter"
            value={disciplineFilter}
            onChange={(e) => setDisciplineFilter(e.target.value as DisciplineId | 'all')}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#0369A1]"
          >
            <option value="all">全部学科 ({concepts.length})</option>
            {Object.values(DISCIPLINE_META).map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>

          <label htmlFor="cardbox-motif-filter" className="sr-only">
            按母题筛选卡片
          </label>
          <select
            id="cardbox-motif-filter"
            value={motifFilter}
            onChange={(e) => setMotifFilter(e.target.value as MotifId | 'all')}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#0369A1]"
          >
            <option value="all">全部母题</option>
            {Object.values(MOTIF_META).map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="cardbox-search" className="sr-only">
            搜索卡片盒
          </label>
          <input
            id="cardbox-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索术语、笔记或跨学科类比..."
            className="w-full pl-8 pr-8 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0369A1]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="清空卡片搜索"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Two-Column Card Box: Paginated List Grid (Left) + Study Note Editor (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {paginatedCards.length === 0 ? (
              <div className="sm:col-span-2 bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-800">没有符合条件的术语卡片</p>
                <p className="text-xs text-slate-500">
                  可以切换筛选条件，或点击上方按钮创建新卡片。
                </p>
              </div>
            ) : (
              paginatedCards.map((card) => {
                const disc = DISCIPLINE_META[card.discipline];
                const isSelected = focusedCard?.id === card.id;
                const masteryText =
                  MASTERY_OPTIONS.find((m) => m.id === card.mastery)?.label ?? '探索中';

                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onSelectFocusCard(card.id)}
                    className={`text-left p-4 bg-white rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'border-slate-900 ring-1 ring-slate-900/15'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-medium" style={{ color: disc.color }}>
                          {disc.label}
                        </span>
                        <span>
                          {MOTIF_META[card.motif].label} · {masteryText}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                        {card.title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                        {card.coreIntuition}
                      </p>
                    </div>

                    {card.personalNote && (
                      <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 line-clamp-1">
                        笔记：{card.personalNote}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Clean Pagination Bar */}
          {filteredCards.length > CARDS_PER_PAGE && (
            <nav
              aria-label="卡片盒分页"
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white border border-slate-200 rounded-xl text-xs"
            >
              <span className="text-slate-500 tabular-nums">
                当前显示第 {(safePage - 1) * CARDS_PER_PAGE + 1}–
                {Math.min(safePage * CARDS_PER_PAGE, filteredCards.length)} 张，共{' '}
                {filteredCards.length} 张卡片
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  上一页
                </button>
                <span className="font-mono text-slate-700 tabular-nums px-1">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  下一页
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </nav>
          )}
        </div>

        {/* Right Card Detail & Personal Reflection Editor */}
        {focusedCard && (
          <aside
            aria-label="卡片笔记编辑器"
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5 lg:sticky lg:top-20"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                  <span
                    className="font-medium"
                    style={{ color: DISCIPLINE_META[focusedCard.discipline].color }}
                  >
                    {DISCIPLINE_META[focusedCard.discipline].label}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{MOTIF_META[focusedCard.motif].label}</span>
                  {focusedCard.isCustom && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>自建卡片</span>
                    </>
                  )}
                </div>
                <h2 className="text-xl font-semibold text-slate-900">{focusedCard.title}</h2>
                {focusedCard.englishName && (
                  <p className="text-xs font-mono text-slate-500 mt-0.5">
                    {focusedCard.englishName}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onJumpToGraph(focusedCard.id)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0369A1] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                图谱定位
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">
              {focusedCard.coreIntuition}
            </p>

            {focusedCard.diagramSteps.length > 0 && (
              <ConceptSchematicSvg
                steps={focusedCard.diagramSteps}
                discipline={focusedCard.discipline}
                compact
              />
            )}

            {/* Personal Study Form */}
            <form onSubmit={handleSaveStudy} className="space-y-4 pt-4 border-t border-slate-200">
              <div>
                <span className="block text-xs font-semibold text-slate-900 mb-2">
                  掌握状态
                </span>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80 w-fit">
                  {MASTERY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftMastery(opt.id)}
                      aria-pressed={draftMastery === opt.id}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        draftMastery === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="card-personal-note"
                  className="block text-xs font-semibold text-slate-900 mb-1.5"
                >
                  我的跨学科笔记与记忆锚点
                </label>
                <textarea
                  id="card-personal-note"
                  rows={4}
                  maxLength={1500}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="记下你的直觉比喻、与其他学科的联系或现实案例..."
                  className="w-full px-3.5 py-2.5 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0369A1] leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={isSavingNote}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    {isSavingNote ? '保存中...' : '保存笔记与状态'}
                  </button>
                  {saveFeedback && (
                    <span className="text-xs text-[#059669] font-medium">{saveFeedback}</span>
                  )}
                </div>

                {focusedCard.isCustom && (
                  <button
                    type="button"
                    onClick={() => void onDeleteCard(focusedCard.id)}
                    aria-label={`删除卡片 ${focusedCard.title}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    删除
                  </button>
                )}
              </div>
            </form>
          </aside>
        )}
      </div>
    </section>
  );
};
