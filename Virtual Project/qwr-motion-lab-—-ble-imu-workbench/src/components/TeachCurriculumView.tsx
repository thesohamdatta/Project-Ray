import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Compass, Download, ExternalLink, FileText, GraduationCap, RotateCcw } from 'lucide-react';
import {
  generateStandaloneLessonHtml,
  LearningRecordEntry,
  QuizQuestion,
  TEACH_LESSONS,
  TEACH_MISSION_MD,
  TEACH_NOTES_MD,
  TEACH_REFERENCES,
  TEACH_RESOURCES_MD,
  TeachLesson,
} from '../data/teachCurriculum';
import { LessonVisualizerStage } from './LessonVisualizers';

const STORAGE_RECORDS_KEY = 'qwr_teach_learning_records_v1';

type TeachSubView = 'lessons' | 'references' | 'mission-resources' | 'records';

interface ShuffledQuestion {
  question: QuizQuestion;
  shuffledOptions: Array<{ text: string; isCorrect: boolean; origIndex: number }>;
}

function shuffleQuizForLesson(lesson: TeachLesson): ShuffledQuestion[] {
  return lesson.quiz.map((q) => {
    const items = q.options.map((text, idx) => ({
      text,
      isCorrect: idx === q.correctIndex,
      origIndex: idx,
    }));
    // Fisher-Yates shuffle at render/lesson-mount time (prevents #335 slot-A bias)
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return { question: q, shuffledOptions: items };
  });
}

function downloadFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function loadRecords(): LearningRecordEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_RECORDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LearningRecordEntry[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read error
  }
  return [];
}

