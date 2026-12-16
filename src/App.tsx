import { useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProgrammesDirectory } from './components/ProgrammesDirectory';
import { PublicOverview } from './components/PublicOverview';
import { ResultsBoard } from './components/ResultsBoard';
import { StudentPortal } from './components/StudentPortal';
import { TabulationCenter } from './components/TabulationCenter';
import { TeamLeaderPanel } from './components/TeamLeaderPanel';
import { ToastProvider, useToast } from './components/ToastProvider';
import { TopBar, type AppRoute } from './components/TopBar';
import { useFestivalData } from './hooks/useFestivalData';
import { logOut, signInWithGoogle } from './lib/firebase';

function FestivalAppContent() {
  const { notify } = useToast();
  const [route, setRoute] = useState<AppRoute>('overview');

  const {
    user,
    authReady,
    isAdmin,
    isTeamLeader,
    teamLeaderProfile,
    teamLeaders,
    usersList,
    loading,
    errorBanner,
    isSeeded,
    teams,
    allTeams,
    publishedTeams,
    programmes,
    studentPublicList,
    studentsPrivate,
    currentStudent,
    setCurrentStudent,
    registrations,
    results,
    teamPointLogs,
    settings,
    auditLogs,
    teamStandings,
    publishedTeamStandings,
    individualChampions,
    publishedIndividualChampions,
  } = useFestivalData();

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      notify('success', 'Signed in successfully.');
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.',
      );
    }
  };

  const handleSignOut = async () => {
    try {
      await logOut();
      setRoute('overview');
      notify('info', 'Signed out.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Sign-out failed.');
    }
  };

  const effectiveTeamStandings = isAdmin ? teamStandings : publishedTeamStandings;
  const effectiveChampions = isAdmin
    ? individualChampions
    : publishedIndividualChampions;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeRoute={route}
        onNavigate={setRoute}
        user={user}
        isAdmin={isAdmin}
        isTeamLeader={isTeamLeader}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {errorBanner && (
        <div className="bg-rose-50 border-b border-rose-200 px-4 py-2.5 text-center text-xs font-medium text-rose-700">
          {errorBanner}
        </div>
      )}

      <div className="flex-1">
        {!authReady || (loading && teams.length === 0) ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
            <div className="h-64 bg-slate-200/70 rounded-2xl animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="h-36 bg-slate-200/70 rounded-xl animate-pulse" />
              <div className="h-36 bg-slate-200/70 rounded-xl animate-pulse" />
              <div className="h-36 bg-slate-200/70 rounded-xl animate-pulse" />
            </div>
          </div>
        ) : (
          <>
            {route === 'overview' && (
              <PublicOverview
                settings={settings}
                teams={isAdmin ? teams : publishedTeams}
                allTeams={allTeams}
                teamStandings={effectiveTeamStandings}
                champions={effectiveChampions}
                programmes={programmes}
                results={results}
                students={studentPublicList}
                registrations={registrations}
                isAdmin={isAdmin}
                onNavigate={setRoute}
              />
            )}

            {route === 'programmes' && (
              <ProgrammesDirectory
                programmes={programmes}
                registrations={registrations}
                teams={isAdmin ? teams : publishedTeams}
                settings={settings}
                user={user}
                currentStudent={currentStudent}
                isAdmin={isAdmin}
                onNavigate={setRoute}
                onSignIn={handleSignIn}
              />
            )}

            {route === 'results' && (
              <ResultsBoard
                results={results}
                teams={allTeams}
                isAdmin={isAdmin}
              />
            )}

            {route === 'tabulation' && (
              <TabulationCenter
                settings={settings}
                teamStandings={effectiveTeamStandings}
                results={results}
                champions={effectiveChampions}
                teams={allTeams}
                isAdmin={isAdmin}
              />
            )}

            {route === 'student' && (
              <StudentPortal
                user={user}
                isAdmin={isAdmin}
                isTeamLeader={isTeamLeader}
                currentStudent={currentStudent}
                onStudentRegistered={setCurrentStudent}
                teams={publishedTeams}
                allTeams={allTeams}
                teamStandings={publishedTeamStandings}
                programmes={programmes}
                registrations={registrations}
                results={results}
                settings={settings}
                onSignIn={handleSignIn}
                onNavigate={setRoute}
              />
            )}

            {route === 'team-leader' && (
              <TeamLeaderPanel
                user={user}
                isAdmin={isAdmin}
                isTeamLeader={isTeamLeader}
                teamLeaderProfile={teamLeaderProfile}
                students={studentsPrivate}
                teams={teams}
                allTeams={allTeams}
                programmes={programmes}
                registrations={registrations}
                results={results}
                settings={settings}
                teamStandings={publishedTeamStandings}
                onSignIn={handleSignIn}
              />
            )}

            {route === 'admin' && (
              <AdminPanel
                user={user}
                isAdmin={isAdmin}
                isSeeded={isSeeded}
                students={studentsPrivate}
                programmes={programmes}
                registrations={registrations}
                teams={teams}
                allTeams={allTeams}
                results={results}
                teamPointLogs={teamPointLogs}
                settings={settings}
                auditLogs={auditLogs}
                teamStandings={teamStandings}
                champions={individualChampions}
                teamLeaders={teamLeaders}
                usersList={usersList}
                onSignIn={handleSignIn}
              />
            )}
          </>
        )}
      </div>

      <footer className="bg-white border-t border-slate-200 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>
            {settings.collegeName} · {settings.festivalName} ({settings.academicYear})
          </p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setRoute('programmes')}
              className="hover:text-slate-900"
            >
              Programmes
            </button>
            <button
              type="button"
              onClick={() => setRoute('results')}
              className="hover:text-slate-900"
            >
              Published Results
            </button>
            <button
              type="button"
              onClick={() => setRoute('tabulation')}
              className="hover:text-slate-900"
            >
              Tabulation
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <FestivalAppContent />
      </ToastProvider>
    </ErrorBoundary>
  );
}
