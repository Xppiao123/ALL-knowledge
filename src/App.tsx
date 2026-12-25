import React, { useCallback, useEffect, useState } from 'react';
import { type User } from 'firebase/auth';
import { CardBoxView } from './components/CardBoxView';
import { ConceptGraphView } from './components/ConceptGraphView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoricalTimelineView } from './components/HistoricalTimelineView';
import { SimulationLabView } from './components/SimulationLabView';
import { TermDecoderModal } from './components/TermDecoderModal';
import { SEED_CONCEPTS, SEED_EDGES } from './data/seedConcepts';
import {
  deleteUserCard,
  ensureUserProfile,
  fetchUserCards,
  signInWithGoogle,
  signOutUser,
  subscribeToAuth,
  updateCardStudyState,
  upsertUserCard,
} from './services/firebase';
import {
  ActiveView,
  ConceptCard,
  GraphEdge,
  MasteryStatus,
  SimulationId,
} from './types/atlas';

const LOCAL_STORAGE_KEY = 'polymath_atlas_cards_v1';

interface LocalCardOverrides {
  customCards: ConceptCard[];
  studyState: Record<string, { personalNote: string; mastery: MasteryStatus }>;
}

function loadLocalOverrides(): LocalCardOverrides {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return { customCards: [], studyState: {} };
    const parsed = JSON.parse(raw) as Partial<LocalCardOverrides>;
    return {
      customCards: Array.isArray(parsed.customCards) ? parsed.customCards : [],
      studyState: parsed.studyState && typeof parsed.studyState === 'object' ? parsed.studyState : {},
    };
  } catch {
    return { customCards: [], studyState: {} };
  }
}

function saveLocalOverrides(overrides: LocalCardOverrides) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // Ignore storage quota errors in restricted frames
  }
}

function mergeSeedAndUserCards(
  seed: ConceptCard[],
  cloudOrLocalCards: ConceptCard[],
  localStudyMap: Record<string, { personalNote: string; mastery: MasteryStatus }>
): { concepts: ConceptCard[]; edges: GraphEdge[] } {
  const byId = new Map<string, ConceptCard>();

  for (const card of seed) {
    const localStudy = localStudyMap[card.id];
    byId.set(card.id, {
      ...card,
      personalNote: localStudy ? localStudy.personalNote : card.personalNote,
      mastery: localStudy ? localStudy.mastery : card.mastery,
    });
  }

  for (const card of cloudOrLocalCards) {
    const existing = byId.get(card.id);
    if (existing) {
      byId.set(card.id, {
        ...existing,
        personalNote: card.personalNote,
        mastery: card.mastery,
        savedInCloud: card.savedInCloud,
      });
    } else {
      byId.set(card.id, card);
    }
  }

  const concepts = Array.from(byId.values());
  const edges: GraphEdge[] = [...SEED_EDGES];
  const edgeKeys = new Set(edges.map((e) => `${e.source}::${e.target}`));

  // Auto-link custom cards to their related nodes or same-motif peers
  for (const card of concepts) {
    if (!card.isCustom) continue;
    const targets =
      card.relatedIds.length > 0
        ? card.relatedIds
        : concepts
            .filter((c) => !c.isCustom && c.motif === card.motif)
            .slice(0, 2)
            .map((c) => c.id);

    for (const targetId of targets) {
      if (targetId === card.id || !byId.has(targetId)) continue;
      const key = `${card.id}::${targetId}`;
      if (!edgeKeys.has(key)) {
        edgeKeys.add(key);
        edges.push({
          source: card.id,
          target: targetId,
          relationLabel: '跨学科关联',
          motif: card.motif,
        });
      }
    }
  }

  return { concepts, edges };
}

const NAV_ITEMS: Array<{ id: ActiveView; label: string }> = [
  { id: 'graph', label: '概念图谱' },
  { id: 'simulations', label: '动态模型' },
  { id: 'history', label: '历史脉络' },
  { id: 'cards', label: '卡片盒' },
];