export const TeachCurriculumView: React.FC = () => {
  const [subView, setSubView] = useState<TeachSubView>('lessons');
  const [activeLessonId, setActiveLessonId] = useState<string>(TEACH_LESSONS[0].id);
  const [records, setRecords] = useState<LearningRecordEntry[]>(loadRecords);

  const activeLesson = useMemo(
    () => TEACH_LESSONS.find((l) => l.id === activeLessonId) ?? TEACH_LESSONS[0],
    [activeLessonId]
  );

  // Per-lesson shuffled quiz & selections
  const [shuffledQuiz, setShuffledQuiz] = useState<ShuffledQuestion[]>(() => shuffleQuizForLesson(activeLesson));
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [drillPushback, setDrillPushback] = useState<string | null>(null);

  useEffect(() => {
    setShuffledQuiz(shuffleQuizForLesson(activeLesson));
    setSelectedAnswers({});
    setDrillPushback(null);
  }, [activeLesson]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RECORDS_KEY, JSON.stringify(records));
    } catch {
      // Ignore storage write error
    }
  }, [records]);

  const masteredIds = useMemo(() => new Set(records.map((r) => r.lessonId)), [records]);

  const nextRecommendedLessonId = useMemo(() => {
    const next = TEACH_LESSONS.find((l) => !masteredIds.has(l.id));
    return next ? next.id : TEACH_LESSONS[TEACH_LESSONS.length - 1].id;
  }, [masteredIds]);

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionIdx }));
    setDrillPushback(null);
  };

  const handleCompleteDrill = () => {
    let correctCount = 0;
    for (const item of shuffledQuiz) {
      const chosenIdx = selectedAnswers[item.question.id];
      if (chosenIdx === undefined) {
        setDrillPushback('Drill incomplete: answer every question before recording mastery—no skipping.');
        return;
      }
      if (item.shuffledOptions[chosenIdx]?.isCorrect) {
        correctCount += 1;
      }
    }

    if (correctCount < shuffledQuiz.length) {
      setDrillPushback(
        `You scored ${correctCount}/${shuffledQuiz.length}. Review the highlighted explanations above and get 3/3 before advancing.`
      );
      return;
    }

    const entry: LearningRecordEntry = {
      lessonId: activeLesson.id,
      lessonTitle: activeLesson.title,
      completedAt: new Date().toISOString(),
      score: correctCount,
      total: shuffledQuiz.length,
      adrNote: `ADR-LEARN-${activeLesson.number}: Demonstrated mastery of "${activeLesson.tangibleWin}" (${correctCount}/${shuffledQuiz.length} shuffled recall check).`,
    };

    setRecords((prev) => [entry, ...prev.filter((r) => r.lessonId !== activeLesson.id)]);
    setDrillPushback(null);
  };

  const exportLearningRecordsMd = () => {
    const body =
      records.length === 0
        ? '# Learning Records\n\nNo lessons mastered yet. Complete a lesson drill to log an ADR record.\n'
        : `# Learning Records (Stateful ADR Log)\n\n${records
            .map(
              (r) =>
                `## ${r.lessonId.toUpperCase()} — ${r.lessonTitle}\n- **Completed:** ${r.completedAt}\n- **Drill Score:** ${r.score}/${r.total}\n- **Decision / Demonstrated Skill:** ${r.adrNote}\n`
            )
            .join('\n')}`;
    downloadFile('learning-records.md', body, 'text/markdown;charset=utf-8');
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-6 space-y-6">
      {/* Top Workspace Header & Sub-Navigation */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 tracking-tight">
            Guided Prototype Curriculum (/teach Workspace)
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Mission-driven visual course with live animations, 3D design labs, cited primary sources, and shuffled mastery drills ·{' '}
            <span className="font-mono text-cyan-400">
              {masteredIds.size}/{TEACH_LESSONS.length} Mastered
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#111827] p-1 rounded-md border border-slate-800">
          {(
            [
              { id: 'lessons', label: 'Visual Lessons' },
              { id: 'references', label: 'Reference Sheets' },
              { id: 'mission-resources', label: 'Mission & Resources' },
              { id: 'records', label: `Learning Records (${records.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubView(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                subView === t.id
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* VIEW 1: INTERACTIVE LESSONS */}
      {subView === 'lessons' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ZPD Lesson Sidebar */}
          <aside className="lg:col-span-3 space-y-2.5">
            <div className="text-xs font-medium text-slate-400 px-1">Zone of Proximal Development Path</div>
            {TEACH_LESSONS.map((lesson) => {
              const isSelected = lesson.id === activeLesson.id;
              const isMastered = masteredIds.has(lesson.id);
              const isNext = lesson.id === nextRecommendedLessonId && !isMastered;
              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => setActiveLessonId(lesson.id)}
                  className={`w-full text-left rounded-lg border p-3.5 transition-colors ${
                    isSelected
                      ? 'border-cyan-500/50 bg-[#111827]'
                      : 'border-slate-800 bg-[#0B0F17] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className={isSelected ? 'text-cyan-400' : 'text-slate-400'}>
                      Lesson {lesson.number} · {lesson.durationMin}m
                    </span>
                    {isMastered ? (
                      <span className="text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mastered
                      </span>
                    ) : isNext ? (
                      <span className="text-amber-400">Next ZPD</span>
                    ) : null}
                  </div>
                  <div className="text-sm font-semibold text-slate-100 mt-1 leading-snug">{lesson.title}</div>
                  <div className="text-[11px] text-slate-400 mt-1">{lesson.zpdLevel}</div>
                </button>
              );
            })}
          </aside>

          {/* Active Lesson Canvas */}
          <div className="lg:col-span-9 space-y-5">
            <div className="border border-slate-800 bg-[#111827] rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <div className="text-xs font-mono text-slate-400">
                    Lesson {activeLesson.number} · {activeLesson.zpdLevel} · {activeLesson.durationMin} min sitting
                  </div>
                  <h2 className="text-xl font-semibold text-slate-50 mt-1">{activeLesson.title}</h2>
                  <p className="text-xs text-emerald-400 mt-1.5">
                    <strong>Tangible Win:</strong> {activeLesson.tangibleWin}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      `${activeLesson.id}.html`,
                      generateStandaloneLessonHtml(activeLesson),
                      'text/html;charset=utf-8'
                    )
                  }
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-700 bg-[#07090E] text-xs font-medium text-slate-200 hover:border-cyan-500/50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-400" />
                  Export Standalone HTML
                </button>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">{activeLesson.summary}</p>

              {/* Animated / 3D Visual Teaching Aid */}
              <LessonVisualizerStage kind={activeLesson.visualKind} />

              {/* Grounded Key Concepts with Citations */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                {activeLesson.keyConcepts.map((concept) => (
                  <div key={concept.heading} className="border border-slate-800 bg-[#07090E] rounded-lg p-4 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">{concept.heading}</h3>
                      <p className="text-xs text-slate-400 mt-2 leading-relaxed">{concept.body}</p>
                    </div>
                    <a
                      href={concept.citationUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-mono text-cyan-400 hover:underline inline-flex items-center gap-1"
                    >
                      Source: {concept.citationLabel} <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>

              {/* Mandatory Primary Source to Read Yourself */}
              <div className="border border-amber-500/30 bg-amber-500/5 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <div className="text-[11px] font-mono text-amber-400">Primary Source to Verify Yourself</div>
                  <div className="text-sm font-semibold text-slate-100">{activeLesson.primarySource.title}</div>
                  <p className="text-xs text-slate-400">{activeLesson.primarySource.whyRead}</p>
                </div>
                <a
                  href={activeLesson.primarySource.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-amber-500/40 text-amber-300 text-xs font-medium hover:bg-amber-500/15 transition-colors whitespace-nowrap shrink-0"
                >
                  Open Source <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Shuffled Storage-Strength Drill (Fixes #335 Option-A Bias) */}
            <div className="border border-slate-800 bg-[#111827] rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-cyan-400" />
                    Retrieval Practice Drill (Render-Shuffled Options)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    All options are balanced and shuffled on every attempt. Score 3/3 to log mastery into learning-records.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShuffledQuiz(shuffleQuizForLesson(activeLesson));
                    setSelectedAnswers({});
                    setDrillPushback(null);
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-700 text-xs text-slate-300 hover:border-slate-500 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reshuffle
                </button>
              </div>

              <div className="space-y-5">
                {shuffledQuiz.map((item, qIdx) => {
                  const chosen = selectedAnswers[item.question.id];
                  const hasChosen = chosen !== undefined;
                  const chosenCorrect = hasChosen && item.shuffledOptions[chosen]?.isCorrect;
                  return (
                    <div key={item.question.id} className="space-y-2">
                      <div className="text-sm font-medium text-slate-100">
                        {qIdx + 1}. {item.question.prompt}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {item.shuffledOptions.map((opt, optIdx) => {
                          const isSelected = chosen === optIdx;
                          let style = 'border-slate-800 bg-[#07090E] text-slate-300 hover:border-slate-600';
                          if (isSelected) {
                            style = opt.isCorrect
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                              : 'border-rose-500 bg-rose-500/15 text-rose-200';
                          }
                          return (
                            <button
                              key={opt.text}
                              type="button"
                              onClick={() => handleSelectOption(item.question.id, optIdx)}
                              className={`text-left px-3.5 py-2.5 rounded-md border text-xs transition-colors ${style}`}
                            >
                              {opt.text}
                            </button>
                          );
                        })}
                      </div>
                      {hasChosen && (
                        <div className={`text-xs ${chosenCorrect ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {chosenCorrect ? 'Correct — ' : 'Revisit — '}
                          {item.question.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {drillPushback && (
                <div className="text-xs text-amber-300 border border-amber-500/40 bg-amber-500/10 rounded px-3.5 py-2.5">
                  {drillPushback}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                <span className="text-xs font-mono text-slate-400">
                  {masteredIds.has(activeLesson.id)
                    ? 'Recorded in learning-records'
                    : 'Not yet recorded as mastered'}
                </span>
                <button
                  type="button"
                  onClick={handleCompleteDrill}
                  className="px-4 py-2 rounded-md bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
                >
                  Verify &amp; Record Mastery
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: COMPRESSED REFERENCE CHEAT-SHEETS */}
      {subView === 'references' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {TEACH_REFERENCES.map((ref) => (
            <div key={ref.id} className="border border-slate-800 bg-[#111827] rounded-lg p-5 space-y-3">
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <div className="text-[11px] font-mono text-cyan-400">{ref.filename}</div>
                  <h2 className="text-base font-semibold text-slate-100 mt-0.5">{ref.title}</h2>
                  <p className="text-xs text-slate-400">{ref.subtitle}</p>
                </div>
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-mono">
                    <th className="py-1.5 pr-3">{ref.headers[0]}</th>
                    <th className="py-1.5 pr-3">{ref.headers[1]}</th>
                    <th className="py-1.5">{ref.headers[2]}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {ref.rows.map((r) => (
                    <tr key={r.col1}>
                      <td className="py-2 pr-3 font-mono text-cyan-300">{r.col1}</td>
                      <td className="py-2 pr-3 font-mono text-amber-300">{r.col2}</td>
                      <td className="py-2 text-slate-300">{r.col3}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {/* VIEW 3: MISSION.md, RESOURCES.md & NOTES.md */}
      {subView === 'mission-resources' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {[
            { title: 'MISSION.md', icon: Compass, content: TEACH_MISSION_MD, file: 'MISSION.md' },
            { title: 'RESOURCES.md', icon: BookOpen, content: TEACH_RESOURCES_MD, file: 'RESOURCES.md' },
            { title: 'NOTES.md', icon: FileText, content: TEACH_NOTES_MD, file: 'NOTES.md' },
          ].map((doc) => {
            const Icon = doc.icon;
            return (
              <div key={doc.file} className="border border-slate-800 bg-[#111827] rounded-lg overflow-hidden flex flex-col">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0B0F17]">
                  <span className="text-xs font-mono text-slate-100 flex items-center gap-2">
                    <Icon className="w-4 h-4 text-cyan-400" />
                    {doc.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadFile(doc.file, doc.content, 'text/markdown;charset=utf-8')}
                    className="flex items-center gap-1 px-2.5 py-1 rounded border border-slate-700 text-xs text-slate-200 hover:border-cyan-500/50 transition-colors"
                  >
                    <Download className="w-3 h-3" /> Save
                  </button>
                </div>
                <pre className="p-4 text-xs font-mono text-slate-300 whitespace-pre-wrap leading-relaxed overflow-y-auto max-h-[520px]">
                  {doc.content}
                </pre>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 4: STATEFUL LEARNING RECORDS */}
      {subView === 'records' && (
        <div className="border border-slate-800 bg-[#111827] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Stateful Learning Records (ADR Mastery Log)</h2>
              <p className="text-xs text-slate-400">
                Tracks what you have demonstrably proved in retrieval drills so sessions continue where you left off.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportLearningRecordsMd}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Export learning-records.md
              </button>
              {records.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRecords([])}
                  className="px-3 py-1.5 rounded border border-slate-700 text-xs text-slate-300 hover:border-rose-500/50 hover:text-rose-300 transition-colors"
                >
                  Reset Progress
                </button>
              )}
            </div>
          </div>

          {records.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No lessons mastered yet. Complete a retrieval drill inside Visual Lessons to log your first ADR mastery record.
            </div>
          ) : (
            <div className="space-y-3">
              {records.map((r) => (
                <div key={r.lessonId} className="border border-slate-800 bg-[#07090E] rounded-md p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-emerald-400 font-semibold">
                      {r.lessonId.toUpperCase()} · Score {r.score}/{r.total}
                    </span>
                    <span className="text-slate-500">{new Date(r.completedAt).toLocaleString()}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-100">{r.lessonTitle}</div>
                  <p className="text-xs font-mono text-slate-300">{r.adrNote}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
