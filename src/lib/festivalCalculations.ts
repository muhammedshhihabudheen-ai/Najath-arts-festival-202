import type {
  FestivalSettings,
  IndividualChampion,
  Programme,
  ProgrammeResult,
  Registration,
  StageCategory,
  StudentPrivate,
  StudentPublic,
  Team,
  TeamPointLog,
  TeamStanding,
} from '../types/festival';

export function normalizeDocId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
}

export function slugifyId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || `item-${Date.now()}`;
}

export function normalizeProgrammeKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function resolveStageCategory(
  item: {
    stageCategory?: StageCategory;
    artForm?: string;
    venue?: string;
    programmeId?: string;
  },
  programmeById?: Map<string, Programme>,
): StageCategory {
  if (item.programmeId && programmeById) {
    const prog = programmeById.get(item.programmeId);
    if (prog) {
      return resolveStageCategory({
        stageCategory: prog.stageCategory,
        artForm: prog.artForm,
        venue: prog.venue,
      });
    }
  }
  if (item.stageCategory === 'off-stage' || item.stageCategory === 'on-stage') {
    return item.stageCategory;
  }
  const haystack = `${item.artForm || ''} ${item.venue || ''}`.toLowerCase();
  if (
    haystack.includes('literary') ||
    haystack.includes('fine arts') ||
    haystack.includes('writing') ||
    haystack.includes('sketch') ||
    haystack.includes('painting') ||
    haystack.includes('collage') ||
    haystack.includes('quiz') ||
    haystack.includes('seminar') ||
    haystack.includes('studio')
  ) {
    return 'off-stage';
  }
  return 'on-stage';
}

export function formatStageLabel(stage: StageCategory): string {
  return stage === 'off-stage' ? 'Off-stage' : 'On-stage';
}

export function getEffectiveStudentLimits(
  student:
    | Pick<
        StudentPrivate,
        | 'overrideLimits'
        | 'overrideMaxIndividual'
        | 'overrideMaxGroup'
        | 'overrideMaxOffStageIndividual'
        | 'overrideMaxOffStageGroup'
        | 'overrideMaxOnStageIndividual'
        | 'overrideMaxOnStageGroup'
      >
    | null
    | undefined,
  settings: FestivalSettings,
) {
  const normOffInd = settings.maxOffStageIndividual ?? settings.maxIndividualPerStudent ?? 3;
  const normOffGrp = settings.maxOffStageGroup ?? settings.maxGroupPerStudent ?? 1;
  const normOnInd = settings.maxOnStageIndividual ?? settings.maxIndividualPerStudent ?? 3;
  const normOnGrp = settings.maxOnStageGroup ?? settings.maxGroupPerStudent ?? 1;

  if (!student || !student.overrideLimits) {
    return {
      offInd: normOffInd,
      offGrp: normOffGrp,
      onInd: normOnInd,
      onGrp: normOnGrp,
      normOffInd,
      normOffGrp,
      normOnInd,
      normOnGrp,
    };
  }

  return {
    offInd: student.overrideMaxOffStageIndividual ?? student.overrideMaxIndividual ?? normOffInd,
    offGrp: student.overrideMaxOffStageGroup ?? student.overrideMaxGroup ?? normOffGrp,
    onInd: student.overrideMaxOnStageIndividual ?? student.overrideMaxIndividual ?? normOnInd,
    onGrp: student.overrideMaxOnStageGroup ?? student.overrideMaxGroup ?? normOnGrp,
    normOffInd,
    normOffGrp,
    normOnInd,
    normOnGrp,
  };
}

export function getStudentCategoryUsage(
  registrations: Registration[],
  admissionNumber: string,
  programmes?: Programme[],
) {
  const progMap = programmes ? new Map(programmes.map((p) => [p.id, p])) : undefined;
  const active = registrations.filter(
    (r) => r.admissionNumber === admissionNumber && r.status !== 'cancelled',
  );

  let offInd = 0;
  let offGrp = 0;
  let onInd = 0;
  let onGrp = 0;

  for (const r of active) {
    const stage = resolveStageCategory(r, progMap);
    if (stage === 'off-stage') {
      if (r.programmeCategory === 'individual') offInd += 1;
      else offGrp += 1;
    } else {
      if (r.programmeCategory === 'individual') onInd += 1;
      else onGrp += 1;
    }
  }

  return {
    offInd,
    offGrp,
    onInd,
    onGrp,
    totalInd: offInd + onInd,
    totalGrp: offGrp + onGrp,
    total: active.length,
  };
}

