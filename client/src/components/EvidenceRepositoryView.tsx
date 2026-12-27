import React, { useEffect, useState } from 'react';
import { Upload, Download, FolderCheck, CheckCircle2, XCircle, Clock, ShieldCheck } from 'lucide-react';
import { apiFetch, getDownloadUrl } from '../api';
import type { FrameworkMeta, Student, User } from '../types';

interface Props {
  meta: FrameworkMeta;
  user: User;
}

const DOC_CATEGORIES = [
  { value: 'General', label: 'General Document (Teacher → HOD → Principal)' },
  { value: 'NSS', label: 'NSS Certificate / Camp (NSS PO → Principal)' },
  { value: 'DLLE', label: 'DLLE Extension Project (DLLE Convenor → Principal)' },
  { value: 'Cultural', label: 'Cultural / Youth Fest (Cultural Coord → Principal)' },
  { value: 'Sports', label: 'Sports / Tournament (Sports Coord → Principal)' },
  { value: 'Programme', label: 'Programme / Dept Certificate (Programme Coord → Principal)' },
];

export const EvidenceRepositoryView: React.FC<Props> = ({ meta, user }) => {
  const [files, setFiles] = useState<any[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [dimFilter, setDimFilter] = useState('');
  const [viewMode, setViewMode] = useState<'all' | 'queue' | 'approved'>('all');

  const [title, setTitle] = useState('');
  const [studentId, setStudentId] = useState('');
  const [dimensionCode, setDimensionCode] = useState('D');
  const [docCategory, setDocCategory] = useState('General');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const loadFiles = async () => {
    const qs = new URLSearchParams();
    if (dimFilter) qs.set('dimension_code', dimFilter);
    if (viewMode === 'approved') qs.set('approved_only', 'true');
    const [ev, sts] = await Promise.all([
      apiFetch(`/api/evidence?${qs.toString()}`),
      apiFetch<Student[]>('/api/students'),
    ]);
    setFiles(ev);
    setStudents(sts);
    if (sts.length === 1 && !studentId) {
      setStudentId(String(sts[0].id));
    }
  };

  useEffect(() => {
    loadFiles();
  }, [dimFilter, viewMode]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setMsg('');
    setErrMsg('');
    const fd = new FormData();
    fd.append('title', title);
    if (studentId) fd.append('student_id', studentId);
    fd.append('dimension_code', dimensionCode);
    fd.append('doc_category', docCategory);
    fd.append('academic_year', academicYear);
    fd.append('description', description);
    fd.append('file', selectedFile);

    const res = await apiFetch<any>('/api/evidence', { method: 'POST', body: fd });
    setMsg(
      res.verification_status === 'Approved'
        ? 'Evidence uploaded and approved.'
        : `Uploaded! Current stage: ${res.verification_status} (will appear as Approved after verification).`
    );
    setTitle('');
    setDescription('');
    setSelectedFile(null);
    loadFiles();
  };

  const canVerifyRow = (f: any) => {
    if (isSpectator || f.verification_status === 'Approved' || f.verification_status === 'Rejected') return false;
    const role = user.role;
    if (role === 'Administrator') return true;
    const sameDept = !f.student_department_id || Number(f.student_department_id) === Number(user.department_id);
    if (f.verification_status === 'Pending Teacher') {
      return (role === 'Faculty / Mentor' || role === 'HOD / Department Coordinator') && sameDept;
    }
    if (f.verification_status === 'Pending Coordinator') {
      if (role === 'Activity Coordinator' && user.coordinator_scope === f.coordinator_scope) return true;
      if (f.coordinator_scope === 'Programme' && role === 'HOD / Department Coordinator' && sameDept) return true;
      return false;
    }
    if (f.verification_status === 'Pending HOD') {
      return role === 'HOD / Department Coordinator' && sameDept;
    }
    if (f.verification_status === 'Pending Principal') {
      return role === 'Principal';
    }
    return false;
  };

  const handleVerify = async (id: number, action: 'approve' | 'reject') => {
    setMsg('');
    setErrMsg('');
    let rejection_reason = '';
    if (action === 'reject') {
      rejection_reason = window.prompt('Enter reason for returning/rejecting this document:') || 'Returned by verifier';
    }
    try {
      const res = await apiFetch<any>(`/api/evidence/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ action, rejection_reason }),
      });
      setMsg(`Document #${id} updated to: ${res.verification_status}`);
      loadFiles();
    } catch (err: any) {
      setErrMsg(err.message || 'Verification failed');
    }
  };

  const displayedFiles = viewMode === 'queue' ? files.filter(canVerifyRow) : files;

  const statusBadge = (status: string) => {
    if (status === 'Approved') return 'bg-emerald-100 text-emerald-800';
    if (status === 'Rejected') return 'bg-rose-100 text-rose-800';
    return 'bg-amber-100 text-amber-800';
  };

  const isSpectator = user.role === 'IQAC Coordinator' || user.role === 'Principal';

  return (
    <div className="space-y-6">
      {!isSpectator && (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-base font-bold text-[#0f2744] mb-1 flex items-center gap-2">
          <FolderCheck className="w-4 h-4 text-[#c9a227]" /> Upload Verifiable Evidence &amp; Certificates
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          General documents follow <strong>Teacher → HOD → Principal</strong> verification. University certificates (NSS, DLLE, Cultural, Sports, Programme) are routed to their designated <strong>Coordinator → Principal</strong> before being published as Approved.
        </p>
        {msg && <div className="mb-3 p-2.5 rounded bg-emerald-50 text-emerald-800 text-xs">{msg}</div>}
        {errMsg && <div className="mb-3 p-2.5 rounded bg-rose-50 text-rose-800 text-xs">{errMsg}</div>}

        <form onSubmit={handleUpload} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input type="text" placeholder="Document / Certificate Title *" value={title} onChange={e => setTitle(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" required />
          <select value={docCategory} onChange={e => setDocCategory(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            {DOC_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <select value={studentId} onChange={e => setStudentId(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            {students.length > 1 && <option value="">Institutional / General Evidence</option>}
            {students.map(s => <option key={s.id} value={s.id}>{s.student_code} — {s.full_name}</option>)}
          </select>
          <select value={dimensionCode} onChange={e => setDimensionCode(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            {meta.dimensions.map(d => <option key={d.code} value={d.code}>Dim {d.code}: {d.short_name}</option>)}
          </select>
          <input type="text" placeholder="Academic Year" value={academicYear} onChange={e => setAcademicYear(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" required />
          <input type="file" onChange={e => setSelectedFile(e.target.files?.[0] || null)} className="px-2 py-1.5 border border-slate-300 rounded-lg bg-slate-50" required />
          <input type="text" placeholder="Description / Event / Certificate No." value={description} onChange={e => setDescription(e.target.value)} className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg" />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <Upload className="w-4 h-4" /> Submit for Verification
          </button>
        </form>
      </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {[
              { id: 'all', label: `All Records (${files.length})` },
              { id: 'queue', label: `My Verification Queue (${files.filter(canVerifyRow).length})` },
              { id: 'approved', label: 'Approved & Published' },
            ].map(t => (
              <button
                key={t.id}
                onClick={() => setViewMode(t.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  viewMode === t.id ? 'bg-[#0f2744] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select value={dimFilter} onChange={e => setDimFilter(e.target.value)} className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-white">
            <option value="">All Dimensions</option>
            {meta.dimensions.map(d => <option key={d.code} value={d.code}>Dim {d.code}: {d.short_name}</option>)}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2.5 px-3">Title &amp; Category</th>
                <th className="py-2.5 px-3">Student</th>
                <th className="py-2.5 px-3">Verification Trail</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions &amp; File</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedFiles.length === 0 ? (
                <tr><td colSpan={5} className="py-6 text-center text-slate-400">No evidence files in this view.</td></tr>
              ) : displayedFiles.map(f => (
                <tr key={f.id}>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-[#0f2744]">{f.title}</div>
                    <div className="text-[11px] text-slate-500">{f.doc_category || 'General'} • Dim {f.dimension_code || '—'} • {f.academic_year}</div>
                  </td>
                  <td className="py-2.5 px-3">{f.student_code ? `${f.student_code} (${f.full_name})` : 'Institutional'}</td>
                  <td className="py-2.5 px-3 text-[11px] text-slate-600 space-y-0.5">
                    {f.teacher_verified_by && <div>Teacher ✓ {f.teacher_verified_by}</div>}
                    {f.coordinator_verified_by && <div>{f.coordinator_scope} Coord ✓ {f.coordinator_verified_by}</div>}
                    {f.hod_verified_by && <div>HOD ✓ {f.hod_verified_by}</div>}
                    {f.principal_approved_by && <div className="text-emerald-700 font-semibold">Principal ✓ {f.principal_approved_by}</div>}
                    {f.rejection_reason && <div className="text-rose-700">Returned: {f.rejection_reason}</div>}
                    {!f.teacher_verified_by && !f.coordinator_verified_by && !f.hod_verified_by && !f.principal_approved_by && !f.rejection_reason && (
                      <span className="text-slate-400 inline-flex items-center gap-1"><Clock className="w-3 h-3" /> Awaiting review</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${statusBadge(f.verification_status || 'Approved')}`}>
                      {f.verification_status === 'Approved' && <ShieldCheck className="w-3 h-3" />}
                      {f.verification_status || 'Approved'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                    {canVerifyRow(f) && (
                      <>
                        <button
                          onClick={() => handleVerify(f.id, 'approve')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Verify
                        </button>
                        <button
                          onClick={() => handleVerify(f.id, 'reject')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}
                    <a
                      href={getDownloadUrl(`/api/evidence/${f.id}/download`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0f2744]/10 text-[#0f2744] hover:bg-[#0f2744]/20 font-medium"
                    >
                      <Download className="w-3.5 h-3.5" /> {f.file_name}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
