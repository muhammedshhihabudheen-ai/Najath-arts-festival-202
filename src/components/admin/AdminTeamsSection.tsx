import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CalendarDays,
  Eye,
  EyeOff,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  addTeamPointLog,
  assignProgrammesToTeam,
  assignStudentsToTeam,
  createTeam,
  deleteTeamPointLog,
  removeTeamLeader,
  restoreArchivedTeam,
  safeDeleteOrArchiveTeam,
  saveTeamLeader,
  updateTeamDetails,
} from '../../services/festivalService';
import type {
  Programme,
  ProgrammeResult,
  Registration,
  StudentPrivate,
  Team,
  TeamLeader,
  TeamPointLog,
  TeamStanding,
  UserAccount,
} from '../../types/festival';
import { ConfirmModal } from '../ConfirmModal';
import { TeamLogoBadge } from '../TeamLogoBadge';
import { useToast } from '../ToastProvider';

interface AdminTeamsSectionProps {
  teams: Team[];
  allTeams: Team[];
  teamStandings: TeamStanding[];
  students: StudentPrivate[];
  programmes: Programme[];
  registrations: Registration[];
  results: ProgrammeResult[];
  teamPointLogs: TeamPointLog[];
  teamLeaders?: TeamLeader[];
  usersList?: UserAccount[];
}

const COLOR_SWATCHES = [
  '#E11D48',
  '#EA580C',
  '#0284C7',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#4F46E5',
  '#0D9488',
  '#BE185D',
  '#334155',
];