export function checkParticipationEligibility(params: {
  student: Pick<
    StudentPrivate,
    | 'admissionNumber'
    | 'teamId'
    | 'overrideLimits'
    | 'overrideMaxIndividual'
    | 'overrideMaxGroup'
    | 'overrideMaxOffStageIndividual'
    | 'overrideMaxOffStageGroup'
    | 'overrideMaxOnStageIndividual'
    | 'overrideMaxOnStageGroup'
  >;
  programme: Programme;
  existingRegistrations: Registration[];
  settings: FestivalSettings;
  programmes?: Programme[];
  isAdminOverride?: boolean;
}): {
  allowed: boolean;
  reason?: string;
  stage: StageCategory;
  indCount: number;
  grpCount: number;
  maxInd: number;
  maxGrp: number;
  usage: ReturnType<typeof getStudentCategoryUsage>;
  limits: ReturnType<typeof getEffectiveStudentLimits>;
} {
  const { student, programme, existingRegistrations, settings, programmes, isAdminOverride } =
    params;

  const activeForStudent = existingRegistrations.filter(
    (r) => r.admissionNumber === student.admissionNumber && r.status !== 'cancelled',
  );

  const stage = resolveStageCategory(programme);
  const usage = getStudentCategoryUsage(existingRegistrations, student.admissionNumber, programmes);
  const limits = getEffectiveStudentLimits(student, settings);

  const indCount = stage === 'off-stage' ? usage.offInd : usage.onInd;
  const grpCount = stage === 'off-stage' ? usage.offGrp : usage.onGrp;
  const maxInd = stage === 'off-stage' ? limits.offInd : limits.onInd;
  const maxGrp = stage === 'off-stage' ? limits.offGrp : limits.onGrp;
  const stageLabel = formatStageLabel(stage);

  const duplicate = activeForStudent.some((r) => r.programmeId === programme.id);

  if (duplicate) {
    return {
      allowed: false,
      reason: `Student is already registered for "${programme.name}". Duplicate registrations are not permitted.`,
      stage,
      indCount,
      grpCount,
      maxInd,
      maxGrp,
      usage,
      limits,
    };
  }

  if (
    !isAdminOverride &&
    Array.isArray(programme.assignedTeamIds) &&
    programme.assignedTeamIds.length > 0 &&
    !programme.assignedTeamIds.includes(student.teamId)
  ) {
    return {
      allowed: false,
      reason: `"${programme.name}" is assigned only to specific teams and is not open to your team.`,
      stage,
      indCount,
      grpCount,
      maxInd,
      maxGrp,
      usage,
      limits,
    };
  }

  if (!isAdminOverride && !programme.registrationOpen) {
    return {
      allowed: false,
      reason: `Registration is currently closed for "${programme.name}".`,
      stage,
      indCount,
      grpCount,
      maxInd,
      maxGrp,
      usage,
      limits,
    };
  }

  const activeForProgramme = existingRegistrations.filter(
    (r) => r.programmeId === programme.id && r.status !== 'cancelled',
  );
  if (!isAdminOverride && activeForProgramme.length >= programme.maxParticipants) {
    return {
      allowed: false,
      reason: `"${programme.name}" has reached its maximum capacity of ${programme.maxParticipants} participants.`,
      stage,
      indCount,
      grpCount,
      maxInd,
      maxGrp,
      usage,
      limits,
    };
  }

  if (programme.category === 'individual' && indCount >= maxInd) {
    const otherLabel = stage === 'off-stage' ? 'On-stage' : 'Off-stage';
    return {
      allowed: false,
      reason: `${stageLabel} Individual limit reached (${indCount}/${maxInd}). A student can participate in at most ${maxInd} Individual items in ${stageLabel} programmes (${otherLabel} limits are separate).`,
      stage,
      indCount,
      grpCount,
      maxInd,
      maxGrp,
      usage,
      limits,
    };
  }

  if (programme.category === 'group' && grpCount >= maxGrp) {
    const otherLabel = stage === 'off-stage' ? 'On-stage' : 'Off-stage';
    return {
      allowed: false,
      reason: `${stageLabel} Group limit reached (${grpCount}/${maxGrp}). A student can participate in at most ${maxGrp} Group item in ${stageLabel} programmes (${otherLabel} limits are separate).`,
      stage,
      indCount,
      grpCount,
      maxInd,
      maxGrp,
      usage,
      limits,
    };
  }

  return {
    allowed: true,
    stage,
    indCount,
    grpCount,
    maxInd,
    maxGrp,
    usage,
    limits,
  };
}

