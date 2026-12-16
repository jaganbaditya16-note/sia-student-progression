import React, { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  LineChart, Line, PieChart, Pie, Cell,
} from 'recharts';
import { Users, GraduationCap, Award, TrendingUp, CheckCircle2, AlertCircle, Filter } from 'lucide-react';
import { apiFetch } from '../api';
import type { FrameworkMeta } from '../types';

interface Props {
  meta: FrameworkMeta;
}

const CHART_COLORS = ['#0f2744', '#c9a227', '#2563eb', '#059669', '#7c3aed', '#d97706', '#0891b2', '#dc2626'];

export const DashboardView: React.FC<Props> = ({ meta }) => {
  const [filters, setFilters] = useState({
    academic_year: '',
    department_id: '',
    programme_id: '',
    admission_cohort: '',
    year_of_study: '',
  });
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
      const res = await apiFetch(`/api/analytics/dashboard?${qs.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [filters]);

  const summary = data?.summary || {};
  const dimensions = data?.dimensions || [];
  const cohortProg = data?.cohort_progression || [];
  const progComp = data?.programme_comparison || [];
  const outcomes = data?.graduate_outcomes || [];

  const radarData = dimensions.map((d: any) => ({
    dimension: `${d.code}: ${d.short_name}`,
    Entry: d.entry_score ?? 0,
    Exit: d.exit_score ?? 0,
    Overall: d.overall_score ?? 0,
  }));

  const heatColor = (score: number | null) => {
    if (score === null) return 'bg-slate-100 text-slate-400';
    if (score >= 4.2) return 'bg-emerald-100 text-emerald-900 font-semibold';
    if (score >= 3.4) return 'bg-sky-100 text-sky-900 font-medium';
    if (score >= 2.5) return 'bg-amber-100 text-amber-900 font-medium';
    return 'bg-rose-100 text-rose-900 font-semibold';
  };

  return (
    <div className="space-y-6">
      {/* Filters Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#0f2744] mr-2">
            <Filter className="w-4 h-4 text-[#c9a227]" />
            Analytics Filters
          </div>
          <select
            value={filters.academic_year}
            onChange={e => setFilters({ ...filters, academic_year: e.target.value })}
            className="text-sm border border-slate-300 rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="">All Academic Years</option>
            {meta.academic_years.map(ay => <option key={ay} value={ay}>{ay}</option>)}
          </select>

          <select
            value={filters.department_id}
            onChange={e => setFilters({ ...filters, department_id: e.target.value, programme_id: '' })}
            className="text-sm border border-slate-300 rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="">All Departments</option>
            {meta.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>

          <select
            value={filters.programme_id}
            onChange={e => setFilters({ ...filters, programme_id: e.target.value })}
            className="text-sm border border-slate-300 rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="">All Programmes (JC, UG &amp; PG)</option>
            {meta.programmes
              .filter(p => !filters.department_id || p.department_id === Number(filters.department_id))
              .map(p => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
          </select>

          <select
            value={filters.admission_cohort}
            onChange={e => setFilters({ ...filters, admission_cohort: e.target.value })}
            className="text-sm border border-slate-300 rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="">All Admission Cohorts</option>
            {meta.cohorts.map(c => <option key={c} value={c}>Cohort {c}</option>)}
          </select>

          <select
            value={filters.year_of_study}
            onChange={e => setFilters({ ...filters, year_of_study: e.target.value })}
            className="text-sm border border-slate-300 rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="">All Study Years</option>
            {['11th', '12th', 'FY', 'SY', 'TY', 'PG1', 'PG2', 'Graduated'].map(y => <option key={y} value={y}>{y}</option>)}
          </select>

          <button
            onClick={() => setFilters({ academic_year: '', department_id: '', programme_id: '', admission_cohort: '', year_of_study: '' })}
            className="text-xs text-slate-500 hover:text-[#0f2744] underline ml-auto cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Total Enrolment <Users className="w-4 h-4 text-[#0f2744]" />
          </div>
          <div className="text-2xl font-bold text-[#0f2744] mt-2">{summary.total_students ?? 0}</div>
          <div className="text-xs text-slate-500 mt-1">{summary.active_students ?? 0} Active • {summary.graduated_students ?? 0} Graduated</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Average CGPA <GraduationCap className="w-4 h-4 text-[#c9a227]" />
          </div>
          <div className="text-2xl font-bold text-[#0f2744] mt-2">{summary.avg_cgpa ?? 'N/A'}</div>
          <div className="text-xs text-slate-500 mt-1">10-point University scale</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Pass Percentage <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-2">
            {summary.pass_percentage !== null && summary.pass_percentage !== undefined ? `${summary.pass_percentage}%` : 'N/A'}
          </div>
          <div className="text-xs text-slate-500 mt-1">Decided semester results</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Backlog Clearance <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-[#0f2744] mt-2">
            {summary.backlog_clearance_rate !== null && summary.backlog_clearance_rate !== undefined ? `${summary.backlog_clearance_rate}%` : 'N/A'}
          </div>
          <div className="text-xs text-slate-500 mt-1">{summary.total_backlogs_cleared ?? 0} cleared</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Assessment Coverage <Award className="w-4 h-4 text-[#c9a227]" />
          </div>
          <div className="text-2xl font-bold text-[#0f2744] mt-2">{summary.avg_holistic_coverage ?? 0}%</div>
          <div className="text-xs text-slate-500 mt-1">Missing never treated as 0</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Programmes Tracked <AlertCircle className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-2xl font-bold text-[#0f2744] mt-2">{progComp.length}</div>
          <div className="text-xs text-slate-500 mt-1">Across {meta.departments.length} departments</div>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 text-sm">
          Calculating institutional analytics...
        </div>
      ) : (
        <>
          {/* Charts Row 1: Entry vs Exit Bar + Holistic Radar */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-semibold text-[#0f2744]">Entry vs. Exit Progression (8 Dimensions)</h3>
                  <p className="text-xs text-slate-500">5-point standardized rubric • Separate dimension visibility</p>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dimensions}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="short_name" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 5]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="entry_score" name="Entry Score" fill="#64748b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="periodic_score" name="Periodic Score" fill="#c9a227" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="exit_score" name="Exit Score" fill="#0f2744" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <div className="mb-4">
                <h3 className="text-base font-semibold text-[#0f2744]">Holistic Competency Radar</h3>
                <p className="text-xs text-slate-500">Comparing Entry baseline against Exit attainment across A–H</p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="#cbd5e1" />
                    <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 10 }} />
                    <PolarRadiusAxis angle={30} domain={[0, 5]} tick={{ fontSize: 10 }} />
                    <Radar name="Entry" dataKey="Entry" stroke="#64748b" fill="#64748b" fillOpacity={0.25} />
                    <Radar name="Exit" dataKey="Exit" stroke="#0f2744" fill="#0f2744" fillOpacity={0.35} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Tooltip />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Charts Row 2: Cohort Progression + Graduate Outcomes */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <div className="mb-4">
                <h3 className="text-base font-semibold text-[#0f2744]">Historical Cohort Progression</h3>
                <p className="text-xs text-slate-500">Longitudinal tracking of admission cohorts across FY → SY → TY → Graduation</p>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={cohortProg}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="cohort" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="admitted" name="Admitted" stroke="#0f2744" strokeWidth={2} />
                    <Line type="monotone" dataKey="sy_reached" name="Reached SY/PG2" stroke="#2563eb" strokeWidth={2} />
                    <Line type="monotone" dataKey="ty_reached" name="Reached TY" stroke="#c9a227" strokeWidth={2} />
                    <Line type="monotone" dataKey="graduated" name="Graduated" stroke="#059669" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <div className="mb-4">
                <h3 className="text-base font-semibold text-[#0f2744]">Graduate Outcomes</h3>
                <p className="text-xs text-slate-500">Higher Ed &amp; Competitive Exams tracked distinctly</p>
              </div>
              {outcomes.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                  No graduate outcome records for selected filters.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={outcomes} dataKey="count" nameKey="outcome_category" cx="50%" cy="50%" innerRadius={45} outerRadius={75} paddingAngle={3}>
                        {outcomes.map((_: any, i: number) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* 8-Dimension Summary Table with Coverage & Paired Improvement */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <h3 className="text-base font-semibold text-[#0f2744] mb-1">Eight-Dimension Progression Matrix &amp; Coverage</h3>
            <p className="text-xs text-slate-500 mb-4">
              Improvement is calculated only for paired Entry &amp; Exit observations. Coverage shows assessed students out of total.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 bg-slate-50">
                    <th className="py-2.5 px-3">Dimension</th>
                    <th className="py-2.5 px-3 text-right">Entry</th>
                    <th className="py-2.5 px-3 text-right">Periodic</th>
                    <th className="py-2.5 px-3 text-right">Exit</th>
                    <th className="py-2.5 px-3 text-right">Improvement</th>
                    <th className="py-2.5 px-3 text-right">Overall %</th>
                    <th className="py-2.5 px-3 text-right">Coverage (n)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dimensions.map((d: any) => (
                    <tr key={d.code} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-medium text-[#0f2744]">
                        <span className="inline-block w-6 h-6 rounded bg-[#0f2744]/10 text-[#0f2744] text-xs font-bold text-center leading-6 mr-2">
                          {d.code}
                        </span>
                        {d.name}
                      </td>
                      <td className="py-2.5 px-3 text-right">{d.entry_score ?? 'N/A'}</td>
                      <td className="py-2.5 px-3 text-right">{d.periodic_score ?? 'N/A'}</td>
                      <td className="py-2.5 px-3 text-right">{d.exit_score ?? 'N/A'}</td>
                      <td className="py-2.5 px-3 text-right font-semibold">
                        {d.improvement !== null ? (
                          <span className={d.improvement >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                            {d.improvement >= 0 ? `+${d.improvement}` : d.improvement} (n={d.paired_count})
                          </span>
                        ) : (
                          <span className="text-slate-400 font-normal">N/A</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">{d.percentage !== null ? `${d.percentage}%` : 'N/A'}</td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {d.coverage_pct}% ({d.covered_students}/{d.total_students})
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Programme-wise Heat Map */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <h3 className="text-base font-semibold text-[#0f2744] mb-1">Programme-wise Eight-Dimension Heat Map</h3>
            <p className="text-xs text-slate-500 mb-4">Comparative rubric scores (1.0 – 5.0) across UG &amp; PG programmes</p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase bg-slate-50">
                    <th className="py-2.5 px-3">Programme</th>
                    <th className="py-2.5 px-2 text-center">Students</th>
                    <th className="py-2.5 px-2 text-center">Avg CGPA</th>
                    {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map(c => (
                      <th key={c} className="py-2.5 px-2 text-center">Dim {c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {progComp.map((p: any) => (
                    <tr key={p.programme_id}>
                      <td className="py-2.5 px-3 font-medium text-[#0f2744]">
                        {p.programme_code} <span className="text-slate-400 font-normal">• {p.programme_name}</span>
                      </td>
                      <td className="py-2.5 px-2 text-center">{p.student_count}</td>
                      <td className="py-2.5 px-2 text-center font-semibold">{p.avg_cgpa ?? 'N/A'}</td>
                      {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map(c => {
                        const val = p.dimension_scores?.[c] ?? null;
                        return (
                          <td key={c} className="py-1.5 px-1 text-center">
                            <span className={`inline-block w-12 py-1 rounded ${heatColor(val)}`}>
                              {val !== null ? val : '—'}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
