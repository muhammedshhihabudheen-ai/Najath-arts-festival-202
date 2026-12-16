import { useState } from 'react';
import {
  Award,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Database,
  FileSpreadsheet,
  Plus,
  Trophy,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { resolveStageCategory } from '../../lib/festivalCalculations';
import { seedSampleFestivalData } from '../../services/festivalService';
import type {
  Programme,
  ProgrammeResult,
  Registration,
  StudentPrivate,
  Team,
  TeamStanding,
} from '../../types/festival';
import { useToast } from '../ToastProvider';

export type AdminTab =
  | 'dashboard'
  | 'students'
  | 'programmes'
  | 'participations'
  | 'teams'
  | 'marks'
  | 'results'
  | 'tabulation'
  | 'search'
  | 'settings';

interface AdminDashboardProps {
  students: StudentPrivate[];
  programmes: Programme[];
  registrations: Registration[];
  teams: Team[];
  results: ProgrammeResult[];
  teamStandings: TeamStanding[];
  isSeeded: boolean;
  onSelectTab: (tab: AdminTab) => void;
  onQuickAddStudent: () => void;
  onQuickAddProgramme: () => void;
}

export function AdminDashboard({
  students,
  programmes,
  registrations,
  teams,
  results,
  teamStandings,
  isSeeded,
  onSelectTab,
  onQuickAddStudent,
  onQuickAddProgramme,
}: AdminDashboardProps) {
  const { notify } = useToast();
  const [seeding, setSeeding] = useState(false);

  const offStageProgrammes = programmes.filter(
    (p) => resolveStageCategory(p) === 'off-stage',
  ).length;
  const onStageProgrammes = programmes.filter(
    (p) => resolveStageCategory(p) === 'on-stage',
  ).length;
  const activeEntries = registrations.filter((r) => r.status !== 'cancelled').length;
  const publishedCount = results.filter((r) => r.published).length;

  const teamChartData = teamStandings.map((t) => ({
    name: t.team.name,
    points: t.totalPoints,
    entries: t.participationCount,
    color: t.team.colorHex,
  }));

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedSampleFestivalData();
      notify(
        'success',
        'Initialized 5 official teams, 10 Off-stage & On-stage programmes, 12 sample students, participations, and results.',
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to seed data.');
    } finally {
      setSeeding(false);
    }
  };

  const stats = [
    {
      label: 'Total Registered Students',
      value: students.length,
      accent: 'text-indigo-600',
      icon: Users,
    },
    {
      label: 'Total Programmes',
      value: programmes.length,
      accent: 'text-slate-900',
      icon: CalendarDays,
    },
    {
      label: 'Off-stage Programmes',
      value: offStageProgrammes,
      accent: 'text-amber-600',
      icon: Award,
    },
    {
      label: 'On-stage Programmes',
      value: onStageProgrammes,
      accent: 'text-sky-600',
      icon: Users,
    },
    {
      label: 'Participation Entries',
      value: activeEntries,
      accent: 'text-emerald-600',
      icon: ClipboardList,
    },
    {
      label: 'Competing Teams',
      value: teams.length,
      accent: 'text-violet-600',
      icon: Trophy,
    },
    {
      label: 'Results Published',
      value: publishedCount,
      accent: 'text-rose-600',
      icon: CheckSquare,
    },
  ];

  return (
    <div className="space-y-6">
      {!isSeeded && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Initialize Festival Teams &amp; Sample Data
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Populate the 5 official teams (Signet, Actofyn, Infocom, Compact, Beacon & Zylith), default mark settings, and sample programmes/students to begin testing immediately.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeed}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {seeding ? 'Initializing...' : 'Load Sample Festival Data'}
          </button>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className="bg-white border border-slate-200 rounded-xl p-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">{s.label}</p>
                <Icon className="w-4 h-4 text-slate-400" />
              </div>
              <p className={`mt-2 text-2xl font-display font-bold tabular-nums ${s.accent}`}>
                {s.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-sm font-bold text-slate-900">Quick Actions</h2>
        <div className="mt-3 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onQuickAddStudent}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Student
          </button>
          <button
            type="button"
            onClick={onQuickAddProgramme}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Programme
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('participations')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0"
          >
            Manage Participation
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('marks')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0"
          >
            Enter Marks
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('results')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0"
          >
            Publish Results
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('tabulation')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            View Tabulation
          </button>
          {isSeeded && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? 'Syncing...' : 'Re-seed Sample Dataset'}
            </button>
          )}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 min-w-0">
          <h3 className="text-base font-display font-bold text-slate-900">
            Team Points Overview
          </h3>
          <p className="text-xs text-slate-500">
            Cumulative house points (published &amp; draft marks included in Admin view)
          </p>
          <div className="mt-4 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height={250} minWidth={200} minHeight={220} initialDimension={{ width: 420, height: 250 }}>
              <BarChart data={teamChartData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: '10px', borderColor: '#e2e8f0', fontSize: '12px' }} />
                <Bar dataKey="points" name="Points" radius={[6, 6, 0, 0]} maxBarSize={42}>
                  {teamChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 min-w-0">
          <h3 className="text-base font-display font-bold text-slate-900">
            Team Participation Volume
          </h3>
          <p className="text-xs text-slate-500">
            Active programme registrations per team
          </p>
          <div className="mt-4 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height={250} minWidth={200} minHeight={220} initialDimension={{ width: 420, height: 250 }}>
              <BarChart data={teamChartData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: '10px', borderColor: '#e2e8f0', fontSize: '12px' }} />
                <Bar dataKey="entries" name="Entries" radius={[6, 6, 0, 0]} maxBarSize={42} fill="#4F46E5" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
