import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import {
  calculateIndividualChampions,
  calculateTeamStandings,
  normalizeProgrammeKey,
} from '../lib/festivalCalculations';
import {
  ensureDefaultTeamsExist,
  findOrClaimStudentForUser,
  migrateLegacyBeaconZylithToCombined,
  migrateLegacyStageCategories,
  syncOfficialFestivalProgrammes,
  syncSignedInUser,
} from '../services/festivalService';
import {
  DEFAULT_SETTINGS,
  DEFAULT_TEAMS_SEED,
  OFFICIAL_ARTS_PROGRAMMES,
  type AuditLog,
  type FestivalSettings,
  type Programme,
  type ProgrammeResult,
  type Registration,
  type StudentPrivate,
  type StudentPublic,
  type Team,
  type TeamLeader,
  type TeamPointLog,
  type UserAccount,
} from '../types/festival';

export function useFestivalData() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [teamLeaderProfile, setTeamLeaderProfile] = useState<TeamLeader | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [teams, setTeams] = useState<Team[]>([]);
  const [teamsLoaded, setTeamsLoaded] = useState(false);
  const [programmesLoaded, setProgrammesLoaded] = useState(false);
  const [settingsExists, setSettingsExists] = useState<boolean | null>(null);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [studentPublicList, setStudentPublicList] = useState<StudentPublic[]>([]);
  const [studentsPrivate, setStudentsPrivate] = useState<StudentPrivate[]>([]);
  const [currentStudent, setCurrentStudent] = useState<StudentPrivate | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [results, setResults] = useState<ProgrammeResult[]>([]);
  const [teamPointLogs, setTeamPointLogs] = useState<TeamPointLog[]>([]);
  const [settings, setSettings] = useState<FestivalSettings>(DEFAULT_SETTINGS);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [teamLeaders, setTeamLeaders] = useState<TeamLeader[]>([]);
  const [usersList, setUsersList] = useState<UserAccount[]>([]);

  const isTeamLeader = Boolean(teamLeaderProfile) && !isAdmin;

  // 1. Auth State & Admin / Team Leader Role Resolution
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setIsAdmin(false);
        setTeamLeaderProfile(null);
        setCurrentStudent(null);
        setStudentsPrivate([]);
        setAuditLogs([]);
        setTeamLeaders([]);
        setUsersList([]);
        setAuthReady(true);
        return;
      }

      let adminFlag =
        firebaseUser.emailVerified &&
        firebaseUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

      if (!adminFlag && firebaseUser.emailVerified) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', firebaseUser.uid));
          if (adminDoc.exists()) {
            adminFlag = true;
          }
        } catch {
          // Non-admin user
        }
      }

      let leaderProfile: TeamLeader | null = null;
      if (!adminFlag && firebaseUser.emailVerified) {
        try {
          const leaderDoc = await getDoc(doc(db, 'teamLeaders', firebaseUser.uid));
          if (leaderDoc.exists()) {
            leaderProfile = leaderDoc.data() as TeamLeader;
          }
        } catch {
          // Not a team leader
        }
      }

      setIsAdmin(Boolean(adminFlag));
      setTeamLeaderProfile(leaderProfile);
      setAuthReady(true);

      try {
        await syncSignedInUser(Boolean(adminFlag), Boolean(leaderProfile));
        if (!adminFlag && !leaderProfile && firebaseUser.emailVerified) {
          const linked = await findOrClaimStudentForUser(
            firebaseUser.uid,
            firebaseUser.email || '',
          );
          setCurrentStudent(linked);
        }
      } catch (err) {
        console.error('User sync notice:', err);
      }
    });

    return unsub;
  }, []);

  // 2. Public & Shared Festival Listeners (safe, rule-compliant queries)
  useEffect(() => {
    if (!authReady) return;
    setLoading(true);
    setErrorBanner(null);

    const unsubs: Array<() => void> = [];

    const teamsQ = isAdmin
      ? query(collection(db, 'teams'), limit(100))
      : query(
          collection(db, 'teams'),
          where('published', '==', true),
          limit(100),
        );
    unsubs.push(
      onSnapshot(
        teamsQ,
        (snap) => {
          const rows = snap.docs.map((d) => {
            const raw = d.data() as Partial<Team>;
            return {
              ...raw,
              id: raw.id || d.id,
              name: raw.name || d.id,
              colorHex: raw.colorHex || '#4F46E5',
              published: raw.published ?? true,
              status: raw.status ?? 'active',
            } as Team;
          });
          setTeams(rows);
          setTeamsLoaded(true);
          setLoading(false);
        },
        (err) => {
          setTeamsLoaded(true);
          setErrorBanner('Could not load festival teams.');
          handleFirestoreError(err, OperationType.LIST, 'teams');
        },
      ),
    );

    const programmesQ = query(collection(db, 'programmes'), limit(250));
    unsubs.push(
      onSnapshot(
        programmesQ,
        (snap) => {
          setProgrammes(snap.docs.map((d) => d.data() as Programme));
          setProgrammesLoaded(true);
        },
        (err) => {
          setProgrammesLoaded(true);
          handleFirestoreError(err, OperationType.LIST, 'programmes');
        },
      ),
    );

    const studentPubQ = query(collection(db, 'studentPublic'), limit(500));
    unsubs.push(
      onSnapshot(
        studentPubQ,
        (snap) => {
          setStudentPublicList(snap.docs.map((d) => d.data() as StudentPublic));
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'studentPublic');
        },
      ),
    );

    const logsQ = query(collection(db, 'teamPointLogs'), limit(200));
    unsubs.push(
      onSnapshot(
        logsQ,
        (snap) => {
          setTeamPointLogs(snap.docs.map((d) => d.data() as TeamPointLog));
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'teamPointLogs');
        },
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'festival'),
        (snap) => {
          setSettingsExists(snap.exists());
          if (snap.exists()) {
            setSettings(snap.data() as FestivalSettings);
          } else {
            setSettings(DEFAULT_SETTINGS);
          }
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, 'settings/festival');
        },
      ),
    );

    // Registrations query tailored to role & security rules
    const regsQ = isAdmin
      ? query(collection(db, 'registrations'), limit(500))
      : query(
          collection(db, 'registrations'),
          where('status', 'in', ['confirmed', 'participated']),
          limit(500),
        );

    unsubs.push(
      onSnapshot(
        regsQ,
        (snap) => {
          setRegistrations(snap.docs.map((d) => d.data() as Registration));
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'registrations');
        },
      ),
    );

    // Results query: Admin sees all (including drafts); public/students see published only
    const resultsQ = isAdmin
      ? query(collection(db, 'results'), limit(200))
      : query(
          collection(db, 'results'),
          where('published', '==', true),
          limit(200),
        );

    unsubs.push(
      onSnapshot(
        resultsQ,
        (snap) => {
          setResults(snap.docs.map((d) => d.data() as ProgrammeResult));
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'results');
        },
      ),
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, isAdmin]);

  // 3. Admin-only Private Listeners (Students PII, Audit Logs, Team Leaders & Users)
  useEffect(() => {
    if (!authReady || !isAdmin) return;

    const unsubStudents = onSnapshot(
      query(collection(db, 'students'), limit(500)),
      (snap) => {
        setStudentsPrivate(snap.docs.map((d) => d.data() as StudentPrivate));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'students');
      },
    );

    const unsubAudit = onSnapshot(
      query(collection(db, 'auditLogs'), limit(100)),
      (snap) => {
        const rows = snap.docs.map((d) => d.data() as AuditLog);
        rows.sort((a, b) => {
          const ta =
            typeof (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis === 'function'
              ? (a.createdAt as { toMillis: () => number }).toMillis()
              : 0;
          const tb =
            typeof (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis === 'function'
              ? (b.createdAt as { toMillis: () => number }).toMillis()
              : 0;
          return tb - ta;
        });
        setAuditLogs(rows);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'auditLogs');
      },
    );

    const unsubLeaders = onSnapshot(
      query(collection(db, 'teamLeaders'), limit(100)),
      (snap) => {
        setTeamLeaders(snap.docs.map((d) => d.data() as TeamLeader));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'teamLeaders');
      },
    );

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(200)),
      (snap) => {
        setUsersList(snap.docs.map((d) => d.data() as UserAccount));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'users');
      },
    );

    return () => {
      unsubStudents();
      unsubAudit();
      unsubLeaders();
      unsubUsers();
    };
  }, [authReady, isAdmin]);

  // 3b. Team-Leader-only Scoped Student Listener (only students assigned to their team)
  useEffect(() => {
    if (!authReady || isAdmin || !isTeamLeader || !teamLeaderProfile?.teamId) return;
    const scopedQ = query(
      collection(db, 'students'),
      where('teamId', '==', teamLeaderProfile.teamId),
      limit(500),
    );
    const unsub = onSnapshot(
      scopedQ,
      (snap) => {
        setStudentsPrivate(snap.docs.map((d) => d.data() as StudentPrivate));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'students');
      },
    );
    return unsub;
  }, [authReady, isAdmin, isTeamLeader, teamLeaderProfile?.teamId]);

  // 4. Student-only live profile listener
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || isAdmin || isTeamLeader) return;
    const q = query(
      collection(db, 'students'),
      where('uid', '==', user.uid),
      limit(1),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          setCurrentStudent(snap.docs[0].data() as StudentPrivate);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'students');
      },
    );
    return unsub;
  }, [authReady, user, isAdmin, isTeamLeader]);

  // 5. Auto-initialize the 5 official teams in Firestore when an Admin opens a fresh database
  const teamsBootstrapAttemptedRef = useRef(false);
  useEffect(() => {
    if (
      !authReady ||
      !isAdmin ||
      !teamsLoaded ||
      settingsExists !== false ||
      teams.length > 0 ||
      teamsBootstrapAttemptedRef.current
    ) {
      return;
    }
    teamsBootstrapAttemptedRef.current = true;
    void ensureDefaultTeamsExist().catch((err) => {
      console.error('Default teams initialization error:', err);
    });
  }, [authReady, isAdmin, teamsLoaded, settingsExists, teams.length]);

  // 6. Auto-migrate any legacy separate 'beacon'/'zylith' entries into 'beacon-zylith' when Admin connects
  const legacyMergeAttemptedRef = useRef(false);
  useEffect(() => {
    if (!authReady || !isAdmin || legacyMergeAttemptedRef.current) return;
    const hasLegacyTeams = teams.some((t) => t.id === 'beacon' || t.id === 'zylith');
    const hasLegacyStudents =
      studentsPrivate.some((s) => s.teamId === 'beacon' || s.teamId === 'zylith') ||
      studentPublicList.some((s) => s.teamId === 'beacon' || s.teamId === 'zylith');
    const hasLegacyRegs = registrations.some(
      (r) => r.teamId === 'beacon' || r.teamId === 'zylith',
    );
    const hasLegacyResults = results.some(
      (r) =>
        r.firstTeamId === 'beacon' ||
        r.firstTeamId === 'zylith' ||
        r.secondTeamId === 'beacon' ||
        r.secondTeamId === 'zylith' ||
        r.thirdTeamId === 'beacon' ||
        r.thirdTeamId === 'zylith' ||
        r.specialAwardTeamId === 'beacon' ||
        r.specialAwardTeamId === 'zylith',
    );
    const hasLegacyProgs = programmes.some(
      (p) =>
        Array.isArray(p.assignedTeamIds) &&
        p.assignedTeamIds.some((id) => id === 'beacon' || id === 'zylith'),
    );
    const hasLegacyLogs = teamPointLogs.some(
      (l) => l.teamId === 'beacon' || l.teamId === 'zylith',
    );

    if (
      hasLegacyTeams ||
      hasLegacyStudents ||
      hasLegacyRegs ||
      hasLegacyResults ||
      hasLegacyProgs ||
      hasLegacyLogs
    ) {
      legacyMergeAttemptedRef.current = true;
      void migrateLegacyBeaconZylithToCombined().catch((err) => {
        console.error('Legacy Beacon & Zylith migration error:', err);
      });
    }
  }, [
    authReady,
    isAdmin,
    teams,
    studentsPrivate,
    studentPublicList,
    registrations,
    results,
    programmes,
    teamPointLogs,
  ]);

  // 7. Auto-backfill stageCategory on legacy programmes/registrations and per-stage limits on settings when Admin connects
  const stageMigrationAttemptedRef = useRef(false);
  useEffect(() => {
    if (!authReady || !isAdmin || stageMigrationAttemptedRef.current) return;
    const needsProgMigration = programmes.some(
      (p) => p.stageCategory !== 'off-stage' && p.stageCategory !== 'on-stage',
    );
    const needsRegMigration = registrations.some(
      (r) => r.stageCategory !== 'off-stage' && r.stageCategory !== 'on-stage',
    );
    const needsSettingsMigration =
      settingsExists === true &&
      (typeof settings.maxOffStageIndividual !== 'number' ||
        typeof settings.maxOffStageGroup !== 'number' ||
        typeof settings.maxOnStageIndividual !== 'number' ||
        typeof settings.maxOnStageGroup !== 'number');

    if (needsProgMigration || needsRegMigration || needsSettingsMigration) {
      stageMigrationAttemptedRef.current = true;
      void migrateLegacyStageCategories().catch((err) => {
        console.error('Stage category migration notice:', err);
      });
    }
  }, [authReady, isAdmin, programmes, registrations, settingsExists, settings]);

  // 8. Auto-sync the 18 official arts festival programmes once when Admin connects (duplicate-safe)
  const officialProgrammesSyncRef = useRef(false);
  useEffect(() => {
    if (!authReady || !isAdmin || !programmesLoaded || officialProgrammesSyncRef.current) return;
    if (typeof window !== 'undefined' && window.localStorage.getItem('ncst_official_18_synced_v1') === '1') {
      return;
    }

    const existingIds = new Set(programmes.map((p) => p.id));
    const existingNameKeys = new Set(programmes.map((p) => normalizeProgrammeKey(p.name)));
    const hasMissing = OFFICIAL_ARTS_PROGRAMMES.some(
      (item) => !existingIds.has(item.id) && !existingNameKeys.has(normalizeProgrammeKey(item.name)),
    );

    officialProgrammesSyncRef.current = true;
    if (!hasMissing) {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('ncst_official_18_synced_v1', '1');
      }
      return;
    }

    void syncOfficialFestivalProgrammes()
      .then(() => {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('ncst_official_18_synced_v1', '1');
        }
      })
      .catch((err) => {
        officialProgrammesSyncRef.current = false;
        console.error('Official programmes sync error:', err);
      });
  }, [authReady, isAdmin, programmesLoaded, programmes]);

  const isSeeded = teams.length > 0 || programmes.length > 0;

  const allTeams: Team[] = useMemo(() => {
    if (teams.length > 0) return teams;
    return DEFAULT_TEAMS_SEED.map((t) => ({ ...t }));
  }, [teams]);

  const effectiveTeams: Team[] = useMemo(() => {
    const activeOnly = allTeams.filter((t) => t.status !== 'archived');
    return isAdmin ? activeOnly : activeOnly.filter((t) => t.published !== false);
  }, [allTeams, isAdmin]);

  const publishedTeams: Team[] = useMemo(
    () => allTeams.filter((t) => t.status !== 'archived' && t.published !== false),
    [allTeams],
  );

  const teamStandings = useMemo(
    () =>
      calculateTeamStandings({
        teams: effectiveTeams,
        results,
        teamPointLogs,
        students: studentPublicList,
        registrations,
        onlyPublishedResults: !isAdmin,
      }),
    [effectiveTeams, results, teamPointLogs, studentPublicList, registrations, isAdmin],
  );

  const publishedTeamStandings = useMemo(
    () =>
      calculateTeamStandings({
        teams: publishedTeams,
        results,
        teamPointLogs,
        students: studentPublicList,
        registrations,
        onlyPublishedResults: true,
      }),
    [publishedTeams, results, teamPointLogs, studentPublicList, registrations],
  );

  const individualChampions = useMemo(
    () =>
      calculateIndividualChampions({
        students: studentPublicList,
        teams: allTeams,
        results,
        onlyPublishedResults: !isAdmin,
      }),
    [studentPublicList, allTeams, results, isAdmin],
  );

  const publishedIndividualChampions = useMemo(
    () =>
      calculateIndividualChampions({
        students: studentPublicList,
        teams: allTeams,
        results,
        onlyPublishedResults: true,
      }),
    [studentPublicList, allTeams, results],
  );

  return {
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
    teams: effectiveTeams,
    allTeams,
    publishedTeams,
    rawTeams: teams,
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
  };
}
