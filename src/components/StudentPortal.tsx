import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  LogIn,
  ShieldCheck,
  Trophy,
  UserCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  checkParticipationEligibility,
  formatStageLabel,
  getEffectiveStudentLimits,
  getStudentCategoryUsage,
  resolveStageCategory,
} from '../lib/festivalCalculations';
import {
  registerForProgramme,
  registerStudentRecord,
  updateRegistrationStatus,
  updateStudentRecord,
} from '../services/festivalService';
import type {
  FestivalSettings,
  Programme,
  ProgrammeResult,
  Registration,
  StageCategory,
  StudentPrivate,
  Team,
  TeamStanding,
} from '../types/festival';
import { ConfirmModal } from './ConfirmModal';
import { TeamLogoBadge } from './TeamLogoBadge';
import { useToast } from './ToastProvider';
import type { AppRoute } from './TopBar';

interface StudentPortalProps {
  user: User | null;
  isAdmin: boolean;
  isTeamLeader?: boolean;
  currentStudent: StudentPrivate | null;
  onStudentRegistered: (student: StudentPrivate) => void;
  teams: Team[];
  allTeams: Team[];
  teamStandings: TeamStanding[];
  programmes: Programme[];
  registrations: Registration[];
  results: ProgrammeResult[];
  settings: FestivalSettings;
  onSignIn: () => void;
  onNavigate: (route: AppRoute) => void;
}

