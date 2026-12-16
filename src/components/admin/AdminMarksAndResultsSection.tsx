import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Eye, EyeOff, Save } from 'lucide-react';
import {
  saveProgrammeResult,
  toggleResultPublish,
} from '../../services/festivalService';
import type {
  FestivalSettings,
  Programme,
  ProgrammeResult,
  Registration,
  StudentPrivate,
  Team,
} from '../../types/festival';
import { useToast } from '../ToastProvider';

interface AdminMarksAndResultsSectionProps {
  mode: 'marks' | 'results';
  programmes: Programme[];
  registrations: Registration[];
  students: StudentPrivate[];
  teams: Team[];
  results: ProgrammeResult[];
  settings: FestivalSettings;
}

export function AdminMarksAndResultsSection({
  mode,
  programmes,
  registrations,
  students,
  teams,
  results,
  settings,
}: AdminMarksAndResultsSectionProps) {
  const { notify } = useToast();
  const [selectedProgId, setSelectedProgId] = useState<string>(
    programmes[0]?.id || '',
  );
  const [saving, setSaving] = useState(false);

  // Result form fields
  const [published, setPublished] = useState(false);
  const [firstStudentId, setFirstStudentId] = useState('');
  const [firstName, setFirstName] = useState('');
  const [firstTeamId, setFirstTeamId] = useState('');
  const [firstMarks, setFirstMarks] = useState(5);

  const [secondStudentId, setSecondStudentId] = useState('');
  const [secondName, setSecondName] = useState('');
  const [secondTeamId, setSecondTeamId] = useState('');
  const [secondMarks, setSecondMarks] = useState(3);

  const [thirdStudentId, setThirdStudentId] = useState('');
  const [thirdName, setThirdName] = useState('');
  const [thirdTeamId, setThirdTeamId] = useState('');
  const [thirdMarks, setThirdMarks] = useState(1);

  const [specialAwardTitle, setSpecialAwardTitle] = useState('');
  const [specialAwardName, setSpecialAwardName] = useState('');
  const [specialAwardTeamId, setSpecialAwardTeamId] = useState('');
  const [specialAwardMarks, setSpecialAwardMarks] = useState(0);

  const [participationMarks, setParticipationMarks] = useState(
    settings.participationMarks,
  );
  const [participantIds, setParticipantIds] = useState<string[]>([]);

  const selectedProg = useMemo(
    () => programmes.find((p) => p.id === selectedProgId) || programmes[0],
    [programmes, selectedProgId],
  );

  const progRegistrations = useMemo(() => {
    if (!selectedProg) return [];
    return registrations.filter(
      (r) => r.programmeId === selectedProg.id && r.status !== 'cancelled',
    );
  }, [registrations, selectedProg]);

  // Sync form when programme or saved result changes
  useEffect(() => {
    if (!selectedProg) return;
    const existing = results.find((r) => r.programmeId === selectedProg.id);
    if (existing) {
      setPublished(existing.published);
      setFirstStudentId(existing.firstStudentId || '');
      setFirstName(existing.firstName || '');
      setFirstTeamId(existing.firstTeamId || '');
      setFirstMarks(existing.firstMarks);
      setSecondStudentId(existing.secondStudentId || '');
      setSecondName(existing.secondName || '');
      setSecondTeamId(existing.secondTeamId || '');
      setSecondMarks(existing.secondMarks);
      setThirdStudentId(existing.thirdStudentId || '');
      setThirdName(existing.thirdName || '');
      setThirdTeamId(existing.thirdTeamId || '');
      setThirdMarks(existing.thirdMarks);
      setSpecialAwardTitle(existing.specialAwardTitle || '');
      setSpecialAwardName(existing.specialAwardName || '');
      setSpecialAwardTeamId(existing.specialAwardTeamId || '');
      setSpecialAwardMarks(existing.specialAwardMarks || 0);
      setParticipationMarks(existing.participationMarks);
      setParticipantIds(existing.participantIds || []);
    } else {
      const isInd = selectedProg.category === 'individual';
      setPublished(false);
      setFirstStudentId('');
      setFirstName('');
      setFirstTeamId('');
      setFirstMarks(isInd ? settings.indFirstMarks : settings.grpFirstMarks);
      setSecondStudentId('');
      setSecondName('');
      setSecondTeamId('');
      setSecondMarks(isInd ? settings.indSecondMarks : settings.grpSecondMarks);
      setThirdStudentId('');
      setThirdName('');
      setThirdTeamId('');
      setThirdMarks(isInd ? settings.indThirdMarks : settings.grpThirdMarks);
      setSpecialAwardTitle('');
      setSpecialAwardName('');
      setSpecialAwardTeamId('');
      setSpecialAwardMarks(0);
      setParticipationMarks(settings.participationMarks);
      setParticipantIds(progRegistrations.map((r) => r.admissionNumber));
    }
  }, [selectedProg?.id, results, settings]);

  const teamName = (id?: string) =>
    teams.find((t) => t.id === id)?.name || id || '—';

  const handleSelectWinner = (
    rank: 1 | 2 | 3,
    admissionNumber: string,
  ) => {
    const stu = students.find((s) => s.admissionNumber === admissionNumber);
    const reg = progRegistrations.find((r) => r.admissionNumber === admissionNumber);
    const displayName =
      selectedProg?.category === 'group' && reg?.groupName
        ? reg.groupName
        : stu?.name || reg?.studentName || '';
    const tId = stu?.teamId || reg?.teamId || '';

    if (rank === 1) {
      setFirstStudentId(admissionNumber);
      setFirstName(displayName);
      setFirstTeamId(tId);
    } else if (rank === 2) {
      setSecondStudentId(admissionNumber);
      setSecondName(displayName);
      setSecondTeamId(tId);
    } else {
      setThirdStudentId(admissionNumber);
      setThirdName(displayName);
      setThirdTeamId(tId);
    }
  };

  const toggleParticipantId = (adm: string) => {
    setParticipantIds((prev) =>
      prev.includes(adm) ? prev.filter((x) => x !== adm) : [...prev, adm],
    );
  };

  const handleSave = async (publishState: boolean) => {
    if (!selectedProg) return;
    setSaving(true);
    try {
      await saveProgrammeResult({
        id: selectedProg.id,
        programmeId: selectedProg.id,
        programmeName: selectedProg.name,
        programmeCategory: selectedProg.category,
        published: publishState,
        firstStudentId,
        firstName,
        firstTeamId,
        firstMarks,
        secondStudentId,
        secondName,
        secondTeamId,
        secondMarks,
        thirdStudentId,
        thirdName,
        thirdTeamId,
        thirdMarks,
        specialAwardTitle,
        specialAwardName,
        specialAwardTeamId,
        specialAwardMarks,
        participationMarks,
        participantIds,
      });
      setPublished(publishState);
      notify(
        'success',
        publishState
          ? `Published result & marks for "${selectedProg.name}".`
          : `Saved draft marks for "${selectedProg.name}".`,
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save result.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickTogglePublish = async (res: ProgrammeResult) => {
    try {
      await toggleResultPublish(res.programmeId, res.programmeName, !res.published);
      notify(
        'info',
        `${res.programmeName} ${!res.published ? 'published to students' : 'hidden from public'}.`,
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to toggle publish.');
    }
  };

  if (programmes.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
        Create at least one programme before entering marks or publishing results.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900">
            {mode === 'marks'
              ? 'Mark Entry & Point Allocation'
              : 'Result Management & Publishing'}
          </h2>
          <p className="text-xs text-slate-500">
            One result sheet per programme guarantees zero duplicate marks. All team and individual totals update automatically.
          </p>
        </div>

        <select
          value={selectedProg?.id || ''}
          onChange={(e) => setSelectedProgId(e.target.value)}
          className="px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg min-w-[260px]"
        >
          {programmes.map((p) => {
            const hasRes = results.some((r) => r.programmeId === p.id);
            return (
              <option key={p.id} value={p.id}>
                {p.name} ({p.category}) {hasRes ? '· Recorded' : ''}
              </option>
            );
          })}
        </select>
      </div>

      {selectedProg && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500 capitalize">
                {selectedProg.category} Item · {selectedProg.artForm} · {progRegistrations.length} Registered
              </p>
              <h3 className="text-lg font-display font-bold text-slate-900">
                {selectedProg.name}
              </h3>
            </div>
            <span
              className={`text-xs font-semibold ${
                published ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {published ? 'Status: Published to Students' : 'Status: Draft (Unpublished)'}
            </span>
          </div>

          {/* 1st, 2nd, 3rd Positions + Marks */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* 1st Place */}
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-800">1st Position</span>
                <div className="flex items-center gap-1.5">
                  <label className="text-xs text-slate-500">Marks</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={firstMarks}
                    onChange={(e) => setFirstMarks(Number(e.target.value))}
                    className="w-16 px-2 py-1 text-xs font-mono font-bold bg-white border border-slate-300 rounded-md text-right"
                  />
                </div>
              </div>

              <select
                value={firstStudentId}
                onChange={(e) => handleSelectWinner(1, e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="">Select entrant / student...</option>
                {progRegistrations.map((r) => (
                  <option key={r.id} value={r.admissionNumber}>
                    {r.studentName} ({r.admissionNumber} · {teamName(r.teamId)})
                  </option>
                ))}
                <optgroup label="All Students">
                  {students.map((s) => (
                    <option key={s.id} value={s.admissionNumber}>
                      {s.name} ({s.admissionNumber} · {teamName(s.teamId)})
                    </option>
                  ))}
                </optgroup>
              </select>

              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Winner / Group display name"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              />

              <select
                value={firstTeamId}
                onChange={(e) => setFirstTeamId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="">Winning Team...</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {/* 2nd Place */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">2nd Position</span>
                <div className="flex items-center gap-1.5">
                  <label className="text-xs text-slate-500">Marks</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={secondMarks}
                    onChange={(e) => setSecondMarks(Number(e.target.value))}
                    className="w-16 px-2 py-1 text-xs font-mono font-bold bg-white border border-slate-300 rounded-md text-right"
                  />
                </div>
              </div>

              <select
                value={secondStudentId}
                onChange={(e) => handleSelectWinner(2, e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="">Select entrant / student...</option>
                {progRegistrations.map((r) => (
                  <option key={r.id} value={r.admissionNumber}>
                    {r.studentName} ({r.admissionNumber} · {teamName(r.teamId)})
                  </option>
                ))}
                <optgroup label="All Students">
                  {students.map((s) => (
                    <option key={s.id} value={s.admissionNumber}>
                      {s.name} ({s.admissionNumber} · {teamName(s.teamId)})
                    </option>
                  ))}
                </optgroup>
              </select>

              <input
                type="text"
                value={secondName}
                onChange={(e) => setSecondName(e.target.value)}
                placeholder="Winner / Group display name"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              />

              <select
                value={secondTeamId}
                onChange={(e) => setSecondTeamId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="">Winning Team...</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {/* 3rd Place */}
            <div className="p-4 rounded-xl border border-orange-200 bg-orange-50/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-orange-800">3rd Position</span>
                <div className="flex items-center gap-1.5">
                  <label className="text-xs text-slate-500">Marks</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={thirdMarks}
                    onChange={(e) => setThirdMarks(Number(e.target.value))}
                    className="w-16 px-2 py-1 text-xs font-mono font-bold bg-white border border-slate-300 rounded-md text-right"
                  />
                </div>
              </div>

              <select
                value={thirdStudentId}
                onChange={(e) => handleSelectWinner(3, e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="">Select entrant / student...</option>
                {progRegistrations.map((r) => (
                  <option key={r.id} value={r.admissionNumber}>
                    {r.studentName} ({r.admissionNumber} · {teamName(r.teamId)})
                  </option>
                ))}
                <optgroup label="All Students">
                  {students.map((s) => (
                    <option key={s.id} value={s.admissionNumber}>
                      {s.name} ({s.admissionNumber} · {teamName(s.teamId)})
                    </option>
                  ))}
                </optgroup>
              </select>

              <input
                type="text"
                value={thirdName}
                onChange={(e) => setThirdName(e.target.value)}
                placeholder="Winner / Group display name"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              />

              <select
                value={thirdTeamId}
                onChange={(e) => setThirdTeamId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="">Winning Team...</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Special Award & Participation Marks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
            <div className="p-4 rounded-xl border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Award className="w-4 h-4 text-indigo-600" />
                Special Award (Optional)
              </h4>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={specialAwardTitle}
                  onChange={(e) => setSpecialAwardTitle(e.target.value)}
                  placeholder="Award title (e.g. Best Performer)"
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={specialAwardName}
                  onChange={(e) => setSpecialAwardName(e.target.value)}
                  placeholder="Recipient name"
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <select
                  value={specialAwardTeamId}
                  onChange={(e) => setSpecialAwardTeamId(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Team (optional)...</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={specialAwardMarks}
                  onChange={(e) => setSpecialAwardMarks(Number(e.target.value))}
                  placeholder="Marks"
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-800">
                  Participation Marks (Optional)
                </h4>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">Marks / Entrant</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={participationMarks}
                    onChange={(e) => setParticipationMarks(Number(e.target.value))}
                    className="w-16 px-2 py-1 text-xs font-mono border border-slate-300 rounded-md text-right"
                  />
                </div>
              </div>
              {progRegistrations.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No registered entrants for this programme yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
                  {progRegistrations.map((r) => {
                    const checked = participantIds.includes(r.admissionNumber);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => toggleParticipantId(r.admissionNumber)}
                        className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                          checked
                            ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        {r.studentName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
            >
              <Save className="w-4 h-4" />
              Save Draft Marks
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
            >
              <CheckCircle2 className="w-4 h-4" />
              Save &amp; Publish Result
            </button>
          </div>
        </div>
      )}

      {/* Recorded Results Quick Publish List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            All Recorded Results ({results.length})
          </h3>
        </div>
        {results.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No results entered yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Programme</th>
                  <th className="py-2.5 px-4">1st Position</th>
                  <th className="py-2.5 px-4">2nd Position</th>
                  <th className="py-2.5 px-4">3rd Position</th>
                  <th className="py-2.5 px-4 text-right">Publish Toggle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-slate-50 cursor-pointer"
                    onClick={() => setSelectedProgId(r.programmeId)}
                  >
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {r.programmeName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {r.firstName
                        ? `${r.firstName} (${teamName(r.firstTeamId)}) · ${r.firstMarks}`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {r.secondName
                        ? `${r.secondName} (${teamName(r.secondTeamId)}) · ${r.secondMarks}`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {r.thirdName
                        ? `${r.thirdName} (${teamName(r.thirdTeamId)}) · ${r.thirdMarks}`
                        : '—'}
                    </td>
                    <td
                      className="py-2.5 px-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleQuickTogglePublish(r)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold border ${
                          r.published
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-100 border-slate-200 text-slate-600'
                        }`}
                      >
                        {r.published ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            Published
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            Hidden
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
