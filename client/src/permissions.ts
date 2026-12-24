import type { NavSection } from './types';

export interface RolePolicy {
  role: string;
  label: string;
  username: string;
  dashboardTitle: string;
  allowedNav: NavSection[];
  canSee: string;
  canChange: string;
}

export const ROLE_POLICIES: Record<string, RolePolicy> = {
  Student: {
    role: 'Student',
    label: 'Student (SIA24IT001)',
    username: 'student',
    dashboardTitle: 'My Holistic Progression Dashboard',
    allowedNav: ['dashboard', 'personal-development', 'student-satisfaction', 'evidence'],
    canSee: 'Own academic progression, 8-dimension scores, attendance, skills, projects & 16-step personal report.',
    canChange: 'Submit own self-assessments (Soft Skills, Personal Dev, Satisfaction), add skills & upload own certificates.',
  },
  'Faculty / Mentor': {
    role: 'Faculty / Mentor',
    label: 'Teacher / Faculty Mentor (IT)',
    username: 'mentor_it',
    dashboardTitle: 'Faculty & Mentor Caseload Dashboard',
    allowedNav: [
      'dashboard', 'students', 'eight-dimension', 'technical-skills', 'soft-skills',
      'cocurricular', 'research', 'career-readiness', 'personal-development',
      'student-satisfaction', 'evidence', 'interventions',
    ],
    canSee: 'Department students, holistic profiles, flagged support needs & department evidence.',
    canChange: 'Score 8-dimension rubrics, log co-curricular/research/mentoring interventions & upload evidence.',
  },
  'HOD / Department Coordinator': {
    role: 'HOD / Department Coordinator',
    label: 'HOD / Dept Coordinator (IT)',
    username: 'hod_it',
    dashboardTitle: 'Department Executive Dashboard',
    allowedNav: [
      'dashboard', 'students', 'academic-progression', 'eight-dimension', 'technical-skills',
      'soft-skills', 'cocurricular', 'research', 'career-readiness', 'personal-development',
      'student-satisfaction', 'graduate-outcomes', 'evidence', 'iqac-reports', 'interventions',
    ],
    canSee: 'All department students (11th to PG), department analytics, backlog clearance & IQAC reports.',
    canChange: 'Edit dept students, configure dept-specific parameters, score rubrics & manage mentoring.',
  },
  'Examination Committee': {
    role: 'Examination Committee',
    label: 'Examination Dept Head',
    username: 'exam',
    dashboardTitle: 'Examination & Academic Progression Dashboard',
    allowedNav: ['dashboard', 'students', 'academic-progression', 'iqac-reports', 'import-export'],
    canSee: 'Institution-wide student results, SGPA/CGPA, ATKT/backlog analysis & cohort promotion.',
    canChange: 'Record/update semester results, ATKT clearances, graduation status & bulk import marks.',
  },
  'IQAC Coordinator': {
    role: 'IQAC Coordinator',
    label: 'IQAC Coordinator',
    username: 'iqac',
    dashboardTitle: 'IQAC Accreditation & Quality Dashboard',
    allowedNav: [
      'dashboard', 'students', 'academic-progression', 'eight-dimension', 'technical-skills',
      'soft-skills', 'cocurricular', 'research', 'career-readiness', 'personal-development',
      'student-satisfaction', 'graduate-outcomes', 'evidence', 'iqac-reports', 'interventions',
      'import-export', 'administration',
    ],
    canSee: 'Institution-wide 8-dimension analytics, coverage %, evidence repository, all 18 IQAC reports & audit logs.',
    canChange: 'Configure dimension weights (100%), build questionnaires/rubrics & export institutional backups.',
  },
  Principal: {
    role: 'Principal',
    label: 'Principal',
    username: 'principal',
    dashboardTitle: 'Principal’s Institutional Leadership Dashboard',
    allowedNav: [
      'dashboard', 'students', 'academic-progression', 'graduate-outcomes',
      'evidence', 'iqac-reports', 'interventions', 'administration',
    ],
    canSee: 'College-wide JC, UG & PG performance, department comparisons, graduate outcomes & audit logs.',
    canChange: 'Strategic oversight, review mentoring interventions & export executive IQAC reports.',
  },
  'Data Entry Operator': {
    role: 'Data Entry Operator',
    label: 'Data Entry Operator',
    username: 'deo',
    dashboardTitle: 'Data Operations & Import Dashboard',
    allowedNav: ['dashboard', 'students', 'academic-progression', 'cocurricular', 'evidence', 'import-export'],
    canSee: 'Student directory, data completeness status & bulk import validation previews.',
    canChange: 'Register/edit students, enter semester records, log activities, upload evidence & run CSV/XLSX imports.',
  },
  Administrator: {
    role: 'Administrator',
    label: 'System Administrator',
    username: 'admin',
    dashboardTitle: 'Institutional Operations & Governance Dashboard',
    allowedNav: [
      'dashboard', 'students', 'academic-progression', 'eight-dimension', 'technical-skills',
      'soft-skills', 'cocurricular', 'research', 'career-readiness', 'personal-development',
      'student-satisfaction', 'graduate-outcomes', 'evidence', 'iqac-reports', 'interventions',
      'import-export', 'administration',
    ],
    canSee: 'Full institutional data, user accounts, security audit logs & system configuration.',
    canChange: 'Manage users/roles, weights, parameters, all student records, backups & demo data.',
  },
  Developer: {
    role: 'Developer',
    label: 'Developer / Architect',
    username: 'developer',
    dashboardTitle: 'Developer Architecture & Diagnostics Console',
    allowedNav: [
      'dashboard', 'students', 'academic-progression', 'eight-dimension',
      'evidence', 'iqac-reports', 'import-export', 'administration',
    ],
    canSee: 'Live SQLite table counts, Node runtime diagnostics, strict 16-step JSON reports & audit logs.',
    canChange: 'System configuration, weights, schema-level backups/restores & demo dataset seeding.',
  },
  'Activity Coordinator': {
    role: 'Activity Coordinator',
    label: 'MU Activity Coordinator (NSS/DLLE/Cultural/Sports)',
    username: 'nss_po',
    dashboardTitle: 'University Activity & Certificate Verification Console',
    allowedNav: ['dashboard', 'cocurricular', 'evidence'],
    canSee: 'Co-curricular records and student certificates matching assigned coordinator unit (NSS/DLLE/Cultural/Sports/Programme).',
    canChange: 'Verify & authorize student certificates in their unit before Principal final approval.',
  },
};

export function getRolePolicy(role: string): RolePolicy {
  return ROLE_POLICIES[role] || ROLE_POLICIES['Faculty / Mentor'];
}
