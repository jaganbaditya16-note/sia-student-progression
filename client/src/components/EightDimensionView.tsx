import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardList, Plus, Save } from 'lucide-react';
import { apiFetch } from '../api';
import type { FrameworkMeta, Student } from '../types';

interface Props {
  meta: FrameworkMeta;
  initialDimension?: string;
}

export const EightDimensionView: React.FC<Props> = ({ meta, initialDimension = 'A' }) => {
  const [tab, setTab] = useState<'assess' | 'questionnaires'>('assess');
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [dimensionCode, setDimensionCode] = useState<string>(initialDimension);
  const [stage, setStage] = useState<'Entry' | 'Periodic' | 'Exit' | 'Post-Graduation'>('Entry');
  const [assessorType, setAssessorType] = useState<'Faculty' | 'Self' | 'Peer' | 'Mentor'>('Faculty');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [parameters, setParameters] = useState<any[]>([]);
  const [scores, setScores] = useState<Record<number, { score: string; is_na: boolean; remarks: string }>>({});
  const [saveMsg, setSaveMsg] = useState('');

  // Questionnaires state
  const [questionnaires, setQuestionnaires] = useState<any[]>([]);
  const [newQTitle, setNewQTitle] = useState('');
  const [newQType, setNewQType] = useState('Student Self-Assessment');
  const [newQDim, setNewQDim] = useState('G');
  const [newQText, setNewQText] = useState('');
  const [newQItemType, setNewQItemType] = useState('five_point');
  const [qItems, setQItems] = useState<Array<{ question_text: string; question_type: string }>>([]);

  useEffect(() => {
    setDimensionCode(initialDimension);
  }, [initialDimension]);

  useEffect(() => {
    apiFetch<Student[]>('/api/students').then(sts => {
      setStudents(sts);
      if (sts.length && !selectedStudentId) setSelectedStudentId(String(sts[0].id));
    });
    apiFetch('/api/questionnaires').then(setQuestionnaires);
  }, []);

  useEffect(() => {
    if (!selectedStudentId) return;
    const st = students.find(s => String(s.id) === selectedStudentId);
    const progQuery = st ? `&programme_id=${st.programme_id}` : '';
    apiFetch<any[]>(`/api/meta/parameters?dimension_code=${dimensionCode}${progQuery}`).then(params => {
      setParameters(params);
      const initial: Record<number, { score: string; is_na: boolean; remarks: string }> = {};
      for (const p of params) {
        initial[p.id] = { score: '3', is_na: false, remarks: '' };
      }
      setScores(initial);
    });
  }, [dimensionCode, selectedStudentId, students]);

  const handleSaveAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMsg('');
    const payload = {
      student_id: Number(selectedStudentId),
      dimension_code: dimensionCode,
      academic_year: academicYear,
      stage,
      assessor_type: assessorType,
      scores: parameters.map(p => ({
        parameter_id: p.id,
        score: scores[p.id]?.is_na ? null : Number(scores[p.id]?.score || 0),
        is_na: !!scores[p.id]?.is_na,
        remarks: scores[p.id]?.remarks || '',
      })),
    };
    const res = await apiFetch('/api/assessments/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setSaveMsg(`Saved ${res.saved} parameter observations for Dimension ${dimensionCode} (${stage}).`);
  };

  const handleAddQItem = () => {
    if (!newQText.trim()) return;
    setQItems([...qItems, { question_text: newQText.trim(), question_type: newQItemType }]);
    setNewQText('');
  };

  const handleCreateQuestionnaire = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQTitle.trim() || qItems.length === 0) return;
    await apiFetch('/api/questionnaires', {
      method: 'POST',
      body: JSON.stringify({
        title: newQTitle,
        questionnaire_type: newQType,
        dimension_code: newQDim,
        reusable_entry_exit: 1,
        questions: qItems,
      }),
    });
    setNewQTitle('');
    setQItems([]);
    const updated = await apiFetch('/api/questionnaires');
    setQuestionnaires(updated);
  };

  const currentDim = meta.dimensions.find(d => d.code === dimensionCode);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          onClick={() => setTab('assess')}
          className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer ${
            tab === 'assess' ? 'bg-[#0f2744] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          Eight-Dimension Rubric Assessment
        </button>
        <button
          onClick={() => setTab('questionnaires')}
          className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer ${
            tab === 'questionnaires' ? 'bg-[#0f2744] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          Questionnaire &amp; Rubric Builder
        </button>
      </div>

      {tab === 'assess' ? (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Rubric Legend */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#0f2744]">Standardised 5-Point Rubric</h3>
              <p className="text-xs text-slate-500 mt-0.5">Select N/A when a parameter is not applicable to the programme or stage.</p>
            </div>
            <div className="space-y-2">
              {meta.rubric_levels.map(r => (
                <div key={r.score} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                  <div className="font-semibold text-[#0f2744]">{r.score} — {r.label}</div>
                  <div className="text-slate-500 mt-0.5">{r.description}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Assessment Form */}
          <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <div className="border-b border-slate-100 pb-3 mb-4">
              <h3 className="text-base font-bold text-[#0f2744]">
                Dimension {dimensionCode}: {currentDim?.name}
              </h3>
              <p className="text-xs text-slate-500">{currentDim?.description}</p>
            </div>

            {saveMsg && (
              <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> {saveMsg}
              </div>
            )}

            <form onSubmit={handleSaveAssessment} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Student</label>
                  <select
                    value={selectedStudentId}
                    onChange={e => setSelectedStudentId(e.target.value)}
                    className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    {students.map(s => <option key={s.id} value={s.id}>{s.student_code} — {s.full_name} ({s.programme_code})</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Dimension</label>
                  <select
                    value={dimensionCode}
                    onChange={e => setDimensionCode(e.target.value)}
                    className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    {meta.dimensions.map(d => <option key={d.code} value={d.code}>{d.code}: {d.short_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Assessment Stage</label>
                  <select
                    value={stage}
                    onChange={e => setStage(e.target.value as any)}
                    className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    {['Entry', 'Periodic', 'Exit', 'Post-Graduation'].map(st => <option key={st} value={st}>{st}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Assessor &amp; Year</label>
                  <div className="flex gap-1.5 mt-1">
                    <select
                      value={assessorType}
                      onChange={e => setAssessorType(e.target.value as any)}
                      className="w-1/2 px-2 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                    >
                      {['Faculty', 'Self', 'Peer', 'Mentor'].map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                    <input
                      type="text"
                      value={academicYear}
                      onChange={e => setAcademicYear(e.target.value)}
                      className="w-1/2 px-2 py-2 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2.5 px-3">Parameter</th>
                      <th className="py-2.5 px-3 w-36">Score (1–5)</th>
                      <th className="py-2.5 px-3 w-16 text-center">N/A</th>
                      <th className="py-2.5 px-3">Observation / Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parameters.map(p => {
                      const val = scores[p.id] || { score: '3', is_na: false, remarks: '' };
                      return (
                        <tr key={p.id}>
                          <td className="py-2.5 px-3 font-medium text-[#0f2744]">
                            {p.parameter_name}
                            {p.programme_id && (
                              <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#f5ecd2] text-[#0f2744]">Programme-Specific</span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <select
                              disabled={val.is_na}
                              value={val.score}
                              onChange={e => setScores({ ...scores, [p.id]: { ...val, score: e.target.value } })}
                              className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-100"
                            >
                              <option value="1">1 - Beginning</option>
                              <option value="2">2 - Developing</option>
                              <option value="3">3 - Competent</option>
                              <option value="4">4 - Proficient</option>
                              <option value="5">5 - Advanced</option>
                            </select>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={val.is_na}
                              onChange={e => setScores({ ...scores, [p.id]: { ...val, is_na: e.target.checked } })}
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              placeholder="Optional evidence/observation note"
                              value={val.remarks}
                              onChange={e => setScores({ ...scores, [p.id]: { ...val, remarks: e.target.value } })}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#0f2744] hover:bg-[#1a3a5f] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" /> Save Assessment Observations
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <h3 className="text-base font-bold text-[#0f2744] mb-3 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#c9a227]" /> Create Reusable Entry/Exit Questionnaire
            </h3>
            <form onSubmit={handleCreateQuestionnaire} className="space-y-3 text-sm">
              <div>
                <label className="text-xs font-semibold text-slate-600">Questionnaire Title</label>
                <input
                  type="text"
                  value={newQTitle}
                  onChange={e => setNewQTitle(e.target.value)}
                  placeholder="e.g., TY Exit Technical & Career Readiness Survey"
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Type</label>
                  <select value={newQType} onChange={e => setNewQType(e.target.value)} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option>Entry-level Questionnaire</option>
                    <option>Exit-level Questionnaire</option>
                    <option>Student Self-Assessment</option>
                    <option>Faculty Evaluation Rubric</option>
                    <option>Mentor Evaluation</option>
                    <option>Student Satisfaction Survey</option>
                    <option>Technical Skill Assessment</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Linked Dimension</label>
                  <select value={newQDim} onChange={e => setNewQDim(e.target.value)} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    {meta.dimensions.map(d => <option key={d.code} value={d.code}>{d.code}: {d.short_name}</option>)}
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <label className="text-xs font-semibold text-slate-600">Add Question Item</label>
                <div className="flex gap-2 mt-1">
                  <input
                    type="text"
                    value={newQText}
                    onChange={e => setNewQText(e.target.value)}
                    placeholder="Enter question or rubric prompt..."
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                  <select value={newQItemType} onChange={e => setNewQItemType(e.target.value)} className="px-2 py-2 border border-slate-300 rounded-lg bg-white text-xs">
                    <option value="five_point">5-Point Scale</option>
                    <option value="mcq">Multiple Choice</option>
                    <option value="yes_no">Yes / No</option>
                    <option value="short_answer">Short Answer</option>
                    <option value="descriptive">Descriptive</option>
                    <option value="evidence_upload">Evidence Upload</option>
                  </select>
                  <button type="button" onClick={handleAddQItem} className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium cursor-pointer">
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {qItems.length > 0 && (
                <ul className="space-y-1.5 text-xs bg-slate-50 p-3 rounded-lg">
                  {qItems.map((it, idx) => (
                    <li key={idx} className="flex justify-between">
                      <span>{idx + 1}. {it.question_text}</span>
                      <span className="text-slate-400">{it.question_type}</span>
                    </li>
                  ))}
                </ul>
              )}

              <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white text-sm font-medium cursor-pointer">
                Publish Questionnaire
              </button>
            </form>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-base font-bold text-[#0f2744]">Configured Institutional Questionnaires</h3>
            {questionnaires.map(q => (
              <div key={q.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-[#0f2744]">{q.title}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-[#0f2744]/10 text-[#0f2744] font-medium">
                    Dim {q.dimension_code} • {q.questionnaire_type}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{q.description}</p>
                <div className="text-xs text-slate-600 mt-2">
                  <strong>{q.questions?.length || 0}</strong> items • Reusable at Entry &amp; Exit: <strong>{q.reusable_entry_exit ? 'Yes' : 'No'}</strong>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
