import React, { useMemo, useState } from 'react';
import { Plus, Search, ShieldAlert, Trash2, UserCheck, X } from 'lucide-react';
import {
  formatStageLabel,
  getEffectiveStudentLimits,
  getStudentCategoryUsage,
  resolveStageCategory,
} from '../../lib/festivalCalculations';
import {
  deleteRegistration,
  registerForProgramme,
  updateRegistrationStatus,
} from '../../services/festivalService';
import type {
  FestivalSettings,
  Programme,
  ProgrammeResult,
  Registration,
  RegistrationStatus,
  StageCategory,
  StudentPrivate,
  Team,
} from '../../types/festival';
import { ConfirmModal } from '../ConfirmModal';
import { useToast } from '../ToastProvider';

interface AdminParticipationSectionProps {
  students: StudentPrivate[];
  programmes: Programme[];
  registrations: Registration[];
  results: ProgrammeResult[];
  teams: Team[];
  settings: FestivalSettings;
}

export function AdminParticipationSection({
  students,
  programmes,
  registrations,
  results,
  teams,
  settings,
}: AdminParticipationSectionProps) {
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | StageCategory>('all');
  const [catFilter, setCatFilter] = useState<'all' | 'individual' | 'group'>('all');
  const [teamFilter, setTeamFilter] = useState('all');

  // Student-wise report search
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedReportAdm, setSelectedReportAdm] = useState<string>('');

  // Enroll modal
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [selectedStudentAdm, setSelectedStudentAdm] = useState('');
  const [selectedProgId, setSelectedProgId] = useState('');
  const [groupName, setGroupName] = useState('');
  const [overrideCheck, setOverrideCheck] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Registration | null>(null);

  const teamName = (id: string) => teams.find((t) => t.id === id)?.name || id;
  const programmeMap = useMemo(
    () => new Map(programmes.map((p) => [p.id, p])),
    [programmes],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registrations
      .filter((r) => stageFilter === 'all' || resolveStageCategory(r, programmeMap) === stageFilter)
      .filter((r) => catFilter === 'all' || r.programmeCategory === catFilter)
      .filter((r) => teamFilter === 'all' || r.teamId === teamFilter)
      .filter((r) => {
        if (!q) return true;
        return (
          r.studentName.toLowerCase().includes(q) ||
          r.admissionNumber.toLowerCase().includes(q) ||
          r.department.toLowerCase().includes(q) ||
          r.programmeName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.studentName.localeCompare(b.studentName));
  }, [registrations, stageFilter, programmeMap, catFilter, teamFilter, search]);

  const overrideStudentsExceeded = useMemo(() => {
    return students
      .map((student) => {
        const usage = getStudentCategoryUsage(
          registrations,
          student.admissionNumber,
          programmes,
        );
        const limits = getEffectiveStudentLimits(student, settings);
        const exceededReasons: string[] = [];
        if (usage.offInd > limits.normOffInd) {
          exceededReasons.push(`Off-stage Ind: ${usage.offInd}/${limits.normOffInd}`);
        }
        if (usage.offGrp > limits.normOffGrp) {
          exceededReasons.push(`Off-stage Grp: ${usage.offGrp}/${limits.normOffGrp}`);
        }
        if (usage.onInd > limits.normOnInd) {
          exceededReasons.push(`On-stage Ind: ${usage.onInd}/${limits.normOnInd}`);
        }
        if (usage.onGrp > limits.normOnGrp) {
          exceededReasons.push(`On-stage Grp: ${usage.onGrp}/${limits.normOnGrp}`);
        }
        return { student, usage, limits, exceededReasons };
      })
      .filter((item) => item.exceededReasons.length > 0);
  }, [students, registrations, programmes, settings]);

  const matchingStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return students.slice(0, 6);
    return students
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.admissionNumber.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [students, studentQuery]);

  const reportStudent = useMemo(
    () =>
      students.find((s) => s.admissionNumber === selectedReportAdm) ||
      (matchingStudents.length === 1 && studentQuery.trim()
        ? matchingStudents[0]
        : null),
    [students, selectedReportAdm, matchingStudents, studentQuery],
  );

  const reportSummary = useMemo(() => {
    if (!reportStudent) return null;
    const active = registrations.filter(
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

    const rows = active.map((r) => {
      const res = results.find((x) => x.programmeId === r.programmeId);
      let outcome = 'Awaiting Result';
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
          outcome = 'Participation';
          marks = res.participationMarks;
        }
      }
      return { reg: r, outcome, marks };
    });

    return {
      total: active.length,
      usage,
      limits,
      rows,
    };
  }, [reportStudent, registrations, programmes, settings, results]);

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.admissionNumber === selectedStudentAdm);
    const prog = programmes.find((p) => p.id === selectedProgId);
    if (!stu || !prog) {
      notify('error', 'Select both a valid student and programme.');
      return;
    }

    setSaving(true);
    try {
      await registerForProgramme({
        student: stu,
        programme: prog,
        existingRegistrations: registrations,
        settings,
        groupName,
        isAdminOverride: overrideCheck,
      });
      notify('success', `Enrolled ${stu.name} in ${prog.name}.`);
      setEnrollOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Enrollment failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (reg: Registration, next: RegistrationStatus) => {
    try {
      await updateRegistrationStatus(reg.id, next, true);
      notify('info', `Updated ${reg.studentName} (${reg.programmeName}) to ${next}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteRegistration(deleteTarget.id);
      notify('info', 'Registration removed.');
      setDeleteTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Student-wise Participation Report Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-indigo-600" />
              Student-Wise Participation Report
            </h2>
            <p className="text-xs text-slate-500">
              Search any student by name or admission number to inspect their Off-stage &amp; On-stage quota usage and programme results.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={studentQuery}
              onChange={(e) => {
                setStudentQuery(e.target.value);
                setSelectedReportAdm('');
              }}
              placeholder="Search student name or ID..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {matchingStudents.length > 0 && !reportStudent && (
          <div className="flex flex-wrap gap-2">
            {matchingStudents.map((s) => (
              <button
                key={s.admissionNumber}
                type="button"
                onClick={() => setSelectedReportAdm(s.admissionNumber)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg transition-colors"
              >
                {s.name} ({s.admissionNumber})
              </button>
            ))}
          </div>
        )}

        {reportStudent && reportSummary && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-indigo-600 font-semibold">
                  {reportStudent.admissionNumber} · {teamName(reportStudent.teamId)}
                </p>
                <h3 className="text-lg font-display font-bold text-slate-900">
                  Student: {reportStudent.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {reportStudent.department} · {reportStudent.year}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-5 text-xs tabular-nums">
                <div>
                  <span className="text-amber-800 font-semibold block">Off-stage</span>
                  <span className="font-mono font-bold text-slate-900">
                    {reportSummary.usage.offInd}/{reportSummary.limits.offInd} Ind · {reportSummary.usage.offGrp}/{reportSummary.limits.offGrp} Grp
                  </span>
                </div>
                <div>
                  <span className="text-indigo-700 font-semibold block">On-stage</span>
                  <span className="font-mono font-bold text-slate-900">
                    {reportSummary.usage.onInd}/{reportSummary.limits.onInd} Ind · {reportSummary.usage.onGrp}/{reportSummary.limits.onGrp} Grp
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Entries</span>
                  <span className="text-lg font-bold text-indigo-600">
                    {reportSummary.total}
                  </span>
                </div>
              </div>
            </div>

            {reportSummary.rows.length === 0 ? (
              <p className="text-xs text-slate-500">No active registrations found.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {reportSummary.rows.map(({ reg, outcome, marks }) => (
                  <div
                    key={reg.id}
                    className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {reg.programmeName}
                      </p>
                      <p className="text-slate-500 capitalize">
                        {formatStageLabel(resolveStageCategory(reg, programmeMap))} · {reg.programmeCategory} · {reg.status}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-indigo-600">{outcome}</p>
                      {marks > 0 && (
                        <p className="font-mono text-slate-600 tabular-nums">
                          {marks} Marks
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Students Exceeding Normal Limits via Authorized Override */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              Students Exceeding Normal Limits ({overrideStudentsExceeded.length})
            </h3>
            <p className="text-xs text-slate-500">
              Students who currently exceed standard Off-stage or On-stage quotas via an authorized admin override.
            </p>
          </div>
        </div>
        {overrideStudentsExceeded.length === 0 ? (
          <p className="text-xs text-slate-500">
            No students currently exceed normal Off-stage or On-stage participation limits.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {overrideStudentsExceeded.map(({ student, exceededReasons }) => (
              <div
                key={student.admissionNumber}
                className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{student.name}</span>
                  <span className="font-mono text-amber-900">{student.admissionNumber}</span>
                </div>
                <p className="text-slate-600 mt-0.5">{teamName(student.teamId)}</p>
                <p className="mt-1.5 font-semibold text-amber-900">
                  {exceededReasons.join(' · ')}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Complete Participation List */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900">
            All Participation Entries ({filtered.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            setSelectedStudentAdm(students[0]?.admissionNumber || '');
            setSelectedProgId(programmes[0]?.id || '');
            setGroupName('');
            setOverrideCheck(false);
            setEnrollOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Enroll Student
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by student, admission no., department, programme..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          />
        </div>
        <select
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All Teams</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['all', 'off-stage', 'on-stage'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                stageFilter === st
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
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
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                catFilter === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              {cat === 'all' ? 'All' : cat === 'individual' ? 'Individual' : 'Group'}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No participation records match your criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Admission No.</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Team</th>
                  <th className="py-3 px-4">Programme</th>
                  <th className="py-3 px-4">Stage</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((reg) => {
                  const stage = resolveStageCategory(reg, programmeMap);
                  return (
                    <tr key={reg.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {reg.studentName}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        {reg.admissionNumber}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {reg.department}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                        {teamName(reg.teamId)}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-900">
                        {reg.programmeName}
                        {reg.groupName && (
                          <span className="block text-slate-400">
                            {reg.groupName}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            stage === 'off-stage'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          }`}
                        >
                          {formatStageLabel(stage)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs capitalize text-slate-600">
                        {reg.programmeCategory}
                      </td>
                    <td className="py-3 px-4">
                      <select
                        value={reg.status}
                        onChange={(e) =>
                          handleStatusChange(
                            reg,
                            e.target.value as RegistrationStatus,
                          )
                        }
                        className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="participated">Participated</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(reg)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50"
                          title="Delete Participation"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Enroll Modal */}
      {enrollOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold text-slate-900">
                Enroll Student in Programme
              </h3>
              <button
                type="button"
                onClick={() => setEnrollOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEnroll} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Student *
                </label>
                <select
                  value={selectedStudentAdm}
                  onChange={(e) => setSelectedStudentAdm(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {students.map((s) => (
                    <option key={s.admissionNumber} value={s.admissionNumber}>
                      {s.name} ({s.admissionNumber} · {teamName(s.teamId)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Programme *
                </label>
                <select
                  value={selectedProgId}
                  onChange={(e) => setSelectedProgId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {programmes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatStageLabel(resolveStageCategory(p))} · {p.category})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Group / Ensemble Name (if Group Item)
                </label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overrideCheck}
                  onChange={(e) => setOverrideCheck(e.target.checked)}
                />
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Admin Override (bypass closed registration or max participant cap)</span>
              </label>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEnrollOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
                >
                  {saving ? 'Enrolling...' : 'Enroll Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Participation Record?"
        description={`Remove "${deleteTarget?.studentName}" from "${deleteTarget?.programmeName}"?`}
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
