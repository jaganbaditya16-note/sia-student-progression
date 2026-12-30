import React, { useState } from 'react';
import { GraduationCap, ShieldCheck, Lock, User as UserIcon, ArrowRight } from 'lucide-react';
import { apiFetch, setAuthSession } from '../api';
import { ROLE_POLICIES } from '../permissions';
import type { User } from '../types';

interface Props {
  onLogin: (user: User) => void;
}

const QUICK_ROLES = Object.values(ROLE_POLICIES);

export const LoginScreen: React.FC<Props> = ({ onLogin }) => {
  const [username, setUsername] = useState('iqac');
  const [password, setPassword] = useState('Sia@2026');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAuthSession(res.token, res.user);
      onLogin(res.user);
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Institutional Panel */}
      <div className="lg:w-1/2 bg-[#0f2744] text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#c9a227]/10 rounded-full -translate-y-1/2 translate-x-1/3 blur-3xl pointer-events-none" />
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-[#c9a227]/40 text-[#f5ecd2] text-xs font-medium tracking-wide mb-6">
            <ShieldCheck className="w-3.5 h-3.5 text-[#c9a227]" />
            Affiliated to University of Mumbai • Reaccredited B+ by NAAC
          </div>
          <div className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-xl bg-[#c9a227] text-[#0f2744] flex items-center justify-center shrink-0 shadow-lg">
              <GraduationCap className="w-7 h-7" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-[#c9a227] font-semibold">
                The South Indian Association’s
              </p>
              <h1 className="text-2xl lg:text-3xl font-bold tracking-tight mt-0.5">
                The S.I.A. College of Higher Education (Autonomous)
              </h1>
              <p className="text-slate-300 text-sm mt-1">Dombivli East, Maharashtra, India</p>
            </div>
          </div>

          <div className="mt-10 border-t border-white/10 pt-8">
            <h2 className="text-lg font-semibold text-white">
              Holistic Student Progression &amp; Institutional Analytics Portal
            </h2>
            <p className="text-sm text-slate-300 mt-2 leading-relaxed max-w-xl">
              An evidence-based institutional framework measuring academic growth, technical &amp; soft skills,
              co-curricular leadership, research aptitude, career readiness, personal development, and
              institutional contribution from admission to graduation across all UG &amp; PG programmes.
            </p>
          </div>
        </div>

        <div className="relative z-10 mt-10 pt-6 border-t border-white/10 flex flex-wrap gap-3 text-xs text-slate-300">
          <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">Tracking Academic Growth</span>
          <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">Measuring Skill Development</span>
          <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">Evaluating Student Outcomes</span>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 lg:p-14">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
          <h3 className="text-xl font-bold text-[#0f2744]">Institutional Sign In</h3>
          <p className="text-sm text-slate-500 mt-1">Role-based access for IQAC, Faculty, Examination &amp; Administration</p>

          {error && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Username
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0f2744]/20 focus:border-[#0f2744]"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0f2744]/20 focus:border-[#0f2744]"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0f2744] hover:bg-[#1a3a5f] text-white font-medium text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Authenticating...' : 'Sign In to Portal'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Quick Role Switch (Default Password: <code className="text-slate-600">Sia@2026</code>)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ROLES.map(r => (
                <button
                  key={r.username}
                  type="button"
                  onClick={() => { setUsername(r.username); setPassword('Sia@2026'); }}
                  className={`text-xs px-2.5 py-1 rounded-md border transition cursor-pointer ${
                    username === r.username
                      ? 'bg-[#0f2744] text-white border-[#0f2744]'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase text-slate-400 mr-1">Student Logins:</span>
              {[
                { u: 'student', label: 'Aarav (High CGPA)' },
                { u: 'student_risk', label: 'Rohan (Low Att/CGPA/CC Alerts)' },
              ].map(s => (
                <button
                  key={s.u}
                  type="button"
                  onClick={() => { setUsername(s.u); setPassword('Sia@2026'); }}
                  className={`text-[11px] px-2 py-0.5 rounded border cursor-pointer ${
                    username === s.u ? 'bg-emerald-600 text-white border-emerald-600 font-semibold' : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase text-slate-400 mr-1">Dept HODs:</span>
              {[
                { u: 'hod_it', label: 'HOD IT' },
                { u: 'hod_ds', label: 'HOD DS' },
                { u: 'hod_ai', label: 'HOD AI' },
                { u: 'hod_com', label: 'HOD COM' },
                { u: 'hod_bbi', label: 'HOD BBI' },
                { u: 'hod_baf', label: 'HOD BAF' },
                { u: 'hod_bms', label: 'HOD BMS' },
                { u: 'hod_bammc', label: 'HOD BAMMC' },
              ].map(d => (
                <button
                  key={d.u}
                  type="button"
                  onClick={() => { setUsername(d.u); setPassword('Sia@2026'); }}
                  className={`text-[11px] px-2 py-0.5 rounded border cursor-pointer ${
                    username === d.u ? 'bg-[#c9a227] text-[#0f2744] border-[#c9a227] font-semibold' : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase text-slate-400 mr-1">MU Coordinators:</span>
              {[
                { u: 'nss_po', label: 'NSS PO' },
                { u: 'dlle_coord', label: 'DLLE' },
                { u: 'cultural_coord', label: 'Cultural' },
                { u: 'sports_coord', label: 'Sports' },
                { u: 'prog_coord', label: 'Programme Coord' },
              ].map(c => (
                <button
                  key={c.u}
                  type="button"
                  onClick={() => { setUsername(c.u); setPassword('Sia@2026'); }}
                  className={`text-[11px] px-2 py-0.5 rounded border cursor-pointer ${
                    username === c.u ? 'bg-[#c9a227] text-[#0f2744] border-[#c9a227] font-semibold' : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            {QUICK_ROLES.find(r => r.username === username) && (
              <div className="mt-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
                <div><strong>Username:</strong> <code>{username}</code> • <strong>Password:</strong> <code>Sia@2026</code></div>
                <div><strong>Sees:</strong> {QUICK_ROLES.find(r => r.username === username)?.canSee}</div>
                <div><strong>Changes:</strong> {QUICK_ROLES.find(r => r.username === username)?.canChange}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
