import { useEffect, useMemo, useState } from 'react';
import coursesData from './data/courses.json';
import majorPlansData from './data/majorPlans.json';
import type { Course, MajorPlanRow, Quarter, QuarterPlan } from './types/planner';

const QUARTERS: Quarter[] = ['Fall', 'Winter', 'Spring', 'Summer'];
const STORAGE_KEY = 'ucr-course-planner-v1';

function emptyYearPlan(): Record<Quarter, string[]> {
  return { Fall: [], Winter: [], Spring: [], Summer: [] };
}

export default function App() {
  const courses = coursesData as Course[];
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

  function addCourseToQuarter(targetYear: number, quarter: Quarter, courseId: string) {
    setPlan((prev) => {
      const yearPlan = prev[targetYear] ?? emptyYearPlan();
      return {
        ...prev,
        [targetYear]: {
          ...yearPlan,
          [quarter]: [...yearPlan[quarter], courseId],
        },
      };
    });
  }

  function removeCourseFromQuarter(targetYear: number, quarter: Quarter, index: number) {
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

  return (
    <div className="min-h-screen flex bg-white text-slate-900">
      <aside className="w-72 border-r p-4 space-y-4 shrink-0">
        <label className="block text-sm font-medium">
          Major
          <select
            className="mt-1 w-full border rounded p-2 bg-white"
            value={major}
            onChange={(e) => setMajor(e.target.value)}
          >
            <option value="CSBA">CSBA</option>
            <option value="CS">CS</option>
            <option value="MechE">MechE</option>
          </select>
        </label>

        <label className="block text-sm font-medium">
          Year
          <select
            className="mt-1 w-full border rounded p-2 bg-white"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[1, 2, 3, 4].map((y) => (
              <option key={y} value={y}>
                Year {y}
              </option>
            ))}
          </select>
        </label>

        <div className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Recommended Courses
          </h2>
          {recommended.length === 0 ? (
            <p className="text-sm text-slate-500">No recommended courses listed yet.</p>
          ) : (
            recommended.map((row, idx) => {
              const course = courseMap.get(row.course_id);
              return (
                <div
                  key={`${row.course_id}-${idx}`}
                  className="border rounded p-2 text-sm flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="font-medium">{row.course_id}</div>
                    <div className="text-slate-600 text-xs">
                      {course?.title ?? 'Unknown course'}
                    </div>
                    <div className="text-slate-400 text-[11px] mt-0.5">
                      Suggested: {row.quarter}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => addCourseToQuarter(year, row.quarter, row.course_id)}
                    className="text-xs border rounded px-2 py-1 hover:bg-slate-100 shrink-0"
                  >
                    + Add
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      <main className="flex-1 p-6">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-xl font-semibold">Year {year}</h1>
          <button
            type="button"
            onClick={() => setPlan({})}
            className="text-xs text-slate-500 hover:text-slate-800 underline"
          >
            Clear plan
          </button>
        </div>

        <div className="grid grid-cols-4 gap-4">
          {QUARTERS.map((q) => {
            const ids = plan[year]?.[q] ?? [];
            const units = ids.reduce(
              (sum, id) => sum + (courseMap.get(id)?.units ?? 0),
              0
            );
            return (
              <section
                key={q}
                className="border rounded p-3 min-h-[420px] flex flex-col"
              >
                <div className="flex items-center justify-between border-b pb-2 mb-3">
                  <h2 className="font-medium">{q}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setModalQuarter(q);
                    }}
                    className="w-6 h-6 rounded-full border flex items-center justify-center hover:bg-slate-100"
                    aria-label={`Add course to ${q}`} > + </button> </div>  <ul className="space-y-2 flex-1"> {ids.map((id, i) => { const course = courseMap.get(id); return ( <li key={`${id}-${i}`} className="border rounded p-2 text-sm flex items-start justify-between gap-2" > <div> <div className="font-medium">{id}</div> {course && ( <div className="text-xs text-slate-500"> {course.units} units </div> )} </div> <button type="button" onClick={() => removeCourseFromQuarter(year, q, i)} className="text-slate-400 hover:text-slate-700 text-xs px-1" aria-label={`Remove ${id}`}
                        >
                          ×
                        </button>
                      </li>
                    );
                  })}
                </ul>

                <div className="pt-2 border-t text-xs text-slate-500">
                  Total: {units} units
                </div>
              </section>
            );
          })}
        </div>
      </main>

      {modalQuarter && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg border w-full max-w-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">
                Add course to Year {year} {modalQuarter}
              </h3>
              <button
                type="button"
                onClick={() => setModalQuarter(null)}
                className="text-slate-500 hover:text-slate-800 text-sm"
              >
                Close
              </button>
            </div>

            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search course ID or title (e.g. CS 010A)..."
              className="w-full border rounded p-2 text-sm"
            />

            <div className="max-h-72 overflow-y-auto divide-y border rounded">
              {filteredCourses.length === 0 ? (
                <p className="p-3 text-sm text-slate-500">No matching courses.</p>
              ) : (
                filteredCourses.map((c) => (
                  <button
                    key={c.course_id}
                    type="button"
                    onClick={() => {
                      addCourseToQuarter(year, modalQuarter, c.course_id);
                      setModalQuarter(null);
                    }}
                    className="w-full text-left p-2.5 hover:bg-slate-50 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-medium">{c.course_id}</div>
                      <div className="text-xs text-slate-500">{c.title}</div>
                    </div>
                    <span className="text-xs text-slate-500 shrink-0">
                      {c.units}u
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}