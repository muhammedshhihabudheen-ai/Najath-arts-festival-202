import { useState } from 'react';
import {
  Award,
  CalendarDays,
  ClipboardList,
  FileSpreadsheet,
  Flag,
  LayoutDashboard,
  Lock,
  Search,
  Settings,
  Trophy,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AuditLog,
  FestivalSettings,
  IndividualChampion,
  Programme,
  ProgrammeResult,
  Registration,
  StudentPrivate,
  Team,
  TeamLeader,
  TeamPointLog,
  TeamStanding,
  UserAccount,
} from '../types/festival';
import { TabulationCenter } from './TabulationCenter';
import { AdminDashboard, type AdminTab } from './admin/AdminDashboard';
import { AdminMarksAndResultsSection } from './admin/AdminMarksAndResultsSection';
import { AdminParticipationSection } from './admin/AdminParticipationSection';
import { AdminProgrammesSection } from './admin/AdminProgrammesSection';
import {
  AdminGlobalSearchSection,
  AdminSettingsSection,
} from './admin/AdminSearchAndSettingsSection';
import { AdminStudentsSection } from './admin/AdminStudentsSection';
import { AdminTeamsSection } from './admin/AdminTeamsSection';

interface AdminPanelProps {
  user: User | null;
  isAdmin: boolean;
  isSeeded: boolean;
  students: StudentPrivate[];
  programmes: Programme[];
  registrations: Registration[];
  teams: Team[];
  allTeams: Team[];
  results: ProgrammeResult[];
  teamPointLogs: TeamPointLog[];
  settings: FestivalSettings;
  auditLogs: AuditLog[];
  teamStandings: TeamStanding[];
  champions: IndividualChampion[];
  teamLeaders?: TeamLeader[];
  usersList?: UserAccount[];
  onSignIn: () => void;
}

export function AdminPanel({
  user,
  isAdmin,
  isSeeded,
  students,
  programmes,
  registrations,
  teams,
  allTeams,
  results,
  teamPointLogs,
  settings,
  auditLogs,
  teamStandings,
  champions,
  teamLeaders = [],
  usersList = [],
  onSignIn,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [quickAddStudent, setQuickAddStudent] = useState(false);
  const [quickAddProgramme, setQuickAddProgramme] = useState(false);

  if (!user || !isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="mt-4 text-2xl font-display font-bold text-slate-900">
            Admin Console Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {user
              ? `Signed in as ${user.email}. Only authorized Arts Festival Administrators can access the Admin Console.`
              : 'Sign in with an authorized Arts Festival Administrator Google account to manage students, programmes, marks, and results.'}
          </p>
          {!user && (
            <button
              type="button"
              onClick={onSignIn}
              className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700"
            >
              Sign In as Admin
            </button>
          )}
        </div>
      </div>
    );
  }

  const navGroups: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'students', label: 'Students', icon: Users },
    { id: 'programmes', label: 'Programmes', icon: CalendarDays },
    { id: 'participations', label: 'Participations', icon: ClipboardList },
    { id: 'teams', label: 'Teams & Points', icon: Flag },
    { id: 'marks', label: 'Mark Entry', icon: Award },
    { id: 'results', label: 'Results Publisher', icon: Trophy },
    { id: 'tabulation', label: 'Tabulation & Export', icon: FileSpreadsheet },
    { id: 'search', label: 'Global Search', icon: Search },
    { id: 'settings', label: 'Settings & Audit', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar */}
        <aside className="lg:w-64 shrink-0">
          <div className="bg-white border border-slate-200 rounded-xl p-3 lg:sticky lg:top-22">
            <div className="px-3 py-2 border-b border-slate-100 mb-2">
              <p className="text-xs font-semibold text-slate-900">Admin Console</p>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>
            <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
              {navGroups.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 text-left ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0">
          {activeTab === 'dashboard' && (
            <AdminDashboard
              students={students}
              programmes={programmes}
              registrations={registrations}
              teams={teams}
              results={results}
              teamStandings={teamStandings}
              isSeeded={isSeeded}
              onSelectTab={setActiveTab}
              onQuickAddStudent={() => {
                setQuickAddStudent(true);
                setActiveTab('students');
              }}
              onQuickAddProgramme={() => {
                setQuickAddProgramme(true);
                setActiveTab('programmes');
              }}
            />
          )}

          {activeTab === 'students' && (
            <AdminStudentsSection
              students={students}
              teams={teams}
              allTeams={allTeams}
              programmes={programmes}
              registrations={registrations}
              results={results}
              settings={settings}
              openCreateSignal={quickAddStudent}
              onConsumeCreateSignal={() => setQuickAddStudent(false)}
            />
          )}

          {activeTab === 'programmes' && (
            <AdminProgrammesSection
              programmes={programmes}
              registrations={registrations}
              teams={teams}
              openCreateSignal={quickAddProgramme}
              onConsumeCreateSignal={() => setQuickAddProgramme(false)}
            />
          )}

          {activeTab === 'participations' && (
            <AdminParticipationSection
              students={students}
              programmes={programmes}
              registrations={registrations}
              results={results}
              teams={allTeams}
              settings={settings}
            />
          )}

          {activeTab === 'teams' && (
            <AdminTeamsSection
              teams={teams}
              allTeams={allTeams}
              teamStandings={teamStandings}
              students={students}
              programmes={programmes}
              registrations={registrations}
              results={results}
              teamPointLogs={teamPointLogs}
              teamLeaders={teamLeaders}
              usersList={usersList}
            />
          )}

          {(activeTab === 'marks' || activeTab === 'results') && (
            <AdminMarksAndResultsSection
              mode={activeTab}
              programmes={programmes}
              registrations={registrations}
              students={students}
              teams={allTeams}
              results={results}
              settings={settings}
            />
          )}

          {activeTab === 'tabulation' && (
            <div className="-mx-4 sm:-mx-6 lg:-mx-8 -my-8">
              <TabulationCenter
                settings={settings}
                teamStandings={teamStandings}
                results={results}
                champions={champions}
                teams={allTeams}
                isAdmin={isAdmin}
              />
            </div>
          )}

          {activeTab === 'search' && (
            <AdminGlobalSearchSection
              students={students}
              programmes={programmes}
              teams={allTeams}
              registrations={registrations}
              results={results}
            />
          )}

          {activeTab === 'settings' && (
            <AdminSettingsSection settings={settings} auditLogs={auditLogs} />
          )}
        </main>
      </div>
    </div>
  );
}
