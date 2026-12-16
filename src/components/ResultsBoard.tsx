import { useMemo, useState } from 'react';
import { Award, Search, Trophy } from 'lucide-react';
import type { ProgrammeResult, Team } from '../types/festival';

interface ResultsBoardProps {
  results: ProgrammeResult[];
  teams: Team[];
  isAdmin: boolean;
}

export function ResultsBoard({ results, teams, isAdmin }: ResultsBoardProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'individual' | 'group'>('all');
  const [teamFilter, setTeamFilter] = useState<string>('all');

  const teamName = (id?: string) =>
    teams.find((t) => t.id === id)?.name || id || '—';

  const visibleResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    return results
      .filter((r) => (isAdmin ? true : r.published))
      .filter((r) => categoryFilter === 'all' || r.programmeCategory === categoryFilter)
      .filter((r) => {
        if (teamFilter === 'all') return true;
        return (
          r.firstTeamId === teamFilter ||
          r.secondTeamId === teamFilter ||
          r.thirdTeamId === teamFilter ||
          r.specialAwardTeamId === teamFilter
        );
      })
      .filter((r) => {
        if (!q) return true;
        return (
          r.programmeName.toLowerCase().includes(q) ||
          (r.firstName || '').toLowerCase().includes(q) ||
          (r.secondName || '').toLowerCase().includes(q) ||
          (r.thirdName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.programmeName.localeCompare(b.programmeName));
  }, [results, isAdmin, categoryFilter, teamFilter, search]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-slate-900">
            Published Festival Results
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Official podium positions, house attributions, and marks awarded across individual and group competitions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search programme or winner..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 w-56"
            />
          </div>

          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">All Teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'individual', 'group'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'all' ? 'All Items' : cat === 'individual' ? 'Individual' : 'Group'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {visibleResults.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Trophy className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            No matching results found
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Results appear here immediately when published by the festival committee.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {visibleResults.map((res) => (
            <div
              key={res.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {res.programmeCategory === 'individual' ? 'Individual Programme' : 'Group Programme'}
                  </span>
                  <span>
                    {res.published ? 'Published' : 'Draft (Admin Only)'}
                  </span>
                </div>
                <h2 className="mt-1 text-xl font-display font-bold text-slate-900">
                  {res.programmeName}
                </h2>

                <div className="mt-5 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-100">
                    <div>
                      <span className="font-semibold text-amber-700">1st Position</span>
                      <span className="text-slate-400 mx-2">–</span>
                      <span className="font-semibold text-slate-900">
                        {res.firstName || 'Not awarded'}
                      </span>
                      {res.firstTeamId && (
                        <span className="text-slate-500"> · {teamName(res.firstTeamId)}</span>
                      )}
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {res.firstMarks} Marks
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-100">
                    <div>
                      <span className="font-semibold text-slate-600">2nd Position</span>
                      <span className="text-slate-400 mx-2">–</span>
                      <span className="font-medium text-slate-900">
                        {res.secondName || 'Not awarded'}
                      </span>
                      {res.secondTeamId && (
                        <span className="text-slate-500"> · {teamName(res.secondTeamId)}</span>
                      )}
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      {res.secondMarks} Marks
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 py-2">
                    <div>
                      <span className="font-semibold text-orange-700">3rd Position</span>
                      <span className="text-slate-400 mx-2">–</span>
                      <span className="font-medium text-slate-900">
                        {res.thirdName || 'Not awarded'}
                      </span>
                      {res.thirdTeamId && (
                        <span className="text-slate-500"> · {teamName(res.thirdTeamId)}</span>
                      )}
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      {res.thirdMarks} Marks
                    </span>
                  </div>
                </div>
              </div>

              {res.specialAwardName && (
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-indigo-700">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Award className="w-4 h-4" />
                    {res.specialAwardTitle || 'Special Award'}: {res.specialAwardName} ({teamName(res.specialAwardTeamId)})
                  </span>
                  <span className="font-mono font-bold tabular-nums">
                    +{res.specialAwardMarks} Marks
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
