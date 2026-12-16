import { useState } from 'react';
import { Download, FileSpreadsheet, Trophy } from 'lucide-react';
import {
  exportTabulationToExcel,
  exportTabulationToPDF,
} from '../lib/exportUtils';
import type {
  FestivalSettings,
  IndividualChampion,
  ProgrammeResult,
  Team,
  TeamStanding,
} from '../types/festival';
import { TeamLogoBadge } from './TeamLogoBadge';

interface TabulationCenterProps {
  settings: FestivalSettings;
  teamStandings: TeamStanding[];
  results: ProgrammeResult[];
  champions: IndividualChampion[];
  teams: Team[];
  isAdmin: boolean;
}

export function TabulationCenter({
  settings,
  teamStandings,
  results,
  champions,
  teams,
  isAdmin,
}: TabulationCenterProps) {
  const [tab, setTab] = useState<'team' | 'programme' | 'individual'>('team');
  const visibleResults = isAdmin ? results : results.filter((r) => r.published);
  const teamName = (id?: string) =>
    teams.find((t) => t.id === id)?.name || id || '—';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-slate-900">
            Automatic Tabulation &amp; Championship Ledger
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time team-wise, programme-wise, and individual championship calculations synced from official marks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() =>
              exportTabulationToPDF({
                settings,
                teamStandings,
                results: visibleResults,
                champions,
                teams,
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() =>
              exportTabulationToExcel({
                teamStandings,
                results: visibleResults,
                champions,
                teams,
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('team')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
            tab === 'team'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Team-Wise Tabulation
        </button>
        <button
          type="button"
          onClick={() => setTab('programme')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
            tab === 'programme'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Programme-Wise Tabulation
        </button>
        <button
          type="button"
          onClick={() => setTab('individual')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
            tab === 'individual'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Individual Tabulation &amp; Top 10
        </button>
      </div>

      {/* A. Team-wise Tabulation */}
      {tab === 'team' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Team Name</th>
                  <th className="py-3 px-4 text-right">1st Prize Pts</th>
                  <th className="py-3 px-4 text-right">2nd Prize Pts</th>
                  <th className="py-3 px-4 text-right">3rd Prize Pts</th>
                  <th className="py-3 px-4 text-right">Part. / Special</th>
                  <th className="py-3 px-4 text-right">Bonus Pts</th>
                  <th className="py-3 px-4 text-right">Deductions</th>
                  <th className="py-3 px-4 text-right">Total Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {teamStandings.map((row) => (
                  <tr key={row.team.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 tabular-nums">
                      #{row.rank}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <TeamLogoBadge team={row.team} size="xs" />
                        <span className="font-semibold text-slate-900">
                          {row.team.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.firstPrizePoints}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.secondPrizePoints}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.thirdPrizePoints}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.specialAndParticipationPoints}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                      +{row.bonusPoints}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-600">
                      -{row.deductedPoints}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-indigo-600 tabular-nums">
                      {row.totalPoints}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* B. Programme-wise Tabulation */}
      {tab === 'programme' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {visibleResults.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No programme results available for tabulation yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Programme Name</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">1st Position</th>
                    <th className="py-3 px-4">2nd Position</th>
                    <th className="py-3 px-4">3rd Position</th>
                    <th className="py-3 px-4 text-right">Marks Awarded</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {visibleResults.map((r) => {
                    const totalAwarded =
                      r.firstMarks +
                      r.secondMarks +
                      r.thirdMarks +
                      r.specialAwardMarks +
                      r.participationMarks * (r.participantIds?.length || 0);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {r.programmeName}
                          {!r.published && (
                            <span className="ml-2 text-xs font-normal text-amber-600">
                              (Draft)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 capitalize">
                          {r.programmeCategory}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-800">
                          {r.firstName
                            ? `${r.firstName} (${teamName(r.firstTeamId)}) · ${r.firstMarks}`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {r.secondName
                            ? `${r.secondName} (${teamName(r.secondTeamId)}) · ${r.secondMarks}`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {r.thirdName
                            ? `${r.thirdName} (${teamName(r.thirdTeamId)}) · ${r.thirdMarks}`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-indigo-600 tabular-nums">
                          {totalAwarded}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* C. Individual Tabulation */}
      {tab === 'individual' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {champions.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              <Trophy className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              No individual points tabulated yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Rank</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Team</th>
                    <th className="py-3 px-4">Individual Programme Results</th>
                    <th className="py-3 px-4 text-right">1st / 2nd / 3rd</th>
                    <th className="py-3 px-4 text-right">Total Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {champions.map((c) => (
                    <tr key={c.student.admissionNumber} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 tabular-nums">
                        #{c.rank}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {c.student.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {c.student.admissionNumber} · {c.student.department}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                        {c.teamName}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {c.resultsSummary
                          .map(
                            (r) =>
                              `${r.programmeName} (${r.position} · ${r.marks} pts)`,
                          )
                          .join(' / ')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                        {c.firstCount} / {c.secondCount} / {c.thirdCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-indigo-600 tabular-nums">
                        {c.totalPoints}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