export function validateBatchProgrammeSelections(params: {
  student: Pick<
    StudentPrivate,
    | 'admissionNumber'
    | 'teamId'
    | 'overrideLimits'
    | 'overrideMaxIndividual'
    | 'overrideMaxGroup'
    | 'overrideMaxOffStageIndividual'
    | 'overrideMaxOffStageGroup'
    | 'overrideMaxOnStageIndividual'
    | 'overrideMaxOnStageGroup'
  >;
  selectedProgrammeIds: string[];
  allProgrammes: Programme[];
  existingRegistrations: Registration[];
  settings: FestivalSettings;
  isAdminOverride?: boolean;
}): {
  valid: boolean;
  reason?: string;
  usage: { offInd: number; offGrp: number; onInd: number; onGrp: number; total: number };
  limits: ReturnType<typeof getEffectiveStudentLimits>;
} {
  const {
    student,
    selectedProgrammeIds,
    allProgrammes,
    existingRegistrations,
    settings,
    isAdminOverride = false,
  } = params;

  const limits = getEffectiveStudentLimits(student, settings);
  const uniqueIds = Array.from(new Set(selectedProgrammeIds));
  const progMap = new Map(allProgrammes.map((p) => [p.id, p]));

  let offInd = 0;
  let offGrp = 0;
  let onInd = 0;
  let onGrp = 0;

  for (const pid of uniqueIds) {
    const prog = progMap.get(pid);
    if (!prog) {
      return {
        valid: false,
        reason: `Selected programme "${pid}" no longer exists.`,
        usage: { offInd, offGrp, onInd, onGrp, total: offInd + offGrp + onInd + onGrp },
        limits,
      };
    }

    const alreadyActiveForStudent = existingRegistrations.some(
      (r) =>
        r.admissionNumber === student.admissionNumber &&
        r.programmeId === prog.id &&
        r.status !== 'cancelled',
    );

    if (!alreadyActiveForStudent) {
      if (
        !isAdminOverride &&
        Array.isArray(prog.assignedTeamIds) &&
        prog.assignedTeamIds.length > 0 &&
        !prog.assignedTeamIds.includes(student.teamId)
      ) {
        return {
          valid: false,
          reason: `"${prog.name}" is assigned only to specific teams and is not open to this student's team.`,
          usage: { offInd, offGrp, onInd, onGrp, total: offInd + offGrp + onInd + onGrp },
          limits,
        };
      }

      if (!isAdminOverride && !prog.registrationOpen) {
        return {
          valid: false,
          reason: `Registration is currently closed for "${prog.name}".`,
          usage: { offInd, offGrp, onInd, onGrp, total: offInd + offGrp + onInd + onGrp },
          limits,
        };
      }

      const otherParticipantsCount = existingRegistrations.filter(
        (r) =>
          r.programmeId === prog.id &&
          r.status !== 'cancelled' &&
          r.admissionNumber !== student.admissionNumber,
      ).length;
      if (!isAdminOverride && otherParticipantsCount >= prog.maxParticipants) {
        return {
          valid: false,
          reason: `"${prog.name}" has reached its maximum capacity of ${prog.maxParticipants} participants.`,
          usage: { offInd, offGrp, onInd, onGrp, total: offInd + offGrp + onInd + onGrp },
          limits,
        };
      }
    }

    const stage = resolveStageCategory(prog);
    if (stage === 'off-stage') {
      if (prog.category === 'individual') offInd += 1;
      else offGrp += 1;
    } else {
      if (prog.category === 'individual') onInd += 1;
      else onGrp += 1;
    }
  }

  if (offInd > limits.offInd) {
    return {
      valid: false,
      reason: `Off-stage Individual limit exceeded (${offInd}/${limits.offInd}). Maximum ${limits.offInd} Off-stage Individual programmes allowed.`,
      usage: { offInd, offGrp, onInd, onGrp, total: offInd + offGrp + onInd + onGrp },
      limits,
    };
  }
  if (offGrp > limits.offGrp) {
    return {
      valid: false,
      reason: `Off-stage Group limit exceeded (${offGrp}/${limits.offGrp}). Maximum ${limits.offGrp} Off-stage Group programme allowed.`,
      usage: { offInd, offGrp, onInd, onGrp, total: offInd + offGrp + onInd + onGrp },
      limits,
    };
  }
  if (onInd > limits.onInd) {
    return {
      valid: false,
      reason: `On-stage Individual limit exceeded (${onInd}/${limits.onInd}). Maximum ${limits.onInd} On-stage Individual programmes allowed.`,
      usage: { offInd, offGrp, onInd, onGrp, total: offInd + offGrp + onInd + onGrp },
      limits,
    };
  }
  if (onGrp > limits.onGrp) {
    return {
      valid: false,
      reason: `On-stage Group limit exceeded (${onGrp}/${limits.onGrp}). Maximum ${limits.onGrp} On-stage Group programme allowed.`,
      usage: { offInd, offGrp, onInd, onGrp, total: offInd + offGrp + onInd + onGrp },
      limits,
    };
  }

  return {
    valid: true,
    usage: { offInd, offGrp, onInd, onGrp, total: offInd + offGrp + onInd + onGrp },
    limits,
  };
}