function AtlasWorkspace() {
  const [activeView, setActiveView] = useState<ActiveView>('graph');
  const [activeSimulation, setActiveSimulation] = useState<SimulationId>('evolution');
  const [selectedConceptId, setSelectedConceptId] = useState<string>('covalent-bonding');
  const [focusedCardId, setFocusedCardId] = useState<string | null>('covalent-bonding');
  const [isDecoderOpen, setIsDecoderOpen] = useState(false);
  const [openExportOnCards, setOpenExportOnCards] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatusMessage, setSyncStatusMessage] = useState('');

  const [localOverrides, setLocalOverrides] = useState<LocalCardOverrides>(() =>
    loadLocalOverrides()
  );
  const [cloudCards, setCloudCards] = useState<ConceptCard[]>([]);

  const { concepts, edges } = React.useMemo(
    () =>
      mergeSeedAndUserCards(
        SEED_CONCEPTS,
        user ? cloudCards : localOverrides.customCards,
        user ? {} : localOverrides.studyState
      ),
    [user, cloudCards, localOverrides]
  );

  // Subscribe to Firebase Auth & load user cloud cards once authenticated
  useEffect(() => {
    const unsubscribe = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setCloudCards([]);
        setSyncStatusMessage('');
        return;
      }

      setSyncStatusMessage('正在同步云端卡片...');
      void (async () => {
        try {
          await ensureUserProfile(nextUser);
          const cards = await fetchUserCards(nextUser.uid);
          setCloudCards(cards);
          setSyncStatusMessage('云端已同步');
        } catch (err) {
          console.error('Failed loading cloud cards:', err);
          setSyncStatusMessage('云端同步受限，已保留本地视图');
        }
      })();
    });

    return unsubscribe;
  }, []);

  const handleSignInGoogle = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch (error) {
      console.error('Google sign-in failed:', error);
      setSyncStatusMessage('登录未完成');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
  }, []);

  const handleSaveNewCard = useCallback(
    async (card: ConceptCard) => {
      if (user) {
        setSyncStatusMessage('正在保存至云端...');
        await upsertUserCard(user, card);
        setCloudCards((prev) => [
          ...prev.filter((c) => c.id !== card.id),
          { ...card, savedInCloud: true },
        ]);
        setSyncStatusMessage('云端已同步');
      } else {
        setLocalOverrides((prev) => {
          const next: LocalCardOverrides = {
            ...prev,
            customCards: [...prev.customCards.filter((c) => c.id !== card.id), card],
          };
          saveLocalOverrides(next);
          return next;
        });
      }
      setSelectedConceptId(card.id);
      setFocusedCardId(card.id);
    },
    [user]
  );

  const handleUpdateStudyState = useCallback(
    async (cardId: string, personalNote: string, mastery: MasteryStatus) => {
      const targetCard = concepts.find((c) => c.id === cardId);
      if (!targetCard) return;

      if (user) {
        setSyncStatusMessage('正在同步...');
        await updateCardStudyState(user, targetCard, personalNote, mastery);
        setCloudCards((prev) => {
          const exists = prev.some((c) => c.id === cardId);
          if (exists) {
            return prev.map((c) =>
              c.id === cardId ? { ...c, personalNote, mastery, savedInCloud: true } : c
            );
          }
          return [...prev, { ...targetCard, personalNote, mastery, savedInCloud: true }];
        });
        setSyncStatusMessage('云端已同步');
      } else {
        setLocalOverrides((prev) => {
          const isCustom = prev.customCards.some((c) => c.id === cardId);
          const next: LocalCardOverrides = {
            customCards: isCustom
              ? prev.customCards.map((c) =>
                  c.id === cardId ? { ...c, personalNote, mastery } : c
                )
              : prev.customCards,
            studyState: {
              ...prev.studyState,
              [cardId]: { personalNote, mastery },
            },
          };
          saveLocalOverrides(next);
          return next;
        });
      }
    },
    [concepts, user]
  );

  const handleDeleteCard = useCallback(
    async (cardId: string) => {
      if (user) {
        await deleteUserCard(user, cardId);
        setCloudCards((prev) => prev.filter((c) => c.id !== cardId));
      } else {
        setLocalOverrides((prev) => {
          const next: LocalCardOverrides = {
            ...prev,
            customCards: prev.customCards.filter((c) => c.id !== cardId),
          };
          saveLocalOverrides(next);
          return next;
        });
      }
      if (selectedConceptId === cardId) {
        setSelectedConceptId('covalent-bonding');
      }
      if (focusedCardId === cardId) {
        setFocusedCardId('covalent-bonding');
      }
    },
    [user, selectedConceptId, focusedCardId]
  );

  const handleOpenSimulation = useCallback((simId: SimulationId) => {
    setActiveSimulation(simId);
    setActiveView('simulations');
  }, []);

  const handleJumpToGraph = useCallback((conceptId: string) => {
    setSelectedConceptId(conceptId);
    setActiveView('graph');
  }, []);

  const handleOpenCardInBox = useCallback((conceptId: string) => {
    setFocusedCardId(conceptId);
    setActiveView('cards');
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract: [Wordmark] — [4 Nav Links] — [1 Primary Action] */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-15 flex items-center justify-between gap-2 sm:gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('graph')}
            className="font-editorial text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            万象图谱
          </button>

          {/* Zone 2: 4 concise single-line navigation links */}
          <nav
            aria-label="主导航"
            className="flex items-center gap-2.5 sm:gap-7"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    isActive
                      ? 'text-slate-900 border-[#0369A1]'
                      : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsDecoderOpen(true)}
              className="px-2.5 py-1.5 sm:px-4 sm:py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              解码术语
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1">
        {activeView === 'graph' && (
          <ConceptGraphView
            concepts={concepts}
            edges={edges}
            selectedConceptId={selectedConceptId}
            onSelectConcept={setSelectedConceptId}
            onOpenSimulation={handleOpenSimulation}
            onOpenCardInBox={handleOpenCardInBox}
            onOpenDecoder={() => setIsDecoderOpen(true)}
          />
        )}

        {activeView === 'simulations' && (
          <SimulationLabView
            activeSimulation={activeSimulation}
            onSelectSimulation={setActiveSimulation}
            onJumpToConcept={handleJumpToGraph}
          />
        )}

        {activeView === 'history' && (
          <HistoricalTimelineView onJumpToConcept={handleJumpToGraph} />
        )}

        {activeView === 'cards' && (
          <CardBoxView
            concepts={concepts}
            focusedCardId={focusedCardId}
            onSelectFocusCard={setFocusedCardId}
            onUpdateStudyState={handleUpdateStudyState}
            onAddManualCard={handleSaveNewCard}
            onDeleteCard={handleDeleteCard}
            onJumpToGraph={handleJumpToGraph}
            onOpenDecoder={() => setIsDecoderOpen(true)}
            user={user}
            authReady={authReady}
            syncStatusMessage={syncStatusMessage}
            onSignInGoogle={handleSignInGoogle}
            onSignOut={handleSignOut}
            autoOpenExport={openExportOnCards}
            onAutoOpenExportHandled={() => setOpenExportOnCards(false)}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>万象图谱 · 跨学科视觉通识工作台</span>
          <div className="flex flex-wrap items-center gap-4">
            <span>聚合与分化 · 演化与选择 · 平衡与振荡 · 扩散与网络</span>
            <button
              type="button"
              onClick={() => {
                setOpenExportOnCards(true);
                setActiveView('cards');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-[#0369A1] font-medium hover:underline cursor-pointer"
            >
              导出下载 (.md / .csv / .json)
            </button>
          </div>
        </div>
      </footer>

      {/* AI Term Decoder Modal */}
      <TermDecoderModal
        isOpen={isDecoderOpen}
        onClose={() => setIsDecoderOpen(false)}
        existingConcepts={concepts}
        onSaveDecodedConcept={handleSaveNewCard}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AtlasWorkspace />
    </ErrorBoundary>
  );
}
