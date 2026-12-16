import React, { useEffect, useState } from 'react';
import { Upload, Download, FolderCheck } from 'lucide-react';
import { apiFetch, getDownloadUrl } from '../api';
import type { FrameworkMeta, Student } from '../types';

interface Props {
  meta: FrameworkMeta;
}

export const EvidenceRepositoryView: React.FC<Props> = ({ meta }) => {
  const [files, setFiles] = useState<any[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [dimFilter, setDimFilter] = useState('');
  const [title, setTitle] = useState('');
  const [studentId, setStudentId] = useState('');
  const [dimensionCode, setDimensionCode] = useState('E');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [msg, setMsg] = useState('');

  const loadFiles = async () => {
    const qs = dimFilter ? `?dimension_code=${dimFilter}` : '';
    const [ev, sts] = await Promise.all([
      apiFetch(`/api/evidence${qs}`),
      apiFetch<Student[]>('/api/students'),
    ]);
    setFiles(ev);
    setStudents(sts);
  };

  useEffect(() => {
    loadFiles();
  }, [dimFilter]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    const fd = new FormData();
    fd.append('title', title);
    if (studentId) fd.append('student_id', studentId);
    fd.append('dimension_code', dimensionCode);
    fd.append('academic_year', academicYear);
    fd.append('description', description);
    fd.append('file', selectedFile);

    await apiFetch('/api/evidence', { method: 'POST', body: fd });
    setMsg('Evidence document uploaded and linked to IQAC repository.');
    setTitle('');
    setDescription('');
    setSelectedFile(null);
    loadFiles();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-base font-bold text-[#0f2744] mb-1 flex items-center gap-2">
          <FolderCheck className="w-4 h-4 text-[#c9a227]" /> Upload Verifiable IQAC Evidence
        </h3>
        <p className="text-xs text-slate-500 mb-4">Supports PDF, images, certificates, project reports, and Excel sheets linked to students and dimensions.</p>
        {msg && <div className="mb-3 p-2.5 rounded bg-emerald-50 text-emerald-800 text-xs">{msg}</div>}
        <form onSubmit={handleUpload} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input type="text" placeholder="Evidence Title *" value={title} onChange={e => setTitle(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" required />
          <select value={studentId} onChange={e => setStudentId(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            <option value="">Institutional / General Evidence</option>
            {students.map(s => <option key={s.id} value={s.id}>{s.student_code} — {s.full_name}</option>)}
          </select>
          <select value={dimensionCode} onChange={e => setDimensionCode(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            {meta.dimensions.map(d => <option key={d.code} value={d.code}>Dim {d.code}: {d.short_name}</option>)}
          </select>
          <input type="text" placeholder="Academic Year" value={academicYear} onChange={e => setAcademicYear(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" required />
          <input type="text" placeholder="Description" value={description} onChange={e => setDescription(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" />
          <input type="file" onChange={e => setSelectedFile(e.target.files?.[0] || null)} className="px-2 py-1.5 border border-slate-300 rounded-lg bg-slate-50" required />
          <div className="sm:col-span-3 flex justify-end">
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-4 h-4" /> Upload Evidence
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-bold text-[#0f2744]">Evidence Records ({files.length})</h4>
          <select value={dimFilter} onChange={e => setDimFilter(e.target.value)} className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-white">
            <option value="">All Dimensions</option>
            {meta.dimensions.map(d => <option key={d.code} value={d.code}>Dim {d.code}: {d.short_name}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2.5 px-3">Title</th>
                <th className="py-2.5 px-3">Student</th>
                <th className="py-2.5 px-3">Dimension</th>
                <th className="py-2.5 px-3">Academic Year</th>
                <th className="py-2.5 px-3">Uploaded By</th>
                <th className="py-2.5 px-3 text-right">File</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {files.length === 0 ? (
                <tr><td colSpan={6} className="py-6 text-center text-slate-400">No evidence files uploaded yet.</td></tr>
              ) : files.map(f => (
                <tr key={f.id}>
                  <td className="py-2.5 px-3 font-semibold text-[#0f2744]">{f.title}</td>
                  <td className="py-2.5 px-3">{f.student_code ? `${f.student_code} (${f.full_name})` : 'Institutional'}</td>
                  <td className="py-2.5 px-3">Dim {f.dimension_code || '—'}</td>
                  <td className="py-2.5 px-3">{f.academic_year}</td>
                  <td className="py-2.5 px-3">{f.uploaded_by_name}</td>
                  <td className="py-2.5 px-3 text-right">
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
