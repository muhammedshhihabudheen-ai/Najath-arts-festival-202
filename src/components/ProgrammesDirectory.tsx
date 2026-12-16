import { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, MapPin, Search, Users } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  checkParticipationEligibility,
  formatStageLabel,
  normalizeProgrammeKey,
  resolveStageCategory,
} from '../lib/festivalCalculations';
import { registerForProgramme } from '../services/festivalService';
import type {
  FestivalSettings,
  Programme,
  Registration,
  StageCategory,
  StudentPrivate,
  Team,
} from '../types/festival';
import { useToast } from './ToastProvider';
import type { AppRoute } from './TopBar';

interface ProgrammesDirectoryProps {
  programmes: Programme[];
  registrations: Registration[];
  teams: Team[];
  settings: FestivalSettings;
  user: User | null;
  currentStudent: StudentPrivate | null;
  isAdmin: boolean;
  onNavigate: (route: AppRoute) => void;
  onSignIn: () => void;
}

export function ProgrammesDirectory({
  programmes,
  registrations,
  teams,
  settings,
  user,
  currentStudent,
  isAdmin,
  onNavigate,
  onSignIn,
}: ProgrammesDirectoryProps) {
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | StageCategory>('all');
  const [category, setCategory] = useState<'all' | 'individual' | 'group'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open'>('all');
  const [groupModalProg, setGroupModalProg] = useState<Programme | null>(null);
  const [groupName, setGroupName] = useState('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const teamName = (id: string) => teams.find((t) => t.id === id)?.name || id;

  const offInd = settings.maxOffStageIndividual ?? settings.maxIndividualPerStudent ?? 3;
  const offGrp = settings.maxOffStageGroup ?? settings.maxGroupPerStudent ?? 1;
  const onInd = settings.maxOnStageIndividual ?? settings.maxIndividualPerStudent ?? 3;
  const onGrp = settings.maxOnStageGroup ?? settings.maxGroupPerStudent ?? 1;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qNorm = normalizeProgrammeKey(search);
    return programmes
      .filter((p) => stageFilter === 'all' || resolveStageCategory(p) === stageFilter)
      .filter((p) => category === 'all' || p.category === category)
      .filter((p) => statusFilter === 'all' || p.registrationOpen)
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (qNorm ? normalizeProgrammeKey(p.name).includes(qNorm) : false) ||
          p.artForm.toLowerCase().includes(q) ||
          p.venue.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [programmes, stageFilter, category, statusFilter, search]);

  const handleRegister = async (programme: Programme, customGroupName?: string) => {
    if (!user) {
      onSignIn();
      return;
    }
    if (isAdmin) {
      onNavigate('admin');
      return;
    }
    if (!currentStudent) {
      notify('info', 'Please complete your Student Profile registration first.');
      onNavigate('student');
      return;
    }

    if (programme.category === 'group' && customGroupName === undefined) {
      setGroupName('');
      setGroupModalProg(programme);
      return;
    }

    setSubmittingId(programme.id);
    try {
      await registerForProgramme({
        student: currentStudent,
        programme,
        existingRegistrations: registrations,
        settings,
        groupName: customGroupName,
      });
      notify('success', `Successfully registered for ${programme.name}.`);
      setGroupModalProg(null);
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Unable to register for programme.',
      );
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-slate-900">
            Festival Programmes Directory
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Separate limits: Off-stage ({offInd} Individual, {offGrp} Group) and On-stage ({onInd} Individual, {onGrp} Group) — up to {offInd + offGrp + onInd + onGrp} entries per student.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item, art form, venue..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 w-56"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'off-stage', 'on-stage'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStageFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  stageFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? 'All Stages' : formatStageLabel(st)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'individual', 'group'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'all' ? 'All' : cat === 'individual' ? 'Individual' : 'Group'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === 'all' ? 'open' : 'all'))
            }
            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === 'open'
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            Open Only
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-base font-semibold text-slate-900">
            No programmes match your filters
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Check back soon or ask the Arts Festival Admin to publish the event schedule.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((prog) => {
            const stage = resolveStageCategory(prog);
            const count = registrations.filter(
              (r) => r.programmeId === prog.id && r.status !== 'cancelled',
            ).length;
            const alreadyRegistered =
              currentStudent &&
              registrations.some(
                (r) =>
                  r.programmeId === prog.id &&
                  r.admissionNumber === currentStudent.admissionNumber &&
                  r.status !== 'cancelled',
              );
            const eligibility = currentStudent
              ? checkParticipationEligibility({
                  student: currentStudent,
                  programme: prog,
                  existingRegistrations: registrations,
                  settings,
                  programmes,
                })
              : null;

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
                      <span>
                        {prog.category === 'individual' ? 'Individual' : 'Group'} · {prog.artForm}
                      </span>
                    </div>
                    <span
                      className={
                        prog.registrationOpen ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'
                      }
                    >
                      {prog.registrationOpen ? 'Registration Open' : 'Closed'}
                    </span>
                  </div>

                  <h2 className="mt-1.5 text-lg font-display font-bold text-slate-900">
                    {prog.name}
                  </h2>

                  <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                    <p className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{prog.dateTime}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{prog.venue}</span>
                    </p>
                    <p className="flex items-center gap-2 tabular-nums">
                      <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        {count} / {prog.maxParticipants} Entries
                      </span>
                    </p>
                  </div>

                  {Array.isArray(prog.assignedTeamIds) && prog.assignedTeamIds.length > 0 && (
                    <p className="mt-2.5 text-xs font-medium text-indigo-600">
                      Teams: {prog.assignedTeamIds.map((id) => teamName(id)).join(', ')}
                    </p>
                  )}

                  <p className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500 leading-relaxed line-clamp-3">
                    {prog.rules}
                  </p>
                </div>

                <div className="mt-5">
                  {alreadyRegistered ? (
                    <div className="w-full py-2 px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Registered
                    </div>
                  ) : isAdmin ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('admin')}
                      className="w-full py-2 px-3 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition-colors"
                    >
                      Manage in Admin Console
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        submittingId === prog.id ||
                        !prog.registrationOpen ||
                        (eligibility !== null && !eligibility.allowed)
                      }
                      title={eligibility?.reason}
                      onClick={() => handleRegister(prog)}
                      className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500 transition-colors"
                    >
                      {submittingId === prog.id
                        ? 'Registering...'
                        : !user
                          ? 'Sign In to Register'
                          : !currentStudent
                            ? 'Complete Profile to Register'
                            : eligibility && !eligibility.allowed
                              ? eligibility.reason?.includes('limit reached')
                                ? `${formatStageLabel(eligibility.stage)} Limit Reached`
                                : 'Unavailable'
                              : 'Register for Item'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Group Entry Modal */}
      {groupModalProg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-lg font-display font-bold text-slate-900">
              Group Entry — {groupModalProg.name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Enter your ensemble or group name (optional, defaults to your team name).
            </p>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Signet Harmonics"
              maxLength={120}
              className="mt-4 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setGroupModalProg(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingId === groupModalProg.id}
                onClick={() => handleRegister(groupModalProg, groupName)}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
              >
                {submittingId === groupModalProg.id
                  ? 'Confirming...'
                  : 'Confirm Group Registration'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
