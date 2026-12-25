import React, { useState } from 'react';
import { ArrowRight, Check, Loader2, X } from 'lucide-react';
import { DISCIPLINE_META, MOTIF_META } from '../data/seedConcepts';
import { ConceptCard, DisciplineId, MotifId } from '../types/atlas';
import { sanitizeId } from '../utils/knowledgeLogic';
import { ConceptSchematicSvg } from './ConceptSchematicSvg';

interface TermDecoderModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingConcepts: ConceptCard[];
  onSaveDecodedConcept: (card: ConceptCard) => Promise<void> | void;
}

interface DecodedApiConcept {
  title: string;
  englishName: string;
  discipline: DisciplineId;
  motif: MotifId;
  coreIntuition: string;
  visualSummary: string;
  diagramSteps: string[];
  bridges: Array<{
    discipline: DisciplineId;
    targetConcept: string;
    mechanism: string;
  }>;
  historyMilestones: Array<{
    era: string;
    event: string;
  }>;
  relatedIds: string[];
}

const SAMPLE_TERMS = [
  '催化裂化',
  '马尔萨斯陷阱',
  '表观遗传',
  '分封制',
  '热力学第二定律',
  '社会资本',
];

export const TermDecoderModal: React.FC<TermDecoderModalProps> = ({
  isOpen,
  onClose,
  existingConcepts,
  onSaveDecodedConcept,
}) => {
  const [termInput, setTermInput] = useState('');
  const [validationError, setValidationError] = useState('');
  const [apiError, setApiError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [decodedResult, setDecodedResult] = useState<DecodedApiConcept | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleDecode = async (overrideTerm?: string) => {
    const query = (overrideTerm ?? termInput).trim();
    if (!query) {
      setValidationError('请先输入一个需要解码的术语或概念名称。');
      return;
    }
    if (query.length > 80) {
      setValidationError('术语名称请控制在 80 个字符以内。');
      return;
    }

    setValidationError('');
    setApiError('');
    setDecodedResult(null);
    setIsLoading(true);

    try {
      const response = await fetch('/api/decode-term', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          term: query,
          existingConcepts: existingConcepts
            .filter((_, idx) => idx % 5 === 0)
            .slice(0, 40)
            .map((c) => ({
              id: c.id,
              title: c.title,
              discipline: c.discipline,
            })),
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.concept) {
        setApiError(payload.error || '术语解码服务暂时不可用，请稍后再试。');
        return;
      }

      setDecodedResult(payload.concept as DecodedApiConcept);
    } catch (error) {
      setApiError(
        error instanceof Error
          ? `网络请求失败：${error.message}`
          : '无法连接到术语解码服务，请稍后重试。'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleDecode();
  };

  const handleCommitToAtlas = async () => {
    if (!decodedResult) return;
    setIsSaving(true);
    try {
      const id = sanitizeId(
        `custom-${decodedResult.englishName || decodedResult.title}-${Date.now().toString(36)}`
      );
      const validRelatedIds = (decodedResult.relatedIds ?? []).filter((rid) =>
        existingConcepts.some((c) => c.id === rid)
      );

      // Compute clean non-colliding canvas position near related node or open area
      const anchor = existingConcepts.find((c) => c.id === validRelatedIds[0]);
      const offsetAngle = ((existingConcepts.length * 115) % 360) * (Math.PI / 180);
      const posX = anchor
        ? Math.max(12, Math.min(88, Math.round(anchor.pos.x + Math.cos(offsetAngle) * 14)))
        : Math.max(16, Math.min(84, 24 + ((existingConcepts.length * 17) % 60)));
      const posY = anchor
        ? Math.max(14, Math.min(86, Math.round(anchor.pos.y + Math.sin(offsetAngle) * 14)))
        : Math.max(16, Math.min(84, 22 + ((existingConcepts.length * 23) % 58)));

      const newCard: ConceptCard = {
        id,
        title: decodedResult.title,
        englishName: decodedResult.englishName || '',
        discipline: decodedResult.discipline,
        motif: decodedResult.motif,
        coreIntuition: decodedResult.coreIntuition,
        visualSummary: decodedResult.visualSummary || '',
        diagramSteps: (decodedResult.diagramSteps ?? []).slice(0, 6),
        bridges: (decodedResult.bridges ?? []).slice(0, 4).map((b) => ({
          discipline: b.discipline,
          targetConcept: b.targetConcept,
          mechanism: b.mechanism,
        })),
        historyMilestones: (decodedResult.historyMilestones ?? []).slice(0, 4),
        relatedIds:
          validRelatedIds.length > 0
            ? validRelatedIds
            : [existingConcepts[0]?.id].filter(Boolean) as string[],
        pos: { x: posX, y: posY },
        personalNote: '',
        mastery: 'learning',
        isCustom: true,
      };

      await onSaveDecodedConcept(newCard);
      setTermInput('');
      setDecodedResult(null);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="decoder-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="decoder-modal-title" className="text-lg font-semibold text-slate-900">
              跨学科术语解码器
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              输入任何陌生学科词汇，即时拆解视觉结构图、跨学科同构类比与历史脉络
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭术语解码器"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-5">
          <form onSubmit={handleSubmit} noValidate className="space-y-3">
            <div>
              <label
                htmlFor="term-decoder-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                输入术语或概念
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="term-decoder-input"
                  type="text"
                  value={termInput}
                  onChange={(e) => {
                    setTermInput(e.target.value);
                    if (validationError) setValidationError('');
                  }}
                  placeholder="例如：表观遗传、化学键能、马太效应、布雷顿森林体系..."
                  className="flex-1 px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0369A1]"
                />
                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0369A1] rounded-lg hover:bg-[#075985] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      解析中...
                    </>
                  ) : (
                    <>
                      立即解码
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
              {validationError && (
                <p role="alert" className="text-xs text-rose-700 mt-1.5 font-medium">
                  {validationError}
                </p>
              )}
            </div>

            {/* Quick sample terms */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-xs text-slate-500 mr-1">试试这些跨界词：</span>
              {SAMPLE_TERMS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    setTermInput(sample);
                    setValidationError('');
                    void handleDecode(sample);
                  }}
                  className="px-2.5 py-1 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>

          {/* Error state */}
          {apiError && (
            <div
              role="alert"
              className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 leading-relaxed"
            >
              {apiError}
            </div>
          )}

          {/* Loading skeleton state */}
          {isLoading && (
            <div className="p-5 bg-[#F8FAFC] border border-slate-200 rounded-lg space-y-3">
              <p className="text-xs font-medium text-slate-600">
                正在检索术语核心机制、绘制过程结构图并构建跨学科映射...
              </p>
              <div className="h-3 bg-slate-200 rounded w-3/4 animate-pulse" />
              <div className="h-3 bg-slate-200 rounded w-full animate-pulse" />
              <div className="h-24 bg-slate-200/70 rounded w-full animate-pulse" />
            </div>
          )}

          {/* Decoded Result Preview */}
          {decodedResult && !isLoading && (
            <div className="border-t border-slate-200 pt-5 space-y-5">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                  <span
                    className="font-medium"
                    style={{ color: DISCIPLINE_META[decodedResult.discipline].color }}
                  >
                    {DISCIPLINE_META[decodedResult.discipline].label}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{MOTIF_META[decodedResult.motif].label}</span>
                </div>
                <h3 className="text-xl font-semibold text-slate-900">
                  {decodedResult.title}
                </h3>
                {decodedResult.englishName && (
                  <p className="text-xs font-mono text-slate-500 mt-0.5">
                    {decodedResult.englishName}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-900">一句话本质与直觉</h4>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {decodedResult.coreIntuition}
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-900">视觉结构示意图</h4>
                {decodedResult.visualSummary && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {decodedResult.visualSummary}
                  </p>
                )}
                <ConceptSchematicSvg
                  steps={decodedResult.diagramSteps}
                  discipline={decodedResult.discipline}
                  compact
                />
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-900">跨学科同构类比</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {decodedResult.bridges.map((b, idx) => {
                    const meta = DISCIPLINE_META[b.discipline];
                    return (
                      <div
                        key={`${b.targetConcept}-${idx}`}
                        className="p-3 bg-[#F8FAFC] border border-slate-200 rounded-lg"
                      >
                        <p className="text-xs font-semibold mb-1" style={{ color: meta.color }}>
                          {meta.label} · {b.targetConcept}
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed">{b.mechanism}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {decodedResult.historyMilestones.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-semibold text-slate-900">历史演化脉络</h4>
                  <ul className="space-y-1.5">
                    {decodedResult.historyMilestones.map((m, i) => (
                      <li key={`${m.era}-${i}`} className="flex items-baseline gap-3 text-xs">
                        <span className="font-mono text-slate-500 whitespace-nowrap w-20 shrink-0 tabular-nums">
                          {m.era}
                        </span>
                        <span className="text-slate-700">{m.event}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDecodedResult(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  重新解码
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleCommitToAtlas()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  {isSaving ? '正在收录...' : '收录到图谱与卡片盒'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
