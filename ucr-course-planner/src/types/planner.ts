export type Quarter = 'Fall' | 'Winter' | 'Spring' | 'Summer';
export type PrereqGroup = string | string[];

export interface Course {
  course_id: string;
  title: string;
  units: number;
  prereqs?: PrereqGroup[];
}

export interface MajorPlanRow {
    major: string;
    year: number;
    quarter: Quarter;
    course_id: string;
}

export type QuarterPlan = Record<number, Record<Quarter, string[]>>;