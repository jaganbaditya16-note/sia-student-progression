export interface User {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: string;
  department_id: number | null;
  department_name?: string | null;
  student_id?: number | null;
  coordinator_scope?: string | null;
}

export interface Department {
  id: number;
  code: string;
  name: string;
  hod_name: string;
}

export interface Programme {
  id: number;
  code: string;
  name: string;
  level: 'UG' | 'PG';
  duration_years: number;
  total_semesters: number;
  total_credits: number;
  department_id: number;
  department_name: string;
  department_code: string;
}

export interface Dimension {
  code: string;
  name: string;
  short_name: string;
  description: string;
  default_weight: number;
}

export interface RubricLevel {
  score: number;
  label: string;
  description: string;
}

export interface ParticipationLevel {
  level: number;
  label: string;
}

export interface FrameworkMeta {
  departments: Department[];
  programmes: Programme[];
  dimensions: Dimension[];
  cohorts: string[];
  academic_years: string[];
  rubric_levels: RubricLevel[];
  participation_levels: ParticipationLevel[];
  roles: string[];
}

export interface Student {
  id: number;
  student_code: string;
  full_name: string;
  email?: string;
  phone?: string;
  gender?: string;
  dob?: string;
  admission_cohort: string;
  programme_id: number;
  programme_code?: string;
  programme_name?: string;
  department_id: number;
  department_name?: string;
  current_year: string;
  current_semester: number;
  status: string;
  hsc_percentage?: number | null;
  cc_component?: string | null;
  cc_required_activities?: number | null;
  latest_cgpa?: number | null;
  total_backlogs?: number | null;
  is_demo: number;
}

export type NavSection =
  | 'dashboard'
  | 'students'
  | 'academic-progression'
  | 'eight-dimension'
  | 'technical-skills'
  | 'soft-skills'
  | 'cocurricular'
  | 'research'
  | 'career-readiness'
  | 'personal-development'
  | 'student-satisfaction'
  | 'graduate-outcomes'
  | 'evidence'
  | 'iqac-reports'
  | 'interventions'
  | 'import-export'
  | 'administration'
  | 'department-mentors';