export function AdminTeamsSection({
  teams,
  allTeams,
  teamStandings,
  students,
  programmes,
  registrations,
  results,
  teamPointLogs,
  teamLeaders = [],
  usersList = [],
}: AdminTeamsSectionProps) {
  const { notify } = useToast();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(teams[0]?.id || 'signet');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [saving, setSaving] = useState(false);

  // Safe Delete / Archive Confirmation
  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);

  // Assign Students Modal
  const [assignStudentsOpen, setAssignStudentsOpen] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState('');

  // Assign Programmes Modal
  const [assignProgsOpen, setAssignProgsOpen] = useState(false);
  const [selectedProgIds, setSelectedProgIds] = useState<string[]>([]);

  // Team Leaders Modal
  const [leaderModalOpen, setLeaderModalOpen] = useState(false);
  const [leaderUid, setLeaderUid] = useState('');
  const [leaderName, setLeaderName] = useState('');
  const [leaderEmail, setLeaderEmail] = useState('');
  const [leaderTeamId, setLeaderTeamId] = useState('');
  const [removeLeaderTarget, setRemoveLeaderTarget] = useState<TeamLeader | null>(null);

  // Team Point Adjustment
  const [pointType, setPointType] = useState<'bonus' | 'deduction'>('bonus');
  const [pointAmount, setPointAmount] = useState(5);
  const [pointReason, setPointReason] = useState('');
  const [deleteLog, setDeleteLog] = useState<TeamPointLog | null>(null);

  // Create/Edit team fields
  const [tName, setTName] = useState('');
  const [tTagline, setTTagline] = useState('');
  const [tColor, setTColor] = useState('#4F46E5');
  const [tLogoUrl, setTLogoUrl] = useState('');
  const [tCaptain, setTCaptain] = useState('');
  const [tAdvisor, setTAdvisor] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tPublished, setTPublished] = useState(true);

  const archivedTeams = useMemo(
    () => allTeams.filter((t) => t.status === 'archived'),
    [allTeams],
  );

  useEffect(() => {
    if (teams.length > 0 && !teams.some((t) => t.id === selectedTeamId)) {
      setSelectedTeamId(teams[0].id);
    }
  }, [teams, selectedTeamId]);

  const selectedStanding = useMemo(
    () => teamStandings.find((t) => t.team.id === selectedTeamId) || teamStandings[0],
    [teamStandings, selectedTeamId],
  );

  const teamMembers = useMemo(
    () => students.filter((s) => s.teamId === selectedTeamId),
    [students, selectedTeamId],
  );

  const teamRegistrations = useMemo(
    () =>
      registrations.filter(
        (r) => r.teamId === selectedTeamId && r.status !== 'cancelled',
      ),
    [registrations, selectedTeamId],
  );

  const teamAssignedProgrammes = useMemo(
    () =>
      programmes.filter(
        (p) =>
          Array.isArray(p.assignedTeamIds) &&
          p.assignedTeamIds.includes(selectedTeamId),
      ),
    [programmes, selectedTeamId],
  );

  const teamResults = useMemo(
    () =>
      results.filter(
        (r) =>
          r.firstTeamId === selectedTeamId ||
          r.secondTeamId === selectedTeamId ||
          r.thirdTeamId === selectedTeamId ||
          r.specialAwardTeamId === selectedTeamId,
      ),
    [results, selectedTeamId],
  );

  const teamLogs = useMemo(
    () => teamPointLogs.filter((l) => l.teamId === selectedTeamId),
    [teamPointLogs, selectedTeamId],
  );

  const selectedTeamLeaders = useMemo(
    () => teamLeaders.filter((l) => l.teamId === selectedTeamId),
    [teamLeaders, selectedTeamId],
  );

  const nonAdminUsers = useMemo(
    () =>
      usersList
        .filter((u) => u.role !== 'admin')
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [usersList],
  );

  const teamHasHistory = (teamId: string) =>
    students.some((s) => s.teamId === teamId) ||
    registrations.some((r) => r.teamId === teamId) ||
    results.some(
      (r) =>
        r.firstTeamId === teamId ||
        r.secondTeamId === teamId ||
        r.thirdTeamId === teamId ||
        r.specialAwardTeamId === teamId,
    ) ||
    teamPointLogs.some((l) => l.teamId === teamId);

  const openCreate = () => {
    setEditingTeam(null);
    setTName('');
    setTTagline('');
    setTColor('#4F46E5');
    setTLogoUrl('');
    setTCaptain('');
    setTAdvisor('');
    setTDesc('');
    setTPublished(true);
    setModalOpen(true);
  };

  const openEdit = (team: Team) => {
    setEditingTeam(team);
    setTName(team.name);
    setTTagline(team.tagline || '');
    setTColor(team.colorHex || '#4F46E5');
    setTLogoUrl(team.logoUrl || '');
    setTCaptain(team.captainName || '');
    setTAdvisor(team.facultyAdvisor || '');
    setTDesc(team.description || '');
    setTPublished(team.published !== false);
    setModalOpen(true);
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim()) {
      notify('error', 'Team name is required.');
      return;
    }
    setSaving(true);
    try {
      if (editingTeam) {
        await updateTeamDetails({
          ...editingTeam,
          name: tName,
          tagline: tTagline,
          colorHex: tColor,
          logoUrl: tLogoUrl,
          captainName: tCaptain,
          facultyAdvisor: tAdvisor,
          description: tDesc,
          published: tPublished,
        });
        notify('success', `Updated team "${tName.trim()}". Name & styling synced across all pages.`);
      } else {
        const created = await createTeam({
          name: tName,
          tagline: tTagline,
          colorHex: tColor,
          logoUrl: tLogoUrl,
          captainName: tCaptain,
          facultyAdvisor: tAdvisor,
          description: tDesc,
          published: tPublished,
        });
        setSelectedTeamId(created.id);
        notify('success', `Created new team "${created.name}".`);
      }
      setModalOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save team.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (team: Team) => {
    try {
      await updateTeamDetails({
        ...team,
        published: !(team.published !== false),
      });
      notify(
        'info',
        `"${team.name}" is now ${team.published === false ? 'published to students & public' : 'hidden from students'}.`,
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not toggle team visibility.');
    }
  };

  const handleConfirmDeleteOrArchive = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const hasHistory = teamHasHistory(deleteTarget.id);
      const outcome = await safeDeleteOrArchiveTeam({
        team: deleteTarget,
        hasHistoricalRecords: hasHistory,
      });
      notify(
        'info',
        outcome === 'archived'
          ? `Safely archived "${deleteTarget.name}". All historical registrations, students, and results were preserved.`
          : `Deleted "${deleteTarget.name}".`,
      );
      setDeleteTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to remove team.');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreTeam = async (team: Team) => {
    setSaving(true);
    try {
      await restoreArchivedTeam(team);
      setSelectedTeamId(team.id);
      notify('success', `Restored "${team.name}" to active festival teams.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not restore team.');
    } finally {
      setSaving(false);
    }
  };

  const openAssignStudentsModal = () => {
    setStudentSearch('');
    setSelectedStudentIds(teamMembers.map((s) => s.admissionNumber));
    setAssignStudentsOpen(true);
  };

  const handleSaveAssignStudents = async () => {
    if (!selectedStanding) return;
    setSaving(true);
    try {
      const chosen = students.filter((s) =>
        selectedStudentIds.includes(s.admissionNumber),
      );
      const moved = await assignStudentsToTeam({
        students: chosen,
        targetTeamId: selectedStanding.team.id,
        targetTeamName: selectedStanding.team.name,
      });
      notify(
        'success',
        moved > 0
          ? `Assigned ${moved} student(s) to ${selectedStanding.team.name}.`
          : `All selected students are already in ${selectedStanding.team.name}.`,
      );
      setAssignStudentsOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to assign students.');
    } finally {
      setSaving(false);
    }
  };

  const openAssignProgrammesModal = () => {
    setSelectedProgIds(teamAssignedProgrammes.map((p) => p.id));
    setAssignProgsOpen(true);
  };

  const handleSaveAssignProgrammes = async () => {
    if (!selectedStanding) return;
    setSaving(true);
    try {
      const changes = await assignProgrammesToTeam({
        teamId: selectedStanding.team.id,
        teamName: selectedStanding.team.name,
        programmes,
        assignedProgrammeIds: selectedProgIds,
      });
      notify(
        'success',
        changes > 0
          ? `Updated programme assignments for ${selectedStanding.team.name}.`
          : 'No programme assignment changes needed.',
      );
      setAssignProgsOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update programme assignments.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPointLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStanding || !pointReason.trim() || pointAmount <= 0) {
      notify('error', 'Enter valid points and a reason.');
      return;
    }
    setSaving(true);
    try {
      await addTeamPointLog({
        teamId: selectedStanding.team.id,
        teamName: selectedStanding.team.name,
        type: pointType,
        points: pointAmount,
        reason: pointReason,
      });
      notify(
        'success',
        `${pointType === 'bonus' ? 'Added' : 'Deducted'} ${pointAmount} points for ${selectedStanding.team.name}.`,
      );
      setPointReason('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not update points.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLog = async () => {
    if (!deleteLog) return;
    setSaving(true);
    try {
      await deleteTeamPointLog(deleteLog.id);
      notify('info', 'Point log entry deleted.');
      setDeleteLog(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete log.');
    } finally {
      setSaving(false);
    }
  };

  const openAssignLeaderModal = () => {
    setLeaderUid('');
    setLeaderName('');
    setLeaderEmail('');
    setLeaderTeamId(selectedTeamId || teams[0]?.id || 'signet');
    setLeaderModalOpen(true);
  };

  const handleSaveTeamLeader = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveTeamLeader({
        uid: leaderUid,
        name: leaderName,
        email: leaderEmail,
        teamId: leaderTeamId || selectedTeamId,
      });
      notify(
        'success',
        `Assigned ${leaderName.trim()} as Team Leader for ${teamNameLookup(leaderTeamId || selectedTeamId)}.`,
      );
      setLeaderModalOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not assign Team Leader.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveTeamLeader = async () => {
    if (!removeLeaderTarget) return;
    setSaving(true);
    try {
      await removeTeamLeader(removeLeaderTarget.uid, removeLeaderTarget.name);
      notify('info', `Removed Team Leader access for ${removeLeaderTarget.name}.`);
      setRemoveLeaderTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not remove Team Leader.');
    } finally {
      setSaving(false);
    }
  };

  const deleteTargetHasHistory = deleteTarget ? teamHasHistory(deleteTarget.id) : false;

  const filteredModalStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.admissionNumber.toLowerCase().includes(q) ||
          s.department.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students, studentSearch]);

  const teamNameLookup = (id: string) =>
    allTeams.find((t) => t.id === id)?.name || id;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900">
            Team Management &amp; Point Ledger ({teams.length} Active)
          </h2>
          <p className="text-xs text-slate-500">
            Create, rename, style, publish, or safely archive festival houses. Stable team IDs preserve all students, registrations, and historical results.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add New Team
        </button>
      </div>

      {/* Dynamic Teams Selector Grid */}
      {teamStandings.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          No active teams found. Click &ldquo;Add New Team&rdquo; or load the default dataset from the Dashboard.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {teamStandings.map((st) => {
            const active = st.team.id === selectedTeamId;
            return (
              <button
                key={st.team.id}
                type="button"
                onClick={() => setSelectedTeamId(st.team.id)}
                className={`text-left rounded-xl border p-3.5 transition-colors ${
                  active
                    ? 'bg-white border-indigo-600 ring-2 ring-indigo-600/15'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <TeamLogoBadge team={st.team} size="sm" />
                  <span className="font-mono text-xs font-bold text-slate-500 tabular-nums">
                    #{st.rank}
                  </span>
                </div>

            {/* Authorized Team Leaders Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    Authorized Team Leaders ({selectedTeamLeaders.length})
                  </h4>
                  <p className="text-xs text-slate-500">
                    Team Leaders can add/edit students and manage programme selections only for {selectedStanding.team.name}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAssignLeaderModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Assign Leader
                </button>
              </div>
              {selectedTeamLeaders.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No Team Leader assigned to {selectedStanding.team.name} yet.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {selectedTeamLeaders.map((leader) => (
                    <div
                      key={leader.uid}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{leader.name}</p>
                        <p className="text-slate-500 truncate">
                          {leader.email} · <span className="font-mono">{leader.uid}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRemoveLeaderTarget(leader)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 shrink-0"
                        title="Remove Team Leader"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
                <p className="mt-2 text-sm font-display font-bold text-slate-900 truncate">
                  {st.team.name}
                </p>
                <div className="mt-0.5 flex items-center justify-between gap-1 text-xs">
                  <span className="font-mono font-bold text-indigo-600 tabular-nums">
                    {st.totalPoints} pts
                  </span>
                  {st.team.published === false && (
                    <span className="text-[10px] font-semibold text-amber-700">
                      Hidden
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selectedStanding && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Team Info + Bonus/Deduction Form */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <TeamLogoBadge team={selectedStanding.team} size="lg" />
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Rank #{selectedStanding.rank} · {teamMembers.length} Students · ID:{' '}
                      <span className="font-mono">{selectedStanding.team.id}</span>
                    </p>
                    <h3 className="text-xl font-display font-bold text-slate-900">
                      {selectedStanding.team.name}
                    </h3>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(selectedStanding.team)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Team
                </button>
                <button
                  type="button"
                  onClick={() => handleTogglePublish(selectedStanding.team)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                    selectedStanding.team.published !== false
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-amber-50 border-amber-200 text-amber-700'
                  }`}
                >
                  {selectedStanding.team.published !== false ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Published
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Hidden from Students
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selectedStanding.team)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {teamHasHistory(selectedStanding.team.id) ? 'Archive' : 'Delete'}
                </button>
              </div>

              <p className="mt-3 text-xs text-slate-600 leading-relaxed">
                {selectedStanding.team.description || selectedStanding.team.tagline || 'No description added.'}
              </p>

              <dl className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">House Captain</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedStanding.team.captainName || '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Faculty Advisor</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedStanding.team.facultyAdvisor || '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Prize Points (1st/2nd/3rd)</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {selectedStanding.firstPrizePoints} / {selectedStanding.secondPrizePoints} / {selectedStanding.thirdPrizePoints}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Bonus / Deductions</dt>
                  <dd className="font-mono font-semibold tabular-nums">
                    <span className="text-emerald-700">+{selectedStanding.bonusPoints}</span>
                    {' / '}
                    <span className="text-rose-600">-{selectedStanding.deductedPoints}</span>
                  </dd>
                </div>
              </dl>
            </div>

            {/* Manual Bonus / Deduction Form */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h4 className="text-sm font-bold text-slate-900">
                Manual Point Adjustment ({selectedStanding.team.name})
              </h4>
              <form onSubmit={handleAddPointLog} className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPointType('bonus')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border ${
                      pointType === 'bonus'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Bonus Points
                  </button>
                  <button
                    type="button"
                    onClick={() => setPointType('deduction')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border ${
                      pointType === 'deduction'
                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <Minus className="w-3.5 h-3.5" />
                    Deduct Points
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Points *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={pointAmount}
                    onChange={(e) => setPointAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reason *
                  </label>
                  <input
                    type="text"
                    required
                    value={pointReason}
                    onChange={(e) => setPointReason(e.target.value)}
                    placeholder="e.g. Stage discipline bonus / Late arrival penalty"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                >
                  {saving ? 'Recording...' : 'Record Point Adjustment'}
                </button>
              </form>

              {/* History */}
              <div className="mt-5 pt-4 border-t border-slate-100">
                <h5 className="text-xs font-semibold text-slate-600 mb-2">
                  Team Point History ({teamLogs.length})
                </h5>
                {teamLogs.length === 0 ? (
                  <p className="text-xs text-slate-400">No manual adjustments yet.</p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {teamLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                      >
                        <div>
                          <span
                            className={`font-mono font-bold ${
                              log.type === 'bonus' ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {log.type === 'bonus' ? `+${log.points}` : `-${log.points}`} pts
                          </span>
                          <p className="text-slate-700 mt-0.5">{log.reason}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteLog(log)}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Team Members, Assigned Programmes & Results */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-600" />
                  Team Members ({teamMembers.length})
                </h4>
                <button
                  type="button"
                  onClick={openAssignStudentsModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Assign Students
                </button>
              </div>
              {teamMembers.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No students assigned to this team yet.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto max-h-60 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3">ID</th>
                        <th className="py-2 pr-3">Name</th>
                        <th className="py-2 pr-3">Department</th>
                        <th className="py-2 text-right">Events</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {teamMembers.map((m) => {
                        const count = teamRegistrations.filter(
                          (r) => r.admissionNumber === m.admissionNumber,
                        ).length;
                        return (
                          <tr key={m.admissionNumber}>
                            <td className="py-2 pr-3 font-mono text-slate-600">
                              {m.admissionNumber}
                            </td>
                            <td className="py-2 pr-3 font-semibold text-slate-900">
                              {m.name}
                            </td>
                            <td className="py-2 pr-3 text-slate-600">
                              {m.department} · {m.year}
                            </td>
                            <td className="py-2 text-right font-mono tabular-nums">
                              {count}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Assigned Programmes Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-indigo-600" />
                    Assigned Programmes ({teamAssignedProgrammes.length})
                  </h4>
                  <p className="text-xs text-slate-500">
                    Programmes explicitly assigned to {selectedStanding.team.name} (programmes with no team restriction remain open to all houses).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAssignProgrammesModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Assign Programmes
                </button>
              </div>
              {teamAssignedProgrammes.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No team-exclusive programmes assigned to {selectedStanding.team.name}. Open programmes remain available to all active teams.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {teamAssignedProgrammes.map((prog) => (
                    <div
                      key={prog.id}
                      className="p-3 rounded-lg border border-slate-200 text-xs flex items-center justify-between"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{prog.name}</p>
                        <p className="text-slate-500 capitalize">
                          {prog.category} · {prog.artForm}
                        </p>
                      </div>
                      <span
                        className={
                          prog.registrationOpen ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                        }
                      >
                        {prog.registrationOpen ? 'Open' : 'Closed'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h4 className="text-sm font-bold text-slate-900">
                Team-Wise Programme Results ({teamResults.length})
              </h4>
              {teamResults.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No podium positions recorded for {selectedStanding.team.name} yet.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {teamResults.map((res) => {
                    const wins: string[] = [];
                    if (res.firstTeamId === selectedTeamId)
                      wins.push(`1st (${res.firstName} · ${res.firstMarks} pts)`);
                    if (res.secondTeamId === selectedTeamId)
                      wins.push(`2nd (${res.secondName} · ${res.secondMarks} pts)`);
                    if (res.thirdTeamId === selectedTeamId)
                      wins.push(`3rd (${res.thirdName} · ${res.thirdMarks} pts)`);
                    if (res.specialAwardTeamId === selectedTeamId)
                      wins.push(`${res.specialAwardTitle || 'Special'} (+${res.specialAwardMarks} pts)`);

                    return (
                      <div
                        key={res.id}
                        className="p-3 rounded-lg border border-slate-200 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-slate-900">
                          {res.programmeName}
                        </span>
                        <span className="text-indigo-700 font-medium">
                          {wins.join(' · ')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Archived Teams Recovery Section */}
      {archivedTeams.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-bold text-slate-900">
              Archived Teams ({archivedTeams.length})
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Archived teams are hidden from students and new registrations, while all historical students, entries, and results remain intact.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {archivedTeams.map((t) => (
              <div
                key={t.id}
                className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <TeamLogoBadge team={t} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {t.name}
                    </p>
                    <p className="text-xs font-mono text-slate-500 truncate">{t.id}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleRestoreTeam(t)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-white border border-indigo-200 rounded-md hover:bg-indigo-50 shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create / Edit Team Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <TeamLogoBadge
                  team={{ name: tName || 'New', colorHex: tColor, logoUrl: tLogoUrl }}
                  size="md"
                />
                <div>
                  <h3 className="text-lg font-display font-bold text-slate-900">
                    {editingTeam ? `Edit Team — ${editingTeam.name}` : 'Create New Team'}
                  </h3>
                  {editingTeam && (
                    <p className="text-xs font-mono text-slate-500">
                      Stable ID: {editingTeam.id} (records preserved on rename)
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTeam} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Team Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="e.g. Signet, Beacon & Zylith..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tagline
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={tTagline}
                  onChange={(e) => setTTagline(e.target.value)}
                  placeholder="Short motto or creative theme"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Team Logo Image URL (Optional)
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={tLogoUrl}
                  onChange={(e) => setTLogoUrl(e.target.value)}
                  placeholder="https://example.com/team-crest.png (monogram used if blank)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Team Accent Colour
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={tColor}
                    onChange={(e) => setTColor(e.target.value)}
                    className="w-12 h-9 p-1 border border-slate-300 rounded-lg cursor-pointer"
                  />
                  {COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setTColor(hex)}
                      aria-label={`Select color ${hex}`}
                      className={`w-7 h-7 rounded-md border ${
                        tColor.toLowerCase() === hex.toLowerCase()
                          ? 'ring-2 ring-offset-1 ring-slate-900 border-white'
                          : 'border-slate-200'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Captain Name
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={tCaptain}
                    onChange={(e) => setTCaptain(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Faculty Advisor
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={tAdvisor}
                    onChange={(e) => setTAdvisor(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={tDesc}
                  onChange={(e) => setTDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={tPublished}
                  onChange={(e) => setTPublished(e.target.checked)}
                />
                Publish team publicly (visible to students &amp; public leaderboard)
              </label>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
                >
                  {saving ? 'Saving...' : editingTeam ? 'Save Team Changes' : 'Create Team'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Students Modal */}
      {assignStudentsOpen && selectedStanding && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold text-slate-900">
                Assign Students to {selectedStanding.team.name}
              </h3>
              <button
                type="button"
                onClick={() => setAssignStudentsOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Select students to assign to {selectedStanding.team.name}. Existing registrations and past results remain intact.
            </p>
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Search student by name, ID, or department..."
              className="mt-3 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="mt-3 flex-1 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {filteredModalStudents.length === 0 ? (
                <p className="p-4 text-xs text-slate-500 text-center">No students found.</p>
              ) : (
                filteredModalStudents.map((stu) => {
                  const checked = selectedStudentIds.includes(stu.admissionNumber);
                  return (
                    <label
                      key={stu.admissionNumber}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedStudentIds((prev) =>
                              prev.includes(stu.admissionNumber)
                                ? prev.filter((id) => id !== stu.admissionNumber)
                                : [...prev, stu.admissionNumber],
                            )
                          }
                        />
                        <div>
                          <p className="font-semibold text-slate-900">{stu.name}</p>
                          <p className="text-slate-500">
                            {stu.admissionNumber} · {stu.department}
                          </p>
                        </div>
                      </div>
                      <span className="text-slate-500 font-medium shrink-0">
                        {teamNameLookup(stu.teamId)}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setAssignStudentsOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveAssignStudents}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
              >
                {saving ? 'Assigning...' : 'Save Student Assignments'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Programmes Modal */}
      {assignProgsOpen && selectedStanding && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold text-slate-900">
                Assign Programmes to {selectedStanding.team.name}
              </h3>
              <button
                type="button"
                onClick={() => setAssignProgsOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Checked programmes restrict participation to assigned teams. Unassigned programmes remain open to all houses.
            </p>
            <div className="mt-3 flex-1 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {programmes.length === 0 ? (
                <p className="p-4 text-xs text-slate-500 text-center">No programmes available.</p>
              ) : (
                programmes.map((p) => {
                  const checked = selectedProgIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedProgIds((prev) =>
                              prev.includes(p.id)
                                ? prev.filter((id) => id !== p.id)
                                : [...prev, p.id],
                            )
                          }
                        />
                        <div>
                          <p className="font-semibold text-slate-900">{p.name}</p>
                          <p className="text-slate-500 capitalize">
                            {p.category} · {p.artForm}
                          </p>
                        </div>
                      </div>
                      <span className="text-slate-400 shrink-0">
                        {Array.isArray(p.assignedTeamIds) && p.assignedTeamIds.length > 0
                          ? `${p.assignedTeamIds.length} team(s)`
                          : 'Open to all'}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setAssignProgsOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveAssignProgrammes}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
              >
                {saving ? 'Saving...' : 'Save Programme Assignments'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Team Leader Modal */}
      {leaderModalOpen && selectedStanding && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold text-slate-900">
                Assign Team Leader
              </h3>
              <button
                type="button"
                onClick={() => setLeaderModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Select a signed-in user or enter their Firebase UID to grant team-scoped student &amp; programme management access.
            </p>

            <form onSubmit={handleSaveTeamLeader} className="mt-4 space-y-3">
              {nonAdminUsers.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pick Signed-In User (Recommended)
                  </label>
                  <select
                    value={leaderUid}
                    onChange={(e) => {
                      const picked = nonAdminUsers.find((u) => u.uid === e.target.value);
                      if (picked) {
                        setLeaderUid(picked.uid);
                        setLeaderName(picked.displayName);
                        setLeaderEmail(picked.email);
                      } else {
                        setLeaderUid('');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Choose a signed-in account --</option>
                    {nonAdminUsers.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  User UID *
                </label>
                <input
                  type="text"
                  required
                  value={leaderUid}
                  onChange={(e) => setLeaderUid(e.target.value)}
                  placeholder="Firebase Auth UID"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Leader Name *
                </label>
                <input
                  type="text"
                  required
                  value={leaderName}
                  onChange={(e) => setLeaderName(e.target.value)}
                  placeholder="e.g. Muhammed Suhail"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Google Email *
                </label>
                <input
                  type="email"
                  required
                  value={leaderEmail}
                  onChange={(e) => setLeaderEmail(e.target.value)}
                  placeholder="leader@gmail.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Team *
                </label>
                <select
                  value={leaderTeamId}
                  onChange={(e) => setLeaderTeamId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setLeaderModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
                >
                  {saving ? 'Saving...' : 'Save Team Leader'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Safe Delete / Archive Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={
          deleteTargetHasHistory
            ? `Safely Archive "${deleteTarget?.name}"?`
            : `Delete "${deleteTarget?.name}"?`
        }
        description={
          deleteTargetHasHistory
            ? `"${deleteTarget?.name}" has existing student records, programme entries, or published results. To protect all historical data, it will be safely archived and hidden from student portals (you can restore it anytime).`
            : `Are you sure you want to permanently delete "${deleteTarget?.name}"? It currently has no linked students, registrations, or results.`
        }
        confirmLabel={deleteTargetHasHistory ? 'Archive Safely' : 'Delete Team'}
        loading={saving}
        onConfirm={handleConfirmDeleteOrArchive}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteLog)}
        title="Delete Point Adjustment?"
        description={`Remove this ${deleteLog?.type} of ${deleteLog?.points} points (${deleteLog?.reason})?`}
        loading={saving}
        onConfirm={handleDeleteLog}
        onCancel={() => setDeleteLog(null)}
      />

      <ConfirmModal
        open={Boolean(removeLeaderTarget)}
        title="Remove Team Leader Access?"
        description={`Revoke Team Leader permissions for "${removeLeaderTarget?.name}" (${removeLeaderTarget?.email})? They will no longer be able to add or edit students for their team.`}
        confirmLabel="Revoke Access"
        loading={saving}
        onConfirm={handleRemoveTeamLeader}
        onCancel={() => setRemoveLeaderTarget(null)}
      />
    </div>
  );
}