export function calculateTeamStandings(params: {
  teams: Team[];
  results: ProgrammeResult[];
  teamPointLogs: TeamPointLog[];
  students: StudentPublic[];
  registrations: Registration[];
  onlyPublishedResults?: boolean;
}): TeamStanding[] {
  const {
    teams,
    results,
    teamPointLogs,
    students,
    registrations,
    onlyPublishedResults = false,
  } = params;

  const studentTeamMap = new Map<string, string>();
  for (const s of students) {
    studentTeamMap.set(s.admissionNumber, s.teamId);
  }

  const map = new Map<string, TeamStanding>();
  for (const team of teams) {
    map.set(team.id, {
      team,
      firstPrizePoints: 0,
      secondPrizePoints: 0,
      thirdPrizePoints: 0,
      specialAndParticipationPoints: 0,
      bonusPoints: 0,
      deductedPoints: 0,
      totalPoints: 0,
      firstCount: 0,
      secondCount: 0,
      thirdCount: 0,
      memberCount: students.filter((s) => s.teamId === team.id).length,
      participationCount: registrations.filter(
        (r) => r.teamId === team.id && r.status !== 'cancelled',
      ).length,
      rank: 0,
    });
  }

  const relevantResults = onlyPublishedResults
    ? results.filter((r) => r.published)
    : results;

  for (const res of relevantResults) {
    if (res.firstTeamId && map.has(res.firstTeamId) && res.firstMarks > 0) {
      const entry = map.get(res.firstTeamId)!;
      entry.firstPrizePoints += res.firstMarks;
      entry.firstCount += 1;
    }
    if (res.secondTeamId && map.has(res.secondTeamId) && res.secondMarks > 0) {
      const entry = map.get(res.secondTeamId)!;
      entry.secondPrizePoints += res.secondMarks;
      entry.secondCount += 1;
    }
    if (res.thirdTeamId && map.has(res.thirdTeamId) && res.thirdMarks > 0) {
      const entry = map.get(res.thirdTeamId)!;
      entry.thirdPrizePoints += res.thirdMarks;
      entry.thirdCount += 1;
    }
    if (
      res.specialAwardTeamId &&
      map.has(res.specialAwardTeamId) &&
      res.specialAwardMarks > 0
    ) {
      const entry = map.get(res.specialAwardTeamId)!;
      entry.specialAndParticipationPoints += res.specialAwardMarks;
    }
    if (res.participationMarks > 0 && Array.isArray(res.participantIds)) {
      for (const pid of res.participantIds) {
        const teamId = studentTeamMap.get(pid);
        if (teamId && map.has(teamId)) {
          map.get(teamId)!.specialAndParticipationPoints += res.participationMarks;
        }
      }
    }
  }

  for (const log of teamPointLogs) {
    const entry = map.get(log.teamId);
    if (!entry) continue;
    if (log.type === 'bonus') {
      entry.bonusPoints += log.points;
    } else if (log.type === 'deduction') {
      entry.deductedPoints += log.points;
    }
  }

  const list = Array.from(map.values()).map((entry) => ({
    ...entry,
    totalPoints:
      entry.firstPrizePoints +
      entry.secondPrizePoints +
      entry.thirdPrizePoints +
      entry.specialAndParticipationPoints +
      entry.bonusPoints -
      entry.deductedPoints,
  }));

  list.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.firstCount !== a.firstCount) return b.firstCount - a.firstCount;
    if (b.secondCount !== a.secondCount) return b.secondCount - a.secondCount;
    return a.team.name.localeCompare(b.team.name);
  });

  list.forEach((entry, idx) => {
    if (idx > 0 && entry.totalPoints === list[idx - 1].totalPoints) {
      entry.rank = list[idx - 1].rank;
    } else {
      entry.rank = idx + 1;
    }
  });

  return list;
}

