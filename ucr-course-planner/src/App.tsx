import { useEffect, useMemo, useState } from 'react';
import coursesData from './data/courses.json';
import majorPlansData from './data/majorPlans.json';
import type {
  Course,
  MajorPlanRow,
  PrereqGroup,
  Quarter,
  QuarterPlan,
} from './types/planner';

const QUARTERS: Quarter[] = ['Fall', 'Winter', 'Spring', 'Summer'];
const STORAGE_KEY = 'ucr-course-planner-v1';
const INVALID_PREREQS = new Set(['', 'none', 'n/a', 'na', 'null']);

function emptyYearPlan(): Record<Quarter, string[]> {
  return { Fall: [], Winter: [], Spring: [], Summer: [] };
}

function unitLoadClass(units: number) {
  if (units > 20) return 'text-rose-400 font-medium';
  if (units >= 17) return 'text-amber-400 font-medium';
  if (units >= 12) return 'text-emerald-400 font-medium';
  return 'text-neutral-400';
}

function normalizeCourseId(id: string) {
  return id.trim().toUpperCase().replace(/\s+/g, ' ');
}

function normalizePrereqs(raw: unknown): PrereqGroup[] | undefined {
  if (!Array.isArray(raw)) return undefined;

  const groups: PrereqGroup[] = [];
  for (const item of raw) {
    if (Array.isArray(item)) {
      const options = item
        .filter((s): s is string => typeof s === 'string')
        .map(normalizeCourseId)
        .filter((s) => s.length > 0 && !INVALID_PREREQS.has(s.toLowerCase()));

      if (options.length === 1) groups.push(options[0]);
      else if (options.length > 1) groups.push(options);
    } else if (typeof item === 'string') {
      const id = normalizeCourseId(item);
      if (id.length > 0 && !INVALID_PREREQS.has(id.toLowerCase())) {
        groups.push(id);
      }
    }
  }

  return groups.length > 0 ? groups : undefined;
}

