import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatStageLabel,
  getEffectiveStudentLimits,
  getStudentCategoryUsage,
  resolveStageCategory,
} from '../../lib/festivalCalculations';
import {
  deleteStudentRecord,
  saveStudentWithProgrammes,
} from '../../services/festivalService';
import type {
  FestivalSettings,
  Programme,
  ProgrammeResult,
  Registration,
  StageCategory,
  StudentPrivate,
  Team,
} from '../../types/festival';
import { ConfirmModal } from '../ConfirmModal';
import { useToast } from '../ToastProvider';

interface AdminStudentsSectionProps {
  students: StudentPrivate[];
  teams: Team[];
  allTeams?: Team[];
  programmes?: Programme[];
  registrations: Registration[];
  results: ProgrammeResult[];
  settings: FestivalSettings;
  scopedTeamId?: string;
  actorRole?: 'admin' | 'team-leader';
  openCreateSignal?: boolean;
  onConsumeCreateSignal?: () => void;
}

export function AdminStudentsSection({
  students,
  teams,
  allTeams,
  programmes = [],
  registrations,
  results,
  settings,
  scopedTeamId,
  actorRole = 'admin',
  openCreateSignal,
  onConsumeCreateSignal,
}: AdminStudentsSectionProps) {
  const { notify } = useToast();
  const isAdminActor = actorRole === 'admin' && !scopedTeamId;

  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState(scopedTeamId || 'all');
  const [limitFilter, setLimitFilter] = useState<'all' | 'override' | 'exceeded'>('all');

  const [modalOpen, setModalOpen] = useState(Boolean(openCreateSignal));
  const [editingStudent, setEditingStudent] = useState<StudentPrivate | null>(null);
  const [reportStudent, setReportStudent] = useState<StudentPrivate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudentPrivate | null>(null);

  // Combined Student + Programme Form Fields
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [course, setCourse] = useState('');
  const [year, setYear] = useState('1st Year');
  const [teamId, setTeamId] = useState(scopedTeamId || teams[0]?.id || 'signet');
  const [selectedProgrammeIds, setSelectedProgrammeIds] = useState<string[]>([]);
  const [initialProgrammeIds, setInitialProgrammeIds] = useState<string[]>([]);
  const [groupNamesByProgrammeId, setGroupNamesByProgrammeId] = useState<
    Record<string, string>
  >({});
  const [pendingRemovalConfirm, setPendingRemovalConfirm] = useState<Programme[] | null>(
    null,
  );

  // Admin Limit Overrides
  const [overrideLimits, setOverrideLimits] = useState(false);
  const [overrideMaxOffStageIndividual, setOverrideMaxOffStageIndividual] = useState(
    settings.maxOffStageIndividual ?? settings.maxIndividualPerStudent ?? 3,
  );
  const [overrideMaxOffStageGroup, setOverrideMaxOffStageGroup] = useState(
    settings.maxOffStageGroup ?? settings.maxGroupPerStudent ?? 1,
  );
  const [overrideMaxOnStageIndividual, setOverrideMaxOnStageIndividual] = useState(
    settings.maxOnStageIndividual ?? settings.maxIndividualPerStudent ?? 3,
  );
  const [overrideMaxOnStageGroup, setOverrideMaxOnStageGroup] = useState(
    settings.maxOnStageGroup ?? settings.maxGroupPerStudent ?? 1,
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const resolvedTeams = allTeams && allTeams.length > 0 ? allTeams : teams;
  const programmeMap = useMemo(
    () => new Map(programmes.map((p) => [p.id, p])),
    [programmes],
  );

  const scopedStudents = useMemo(
    () =>
      scopedTeamId ? students.filter((s) => s.teamId === scopedTeamId) : students,
    [students, scopedTeamId],
  );

  React.useEffect(() => {
    if (scopedTeamId) {
      setTeamFilter(scopedTeamId);
      setTeamId(scopedTeamId);
    } else if (!editingStudent && teams.length > 0 && !teams.some((t) => t.id === teamId)) {
      setTeamId(teams[0].id);
    }
  }, [scopedTeamId, teams, editingStudent, teamId]);

  React.useEffect(() => {
    if (openCreateSignal) {
      openCreateModal();
      onConsumeCreateSignal?.();
    }
  }, [openCreateSignal]);

  const teamName = (id: string) => {
    const found = resolvedTeams.find((t) => t.id === id);
    if (!found) return id;
    return found.status === 'archived' ? `${found.name} (Archived)` : found.name;
  };

  const studentMetricsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        usage: ReturnType<typeof getStudentCategoryUsage>;
        limits: ReturnType<typeof getEffectiveStudentLimits>;
        exceededNormal: boolean;
      }
    >();
    for (const s of scopedStudents) {
      const usage = getStudentCategoryUsage(registrations, s.admissionNumber, programmes);
      const limits = getEffectiveStudentLimits(s, settings);
      const exceededNormal =
        usage.offInd > limits.normOffInd ||
        usage.offGrp > limits.normOffGrp ||
        usage.onInd > limits.normOnInd ||
        usage.onGrp > limits.normOnGrp;
      map.set(s.admissionNumber, { usage, limits, exceededNormal });
    }
    return map;
  }, [scopedStudents, registrations, programmes, settings]);

  const exceededCount = useMemo(
    () => Array.from(studentMetricsMap.values()).filter((m) => m.exceededNormal).length,
    [studentMetricsMap],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedStudents
      .filter((s) => (scopedTeamId ? s.teamId === scopedTeamId : teamFilter === 'all' || s.teamId === teamFilter))
      .filter((s) => {
        if (limitFilter === 'override') return s.overrideLimits;
        if (limitFilter === 'exceeded') {
          return Boolean(studentMetricsMap.get(s.admissionNumber)?.exceededNormal);
        }
        return true;
      })
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.admissionNumber.toLowerCase().includes(q) ||
          s.department.toLowerCase().includes(q) ||
          (s.course || '').toLowerCase().includes(q) ||
          s.year.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [scopedStudents, scopedTeamId, teamFilter, limitFilter, studentMetricsMap, search]);

  // Partition programmes dynamically into Off-stage & On-stage (Individual + Group)
  const categorizedProgrammes = useMemo(() => {
    const sorted = [...programmes].sort((a, b) => a.name.localeCompare(b.name));
    const buckets: Record<
      StageCategory,
      { individual: Programme[]; group: Programme[] }
    > = {
      'off-stage': { individual: [], group: [] },
      'on-stage': { individual: [], group: [] },
    };
    for (const p of sorted) {
      const stage = resolveStageCategory(p);
      if (p.category === 'individual') {
        buckets[stage].individual.push(p);
      } else {
        buckets[stage].group.push(p);
      }
    }
    return buckets;
  }, [programmes]);

  // Live effective limits & counts inside the Combined Modal
  const modalLimits = useMemo(
    () =>
      getEffectiveStudentLimits(
        {
          overrideLimits: isAdminActor ? overrideLimits : Boolean(editingStudent?.overrideLimits),
          overrideMaxIndividual: Math.max(
            overrideMaxOffStageIndividual,
            overrideMaxOnStageIndividual,
          ),
          overrideMaxGroup: Math.max(overrideMaxOffStageGroup, overrideMaxOnStageGroup),
          overrideMaxOffStageIndividual,
          overrideMaxOffStageGroup,
          overrideMaxOnStageIndividual,
          overrideMaxOnStageGroup,
        },
        settings,
      ),
    [
      isAdminActor,
      overrideLimits,
      editingStudent?.overrideLimits,
      overrideMaxOffStageIndividual,
      overrideMaxOffStageGroup,
      overrideMaxOnStageIndividual,
      overrideMaxOnStageGroup,
      settings,
    ],
  );

  const modalSelectionCounts = useMemo(() => {
    let offInd = 0;
    let offGrp = 0;
    let onInd = 0;
    let onGrp = 0;
    for (const pid of selectedProgrammeIds) {
      const prog = programmeMap.get(pid);
      if (!prog) continue;
      const stage = resolveStageCategory(prog);
      if (stage === 'off-stage') {
        if (prog.category === 'individual') offInd += 1;
        else offGrp += 1;
      } else {
        if (prog.category === 'individual') onInd += 1;
        else onGrp += 1;
      }
    }
    return {
      offInd,
      offGrp,
      onInd,
      onGrp,
      total: offInd + offGrp + onInd + onGrp,
    };
  }, [selectedProgrammeIds, programmeMap]);

  const activeParticipantsByProgramme = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of registrations) {
      if (r.status === 'cancelled') continue;
      if (editingStudent && r.admissionNumber === editingStudent.admissionNumber) continue;
      counts.set(r.programmeId, (counts.get(r.programmeId) || 0) + 1);
    }
    return counts;
  }, [registrations, editingStudent]);

  const openCreateModal = () => {
    setFormError(null);
    setPendingRemovalConfirm(null);
    setEditingStudent(null);
    setAdmissionNumber('');
    setName('');
    setDepartment('');
    setCourse('');
    setYear('1st Year');
    setTeamId(scopedTeamId || teams[0]?.id || 'signet');
    setSelectedProgrammeIds([]);
    setInitialProgrammeIds([]);
    setGroupNamesByProgrammeId({});
    setOverrideLimits(false);
    setOverrideMaxOffStageIndividual(
      settings.maxOffStageIndividual ?? settings.maxIndividualPerStudent ?? 3,
    );
    setOverrideMaxOffStageGroup(
      settings.maxOffStageGroup ?? settings.maxGroupPerStudent ?? 1,
    );
    setOverrideMaxOnStageIndividual(
      settings.maxOnStageIndividual ?? settings.maxIndividualPerStudent ?? 3,
    );
    setOverrideMaxOnStageGroup(
      settings.maxOnStageGroup ?? settings.maxGroupPerStudent ?? 1,
    );
    setModalOpen(true);
  };

  const openEditModal = (s: StudentPrivate) => {
    setFormError(null);
    setPendingRemovalConfirm(null);
    setEditingStudent(s);
    setAdmissionNumber(s.admissionNumber);
    setName(s.name);
    setDepartment(s.department);
    setCourse(s.course || '');
    setYear(s.year);
    setTeamId(scopedTeamId || s.teamId);

    const existingActiveRegs = registrations.filter(
      (r) => r.admissionNumber === s.admissionNumber && r.status !== 'cancelled',
    );
    const activeProgIds = Array.from(
      new Set(existingActiveRegs.map((r) => r.programmeId)),
    );
    const groupNames: Record<string, string> = {};
    for (const r of existingActiveRegs) {
      if (r.groupName) {
        groupNames[r.programmeId] = r.groupName;
      }
    }

    setInitialProgrammeIds(activeProgIds);
    setSelectedProgrammeIds(activeProgIds);
    setGroupNamesByProgrammeId(groupNames);

    setOverrideLimits(s.overrideLimits);
    setOverrideMaxOffStageIndividual(
      s.overrideMaxOffStageIndividual ??
        s.overrideMaxIndividual ??
        settings.maxOffStageIndividual ??
        3,
    );
    setOverrideMaxOffStageGroup(
      s.overrideMaxOffStageGroup ??
        s.overrideMaxGroup ??
        settings.maxOffStageGroup ??
        1,
    );
    setOverrideMaxOnStageIndividual(
      s.overrideMaxOnStageIndividual ??
        s.overrideMaxIndividual ??
        settings.maxOnStageIndividual ??
        3,
    );
    setOverrideMaxOnStageGroup(
      s.overrideMaxOnStageGroup ??
        s.overrideMaxGroup ??
        settings.maxOnStageGroup ??
        1,
    );
    setModalOpen(true);
  };

  const toggleProgrammeSelection = (prog: Programme) => {
    setFormError(null);
    const isChecked = selectedProgrammeIds.includes(prog.id);
    if (isChecked) {
      setSelectedProgrammeIds((prev) => prev.filter((id) => id !== prog.id));
      return;
    }

    const stage = resolveStageCategory(prog);
    const stageLabel = formatStageLabel(stage);
    const bucketCount =
      stage === 'off-stage'
        ? prog.category === 'individual'
          ? modalSelectionCounts.offInd
          : modalSelectionCounts.offGrp
        : prog.category === 'individual'
          ? modalSelectionCounts.onInd
          : modalSelectionCounts.onGrp;
    const bucketMax =
      stage === 'off-stage'
        ? prog.category === 'individual'
          ? modalLimits.offInd
          : modalLimits.offGrp
        : prog.category === 'individual'
          ? modalLimits.onInd
          : modalLimits.onGrp;

    if (bucketCount >= bucketMax) {
      const msg = `${stageLabel} ${prog.category === 'individual' ? 'Individual' : 'Group'} limit reached (${bucketCount}/${bucketMax}).`;
      setFormError(msg);
      notify('error', msg);
      return;
    }

    setSelectedProgrammeIds((prev) => [...prev, prog.id]);
  };

  const executeSave = async (confirmedRemovedIds: string[]) => {
    setFormError(null);
    setSaving(true);
    try {
      const outcome = await saveStudentWithProgrammes({
        editingStudent,
        admissionNumber,
        name,
        department,
        course,
        year,
        teamId: scopedTeamId || teamId,
        selectedProgrammeIds,
        groupNamesByProgrammeId,
        confirmedRemovedProgrammeIds: confirmedRemovedIds,
        overrideLimits: isAdminActor ? overrideLimits : editingStudent?.overrideLimits,
        overrideMaxOffStageIndividual,
        overrideMaxOffStageGroup,
        overrideMaxOnStageIndividual,
        overrideMaxOnStageGroup,
        isAdminAction: isAdminActor,
      });

      const summaryParts: string[] = [];
      if (outcome.addedCount > 0) summaryParts.push(`${outcome.addedCount} added`);
      if (outcome.removedCount > 0) summaryParts.push(`${outcome.removedCount} removed`);
      const progNote =
        summaryParts.length > 0
          ? ` (${summaryParts.join(', ')})`
          : selectedProgrammeIds.length > 0
            ? ` (${selectedProgrammeIds.length} programme(s) linked)`
            : '';

      notify(
        'success',
        `${editingStudent ? 'Updated' : 'Registered'} student "${name.trim()}"${progNote}.`,
      );
      setPendingRemovalConfirm(null);
      setModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save student and programmes.';
      setFormError(msg);
      notify('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim() || !admissionNumber.trim() || !department.trim() || !course.trim() || !year.trim()) {
      setFormError('Please fill in Student Name, Admission Number, Department, Course, and Year / Semester.');
      return;
    }

    if (editingStudent) {
      const selectedSet = new Set(selectedProgrammeIds);
      const removedIds = initialProgrammeIds.filter((id) => !selectedSet.has(id));
      if (removedIds.length > 0) {
        const removedProgs = removedIds.map((id) => {
          const fromMap = programmeMap.get(id);
          if (fromMap) return fromMap;
          const fromReg = registrations.find((r) => r.programmeId === id);
          return {
            id,
            name: fromReg?.programmeName || id,
            category: fromReg?.programmeCategory || 'individual',
            artForm: '',
            maxParticipants: 1,
            dateTime: '',
            venue: '',
            rules: '',
            registrationOpen: true,
          } as Programme;
        });
        setPendingRemovalConfirm(removedProgs);
        return;
      }
    }

    await executeSave([]);
  };

  const handleDelete = async () => {
    if (!deleteTarget || !isAdminActor) return;
    setSaving(true);
    try {
      await deleteStudentRecord(deleteTarget.id, deleteTarget.name);
      notify('info', `Deleted student "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete student.');
    } finally {
      setSaving(false);
    }
  };

  const reportData = useMemo(() => {
    if (!reportStudent) return null;
    const regs = registrations.filter(
      (r) =>
        r.admissionNumber === reportStudent.admissionNumber &&
        r.status !== 'cancelled',
    );
    const usage = getStudentCategoryUsage(
      registrations,
      reportStudent.admissionNumber,
      programmes,
    );
    const limits = getEffectiveStudentLimits(reportStudent, settings);

    const itemsWithResults = regs.map((r) => {
      const res = results.find((x) => x.programmeId === r.programmeId);
      let outcome = 'Pending';
      let marks = 0;
      if (res) {
        if (res.firstStudentId === reportStudent.admissionNumber) {
          outcome = '1st Position';
          marks = res.firstMarks;
        } else if (res.secondStudentId === reportStudent.admissionNumber) {
          outcome = '2nd Position';
          marks = res.secondMarks;
        } else if (res.thirdStudentId === reportStudent.admissionNumber) {
          outcome = '3rd Position';
          marks = res.thirdMarks;
        } else if (res.participantIds?.includes(reportStudent.admissionNumber)) {
          outcome = 'Participated';
          marks = res.participationMarks;
        } else {
          outcome = 'Result Recorded';
        }
      }
      return { reg: r, outcome, marks };
    });

    return { regs, usage, limits, itemsWithResults };
  }, [reportStudent, registrations, programmes, settings, results]);

  const renderStageProgrammeBlock = (stage: StageCategory) => {
    const isOffStage = stage === 'off-stage';
    const stageTitle = isOffStage ? 'Off-stage Programmes' : 'On-stage Programmes';
    const indCount = isOffStage ? modalSelectionCounts.offInd : modalSelectionCounts.onInd;
    const indMax = isOffStage ? modalLimits.offInd : modalLimits.onInd;
    const grpCount = isOffStage ? modalSelectionCounts.offGrp : modalSelectionCounts.onGrp;
    const grpMax = isOffStage ? modalLimits.offGrp : modalLimits.onGrp;

    const indList = categorizedProgrammes[stage].individual;
    const grpList = categorizedProgrammes[stage].group;

    const renderCheckboxCard = (prog: Programme, bucketFull: boolean) => {
      const checked = selectedProgrammeIds.includes(prog.id);
      const wasInitiallyRegistered = initialProgrammeIds.includes(prog.id);
      const targetTeam = scopedTeamId || teamId;
      const teamRestricted =
        !isAdminActor &&
        Array.isArray(prog.assignedTeamIds) &&
        prog.assignedTeamIds.length > 0 &&
        !prog.assignedTeamIds.includes(targetTeam);
      const closedForNew = !isAdminActor && !prog.registrationOpen && !wasInitiallyRegistered;
      const currentOtherCount = activeParticipantsByProgramme.get(prog.id) || 0;
      const capacityFull =
        !isAdminActor &&
        !wasInitiallyRegistered &&
        currentOtherCount >= prog.maxParticipants;

      const disabled =
        !checked && (bucketFull || teamRestricted || closedForNew || capacityFull);

      let statusNote: string | null = null;
      if (teamRestricted) statusNote = 'Restricted to other teams';
      else if (closedForNew) statusNote = 'Registration closed';
      else if (capacityFull) statusNote = 'Capacity full';
      else if (!checked && bucketFull) statusNote = 'Category limit reached';

      return (
        <div
          key={prog.id}
          className={`rounded-lg border p-2.5 transition-colors ${
            checked
              ? 'bg-indigo-50/70 border-indigo-300'
              : disabled
                ? 'bg-slate-50 border-slate-200 opacity-60'
                : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <label
            className={`flex items-start gap-2.5 text-xs ${
              disabled ? 'cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={() => toggleProgrammeSelection(prog)}
              className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 truncate">
                  {prog.name}
                </span>
                {wasInitiallyRegistered && (
                  <span className="text-[10px] font-semibold text-emerald-700 shrink-0">
                    Saved
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                {prog.artForm}
                {statusNote ? ` · ${statusNote}` : ''}
              </p>
            </div>
          </label>

          {checked && prog.category === 'group' && (
            <div className="mt-2 pl-6">
              <input
                type="text"
                maxLength={120}
                value={groupNamesByProgrammeId[prog.id] || ''}
                onChange={(e) =>
                  setGroupNamesByProgrammeId((prev) => ({
                    ...prev,
                    [prog.id]: e.target.value,
                  }))
                }
                placeholder="Group / Ensemble name (optional)"
                className="w-full px-2.5 py-1 text-xs bg-white border border-indigo-200 rounded-md focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          )}
        </div>
      );
    };

    return (
      <div
        className={`rounded-xl border p-4 space-y-4 ${
          isOffStage
            ? 'bg-amber-50/30 border-amber-200'
            : 'bg-indigo-50/30 border-indigo-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
          <h5
            className={`text-sm font-display font-bold ${
              isOffStage ? 'text-amber-900' : 'text-indigo-900'
            }`}
          >
            {stageTitle}
          </h5>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tabular-nums">
            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
              Individual: {indCount}/{indMax} ({Math.max(0, indMax - indCount)} left)
            </span>
            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
              Group: {grpCount}/{grpMax} ({Math.max(0, grpMax - grpCount)} left)
            </span>
          </div>
        </div>

        {/* Individual Programmes */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">
              Individual Programmes ({indList.length})
            </span>
            <span className="text-slate-500 tabular-nums">
              Selected {indCount} · Remaining {Math.max(0, indMax - indCount)}
            </span>
          </div>
          {indList.length === 0 ? (
            <p className="text-xs text-slate-500 py-2 px-3 rounded-lg bg-white border border-dashed border-slate-200">
              No {stageTitle.toLowerCase()} individual programmes configured yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {indList.map((p) => renderCheckboxCard(p, indCount >= indMax))}
            </div>
          )}
        </div>

        {/* Group Programmes */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">
              Group Programmes ({grpList.length})
            </span>
            <span className="text-slate-500 tabular-nums">
              Selected {grpCount} · Remaining {Math.max(0, grpMax - grpCount)}
            </span>
          </div>
          {grpList.length === 0 ? (
            <p className="text-xs text-slate-500 py-2 px-3 rounded-lg bg-white border border-dashed border-slate-200">
              No {stageTitle.toLowerCase()} group programmes configured yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {grpList.map((p) => renderCheckboxCard(p, grpCount >= grpMax))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900">
            {scopedTeamId
              ? `${teamName(scopedTeamId)} — Student & Programme Management (${scopedStudents.length})`
              : `Student Management (${scopedStudents.length})`}
          </h2>
          <p className="text-xs text-slate-500">
            {scopedTeamId
              ? `Add and edit students for ${teamName(scopedTeamId)} and assign Off-stage and On-stage programmes in a single window.`
              : 'Add students, assign Off-stage & On-stage programmes in one window, manage teams, and configure limit overrides.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Student
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, admission number, department, course..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {!scopedTeamId && (
          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All Teams</option>
            {resolvedTeams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.status === 'archived' ? `${t.name} (Archived)` : t.name}
              </option>
            ))}
          </select>
        )}

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'all', label: 'All Students' },
              { id: 'override', label: 'Limit Overrides' },
              { id: 'exceeded', label: `Exceeded Normal (${exceededCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setLimitFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                limitFilter === f.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Students Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No students found matching your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Admission No.</th>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Academic Details</th>
                  <th className="py-3 px-4">Team</th>
                  <th className="py-3 px-4">Off-stage / On-stage Participation</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((s) => {
                  const metrics = studentMetricsMap.get(s.admissionNumber)!;
                  const { usage, limits, exceededNormal } = metrics;

                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">
                        {s.admissionNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{s.name}</div>
                        {(s.email || s.phone) && (
                          <div className="text-xs text-slate-500">
                            {[s.email, s.phone].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        <div className="font-medium text-slate-900">{s.department}</div>
                        <div className="text-slate-500">
                          {[s.course, s.year].filter(Boolean).join(' · ')}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-800">
                        {teamName(s.teamId)}
                      </td>
                      <td className="py-3 px-4 text-xs tabular-nums space-y-0.5">
                        <div className="text-slate-700">
                          <span className="font-semibold text-amber-800">Off:</span>{' '}
                          {usage.offInd}/{limits.offInd} Ind · {usage.offGrp}/{limits.offGrp} Grp
                        </div>
                        <div className="text-slate-700">
                          <span className="font-semibold text-indigo-700">On:</span>{' '}
                          {usage.onInd}/{limits.onInd} Ind · {usage.onGrp}/{limits.onGrp} Grp
                        </div>
                        {(s.overrideLimits || exceededNormal) && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {s.overrideLimits && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                                Override Enabled
                              </span>
                            )}
                            {exceededNormal && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                                Exceeded Normal Limit
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setReportStudent(s)}
                            className="p-1.5 text-slate-600 hover:text-indigo-600 rounded-md hover:bg-indigo-50"
                            title="Student Participation Report"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
                            title="Edit Student & Programmes"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {isAdminActor && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(s)}
                              className="p-1.5 text-slate-500 hover:text-rose-600 rounded-md hover:bg-rose-50"
                              title="Delete Student"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Combined Add / Edit Student + Programme Selection Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-display font-bold text-slate-900">
                  {editingStudent
                    ? `Edit Student & Programmes — ${editingStudent.name}`
                    : 'Add Student & Assign Programmes'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Save student details and Off-stage / On-stage programme selections together in one step.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close student modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSubmit} className="mt-5 space-y-6">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {formError}
                </div>
              )}

              {/* Part 1: Student Details */}
              <div className="space-y-3.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  1. Student Details
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Student Name *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full name"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Admission Number *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      disabled={Boolean(editingStudent)}
                      value={admissionNumber}
                      onChange={(e) => setAdmissionNumber(e.target.value)}
                      placeholder="NCST26045"
                      className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Department *
                    </label>
                    <input
                      type="text"
                      required
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g. Computer Science"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Course *
                    </label>
                    <input
                      type="text"
                      required
                      value={course}
                      onChange={(e) => setCourse(e.target.value)}
                      placeholder="e.g. BSc Computer Science"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Year / Semester *
                    </label>
                    <input
                      type="text"
                      required
                      list="year-semester-presets"
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      placeholder="e.g. 2nd Year / S4"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                    <datalist id="year-semester-presets">
                      <option value="1st Year / S1" />
                      <option value="1st Year / S2" />
                      <option value="2nd Year / S3" />
                      <option value="2nd Year / S4" />
                      <option value="3rd Year / S5" />
                      <option value="3rd Year / S6" />
                      <option value="PG 1st Year" />
                      <option value="PG 2nd Year" />
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Team *
                    </label>
                    <select
                      value={scopedTeamId || teamId}
                      disabled={Boolean(scopedTeamId)}
                      onChange={(e) => setTeamId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                      {editingStudent &&
                        !teams.some((t) => t.id === editingStudent.teamId) && (
                          <option value={editingStudent.teamId}>
                            {teamName(editingStudent.teamId)}
                          </option>
                        )}
                    </select>
                  </div>
                </div>
              </div>

              {/* Admin Override Limits (Admins only) */}
              {isAdminActor && (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideLimits}
                      onChange={(e) => setOverrideLimits(e.target.checked)}
                      className="rounded border-amber-400"
                    />
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      Admin Limit Override (Configure custom Off-stage &amp; On-stage limits for this student)
                    </span>
                  </label>

                  {overrideLimits && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-2.5 rounded-md bg-white border border-amber-200 space-y-2">
                        <p className="text-xs font-bold text-amber-900">Off-stage Override</p>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-0.5">
                              Individual
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={20}
                              value={overrideMaxOffStageIndividual}
                              onChange={(e) =>
                                setOverrideMaxOffStageIndividual(Number(e.target.value))
                              }
                              className="w-full px-2 py-1 text-sm font-mono bg-white border border-amber-300 rounded-md"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-0.5">
                              Group
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              value={overrideMaxOffStageGroup}
                              onChange={(e) =>
                                setOverrideMaxOffStageGroup(Number(e.target.value))
                              }
                              className="w-full px-2 py-1 text-sm font-mono bg-white border border-amber-300 rounded-md"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-md bg-white border border-amber-200 space-y-2">
                        <p className="text-xs font-bold text-indigo-900">On-stage Override</p>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-0.5">
                              Individual
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={20}
                              value={overrideMaxOnStageIndividual}
                              onChange={(e) =>
                                setOverrideMaxOnStageIndividual(Number(e.target.value))
                              }
                              className="w-full px-2 py-1 text-sm font-mono bg-white border border-amber-300 rounded-md"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-0.5">
                              Group
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              value={overrideMaxOnStageGroup}
                              onChange={(e) =>
                                setOverrideMaxOnStageGroup(Number(e.target.value))
                              }
                              className="w-full px-2 py-1 text-sm font-mono bg-white border border-amber-300 rounded-md"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Part 2: Category-Based Programme Selection */}
              <div className="space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      2. Programme Selection ({modalSelectionCounts.total} Selected)
                    </h4>
                    <p className="text-xs text-slate-500">
                      Off-stage and On-stage participation quotas are tracked independently.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                    <span className="px-2 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900">
                      Off Ind: {modalSelectionCounts.offInd}/{modalLimits.offInd}
                    </span>
                    <span className="px-2 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900">
                      Off Grp: {modalSelectionCounts.offGrp}/{modalLimits.offGrp}
                    </span>
                    <span className="px-2 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-900">
                      On Ind: {modalSelectionCounts.onInd}/{modalLimits.onInd}
                    </span>
                    <span className="px-2 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-900">
                      On Grp: {modalSelectionCounts.onGrp}/{modalLimits.onGrp}
                    </span>
                  </div>
                </div>

                {renderStageProgrammeBlock('off-stage')}
                {renderStageProgrammeBlock('on-stage')}
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Selected: <strong>{modalSelectionCounts.total}</strong> programme(s)
                    {editingStudent && initialProgrammeIds.length > 0
                      ? ` · ${initialProgrammeIds.filter((id) => !selectedProgrammeIds.includes(id)).length} pending removal`
                      : ''}
                  </span>
                </div>
                <div className="flex justify-end gap-3">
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
                    className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {saving
                      ? 'Saving Student & Programmes...'
                      : editingStudent
                        ? 'Save Changes & Programmes'
                        : 'Save Student & Programmes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal when Edit removes existing registrations */}
      <ConfirmModal
        open={Boolean(pendingRemovalConfirm && pendingRemovalConfirm.length > 0)}
        title="Confirm Removal of Existing Registrations"
        description={
          pendingRemovalConfirm
            ? `You unchecked ${pendingRemovalConfirm.length} previously registered programme(s): ${pendingRemovalConfirm
                .map((p) => p.name)
                .join(', ')}. Removing existing registrations will free those slots and delete their entries. Proceed?`
            : ''
        }
        confirmLabel="Remove & Save Student"
        cancelLabel="Keep Registrations"
        loading={saving}
        onConfirm={() => {
          if (!pendingRemovalConfirm) return;
          void executeSave(pendingRemovalConfirm.map((p) => p.id));
        }}
        onCancel={() => setPendingRemovalConfirm(null)}
      />

      {/* Student-Wise Participation Report Modal */}
      {reportStudent && reportData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-indigo-600 font-semibold">
                  {reportStudent.admissionNumber} · {teamName(reportStudent.teamId)}
                </p>
                <h3 className="text-xl font-display font-bold text-slate-900">
                  {reportStudent.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {[
                    reportStudent.department,
                    reportStudent.course,
                    reportStudent.year,
                    reportStudent.phone,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportStudent(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <p className="font-semibold text-amber-800">Off-stage Quota</p>
                <p className="mt-1 text-slate-700 font-mono tabular-nums">
                  Ind: <strong>{reportData.usage.offInd}/{reportData.limits.offInd}</strong> · Grp: <strong>{reportData.usage.offGrp}/{reportData.limits.offGrp}</strong>
                </p>
              </div>
              <div>
                <p className="font-semibold text-indigo-700">On-stage Quota</p>
                <p className="mt-1 text-slate-700 font-mono tabular-nums">
                  Ind: <strong>{reportData.usage.onInd}/{reportData.limits.onInd}</strong> · Grp: <strong>{reportData.usage.onGrp}/{reportData.limits.onGrp}</strong>
                </p>
              </div>
              <div>
                <p className="font-semibold text-slate-600">Total Participation</p>
                <p className="mt-0.5 text-xl font-display font-bold text-indigo-600 tabular-nums">
                  {reportData.usage.total}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-600">
                Registered Programmes &amp; Results
              </h4>
              {reportData.itemsWithResults.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                  No active programme registrations.
                </p>
              ) : (
                reportData.itemsWithResults.map(({ reg, outcome, marks }) => (
                  <div
                    key={reg.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-slate-200 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {reg.programmeName}
                      </p>
                      <p className="text-xs text-slate-500 capitalize">
                        {formatStageLabel(resolveStageCategory(reg, programmeMap))} · {reg.programmeCategory} · Status: {reg.status}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold text-indigo-600">
                        {outcome}
                      </p>
                      {marks > 0 && (
                        <p className="text-xs font-mono text-slate-600 tabular-nums">
                          {marks} Marks
                        </p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {isAdminActor && (
        <ConfirmModal
          open={Boolean(deleteTarget)}
          title="Delete Student Record?"
          description={`Are you sure you want to delete "${deleteTarget?.name}" (${deleteTarget?.admissionNumber})? This action permanently removes their profile.`}
          loading={saving}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
