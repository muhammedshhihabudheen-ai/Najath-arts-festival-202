import {
  ArrowRight,
  Award,
  Calendar,
  MapPin,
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
import type {
  FestivalSettings,
  IndividualChampion,
  Programme,
  ProgrammeResult,
  Registration,
  StudentPublic,
  Team,
  TeamStanding,
} from '../types/festival';
import { TeamLogoBadge } from './TeamLogoBadge';
import type { AppRoute } from './TopBar';
import artsTrophyShowcaseImg from '../assets/images/arts_trophy_showcase_1797363207071.jpg';
import festivalStageHeroImg from '../assets/images/festival_stage_hero_1797363207762.jpg';

interface PublicOverviewProps {
  settings: FestivalSettings;
  teams: Team[];
  allTeams: Team[];
  teamStandings: TeamStanding[];
  champions: IndividualChampion[];
  programmes: Programme[];
  results: ProgrammeResult[];
  students: StudentPublic[];
  registrations: Registration[];
  isAdmin: boolean;
  onNavigate: (route: AppRoute) => void;
}

export function PublicOverview({
  settings,
  teams,
  allTeams,
  teamStandings,
  champions,
  programmes,
  results,
  students,
  registrations,
  isAdmin,
  onNavigate,
}: PublicOverviewProps) {
  const publishedResults = results.filter((r) => r.published);
  const activeRegistrations = registrations.filter((r) => r.status !== 'cancelled');
  const topChampions = champions.slice(0, 10);
  const teamName = (id?: string) =>
    allTeams.find((t) => t.id === id)?.name || id || '—';

  const chartData = teamStandings.map((t) => ({
    name: t.team.name,
    points: t.totalPoints,
    color: t.team.colorHex,
  }));

  return (
    <div className="space-y-12 pb-16">
      {/* Hero Split */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-indigo-600">
                {settings.collegeName} · {settings.academicYear}
              </p>
              <h1 className="mt-3 text-4xl sm:text-5xl font-display font-extrabold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance]">
                {settings.festivalName}
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                {settings.tagline ||
                  'Official digital hub for student registrations, stage schedules, live house standings, mark entry, and instant championship tabulation.'}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-slate-400" />
                  {settings.dates || 'December 18 – 20, 2026'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-slate-400" />
                  {settings.venue || 'Main Auditorium & Campus Stages'}
                </span>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate(isAdmin ? 'admin' : 'student')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
                >
                  {isAdmin ? 'Open Admin Console' : 'Student Registration & Portal'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('programmes')}
                  className="px-5 py-3 text-sm font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  Browse Programmes
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 h-72 sm:h-80 lg:h-full min-h-[300px]">
                <img
                  src={festivalStageHeroImg}
                  alt="Najath College of Science and Technology Annual Arts Festival Auditorium Stage"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 text-white">
                  <p className="text-xs font-medium text-amber-300">
                    {teams.length} {teams.length === 1 ? 'House' : 'Houses'} Competing
                  </p>
                  <p className="mt-1 text-lg font-display font-bold">
                    {teams.map((t) => t.name).join(' · ') || 'Official Arts Houses'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column KPI Strip */}
          <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs font-medium text-slate-500">Registered Students</p>
              <p className="mt-1 text-3xl font-display font-bold text-slate-900 tabular-nums">
                {students.length}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Competition Programmes</p>
              <p className="mt-1 text-3xl font-display font-bold text-slate-900 tabular-nums">
                {programmes.length}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Participation Entries</p>
              <p className="mt-1 text-3xl font-display font-bold text-slate-900 tabular-nums">
                {activeRegistrations.length}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Results Published</p>
              <p className="mt-1 text-3xl font-display font-bold text-indigo-600 tabular-nums">
                {publishedResults.length}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Five Houses Championship Leaderboard */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900">
              House Championship Standings
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Live cumulative points automatically calculated from published individual, group, and house bonus records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tabulation')}
            className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            Full Tabulation Sheet
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {teamStandings.map((item) => (
            <div
              key={item.team.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
            >
              <div
                className="h-1.5 w-full"
                style={{ backgroundColor: item.team.colorHex }}
              />
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <TeamLogoBadge team={item.team} size="md" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-500">
                          Rank #{item.rank} · {item.memberCount} Members
                        </p>
                        <h3 className="mt-0.5 text-xl font-display font-bold text-slate-900 truncate">
                          {item.team.name}
                        </h3>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-2xl font-display font-extrabold text-slate-900 tabular-nums">
                        {item.totalPoints}
                      </p>
                      <p className="text-xs text-slate-500">Points</p>
                    </div>
                  </div>
                  {item.team.tagline && (
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                      {item.team.tagline}
                    </p>
                  )}
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                  <span>1st: {item.firstCount}</span>
                  <span>2nd: {item.secondCount}</span>
                  <span>3rd: {item.thirdCount}</span>
                  <span>Entries: {item.participationCount}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Chart + Top 10 Individual Champions */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Team Points Chart */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col min-w-0">
            <h3 className="text-lg font-display font-bold text-slate-900">
              Team Points Comparison
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Current point distribution across competing teams
            </p>
            <div className="mt-6 flex-1 min-h-[260px] w-full min-w-0">
              <ResponsiveContainer width="100%" height={260} minWidth={200} minHeight={220} initialDimension={{ width: 420, height: 260 }}>
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="points" radius={[6, 6, 0, 0]} maxBarSize={44}>
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Trophy visual card */}
            <div className="mt-6 pt-5 border-t border-slate-100 flex items-center gap-4">
              <img
                src={artsTrophyShowcaseImg}
                alt="Annual Arts Festival Championship Trophy"
                referrerPolicy="no-referrer"
                className="w-20 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
              />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Kalaprathibha &amp; House Trophy
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Off-stage ({settings.maxOffStageIndividual ?? settings.maxIndividualPerStudent ?? 3} Ind + {settings.maxOffStageGroup ?? settings.maxGroupPerStudent ?? 1} Grp) &amp; On-stage ({settings.maxOnStageIndividual ?? settings.maxIndividualPerStudent ?? 3} Ind + {settings.maxOnStageGroup ?? settings.maxGroupPerStudent ?? 1} Grp) separately. Automated tie-break by gold medals.
                </p>
              </div>
            </div>
          </div>

          {/* Top 10 Individual Champions */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-display font-bold text-slate-900 flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  Top 10 Individual Champions
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Calculated from individual item positions and marks
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tabulation')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0"
              >
                View All Rankings
              </button>
            </div>

            {topChampions.length === 0 ? (
              <div className="mt-8 py-12 text-center border border-dashed border-slate-200 rounded-lg">
                <Award className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="mt-2 text-sm font-medium text-slate-600">
                  No individual championship points recorded yet
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Rankings update automatically once programme results are published.
                </p>
              </div>
            ) : (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-3">Rank</th>
                      <th className="py-2.5 pr-3">Student</th>
                      <th className="py-2.5 pr-3">Team</th>
                      <th className="py-2.5 px-2 text-right">1st</th>
                      <th className="py-2.5 px-2 text-right">2nd</th>
                      <th className="py-2.5 px-2 text-right">3rd</th>
                      <th className="py-2.5 pl-3 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {topChampions.map((champ) => (
                      <tr key={champ.student.admissionNumber} className="hover:bg-slate-50/80">
                        <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                          #{champ.rank}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-slate-900">
                            {champ.student.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {champ.student.admissionNumber} · {champ.student.department}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-xs font-semibold text-slate-700">
                          {champ.teamName}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-slate-700">
                          {champ.firstCount}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-slate-700">
                          {champ.secondCount}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-slate-700">
                          {champ.thirdCount}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono font-bold text-indigo-600 tabular-nums">
                          {champ.totalPoints}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Latest Published Results */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-display font-bold text-slate-900">
              Latest Published Results
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Verified results approved by the Arts Festival Committee
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('results')}
            className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            All Results
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {publishedResults.length === 0 ? (
          <div className="mt-6 bg-white border border-slate-200 rounded-xl p-10 text-center">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              Results will appear here as soon as events conclude and are published.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
            {publishedResults.slice(0, 4).map((res) => (
              <div
                key={res.id}
                className="bg-white border border-slate-200 rounded-xl p-5"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {res.programmeCategory === 'individual' ? 'Individual Item' : 'Group Item'}
                  </span>
                  <span>Published Result</span>
                </div>
                <h3 className="mt-1 text-lg font-display font-bold text-slate-900">
                  {res.programmeName}
                </h3>
                <div className="mt-4 space-y-2 text-sm">
                  {res.firstName && (
                    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
                      <span className="font-semibold text-amber-700">
                        1st · {res.firstName} ({teamName(res.firstTeamId)})
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                        {res.firstMarks} pts
                      </span>
                    </div>
                  )}
                  {res.secondName && (
                    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
                      <span className="font-medium text-slate-700">
                        2nd · {res.secondName} ({teamName(res.secondTeamId)})
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                        {res.secondMarks} pts
                      </span>
                    </div>
                  )}
                  {res.thirdName && (
                    <div className="flex items-center justify-between gap-2 py-1.5">
                      <span className="font-medium text-slate-600">
                        3rd · {res.thirdName} ({teamName(res.thirdTeamId)})
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                        {res.thirdMarks} pts
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
