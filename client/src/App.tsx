import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard, Users, TrendingUp, Layers, Cpu, MessageSquare, Award,
  FlaskConical, Briefcase, Sparkles, Smile, GraduationCap, FolderOpen,
  FileBarChart2, HeartHandshake, ArrowUpDown, Settings, LogOut, Menu, X, ShieldCheck,
} from 'lucide-react';
import { apiFetch, clearAuthSession, getStoredToken } from './api';
import { getRolePolicy } from './permissions';
import type { FrameworkMeta, NavSection, User } from './types';
import { LoginScreen } from './components/LoginScreen';
import { RoleDashboards } from './components/RoleDashboards';
import { StudentManagementView } from './components/StudentManagementView';
import { AcademicProgressionView } from './components/AcademicProgressionView';
import { EightDimensionView } from './components/EightDimensionView';
import { DimensionModulesView } from './components/DimensionModulesView';
import { EvidenceRepositoryView } from './components/EvidenceRepositoryView';
import { IqacReportsView } from './components/IqacReportsView';
import { InterventionMentoringView } from './components/InterventionMentoringView';
import { ImportExportView } from './components/ImportExportView';
import { AdministrationView } from './components/AdministrationView';
import { DepartmentMentorsView } from './components/DepartmentMentorsView';

const SIDEBAR_ITEMS: Array<{ id: NavSection; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Student Management', icon: Users },
  { id: 'department-mentors', label: 'Department Mentors', icon: ShieldCheck },
  { id: 'academic-progression', label: 'Academic Progression', icon: TrendingUp },
  { id: 'eight-dimension', label: 'Eight-Dimension Assessment', icon: Layers },
  { id: 'technical-skills', label: 'Technical Skills', icon: Cpu },
  { id: 'soft-skills', label: 'Soft Skills', icon: MessageSquare },
  { id: 'cocurricular', label: 'Co-curricular Activities', icon: Award },
  { id: 'research', label: 'Research and Innovation', icon: FlaskConical },
  { id: 'career-readiness', label: 'Career Readiness', icon: Briefcase },
  { id: 'personal-development', label: 'Personal Development', icon: Sparkles },
  { id: 'student-satisfaction', label: 'Student Satisfaction', icon: Smile },
  { id: 'graduate-outcomes', label: 'Graduate Outcomes', icon: GraduationCap },
  { id: 'evidence', label: 'Evidence Repository', icon: FolderOpen },
  { id: 'iqac-reports', label: 'IQAC Reports', icon: FileBarChart2 },
  { id: 'interventions', label: 'Intervention and Mentoring', icon: HeartHandshake },
  { id: 'import-export', label: 'Import / Export', icon: ArrowUpDown },
  { id: 'administration', label: 'Administration', icon: Settings },
];

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [meta, setMeta] = useState<FrameworkMeta | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [initializing, setInitializing] = useState(true);

  const loadSessionAndMeta = async () => {
    const token = getStoredToken();
    if (!token) {
      setInitializing(false);
      return;
    }
    try {
      const me = await apiFetch<{ user: User }>('/api/auth/me');
      setUser(me.user);
      const fw = await apiFetch<FrameworkMeta>('/api/meta/framework');
      setMeta(fw);
    } catch {
      clearAuthSession();
      setUser(null);
    } finally {
      setInitializing(false);
    }
  };

  useEffect(() => {
    loadSessionAndMeta();
  }, []);

  const handleLogin = async (loggedInUser: User) => {
    setUser(loggedInUser);
    setActiveNav('dashboard');
    const fw = await apiFetch<FrameworkMeta>('/api/meta/framework');
    setMeta(fw);
  };

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
    setMeta(null);
  };

  const refreshMeta = async () => {
    const fw = await apiFetch<FrameworkMeta>('/api/meta/framework');
    setMeta(fw);
  };

  if (initializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-[#0f2744] text-sm font-medium">
        Loading S.I.A. College Progression Portal...
      </div>
    );
  }

  if (!user || !meta) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  const policy = getRolePolicy(user.role);
  const visibleSidebarItems = SIDEBAR_ITEMS.filter(item => policy.allowedNav.includes(item.id));
  const activeItem = visibleSidebarItems.find(i => i.id === activeNav) || visibleSidebarItems[0];

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Institutional Navy Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-[#0f2744] text-white flex flex-col transition-transform duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#c9a227] text-[#0f2744] flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <div className="text-xs font-bold tracking-wide text-white">S.I.A. COLLEGE</div>
              <div className="text-[10px] text-[#c9a227] font-medium">Autonomous • NAAC B+</div>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
          {visibleSidebarItems.map(item => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => { setActiveNav(item.id); setSidebarOpen(false); }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition text-left cursor-pointer ${
                  isActive
                    ? 'bg-[#c9a227] text-[#0f2744] font-semibold shadow-xs'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 text-xs">
          <div className="px-2 py-1.5 rounded-lg bg-white/5 mb-2">
            <div className="font-semibold text-white truncate">{user.full_name}</div>
            <div className="text-[11px] text-[#c9a227]">{user.role}</div>
            {user.department_name && (
              <div className="text-[10px] text-slate-300 truncate">{user.department_name}</div>
            )}
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 lg:px-8 py-3.5 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 text-slate-600"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-base lg:text-lg font-bold text-[#0f2744]">
                {activeItem?.label}
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                The South Indian Association’s The S.I.A. College of Higher Education (Autonomous) • Dombivli East
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-[#c9a227]" />
              IQAC Holistic Analytics
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-7 max-w-[1440px] w-full mx-auto">
          {activeNav === 'dashboard' && <RoleDashboards user={user} meta={meta} onNavigate={setActiveNav} />}
          {activeNav === 'students' && <StudentManagementView meta={meta} />}
          {activeNav === 'department-mentors' && <DepartmentMentorsView user={user} meta={meta} />}
          {activeNav === 'academic-progression' && <AcademicProgressionView meta={meta} />}
          {activeNav === 'eight-dimension' && <EightDimensionView meta={meta} user={user} />}
          {(activeNav === 'technical-skills' ||
            activeNav === 'soft-skills' ||
            activeNav === 'cocurricular' ||
            activeNav === 'research' ||
            activeNav === 'career-readiness' ||
            activeNav === 'personal-development' ||
            activeNav === 'student-satisfaction' ||
            activeNav === 'graduate-outcomes') && (
            <DimensionModulesView mode={activeNav} meta={meta} user={user} />
          )}
          {activeNav === 'evidence' && <EvidenceRepositoryView meta={meta} user={user} />}
          {activeNav === 'iqac-reports' && <IqacReportsView meta={meta} />}
          {activeNav === 'interventions' && <InterventionMentoringView />}
          {activeNav === 'import-export' && <ImportExportView />}
          {activeNav === 'administration' && <AdministrationView meta={meta} onRefreshMeta={refreshMeta} />}
        </main>
      </div>
    </div>
  );
}

export default App;
