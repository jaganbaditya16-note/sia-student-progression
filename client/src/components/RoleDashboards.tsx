import React, { useEffect, useState } from 'react';
import {
  GraduationCap, FileText, Plus, Server, Database, ShieldCheck,
  AlertTriangle, Upload, ClipboardCheck, BookOpen, Award,
} from 'lucide-react';
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer, Tooltip, Legend,
} from 'recharts';
import { apiFetch } from '../api';
import { getRolePolicy } from '../permissions';
import type { FrameworkMeta, NavSection, User } from '../types';
import { DashboardView } from './DashboardView';
import { EntireProgressionReportView } from './EntireProgressionReportView';
import { StudentCvView } from './StudentCvView';

interface Props {
  user: User;
  meta: FrameworkMeta;
  onNavigate: (nav: NavSection) => void;
}

export const RoleDashboards: React.FC<Props> = ({ user, meta, onNavigate }) => {
  const policy = getRolePolicy(user.role);
  const [showMyFullReport, setShowMyFullReport] = useState(false);
  const [showMyCv, setShowMyCv] = useState(false);

  // Student-specific state
  const [myProfile, setMyProfile] = useState<any>(null);
  const [skillName, setSkillName] = useState('');
  const [skillPct, setSkillPct] = useState('75');
  const [skillGroup, setSkillGroup] = useState('Technical');
  const [skillMsg, setSkillMsg] = useState('');

  // Developer-specific state
  const [sysStats, setSysStats] = useState<any>(null);

  // Mentor/HOD flagged support state
  const [flaggedCount, setFlaggedCount] = useState<number | null>(null);

  useEffect(() => {
    if (user.role === 'Student' && user.student_id) {
      apiFetch(`/api/students/${user.student_id}/profile`).then(setMyProfile);
    } else if (user.role === 'Developer' || user.role === 'Administrator') {
      apiFetch('/api/admin/system-stats').then(setSysStats).catch(() => {});
    }
    if (user.role === 'Faculty / Mentor' || user.role === 'HOD / Department Coordinator' || user.role === 'Principal') {
      apiFetch<any[]>('/api/interventions/flagged').then(rows => setFlaggedCount(rows.length)).catch(() => {});
    }
  }, [user]);

  // ==================== 1. STUDENT PERSONAL DASHBOARD ====================
  if (user.role === 'Student') {
    if (showMyFullReport && user.student_id) {
      return (
        <EntireProgressionReportView
          initialStudentId={user.student_id}
          onBack={() => setShowMyFullReport(false)}
        />
      );
    }

    if (showMyCv && user.student_id) {
      return (
        <StudentCvView
          initialStudentId={user.student_id}
          lockedStudent={true}
          onBack={() => setShowMyCv(false)}
        />
      );
    }

    const st = myProfile?.student;
    const dims = myProfile?.dimensions || [];
    const radarData = dims.map((d: any) => ({
      dim: `${d.code}: ${d.short_name}`,
      Entry: d.entry_score ?? 0,
      Exit: d.exit_score ?? d.periodic_score ?? 0,
    }));

    const handleAddSkill = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!user.student_id || !skillName.trim()) return;
      await apiFetch(`/api/students/${user.student_id}/skills`, {
        method: 'POST',
        body: JSON.stringify({
          skill_name: skillName.trim(),
          skill_group: skillGroup,
          proficiency_pct: Number(skillPct),
          evidence_type: 'self_declared',
        }),
      });
      setSkillName('');
      setSkillMsg('Skill added to your holistic profile.');
    };

    return (
      <div className="space-y-6">
        <div className="bg-[#0f2744] text-white rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-[#c9a227] font-semibold">Student Portal • Personal Workspace</p>
            <h2 className="text-xl font-bold mt-0.5">{st ? st.full_name : user.full_name}</h2>
            <p className="text-xs text-slate-300 mt-1">
              {st ? `${st.student_code} • ${st.programme_name} • ${st.current_year} (Sem ${st.current_semester})` : 'Loading profile...'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setShowMyFullReport(true)}
              className="px-4 py-2 rounded-lg bg-[#c9a227] text-[#0f2744] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" /> View My 16-Step Progression Report
            </button>
            <button
              onClick={() => setShowMyCv(true)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Award className="w-4 h-4" /> Generate My CV
            </button>
            <button
              onClick={() => onNavigate('personal-development')}
              className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
            >
              Submit Self-Assessment
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Holistic Index</div>
            <div className="text-2xl font-bold text-[#0f2744] mt-1">{myProfile?.holistic_index ?? 'N/A'}%</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Semesters Recorded</div>
            <div className="text-2xl font-bold text-[#0f2744] mt-1">{myProfile?.academic_progression?.length ?? 0}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Co-curricular Activities</div>
            <div className="text-2xl font-bold text-[#0f2744] mt-1">{myProfile?.cocurricular_activities?.length ?? 0}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Projects &amp; Research</div>
            <div className="text-2xl font-bold text-[#0f2744] mt-1">{myProfile?.research_projects?.length ?? 0}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-sm font-bold text-[#0f2744] mb-2">My Eight-Dimension Growth Radar</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid />
                  <PolarAngleAxis dataKey="dim" tick={{ fontSize: 10 }} />
                  <PolarRadiusAxis domain={[0, 5]} tick={{ fontSize: 9 }} />
                  <Radar name="Entry" dataKey="Entry" stroke="#64748b" fill="#64748b" fillOpacity={0.25} />
                  <Radar name="Current/Exit" dataKey="Exit" stroke="#0f2744" fill="#0f2744" fillOpacity={0.35} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Tooltip />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#0f2744] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#c9a227]" /> Add My Technical / Professional Skill
            </h3>
            <p className="text-xs text-slate-500">
              You can update your own skills, submit Self-Assessments (Personal Development &amp; Satisfaction), and upload certificates in Evidence Repository.
            </p>
            {skillMsg && <div className="p-2 rounded bg-emerald-50 text-emerald-800 text-xs">{skillMsg}</div>}
            <form onSubmit={handleAddSkill} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <input
                type="text"
                placeholder="Skill (e.g., Python, Tally, Public Speaking)"
                value={skillName}
                onChange={e => setSkillName(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
                required
              />
              <select value={skillGroup} onChange={e => setSkillGroup(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="Technical">Technical</option>
                <option value="Domain">Domain</option>
                <option value="Tools">Tools</option>
                <option value="Professional">Professional</option>
              </select>
              <input
                type="number"
                min={1}
                max={100}
                value={skillPct}
                onChange={e => setSkillPct(e.target.value)}
                placeholder="Proficiency %"
                className="px-3 py-2 border border-slate-300 rounded-lg"
                required
              />
              <button type="submit" className="sm:col-span-2 px-4 py-2 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Plus className="w-4 h-4" /> Add Skill to My Profile
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 2. ROLE-TAILORED HEADER + COMMAND CARDS ====================
  return (
    <div className="space-y-6">
      {/* Role Scope Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#0f2744] text-[#c9a227] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#0f2744]">{policy.dashboardTitle}</h2>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#f5ecd2] text-[#0f2744] font-semibold">
                {user.role}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              <strong>Can See:</strong> {policy.canSee} <span className="mx-1">•</span> <strong>Can Change:</strong> {policy.canChange}
            </p>
          </div>
        </div>

        {/* Role Quick Actions */}
        <div className="flex flex-wrap gap-2 text-xs">
          {(user.role === 'Faculty / Mentor' || user.role === 'HOD / Department Coordinator') && (
            <>
              <button onClick={() => onNavigate('eight-dimension')} className="px-3 py-1.5 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center gap-1 cursor-pointer">
                <ClipboardCheck className="w-3.5 h-3.5" /> Score Rubrics
              </button>
              <button onClick={() => onNavigate('interventions')} className="px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 font-medium inline-flex items-center gap-1 cursor-pointer">
                <AlertTriangle className="w-3.5 h-3.5" /> Support Needs ({flaggedCount ?? '—'})
              </button>
            </>
          )}
          {user.role === 'Examination Committee' && (
            <>
              <button onClick={() => onNavigate('academic-progression')} className="px-3 py-1.5 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center gap-1 cursor-pointer">
                <BookOpen className="w-3.5 h-3.5" /> Record Semester Results
              </button>
              <button onClick={() => onNavigate('import-export')} className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 font-medium inline-flex items-center gap-1 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Bulk Result Import
              </button>
            </>
          )}
          {user.role === 'Data Entry Operator' && (
            <>
              <button onClick={() => onNavigate('students')} className="px-3 py-1.5 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center gap-1 cursor-pointer">
                <GraduationCap className="w-3.5 h-3.5" /> Register Student
              </button>
              <button onClick={() => onNavigate('import-export')} className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 font-medium inline-flex items-center gap-1 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Bulk CSV/Excel Import
              </button>
            </>
          )}
          {(user.role === 'IQAC Coordinator' || user.role === 'Principal') && (
            <button onClick={() => onNavigate('iqac-reports')} className="px-3 py-1.5 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center gap-1 cursor-pointer">
              <FileText className="w-3.5 h-3.5" /> Open 18 IQAC &amp; Student Reports
            </button>
          )}
        </div>
      </div>

      {/* Developer / System Diagnostics Panel */}
      {(user.role === 'Developer' || user.role === 'Administrator') && sysStats && (
        <div className="bg-slate-900 text-slate-100 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#c9a227]">
              <Server className="w-4 h-4" /> System Architecture &amp; Database Diagnostics ({sysStats.node_version})
            </div>
            <div className="text-[11px] text-slate-400 font-mono truncate max-w-md">{sysStats.db_path}</div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-xs">
            {Object.entries(sysStats.counts || {}).map(([tbl, cnt]) => (
              <div key={tbl} className="p-2 rounded bg-white/5 border border-white/10">
                <div className="text-[10px] text-slate-400 truncate flex items-center gap-1">
                  <Database className="w-3 h-3 text-[#c9a227]" /> {tbl}
                </div>
                <div className="text-sm font-bold text-white mt-0.5">{String(cnt)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scoped Institutional / Department Analytics */}
      <DashboardView meta={meta} />
    </div>
  );
};
