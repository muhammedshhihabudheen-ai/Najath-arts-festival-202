import React, { useMemo, useState } from 'react';
import { ListPlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  formatStageLabel,
  normalizeProgrammeKey,
  resolveStageCategory,
} from '../../lib/festivalCalculations';
import {
  deleteProgramme,
  saveProgramme,
  syncOfficialFestivalProgrammes,
} from '../../services/festivalService';
import {
  OFFICIAL_ARTS_PROGRAMMES,
  type Programme,
  type ProgrammeCategory,
  type Registration,
  type StageCategory,
  type Team,
} from '../../types/festival';
import { ConfirmModal } from '../ConfirmModal';
import { useToast } from '../ToastProvider';

interface AdminProgrammesSectionProps {
  programmes: Programme[];
  registrations: Registration[];
  teams: Team[];
  openCreateSignal?: boolean;
  onConsumeCreateSignal?: () => void;
}

export function AdminProgrammesSection({
  programmes,
  registrations,
  teams,
  openCreateSignal,
  onConsumeCreateSignal,
}: AdminProgrammesSectionProps) {
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | StageCategory>('all');
  const [catFilter, setCatFilter] = useState<'all' | 'individual' | 'group'>('all');

  const [modalOpen, setModalOpen] = useState(Boolean(openCreateSignal));
  const [editing, setEditing] = useState<Programme | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Programme | null>(null);
  const [saving, setSaving] = useState(false);

  // Form
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProgrammeCategory>('individual');
  const [stageCategory, setStageCategory] = useState<StageCategory>('on-stage');
  const [artForm, setArtForm] = useState('Music');
  const [maxParticipants, setMaxParticipants] = useState(24);
  const [dateTime, setDateTime] = useState('Dec 18, 2026 · 10:00 AM');
  const [venue, setVenue] = useState('Main Auditorium');
  const [rules, setRules] = useState('');
  const [registrationOpen, setRegistrationOpen] = useState(true);
  const [assignedTeamIds, setAssignedTeamIds] = useState<string[]>([]);

  React.useEffect(() => {
    if (openCreateSignal) {
      openCreate();
      onConsumeCreateSignal?.();
    }
  }, [openCreateSignal]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory('individual');
    setStageCategory('on-stage');
    setArtForm('Music');
    setMaxParticipants(24);
    setDateTime('Dec 18, 2026 · 10:00 AM');
    setVenue('Main Auditorium');
    setRules('');
    setRegistrationOpen(true);
    setAssignedTeamIds([]);
    setModalOpen(true);
  };

  const openEdit = (p: Programme) => {
    setEditing(p);
    setName(p.name);
    setCategory(p.category);
    setStageCategory(resolveStageCategory(p));
    setArtForm(p.artForm);
    setMaxParticipants(p.maxParticipants);
    setDateTime(p.dateTime);
    setVenue(p.venue);
    setRules(p.rules);
    setRegistrationOpen(p.registrationOpen);
    setAssignedTeamIds(p.assignedTeamIds || []);
    setModalOpen(true);
  };

  const [syncingOfficial, setSyncingOfficial] = useState(false);

  const missingOfficialCount = useMemo(() => {
    const existingIds = new Set(programmes.map((p) => p.id));
    const existingKeys = new Set(programmes.map((p) => normalizeProgrammeKey(p.name)));
    return OFFICIAL_ARTS_PROGRAMMES.filter(
      (item) => !existingIds.has(item.id) && !existingKeys.has(normalizeProgrammeKey(item.name)),
    ).length;
  }, [programmes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qNorm = normalizeProgrammeKey(search);
    return programmes
      .filter((p) => stageFilter === 'all' || resolveStageCategory(p) === stageFilter)
      .filter((p) => catFilter === 'all' || p.category === catFilter)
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
  }, [programmes, stageFilter, catFilter, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveProgramme(
        {
          id: editing ? editing.id : name,
          name,
          category,
          stageCategory,
          artForm,
          maxParticipants,
          dateTime,
          venue,
          rules,
          registrationOpen,
          assignedTeamIds,
        },
        !editing,
      );
      notify('success', `${editing ? 'Updated' : 'Created'} programme "${name}".`);
      setModalOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save programme.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleOpen = async (p: Programme) => {
    try {
      await saveProgramme(
        {
          ...p,
          stageCategory: resolveStageCategory(p),
          registrationOpen: !p.registrationOpen,
        },
        false,
      );
      notify(
        'info',
        `${p.name} registration ${!p.registrationOpen ? 'activated' : 'deactivated'}.`,
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not update status.');
    }
  };

  const handleStageChange = async (p: Programme, nextStage: StageCategory) => {
    try {
      await saveProgramme(
        {
          ...p,
          stageCategory: nextStage,
        },
        false,
      );
      notify('success', `${p.name} moved to ${formatStageLabel(nextStage)}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not update stage category.');
    }
  };

  const handleCategoryChange = async (p: Programme, nextCategory: ProgrammeCategory) => {
    try {
      await saveProgramme(
        {
          ...p,
          stageCategory: resolveStageCategory(p),
          category: nextCategory,
        },
        false,
      );
      notify(
        'success',
        `${p.name} updated to ${nextCategory === 'individual' ? 'Individual' : 'Group'}.`,
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not update programme type.');
    }
  };

  const handleSyncOfficial = async () => {
    setSyncingOfficial(true);
    try {
      const res = await syncOfficialFestivalProgrammes();
      if (res.added > 0) {
        notify(
          'success',
          `Added ${res.added} programme(s) (${res.skipped} existing programme(s) preserved without duplicates).`,
        );
      } else {
        notify('info', 'All 18 arts festival programmes already exist. No duplicates created.');
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to sync programmes.');
    } finally {
      setSyncingOfficial(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteProgramme(deleteTarget.id, deleteTarget.name);
      notify('info', `Deleted programme "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete programme.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900">
            Programme Management ({programmes.length})
          </h2>
          <p className="text-xs text-slate-500">
            Configure Individual/Group types, Off-stage/On-stage assignments, venues, caps, and student registration switches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {missingOfficialCount > 0 && (
            <button
              type="button"
              disabled={syncingOfficial}
              onClick={handleSyncOfficial}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <ListPlus className="w-4 h-4" />
              {syncingOfficial
                ? 'Adding Programmes...'
                : `Add Missing Official (${missingOfficialCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Programme
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search programme, art form, venue..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['all', 'off-stage', 'on-stage'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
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
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                catFilter === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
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
            No programmes configured yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Programme Name</th>
                  <th className="py-3 px-4">Stage Category</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Schedule &amp; Venue</th>
                  <th className="py-3 px-4 text-right">Entries / Cap</th>
                  <th className="py-3 px-4">Registration</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((p) => {
                  const stage = resolveStageCategory(p);
                  const entries = registrations.filter(
                    (r) => r.programmeId === p.id && r.status !== 'cancelled',
                  ).length;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-xs text-slate-500">
                          {p.artForm}
                          {Array.isArray(p.assignedTeamIds) && p.assignedTeamIds.length > 0 && (
                            <span className="ml-1.5 text-indigo-600 font-medium">
                              · Assigned:{' '}
                              {p.assignedTeamIds
                                .map((id) => teams.find((t) => t.id === id)?.name || id)
                                .join(', ')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <select
                          aria-label={`Stage category for ${p.name}`}
                          value={stage}
                          onChange={(e) => handleStageChange(p, e.target.value as StageCategory)}
                          className={`px-2 py-1 rounded font-semibold border cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                            stage === 'off-stage'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          }`}
                        >
                          <option value="off-stage">Off-stage</option>
                          <option value="on-stage">On-stage</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <select
                          aria-label={`Registration type for ${p.name}`}
                          value={p.category}
                          onChange={(e) =>
                            handleCategoryChange(p, e.target.value as ProgrammeCategory)
                          }
                          className="px-2 py-1 rounded font-medium bg-white border border-slate-200 text-slate-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="individual">Individual</option>
                          <option value="group">Group</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{p.dateTime}</div>
                        <div className="text-slate-400">{p.venue}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                        {entries} / {p.maxParticipants}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggleOpen(p)}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors ${
                            p.registrationOpen
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {p.registrationOpen ? 'Active' : 'Closed'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
                            title="Edit Programme"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            className="p-1.5 text-slate-500 hover:text-rose-600 rounded-md hover:bg-rose-50"
                            title="Delete Programme"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold text-slate-900">
                {editing ? 'Edit Programme' : 'Add New Programme'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Programme Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Stage Category *
                  </label>
                  <select
                    value={stageCategory}
                    onChange={(e) => setStageCategory(e.target.value as StageCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="off-stage">Off-stage</option>
                    <option value="on-stage">On-stage</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Participation Type *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProgrammeCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="individual">Individual</option>
                    <option value="group">Group</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Art Form *
                  </label>
                  <input
                    type="text"
                    required
                    value={artForm}
                    onChange={(e) => setArtForm(e.target.value)}
                    placeholder="Music, Dance, Theatre..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Max Participants *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={maxParticipants}
                    onChange={(e) => setMaxParticipants(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date &amp; Time *
                  </label>
                  <input
                    type="text"
                    required
                    value={dateTime}
                    onChange={(e) => setDateTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Venue *
                  </label>
                  <input
                    type="text"
                    required
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Programme Rules
                </label>
                <textarea
                  rows={3}
                  value={rules}
                  onChange={(e) => setRules(e.target.value)}
                  placeholder="Duration, equipment, team size rules..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Assigned Teams (Leave unchecked for Open to All Teams)
                </label>
                <div className="flex flex-wrap gap-2">
                  {teams.map((t) => {
                    const checked = assignedTeamIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setAssignedTeamIds((prev) =>
                            prev.includes(t.id)
                              ? prev.filter((id) => id !== t.id)
                              : [...prev, t.id],
                          )
                        }
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors ${
                          checked
                            ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={registrationOpen}
                  onChange={(e) => setRegistrationOpen(e.target.checked)}
                />
                Activate student registration for this programme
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
                  {saving ? 'Saving...' : editing ? 'Update Programme' : 'Create Programme'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Programme?"
        description={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