export default function App() {
  const courses: Course[] = useMemo(
    () =>
      (
        coursesData as Array<
          Omit<Course, 'course_id' | 'prereqs'> & {
            course_id: string;
            prereqs?: unknown;
          }
        >
      ).map((c) => ({
        ...c,
        course_id: normalizeCourseId(c.course_id),
        prereqs: normalizePrereqs(c.prereqs),
      })),
    []
  );

  const plans = majorPlansData as MajorPlanRow[];

  const [major, setMajor] = useState('CSBA');
  const [year, setYear] = useState(1);
  const [plan, setPlan] = useState<QuarterPlan>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as QuarterPlan) : {};
    } catch {
      return {};
    }
  });

  const [modalQuarter, setModalQuarter] = useState<Quarter | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [dragState, setDragState] = useState<{
    fromYear: number;
    fromQuarter: Quarter;
    index: number;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(plan));
    } catch {
      // Ignore storage quota errors
    }
  }, [plan]);

  const courseMap = useMemo(
    () => new Map(courses.map((c) => [c.course_id, c])),
    [courses]
  );

  const courseCounts = useMemo(() => {
    const counts = new Map<string, number>();
    Object.values(plan).forEach((yearObj) => {
      QUARTERS.forEach((q) => {
        (yearObj?.[q] ?? []).forEach((courseId) => {
          const normId = normalizeCourseId(courseId);
          counts.set(normId, (counts.get(normId) ?? 0) + 1);
        });
      });
    });
    return counts;
  }, [plan]);

  function getMissingPrereqs(
    courseId: string,
    targetYear: number,
    targetQuarter: Quarter
  ): string[] {
    const prereqs = courseMap.get(normalizeCourseId(courseId))?.prereqs;
    if (!prereqs || prereqs.length === 0) return [];

    const targetRank = targetYear * 10 + QUARTERS.indexOf(targetQuarter);
    const completedBefore = new Set<string>();

    Object.entries(plan).forEach(([yStr, yearObj]) => {
      const y = Number(yStr);
      QUARTERS.forEach((q) => {
        const rank = y * 10 + QUARTERS.indexOf(q);
        if (rank < targetRank) {
          (yearObj?.[q] ?? []).forEach((id) =>
            completedBefore.add(normalizeCourseId(id))
          );
        }
      });
    });

    const missing: string[] = [];
    for (const group of prereqs) {
      if (Array.isArray(group)) {
        if (!group.some((req) => completedBefore.has(req))) {
          missing.push(group.join(' or '));
        }
      } else if (!completedBefore.has(group)) {
        missing.push(group);
      }
    }

    return missing;
  }

  const recommended = useMemo(
    () => plans.filter((row) => row.major === major && row.year === year),
    [plans, major, year]
  );

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        c.course_id.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q)
    );
  }, [courses, searchQuery]);

  function addCourseToQuarter(
    targetYear: number,
    quarter: Quarter,
    courseId: string
  ) {
    const normId = normalizeCourseId(courseId);
    setPlan((prev) => {
      const yearPlan = prev[targetYear] ?? emptyYearPlan();
      return {
        ...prev,
        [targetYear]: {
          ...yearPlan,
          [quarter]: [...yearPlan[quarter], normId],
        },
      };
    });
  }

  function removeCourseFromQuarter(
    targetYear: number,
    quarter: Quarter,
    index: number
  ) {
    setPlan((prev) => {
      const yearPlan = prev[targetYear] ?? emptyYearPlan();
      return {
        ...prev,
        [targetYear]: {
          ...yearPlan,
          [quarter]: yearPlan[quarter].filter((_, i) => i !== index),
        },
      };
    });
  }

  function moveCourse(
    fromYear: number,
    fromQuarter: Quarter,
    fromIndex: number,
    toYear: number,
    toQuarter: Quarter
  ) {
    setPlan((prev) => {
      const sourceList = [...(prev[fromYear]?.[fromQuarter] ?? [])];
      const [movedId] = sourceList.splice(fromIndex, 1);
      if (!movedId) return prev;

      const next: QuarterPlan = {
        ...prev,
        [fromYear]: {
          ...(prev[fromYear] ?? emptyYearPlan()),
          [fromQuarter]: sourceList,
        },
      };

      const destList = [...(next[toYear]?.[toQuarter] ?? [])];
      destList.push(normalizeCourseId(movedId));

      next[toYear] = {
        ...(next[toYear] ?? emptyYearPlan()),
        [toQuarter]: destList,
      };

      return next;
    });
  }

  function clearYearPlan(targetYear: number) {
    setPlan((prev) => {
      const next = { ...prev };
      delete next[targetYear];
      return next;
    });
  }

  return (
    <div className="min-h-screen bg-neutral-950 p-4 md:p-6 text-neutral-100">
      <div className="mx-auto max-w-[1400px] border-2 border-neutral-600 bg-neutral-900 flex flex-col md:flex-row min-h-[calc(100vh-3rem)]">
        {/* Left Sidebar */}
        <aside className="w-full md:w-64 shrink-0 border-b-2 md:border-b-0 md:border-r-2 border-neutral-600 flex flex-col">
          <div className="border-b-2 border-neutral-600">
            <div className="px-3 py-1.5 border-b border-neutral-600 font-medium text-sm">
              Major
            </div>
            <div className="p-2.5">
              <select
                aria-label="Select major"
                className="w-full border border-neutral-600 bg-neutral-900 text-neutral-100 px-2.5 py-1.5 text-sm focus:outline-none"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
              >
                <option value="None">select major</option>
                <option value="CSBA">CSBA</option>
                <option value="CS">CS</option>
                <option value="MechE">MechE</option>
              </select>
            </div>
          </div>

          <div className="border-b-2 border-neutral-600">
            <div className="px-3 py-1.5 border-b border-neutral-600 font-medium text-sm">
              Year
            </div>
            <div className="p-2.5">
              <select
                aria-label="Select year"
                className="w-full border border-neutral-600 bg-neutral-900 text-neutral-100 px-2.5 py-1.5 text-sm focus:outline-none"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
              >
                {[1, 2, 3, 4].map((y) => (
                  <option key={y} value={y}>
                    Year {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-3 flex-1 overflow-y-auto space-y-2">
            <div className="text-xs font-medium text-neutral-300">
              Recommended classes for Year {year}
            </div>

            {recommended.length === 0 ? (
              <p className="text-xs text-neutral-400 pt-1">
                No recommended classes listed yet.
              </p>
            ) : (
              recommended.map((row, idx) => {
                const normCourseId = normalizeCourseId(row.course_id);
                const course = courseMap.get(normCourseId);
                return (
                  <div
                    key={`${row.course_id}-${idx}`}
                    className="border border-neutral-600 p-2 text-xs flex items-start justify-between gap-2 bg-neutral-900"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{normCourseId}</div>
                      <div className="text-neutral-300 leading-snug">
                        {course?.title ?? 'Unknown course'}
                      </div>
                      <div className="text-neutral-400 mt-0.5">{row.quarter}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        addCourseToQuarter(year, row.quarter, normCourseId)
                      }
                      className="border border-neutral-600 px-1.5 py-0.5 text-[11px] hover:bg-white hover:text-black transition-colors shrink-0"
                    >
                      +
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Main Planner Area */}
        <main className="flex-1 p-5 md:p-6 flex flex-col">
          <div className="flex items-center gap-2 mb-5">
            <h1 className="text-xl font-medium tracking-tight">Year {year}</h1>
            <button
              type="button"
              onClick={() => clearYearPlan(year)}
              title={`Clear all courses in Year ${year}`}
              aria-label={`Clear Year ${year}`}
              className="border border-neutral-600 px-1.5 py-0.5 text-xs leading-none hover:bg-white hover:text-black transition-colors"
            >
              x
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 flex-1">
            {QUARTERS.map((q) => {
              const ids = plan[year]?.[q] ?? [];
              const units = ids.reduce(
                (sum, id) =>
                  sum + (courseMap.get(normalizeCourseId(id))?.units ?? 0),
                0
              );

              return (
                <section
                  key={q}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!dragState) return;
                    moveCourse(
                      dragState.fromYear,
                      dragState.fromQuarter,
                      dragState.index,
                      year,
                      q
                    );
                    setDragState(null);
                  }}
                  className="border-2 border-neutral-600 bg-neutral-900 flex flex-col min-h-[480px]"
                >
                  <div className="flex items-center justify-between px-3 py-2 border-b-2 border-neutral-600">
                    <h2 className="text-base font-medium">{q}</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setModalQuarter(q);
                      }}
                      className="w-6 h-6 rounded-full border border-neutral-600 flex items-center justify-center text-sm leading-none hover:bg-white hover:text-black transition-colors"
                      aria-label={`Search and add course to ${q}`}
                    >
                      +
                    </button>
                  </div>

                  <ul className="p-2.5 space-y-2 flex-1 overflow-y-auto">
                    {ids.map((id, i) => {
                      const normId = normalizeCourseId(id);
                      const course = courseMap.get(normId);
                      const isDuplicate = (courseCounts.get(normId) ?? 0) > 1;
                      const missingPrereqs = getMissingPrereqs(normId, year, q);
                      const hasMissingPrereq = missingPrereqs.length > 0;

                      return (
                        <li
                          key={`${normId}-${i}`}
                          draggable
                          onDragStart={() =>
                            setDragState({
                              fromYear: year,
                              fromQuarter: q,
                              index: i,
                            })
                          }
                          onDragEnd={() => setDragState(null)}
                          className={`border p-2 text-xs flex items-start justify-between gap-2 cursor-grab active:cursor-grabbing ${
                            hasMissingPrereq
                              ? 'border-rose-500 bg-rose-950/30'
                              : isDuplicate
                                ? 'border-amber-500 bg-amber-950/30'
                                : 'border-neutral-600'
                          }`}
                        >
                          <div>
                            <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                              <span>{normId}</span>
                              {isDuplicate && (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 border border-amber-500 text-amber-400">
                                  Duplicate
                                </span>
                              )}
                            </div>
                            {course && (
                              <div className="text-neutral-400 mt-0.5">
                                {course.title} · {course.units}u
                              </div>
                            )}
                            {hasMissingPrereq && (
                              <div className="text-[10px] text-rose-400 mt-1">
                                Missing: {missingPrereqs.join(', ')}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeCourseFromQuarter(year, q, i)}
                            className="text-neutral-400 hover:text-white px-1 leading-none"
                            aria-label={`Remove ${normId}`}
                          >
                            ×
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  <div
                    className={`px-3 py-1.5 border-t border-neutral-600 text-xs ${unitLoadClass(
                      units
                    )}`}
                  >
                    Total: {units} units
                  </div>
                </section>
              );
            })}
          </div>
        </main>
      </div>

      {modalQuarter && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 border-2 border-neutral-600 w-full max-w-md p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-neutral-600 pb-2">
              <h3 className="font-medium text-sm">
                Search course ID for Year {year} {modalQuarter}
              </h3>
              <button
                type="button"
                onClick={() => setModalQuarter(null)}
                className="border border-neutral-600 px-1.5 py-0.5 text-xs hover:bg-white hover:text-black"
              >
                ×
              </button>
            </div>

            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search course ID (e.g. CS 010A, MATH 009A)..."
              className="w-full border border-neutral-600 bg-neutral-900 text-neutral-100 px-2.5 py-1.5 text-sm focus:outline-none"
            />

            <div className="max-h-72 overflow-y-auto divide-y divide-neutral-700 border border-neutral-600">
              {filteredCourses.length === 0 ? (
                <p className="p-3 text-xs text-neutral-400">
                  No matching courses.
                </p>
              ) : (
                filteredCourses.map((c) => {
                  const alreadyAdded = (courseCounts.get(c.course_id) ?? 0) > 0;
                  return (
                    <button
                      key={c.course_id}
                      type="button"
                      onClick={() => {
                        addCourseToQuarter(year, modalQuarter, c.course_id);
                        setModalQuarter(null);
                      }}
                      className="w-full text-left p-2.5 hover:bg-neutral-800 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-semibold flex items-center gap-2">
                          <span>{c.course_id}</span>
                          {alreadyAdded && (
                            <span className="text-[10px] font-medium text-amber-400">
                              Already in plan
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-neutral-400">{c.title}</div>
                      </div>
                      <span className="text-xs text-neutral-300 shrink-0">
                        {c.units}u
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}