export function StudentPortal({
  user,
  isAdmin,
  isTeamLeader = false,
  currentStudent,
  onStudentRegistered,
  teams,
  allTeams,
  teamStandings,
  programmes,
  registrations,
  results,
  settings,
  onSignIn,
  onNavigate,
}: StudentPortalProps) {
  const { notify } = useToast();
  const [subTab, setSubTab] = useState<'register' | 'my-events' | 'results' | 'profile'>('register');
  const teamName = (id?: string) =>
    allTeams.find((t) => t.id === id)?.name || id || '—';

  // Registration Form State
  const [name, setName] = useState(user?.displayName || '');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [department, setDepartment] = useState('');
  const [year, setYear] = useState('1st Year');
  const [teamId, setTeamId] = useState(teams[0]?.id || 'signet');
  const [savingProfile, setSavingProfile] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  React.useEffect(() => {
    if (teams.length > 0 && !teams.some((t) => t.id === teamId)) {
      setTeamId(teams[0].id);
    }
  }, [teams, teamId]);

  // Programme Registration State
  const [stageFilter, setStageFilter] = useState<'all' | StageCategory>('all');
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [busyProgId, setBusyProgId] = useState<string | null>(null);
  const [groupPromptProg, setGroupPromptProg] = useState<Programme | null>(null);
  const [groupName, setGroupName] = useState('');
  const [cancelReg, setCancelReg] = useState<Registration | null>(null);

  // Edit profile state
  const [editMode, setEditMode] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDept, setEditDept] = useState('');
  const [editYear, setEditYear] = useState('');
  const [editTeamId, setEditTeamId] = useState('');

  const programmeMap = useMemo(
    () => new Map(programmes.map((p) => [p.id, p])),
    [programmes],
  );

  const myRegistrations = useMemo(() => {
    if (!currentStudent) return [];
    return registrations.filter(
      (r) => r.admissionNumber === currentStudent.admissionNumber && r.status !== 'cancelled',
    );
  }, [registrations, currentStudent]);

  const usage = useMemo(
    () =>
      currentStudent
        ? getStudentCategoryUsage(registrations, currentStudent.admissionNumber, programmes)
        : { offInd: 0, offGrp: 0, onInd: 0, onGrp: 0, totalInd: 0, totalGrp: 0, total: 0 },
    [registrations, currentStudent, programmes],
  );

  const limits = useMemo(
    () => getEffectiveStudentLimits(currentStudent, settings),
    [currentStudent, settings],
  );

  const filteredProgrammes = useMemo(
    () =>
      programmes
        .filter((p) => stageFilter === 'all' || resolveStageCategory(p) === stageFilter)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [programmes, stageFilter],
  );

  const myTeamStanding = useMemo(() => {
    if (!currentStudent) return null;
    return teamStandings.find((t) => t.team.id === currentStudent.teamId) || null;
  }, [teamStandings, currentStudent]);

  const myTeam = useMemo(() => {
    if (!currentStudent) return null;
    return allTeams.find((t) => t.id === currentStudent.teamId) || null;
  }, [allTeams, currentStudent]);

  const publishedResults = useMemo(
    () => results.filter((r) => r.published),
    [results],
  );

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
            <LogIn className="w-6 h-6" />
          </div>
          <h1 className="mt-4 text-2xl sm:text-3xl font-display font-bold text-slate-900">
            Student Festival Portal
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            Sign in with your Google account to register your unique Admission Number, join individual or group programmes, and track your team rankings.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-6 inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  if (isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <ShieldCheck className="w-10 h-10 text-indigo-600 mx-auto" />
          <h1 className="mt-3 text-2xl font-display font-bold text-slate-900">
            Signed In as Festival Administrator
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Your account ({user.email}) has full Administrator privileges. You can register students, override participation limits, enter marks, and publish results from the Admin Console.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700"
          >
            Go to Admin Console
          </button>
        </div>
      </div>
    );
  }

  if (isTeamLeader) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <ShieldCheck className="w-10 h-10 text-indigo-600 mx-auto" />
          <h1 className="mt-3 text-2xl font-display font-bold text-slate-900">
            Signed In as Authorized Team Leader
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Your account ({user.email}) is authorized to add and edit students and assign programmes for your team from the Team Portal.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('team-leader')}
            className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700"
          >
            Go to Team Portal
          </button>
        </div>
      </div>
    );
  }

  const handleStudentRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !admissionNumber.trim() || !department.trim()) {
      setFormError('Please fill in all required registration fields.');
      return;
    }
    if (!teamId || !teams.some((t) => t.id === teamId)) {
      setFormError('No published team is currently selected or available for registration.');
      return;
    }

    setSavingProfile(true);
    try {
      const created = await registerStudentRecord({
        admissionNumber,
        name,
        department,
        year,
        teamId,
        uid: user.uid,
        isAdminAction: false,
      });
      onStudentRegistered(created);
      notify('success', 'Student registration completed! You can now join programmes.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Student registration failed.';
      setFormError(msg);
      notify('error', msg);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleProgrammeRegister = async (prog: Programme, customGroup?: string) => {
    if (!currentStudent) return;
    setRegisterError(null);

    if (prog.category === 'group' && customGroup === undefined) {
      setGroupName('');
      setGroupPromptProg(prog);
      return;
    }

    setBusyProgId(prog.id);
    try {
      await registerForProgramme({
        student: currentStudent,
        programme: prog,
        existingRegistrations: registrations,
        settings,
        groupName: customGroup,
      });
      notify('success', `Registered for "${prog.name}".`);
      setGroupPromptProg(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      setRegisterError(msg);
      notify('error', msg);
    } finally {
      setBusyProgId(null);
    }
  };

  const handleCancelRegistration = async () => {
    if (!cancelReg) return;
    try {
      await updateRegistrationStatus(cancelReg.id, 'cancelled', false);
      notify('info', `Withdrew from ${cancelReg.programmeName}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not withdraw.');
    } finally {
      setCancelReg(null);
    }
  };

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStudent) return;
    setSavingProfile(true);
    try {
      await updateStudentRecord({
        student: currentStudent,
        updates: {
          name: editName,
          department: editDept,
          year: editYear,
          teamId: editTeamId,
        },
        isAdminAction: false,
      });
      notify('success', 'Profile updated successfully.');
      setEditMode(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  // Unregistered Student Form
  if (!currentStudent) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-slate-900">
                Complete Student Registration
              </h1>
              <p className="text-xs text-slate-500">
                Each student requires a unique Admission Number. Duplicate IDs are rejected.
              </p>
            </div>
          </div>

          {formError && (
            <div className="mt-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleStudentRegister} className="mt-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Student Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Admission Number (Unique ID) *
                </label>
                <input
                  type="text"
                  required
                  value={admissionNumber}
                  onChange={(e) => setAdmissionNumber(e.target.value)}
                  placeholder="e.g. NCST26042"
                  className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Department *
                </label>
                <input
                  type="text"
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g. BSc Computer Science"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Class / Year *
                </label>
                <select
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="1st Year">1st Year</option>
                  <option value="2nd Year">2nd Year</option>
                  <option value="3rd Year">3rd Year</option>
                  <option value="PG 1st Year">PG 1st Year</option>
                  <option value="PG 2nd Year">PG 2nd Year</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Your House / Team *
              </label>
              <select
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={savingProfile || teams.length === 0}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {savingProfile ? 'Submitting Registration...' : 'Register Student Account'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Student Header + Quota Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-indigo-600">
              {currentStudent.admissionNumber} · {currentStudent.department} · {currentStudent.year}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-display font-bold text-slate-900">
              Welcome, {currentStudent.name}
            </h1>
            {myTeam && (
              <div className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                <TeamLogoBadge team={myTeam} size="xs" />
                <span>
                  Team:{' '}
                  <span className="font-semibold text-slate-900">
                    {myTeam.name}
                  </span>
                  {myTeamStanding
                    ? ` · Rank #${myTeamStanding.rank} (${myTeamStanding.totalPoints} pts)`
                    : ''}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t lg:border-t-0 lg:border-l border-slate-200 pt-4 lg:pt-0 lg:pl-6">
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
              <p className="text-xs font-semibold text-amber-700">Off-stage</p>
              <div className="mt-1 space-y-0.5 text-xs text-slate-700 tabular-nums">
                <div className="flex items-center justify-between gap-3">
                  <span>Individual</span>
                  <span className="font-mono font-bold text-slate-900">
                    {usage.offInd}/{limits.offInd}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Group</span>
                  <span className="font-mono font-bold text-slate-900">
                    {usage.offGrp}/{limits.offGrp}
                  </span>
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
              <p className="text-xs font-semibold text-indigo-700">On-stage</p>
              <div className="mt-1 space-y-0.5 text-xs text-slate-700 tabular-nums">
                <div className="flex items-center justify-between gap-3">
                  <span>Individual</span>
                  <span className="font-mono font-bold text-slate-900">
                    {usage.onInd}/{limits.onInd}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Group</span>
                  <span className="font-mono font-bold text-slate-900">
                    {usage.onGrp}/{limits.onGrp}
                  </span>
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-indigo-50/60 border border-indigo-200 px-3.5 py-2.5 flex flex-col justify-center">
              <p className="text-xs font-medium text-slate-600">Total Entries</p>
              <p className="mt-0.5 text-xl font-display font-bold text-indigo-700 tabular-nums">
                {usage.total} / {limits.offInd + limits.offGrp + limits.onInd + limits.onGrp}
              </p>
              {currentStudent.overrideLimits && (
                <p className="text-[11px] font-semibold text-amber-700">
                  Authorized Limit Override
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Portal Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(
          [
            { id: 'register', label: 'Available Programmes' },
            { id: 'my-events', label: `My Programmes (${myRegistrations.length})` },
            { id: 'results', label: 'Results & Team Points' },
            { id: 'profile', label: 'My Profile' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === t.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Register for Programmes */}
      {subTab === 'register' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'off-stage', 'on-stage'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStageFilter(st)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    stageFilter === st
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all' ? 'All Categories' : formatStageLabel(st)}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Off-stage and On-stage participation quotas are tracked independently.
            </p>
          </div>

          {registerError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{registerError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProgrammes.map((prog) => {
              const stage = resolveStageCategory(prog);
              const isJoined = myRegistrations.some((r) => r.programmeId === prog.id);
              const teamRestricted =
                Array.isArray(prog.assignedTeamIds) &&
                prog.assignedTeamIds.length > 0 &&
                !prog.assignedTeamIds.includes(currentStudent.teamId);
              const eligibility = checkParticipationEligibility({
                student: currentStudent,
                programme: prog,
                existingRegistrations: registrations,
                settings,
                programmes,
              });
              const limitReached =
                !isJoined &&
                !teamRestricted &&
                prog.registrationOpen &&
                !eligibility.allowed &&
                Boolean(eligibility.reason?.includes('limit reached'));

              return (
                <div
                  key={prog.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            stage === 'off-stage'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          }`}
                        >
                          {formatStageLabel(stage)}
                        </span>
                        <span className="capitalize">
                          {prog.category} · {prog.artForm}
                        </span>
                      </div>
                      <span
                        className={
                          prog.registrationOpen ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'
                        }
                      >
                        {prog.registrationOpen ? 'Open' : 'Closed'}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-display font-bold text-slate-900">
                      {prog.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {prog.dateTime} · {prog.venue}
                    </p>
                    {Array.isArray(prog.assignedTeamIds) && prog.assignedTeamIds.length > 0 && (
                      <p className="mt-1.5 text-xs font-medium text-indigo-600">
                        Teams: {prog.assignedTeamIds.map((id) => teamName(id)).join(', ')}
                      </p>
                    )}
                    <p className="mt-3 text-xs text-slate-600 line-clamp-2">
                      {prog.rules}
                    </p>
                  </div>

                  <div className="mt-5">
                    {isJoined ? (
                      <div className="py-2 px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        Already Registered
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!prog.registrationOpen || teamRestricted || busyProgId === prog.id}
                        title={eligibility.reason}
                        onClick={() => handleProgrammeRegister(prog)}
                        className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors ${
                          limitReached
                            ? 'bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100'
                            : 'bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500'
                        }`}
                      >
                        {busyProgId === prog.id
                          ? 'Registering...'
                          : !prog.registrationOpen
                            ? 'Registration Closed'
                            : teamRestricted
                              ? 'Assigned to Other Teams'
                              : limitReached
                                ? `${formatStageLabel(stage)} ${prog.category === 'individual' ? 'Ind.' : 'Grp.'} Limit Reached`
                                : 'Register Now'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 2: My Registered Programmes */}
      {subTab === 'my-events' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {myRegistrations.length === 0 ? (
            <div className="p-10 text-center">
              <ClipboardList className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                You have not registered for any programmes yet.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Programme</th>
                    <th className="py-3 px-4">Stage</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Group / Note</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {myRegistrations.map((reg) => {
                    const st = resolveStageCategory(reg, programmeMap);
                    return (
                      <tr key={reg.id}>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {reg.programmeName}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              st === 'off-stage'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            }`}
                          >
                            {formatStageLabel(st)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 capitalize">
                          {reg.programmeCategory}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {reg.groupName || '—'}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold capitalize text-emerald-700">
                          {reg.status}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {reg.status === 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => setCancelReg(reg)}
                              className="text-xs font-semibold text-rose-600 hover:text-rose-700"
                            >
                              Withdraw
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Published Results & Team Rankings */}
      {subTab === 'results' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-lg font-display font-bold text-slate-900 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              Team Standings
            </h2>
            <div className="mt-4 space-y-2.5">
              {teamStandings.map((t) => (
                <div
                  key={t.team.id}
                  className={`flex items-center justify-between p-3 rounded-lg border ${
                    t.team.id === currentStudent.teamId
                      ? 'bg-indigo-50/70 border-indigo-200'
                      : 'border-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-slate-500 tabular-nums">
                      #{t.rank}
                    </span>
                    <TeamLogoBadge team={t.team} size="xs" />
                    <span className="text-sm font-semibold text-slate-900">
                      {t.team.name}
                    </span>
                  </div>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {t.totalPoints} pts
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-lg font-display font-bold text-slate-900">
              Published Results ({publishedResults.length})
            </h2>
            <div className="mt-4 space-y-4">
              {publishedResults.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No results published yet.
                </p>
              ) : (
                publishedResults.map((res) => (
                  <div
                    key={res.id}
                    className="p-4 rounded-xl border border-slate-200 space-y-1.5"
                  >
                    <h3 className="font-semibold text-slate-900">
                      {res.programmeName}
                    </h3>
                    <p className="text-xs text-slate-600">
                      1st: {res.firstName || '—'} ({teamName(res.firstTeamId)}) · {res.firstMarks} pts
                    </p>
                    <p className="text-xs text-slate-600">
                      2nd: {res.secondName || '—'} ({teamName(res.secondTeamId)}) · {res.secondMarks} pts
                    </p>
                    <p className="text-xs text-slate-600">
                      3rd: {res.thirdName || '—'} ({teamName(res.thirdTeamId)}) · {res.thirdMarks} pts
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Profile */}
      {subTab === 'profile' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-xl">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-display font-bold text-slate-900">
              Student Profile Details
            </h2>
            {!editMode && (
              <button
                type="button"
                onClick={() => {
                  setEditName(currentStudent.name);
                  setEditDept(currentStudent.department);
                  setEditYear(currentStudent.year);
                  setEditTeamId(currentStudent.teamId);
                  setEditMode(true);
                }}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Edit Profile
              </button>
            )}
          </div>

          {!editMode ? (
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between py-2 border-b border-slate-100">
                <dt className="text-slate-500">Admission Number</dt>
                <dd className="font-mono font-semibold text-slate-900">
                  {currentStudent.admissionNumber}
                </dd>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <dt className="text-slate-500">Full Name</dt>
                <dd className="font-semibold text-slate-900">{currentStudent.name}</dd>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <dt className="text-slate-500">Department &amp; Year</dt>
                <dd className="text-slate-900">
                  {currentStudent.department} · {currentStudent.year}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">House / Team</dt>
                <dd className="font-semibold text-slate-900">{teamName(currentStudent.teamId)}</dd>
              </div>
            </dl>
          ) : (
            <form onSubmit={handleProfileUpdate} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Name"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                value={editDept}
                onChange={(e) => setEditDept(e.target.value)}
                placeholder="Department"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                value={editYear}
                onChange={(e) => setEditYear(e.target.value)}
                placeholder="Year"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <select
                value={editTeamId}
                onChange={(e) => setEditTeamId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditMode(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg"
                >
                  {savingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Group Modal */}
      {groupPromptProg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-lg font-display font-bold text-slate-900">
              Register Group Item: {groupPromptProg.name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Enter your group or ensemble name (optional).
            </p>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Beacon & Zylith Collective"
              className="mt-4 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setGroupPromptProg(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyProgId === groupPromptProg.id}
                onClick={() => handleProgrammeRegister(groupPromptProg, groupName)}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg"
              >
                Confirm Entry
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(cancelReg)}
        title="Withdraw from Programme?"
        description={`Are you sure you want to withdraw from "${cancelReg?.programmeName}"? This will free up your participation quota slot.`}
        confirmLabel="Withdraw"
        onConfirm={handleCancelRegistration}
        onCancel={() => setCancelReg(null)}
      />
    </div>
  );
}
