import { useMemo } from 'react';
import { Lock, ShieldCheck, Users } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  FestivalSettings,
  Programme,
  ProgrammeResult,
  Registration,
  StudentPrivate,
  Team,
  TeamLeader,
  TeamStanding,
} from '../types/festival';
import { TeamLogoBadge } from './TeamLogoBadge';
import { AdminStudentsSection } from './admin/AdminStudentsSection';

interface TeamLeaderPanelProps {
  user: User | null;
  isAdmin: boolean;
  isTeamLeader: boolean;
  teamLeaderProfile: TeamLeader | null;
  students: StudentPrivate[];
  teams: Team[];
  allTeams: Team[];
  programmes: Programme[];
  registrations: Registration[];
  results: ProgrammeResult[];
  settings: FestivalSettings;
  teamStandings: TeamStanding[];
  onSignIn: () => void;
}

export function TeamLeaderPanel({
  user,
  isAdmin,
  isTeamLeader,
  teamLeaderProfile,
  students,
  teams,
  allTeams,
  programmes,
  registrations,
  results,
  settings,
  teamStandings,
  onSignIn,
}: TeamLeaderPanelProps) {
  const assignedTeam = useMemo(() => {
    if (!teamLeaderProfile) return null;
    return (
      allTeams.find((t) => t.id === teamLeaderProfile.teamId) ||
      teams.find((t) => t.id === teamLeaderProfile.teamId) ||
      null
    );
  }, [allTeams, teams, teamLeaderProfile]);

  const standing = useMemo(() => {
    if (!teamLeaderProfile) return null;
    return teamStandings.find((s) => s.team.id === teamLeaderProfile.teamId) || null;
  }, [teamStandings, teamLeaderProfile]);

  const teamRegistrationsCount = useMemo(() => {
    if (!teamLeaderProfile) return 0;
    return registrations.filter(
      (r) => r.teamId === teamLeaderProfile.teamId && r.status !== 'cancelled',
    ).length;
  }, [registrations, teamLeaderProfile]);

  if (!user || (!isTeamLeader && !isAdmin) || !teamLeaderProfile) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="mt-4 text-2xl font-display font-bold text-slate-900">
            Team Leader Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {user
              ? `Signed in as ${user.email}. Only authorized Team Leaders assigned by an Administrator can manage students and programme entries for their house.`
              : 'Sign in with an authorized Team Leader Google account to add students and assign programmes for your team.'}
          </p>
          {!user && (
            <button
              type="button"
              onClick={onSignIn}
              className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700"
            >
              Sign In as Team Leader
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {assignedTeam && <TeamLogoBadge team={assignedTeam} size="lg" />}
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                <ShieldCheck className="w-4 h-4" />
                <span>Authorized Team Leader Portal</span>
              </div>
              <h1 className="mt-0.5 text-2xl font-display font-bold text-slate-900">
                {assignedTeam?.name || teamLeaderProfile.teamId}
              </h1>
              <p className="text-xs text-slate-500">
                Leader: {teamLeaderProfile.name} ({teamLeaderProfile.email})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-6 text-center">
            <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-medium text-slate-500">Team Students</p>
              <p className="mt-0.5 text-lg font-display font-bold text-slate-900 tabular-nums">
                {students.filter((s) => s.teamId === teamLeaderProfile.teamId).length}
              </p>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-medium text-slate-500">Programme Entries</p>
              <p className="mt-0.5 text-lg font-display font-bold text-indigo-600 tabular-nums">
                {teamRegistrationsCount}
              </p>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-medium text-slate-500">Team Points</p>
              <p className="mt-0.5 text-lg font-display font-bold text-slate-900 tabular-nums">
                {standing ? `${standing.totalPoints}` : '0'}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
          <Users className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            Your permissions are scoped strictly to {assignedTeam?.name || teamLeaderProfile.teamId}. You can register students and manage their Off-stage and On-stage programme selections in one window.
          </span>
        </div>
      </div>

      <AdminStudentsSection
        students={students}
        teams={teams}
        allTeams={allTeams}
        programmes={programmes}
        registrations={registrations}
        results={results}
        settings={settings}
        scopedTeamId={teamLeaderProfile.teamId}
        actorRole="team-leader"
      />
    </div>
  );
}
