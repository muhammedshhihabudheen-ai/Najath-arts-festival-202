import React, { useMemo, useState } from 'react';
import { History, Save, Search } from 'lucide-react';
import { formatStageLabel, resolveStageCategory } from '../../lib/festivalCalculations';
import { saveFestivalSettings } from '../../services/festivalService';
import type {
  AuditLog,
  FestivalSettings,
  Programme,
  ProgrammeResult,
  Registration,
  StudentPrivate,
  Team,
} from '../../types/festival';
import { useToast } from '../ToastProvider';

interface GlobalSearchProps {
  students: StudentPrivate[];
  programmes: Programme[];
  teams: Team[];
  registrations: Registration[];
  results: ProgrammeResult[];
}

export function AdminGlobalSearchSection({
  students,
  programmes,
  teams,
  registrations,
  results,
}: GlobalSearchProps) {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'relevance' | 'name'>('relevance');
  const [selectedStudentAdm, setSelectedStudentAdm] = useState<string>('');

  const teamName = (id: string) => teams.find((t) => t.id === id)?.name || id;
  const q = query.trim().toLowerCase();

  const matchedStudents = useMemo(() => {
    const list = students.filter((s) => {
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        teamName(s.teamId).toLowerCase().includes(q)
      );
    });
    return sortBy === 'name'
      ? [...list].sort((a, b) => a.name.localeCompare(b.name))
      : list;
  }, [students, teams, q, sortBy]);

  const programmeMap = useMemo(
    () => new Map(programmes.map((p) => [p.id, p])),
    [programmes],
  );

  const matchedProgrammes = useMemo(
    () =>
      programmes.filter((p) => {
        if (!q) return true;
        const stageLabel = formatStageLabel(resolveStageCategory(p)).toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          stageLabel.includes(q) ||
          p.artForm.toLowerCase().includes(q)
        );
      }),
    [programmes, q],
  );

  const inspectedStudent = useMemo(
    () => students.find((s) => s.admissionNumber === selectedStudentAdm) || null,
    [students, selectedStudentAdm],
  );

  const inspectedHistory = useMemo(() => {
    if (!inspectedStudent) return [];
    return registrations
      .filter(
        (r) =>
          r.admissionNumber === inspectedStudent.admissionNumber &&
          r.status !== 'cancelled',
      )
      .map((r) => {
        const res = results.find((x) => x.programmeId === r.programmeId);
        let prize = 'Pending';
        let marks = 0;
        if (res) {
          if (res.firstStudentId === inspectedStudent.admissionNumber) {
            prize = '1st Position';
            marks = res.firstMarks;
          } else if (res.secondStudentId === inspectedStudent.admissionNumber) {
            prize = '2nd Position';
            marks = res.secondMarks;
          } else if (res.thirdStudentId === inspectedStudent.admissionNumber) {
            prize = '3rd Position';
            marks = res.thirdMarks;
          } else if (res.participantIds?.includes(inspectedStudent.admissionNumber)) {
            prize = 'Participated';
            marks = res.participationMarks;
          }
        }
        return { reg: r, prize, marks };
      });
  }, [inspectedStudent, registrations, results]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-display font-bold text-slate-900">
          Global Festival Search
        </h2>
        <p className="text-xs text-slate-500">
          Search across Student Name, Admission Number, Department, Team Name, Programme Name, and Category.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type student name, NCST ID, department, team, or programme..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'relevance' | 'name')}
          className="px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-xl"
        >
          <option value="relevance">Sort: Default</option>
          <option value="name">Sort: Name A–Z</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900">
            Matching Students ({matchedStudents.length})
          </h3>
          <div className="mt-3 space-y-2 max-h-96 overflow-y-auto">
            {matchedStudents.map((s) => (
              <button
                key={s.admissionNumber}
                type="button"
                onClick={() => setSelectedStudentAdm(s.admissionNumber)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  selectedStudentAdm === s.admissionNumber
                    ? 'bg-indigo-50 border-indigo-300'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-900">{s.name}</span>
                  <span className="font-mono text-xs text-indigo-600">
                    {s.admissionNumber}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {s.department} · {s.year} · Team: {teamName(s.teamId)}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-6">
          {inspectedStudent && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-bold text-slate-900">
                Participation History — {inspectedStudent.name}
              </h3>
              <p className="text-xs text-slate-500">
                {inspectedStudent.admissionNumber} · {teamName(inspectedStudent.teamId)}
              </p>
              <div className="mt-3 space-y-2">
                {inspectedHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">No entries recorded.</p>
                ) : (
                  inspectedHistory.map(({ reg, prize, marks }) => (
                    <div
                      key={reg.id}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {reg.programmeName}
                        </p>
                        <p className="text-slate-500 capitalize">
                          {formatStageLabel(resolveStageCategory(reg, programmeMap))} · {reg.programmeCategory}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-indigo-600">{prize}</p>
                        {marks > 0 && (
                          <p className="font-mono tabular-nums">{marks} Marks</p>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-slate-900">
              Matching Programmes ({matchedProgrammes.length})
            </h3>
            <div className="mt-3 space-y-2 max-h-64 overflow-y-auto">
              {matchedProgrammes.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-lg border border-slate-200 text-xs flex items-center justify-between"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{p.name}</p>
                    <p className="text-slate-500 capitalize">
                      {formatStageLabel(resolveStageCategory(p))} · {p.category} · {p.artForm} · {p.venue}
                    </p>
                  </div>
                  <span
                    className={
                      p.registrationOpen ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                    }
                  >
                    {p.registrationOpen ? 'Open' : 'Closed'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface AdminSettingsSectionProps {
  settings: FestivalSettings;
  auditLogs: AuditLog[];
}

export function AdminSettingsSection({
  settings,
  auditLogs,
}: AdminSettingsSectionProps) {
  const { notify } = useToast();
  const [form, setForm] = useState<FestivalSettings>(settings);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveFestivalSettings(form);
      notify('success', 'Festival website & mark scheme settings saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-display font-bold text-slate-900">
          Festival Settings &amp; Mark Allocation
        </h2>
        <p className="text-xs text-slate-500">
          Edit college/festival identity, default individual/group prize marks, participation limits, and inspect the audit trail.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              College Name
            </label>
            <input
              type="text"
              required
              value={form.collegeName}
              onChange={(e) => setForm({ ...form, collegeName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Festival Name
            </label>
            <input
              type="text"
              required
              value={form.festivalName}
              onChange={(e) => setForm({ ...form, festivalName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Academic Year
            </label>
            <input
              type="text"
              required
              value={form.academicYear}
              onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Dates
            </label>
            <input
              type="text"
              value={form.dates || ''}
              onChange={(e) => setForm({ ...form, dates: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tagline
            </label>
            <input
              type="text"
              value={form.tagline || ''}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Editable Mark Allocation Scheme
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Ind. 1st Prize</label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.indFirstMarks}
                onChange={(e) => setForm({ ...form, indFirstMarks: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Ind. 2nd Prize</label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.indSecondMarks}
                onChange={(e) => setForm({ ...form, indSecondMarks: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Ind. 3rd Prize</label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.indThirdMarks}
                onChange={(e) => setForm({ ...form, indThirdMarks: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Participation</label>
              <input
                type="number"
                min={0}
                max={50}
                value={form.participationMarks}
                onChange={(e) =>
                  setForm({ ...form, participationMarks: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Group 1st Prize</label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.grpFirstMarks}
                onChange={(e) => setForm({ ...form, grpFirstMarks: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Group 2nd Prize</label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.grpSecondMarks}
                onChange={(e) => setForm({ ...form, grpSecondMarks: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Group 3rd Prize</label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.grpThirdMarks}
                onChange={(e) => setForm({ ...form, grpThirdMarks: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Separate Participation Limits (Off-stage &amp; On-stage)
            </h3>
            <p className="text-xs text-slate-500">
              Off-stage and On-stage limits are enforced independently per student. Default: 3 Individual &amp; 1 Group in each category (8 total entries).
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-3">
              <h4 className="text-xs font-bold text-amber-900">Off-stage Limits</h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Max Individual Items
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={form.maxOffStageIndividual ?? form.maxIndividualPerStudent ?? 3}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        maxOffStageIndividual: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Max Group Items
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={form.maxOffStageGroup ?? form.maxGroupPerStudent ?? 1}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        maxOffStageGroup: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-3">
              <h4 className="text-xs font-bold text-indigo-900">On-stage Limits</h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Max Individual Items
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={form.maxOnStageIndividual ?? form.maxIndividualPerStudent ?? 3}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        maxOnStageIndividual: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Max Group Items
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={form.maxOnStageGroup ?? form.maxGroupPerStudent ?? 1}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        maxOnStageGroup: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Admin Audit Log */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <History className="w-4 h-4 text-slate-500" />
          Admin Audit Log ({auditLogs.length})
        </h3>
        {auditLogs.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No admin actions recorded yet.</p>
        ) : (
          <div className="mt-4 space-y-2 max-h-72 overflow-y-auto">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-indigo-700">
                    {log.action}
                  </span>
                  <span className="text-slate-400 mx-2">·</span>
                  <span className="text-slate-800">{log.details}</span>
                </div>
                <span className="text-slate-500 shrink-0">{log.actorEmail}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