export function calculateIndividualChampions(params: {
  students: StudentPublic[];
  teams: Team[];
  results: ProgrammeResult[];
  onlyPublishedResults?: boolean;
}): IndividualChampion[] {
  const { students, teams, results, onlyPublishedResults = false } = params;
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const champMap = new Map<string, IndividualChampion>();

  for (const student of students) {
    const team = teamMap.get(student.teamId);
    champMap.set(student.admissionNumber, {
      student,
      teamName: team?.name ?? student.teamId,
      teamColor: team?.colorHex ?? '#4F46E5',
      totalPoints: 0,
      firstCount: 0,
      secondCount: 0,
      thirdCount: 0,
      resultsSummary: [],
      rank: 0,
    });
  }

  const relevantResults = (
    onlyPublishedResults ? results.filter((r) => r.published) : results
  ).filter((r) => r.programmeCategory === 'individual');

  for (const res of relevantResults) {
    const awardedWinners = new Set<string>();

    if (res.firstStudentId && champMap.has(res.firstStudentId) && res.firstMarks > 0) {
      const c = champMap.get(res.firstStudentId)!;
      c.totalPoints += res.firstMarks;
      c.firstCount += 1;
      c.resultsSummary.push({
        programmeId: res.programmeId,
        programmeName: res.programmeName,
        position: '1st',
        marks: res.firstMarks,
      });
      awardedWinners.add(res.firstStudentId);
    }

    if (res.secondStudentId && champMap.has(res.secondStudentId) && res.secondMarks > 0) {
      const c = champMap.get(res.secondStudentId)!;
      c.totalPoints += res.secondMarks;
      c.secondCount += 1;
      c.resultsSummary.push({
        programmeId: res.programmeId,
        programmeName: res.programmeName,
        position: '2nd',
        marks: res.secondMarks,
      });
      awardedWinners.add(res.secondStudentId);
    }

    if (res.thirdStudentId && champMap.has(res.thirdStudentId) && res.thirdMarks > 0) {
      const c = champMap.get(res.thirdStudentId)!;
      c.totalPoints += res.thirdMarks;
      c.thirdCount += 1;
      c.resultsSummary.push({
        programmeId: res.programmeId,
        programmeName: res.programmeName,
        position: '3rd',
        marks: res.thirdMarks,
      });
      awardedWinners.add(res.thirdStudentId);
    }

    if (res.participationMarks > 0 && Array.isArray(res.participantIds)) {
      for (const pid of res.participantIds) {
        if (!awardedWinners.has(pid) && champMap.has(pid)) {
          const c = champMap.get(pid)!;
          c.totalPoints += res.participationMarks;
          c.resultsSummary.push({
            programmeId: res.programmeId,
            programmeName: res.programmeName,
            position: 'Participation',
            marks: res.participationMarks,
          });
        }
      }
    }
  }

  const ranked = Array.from(champMap.values())
    .filter((c) => c.totalPoints > 0 || c.resultsSummary.length > 0)
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.firstCount !== a.firstCount) return b.firstCount - a.firstCount;
      if (b.secondCount !== a.secondCount) return b.secondCount - a.secondCount;
      return a.student.name.localeCompare(b.student.name);
    });

  ranked.forEach((entry, idx) => {
    if (idx > 0 && entry.totalPoints === ranked[idx - 1].totalPoints) {
      entry.rank = ranked[idx - 1].rank;
    } else {
      entry.rank = idx + 1;
    }
  });

  return ranked;
}
