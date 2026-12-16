import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import {
  checkParticipationEligibility,
  normalizeDocId,
  normalizeProgrammeKey,
  resolveStageCategory,
  slugifyId,
  validateBatchProgrammeSelections,
} from '../lib/festivalCalculations';
import {
  DEFAULT_SETTINGS,
  DEFAULT_TEAMS_SEED,
  FIELD_LIMITS,
  ID_PATTERN,
  OFFICIAL_ARTS_PROGRAMMES,
  type FestivalSettings,
  type Programme,
  type ProgrammeResult,
  type Registration,
  type RegistrationStatus,
  type StageCategory,
  type StudentPrivate,
  type Team,
  type TeamLeader,
  type TeamPointLog,
} from '../types/festival';

async function recordAuditLog(params: {
  action: string;
  targetType: string;
  targetId: string;
  details: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      id: logId,
      action: params.action.slice(0, 100),
      targetType: params.targetType.slice(0, 60),
      targetId: params.targetId.slice(0, 128),
      details: params.details.slice(0, FIELD_LIMITS.DETAILS_MAX),
      actorUid: user.uid,
      actorEmail: (user.email || 'admin@najath.edu').slice(0, FIELD_LIMITS.EMAIL_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

export async function syncSignedInUser(
  isAdmin: boolean,
  isTeamLeader = false,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const userRef = doc(db, 'users', user.uid);
  const safeEmail = (user.email || 'member@najath.edu')
    .trim()
    .toLowerCase()
    .slice(0, FIELD_LIMITS.EMAIL_MAX);
  const safeName = (user.displayName || safeEmail || 'User')
    .trim()
    .slice(0, FIELD_LIMITS.NAME_MAX);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: safeEmail,
        displayName: safeName,
        role: isAdmin ? 'admin' : isTeamLeader ? 'team-leader' : 'student',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data() as { role?: string };
      const updatePayload: Record<string, unknown> = {
        displayName: safeName,
        email: safeEmail,
        updatedAt: serverTimestamp(),
      };
      if (isAdmin && existingData.role !== 'admin') {
        updatePayload.role = 'admin';
      }
      await updateDoc(userRef, updatePayload);
    }

    if (isAdmin) {
      const adminRef = doc(db, 'admins', user.uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid: user.uid,
          email: safeEmail,
          name: safeName,
          createdAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function ensureDefaultTeamsExist(): Promise<number> {
  const user = auth.currentUser;
  if (!user) return 0;
  try {
    const snap = await getDocs(query(collection(db, 'teams'), limit(5)));
    if (!snap.empty) return 0;

    const batch = writeBatch(db);
    for (const t of DEFAULT_TEAMS_SEED) {
      batch.set(doc(db, 'teams', t.id), {
        ...t,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return DEFAULT_TEAMS_SEED.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'teams');
  }
}

export async function findOrClaimStudentForUser(
  uid: string,
  email: string,
): Promise<StudentPrivate | null> {
  try {
    const q1 = query(
      collection(db, 'students'),
      where('uid', '==', uid),
      limit(1),
    );
    const snap1 = await getDocs(q1);
    if (!snap1.empty) {
      return snap1.docs[0].data() as StudentPrivate;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail) {
      try {
        const q2 = query(
          collection(db, 'students'),
          where('uid', '==', ''),
          where('email', '==', normalizedEmail),
          limit(1),
        );
        const snap2 = await getDocs(q2);
        if (!snap2.empty) {
          const studentDoc = snap2.docs[0];
          const studentData = studentDoc.data() as StudentPrivate;
          await updateDoc(doc(db, 'students', studentDoc.id), {
            uid,
            updatedAt: serverTimestamp(),
          });
          return { ...studentData, uid };
        }
      } catch {
        // Pre-added record claim lookup skipped when no matching claim exists
      }
    }

    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'students');
  }
}

export async function registerStudentRecord(params: {
  admissionNumber: string;
  name: string;
  department: string;
  course?: string;
  year: string;
  phone?: string;
  email?: string;
  teamId: string;
  uid?: string;
  isAdminAction?: boolean;
  overrideLimits?: boolean;
  overrideMaxIndividual?: number;
  overrideMaxGroup?: number;
  overrideMaxOffStageIndividual?: number;
  overrideMaxOffStageGroup?: number;
  overrideMaxOnStageIndividual?: number;
  overrideMaxOnStageGroup?: number;
}): Promise<StudentPrivate> {
  const normId = normalizeDocId(params.admissionNumber);
  if (!normId || normId.length < 2 || !ID_PATTERN.test(normId)) {
    throw new Error('Admission number must contain at least 2 alphanumeric characters.');
  }

  const cleanName = params.name.trim().slice(0, FIELD_LIMITS.NAME_MAX);
  const cleanDept = params.department.trim().slice(0, FIELD_LIMITS.DEPARTMENT_MAX);
  const cleanCourse = (params.course || '').trim().slice(0, FIELD_LIMITS.COURSE_MAX);
  const cleanYear = params.year.trim().slice(0, FIELD_LIMITS.YEAR_MAX);
  const cleanPhone = (params.phone || '').trim().slice(0, FIELD_LIMITS.PHONE_MAX);
  const cleanEmail = (params.email || '').trim().toLowerCase().slice(0, FIELD_LIMITS.EMAIL_MAX);

  if (cleanName.length < 2) {
    throw new Error('Student name must be at least 2 characters.');
  }
  if (!cleanDept || !cleanYear) {
    throw new Error('Department and Class/Year are required.');
  }
  if (cleanPhone && cleanPhone.length < 7) {
    throw new Error('Phone number must be at least 7 characters when provided.');
  }
  if (cleanEmail && (cleanEmail.length < 3 || !cleanEmail.includes('@'))) {
    throw new Error('Please enter a valid email address.');
  }
  if (!params.teamId || !ID_PATTERN.test(params.teamId)) {
    throw new Error('Please select a valid team.');
  }

  const studentRef = doc(db, 'students', normId);
  const publicRef = doc(db, 'studentPublic', normId);

  // Duplicate admission number check (check public index, and private record for admin actions)
  const existingPublicSnap = await getDoc(publicRef);
  if (existingPublicSnap.exists()) {
    throw new Error(
      `Admission Number "${normId}" is already registered. Duplicate student registrations are not permitted.`,
    );
  }
  if (params.isAdminAction) {
    const existingPrivateSnap = await getDoc(studentRef);
    if (existingPrivateSnap.exists()) {
      throw new Error(
        `Admission Number "${normId}" already exists in student records. Duplicate student IDs are not permitted.`,
      );
    }
  }

  // Ensure the referenced team document exists in Firestore before committing (required by security rules)
  const teamRef = doc(db, 'teams', params.teamId);
  const teamSnap = await getDoc(teamRef);
  if (!teamSnap.exists()) {
    const seedTeam = DEFAULT_TEAMS_SEED.find((t) => t.id === params.teamId);
    if (params.isAdminAction && seedTeam) {
      await setDoc(teamRef, {
        ...seedTeam,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      throw new Error(
        `Selected team "${params.teamId}" has not been created in the database yet. Please initialize teams first.`,
      );
    }
  }

  const offInd = params.isAdminAction
    ? Math.max(
        0,
        Math.min(
          20,
          Math.round(
            Number(params.overrideMaxOffStageIndividual ?? params.overrideMaxIndividual ?? 3),
          ) || 0,
        ),
      )
    : 3;
  const offGrp = params.isAdminAction
    ? Math.max(
        0,
        Math.min(
          10,
          Math.round(
            Number(params.overrideMaxOffStageGroup ?? params.overrideMaxGroup ?? 1),
          ) || 0,
        ),
      )
    : 1;
  const onInd = params.isAdminAction
    ? Math.max(
        0,
        Math.min(
          20,
          Math.round(
            Number(params.overrideMaxOnStageIndividual ?? params.overrideMaxIndividual ?? 3),
          ) || 0,
        ),
      )
    : 3;
  const onGrp = params.isAdminAction
    ? Math.max(
        0,
        Math.min(
          10,
          Math.round(
            Number(params.overrideMaxOnStageGroup ?? params.overrideMaxGroup ?? 1),
          ) || 0,
        ),
      )
    : 1;

  const maxInd = params.isAdminAction
    ? Math.max(
        0,
        Math.min(
          20,
          Math.round(Number(params.overrideMaxIndividual ?? Math.max(offInd, onInd)) || 0),
        ),
      )
    : 3;
  const maxGrp = params.isAdminAction
    ? Math.max(
        0,
        Math.min(
          10,
          Math.round(Number(params.overrideMaxGroup ?? Math.max(offGrp, onGrp)) || 0),
        ),
      )
    : 1;

  const batch = writeBatch(db);
  const privatePayload: StudentPrivate = {
    id: normId,
    admissionNumber: normId,
    name: cleanName,
    department: cleanDept,
    ...(cleanCourse ? { course: cleanCourse } : {}),
    year: cleanYear,
    ...(params.isAdminAction && cleanPhone ? { phone: cleanPhone } : {}),
    ...(params.isAdminAction && cleanEmail ? { email: cleanEmail } : {}),
    teamId: params.teamId,
    uid: params.uid ?? '',
    overrideLimits: params.isAdminAction ? Boolean(params.overrideLimits) : false,
    overrideMaxIndividual: maxInd,
    overrideMaxGroup: maxGrp,
    ...(params.isAdminAction
      ? {
          overrideMaxOffStageIndividual: offInd,
          overrideMaxOffStageGroup: offGrp,
          overrideMaxOnStageIndividual: onInd,
          overrideMaxOnStageGroup: onGrp,
        }
      : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const publicPayload = {
    id: normId,
    admissionNumber: normId,
    name: privatePayload.name,
    department: privatePayload.department,
    ...(cleanCourse ? { course: cleanCourse } : {}),
    year: privatePayload.year,
    teamId: privatePayload.teamId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(studentRef, privatePayload);
  batch.set(publicRef, publicPayload);

  try {
    await batch.commit();
    if (params.isAdminAction) {
      await recordAuditLog({
        action: 'CREATE_STUDENT',
        targetType: 'student',
        targetId: normId,
        details: `Registered student ${privatePayload.name} (${normId}) in team ${privatePayload.teamId}.`,
      });
    }
    return privatePayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `students/${normId}`);
  }
}

export async function updateStudentRecord(params: {
  student: StudentPrivate;
  updates: Partial<
    Pick<
      StudentPrivate,
      | 'name'
      | 'department'
      | 'course'
      | 'year'
      | 'phone'
      | 'email'
      | 'teamId'
      | 'overrideLimits'
      | 'overrideMaxIndividual'
      | 'overrideMaxGroup'
      | 'overrideMaxOffStageIndividual'
      | 'overrideMaxOffStageGroup'
      | 'overrideMaxOnStageIndividual'
      | 'overrideMaxOnStageGroup'
    >
  >;
  isAdminAction: boolean;
}): Promise<void> {
  const { student, updates, isAdminAction } = params;
  const studentRef = doc(db, 'students', student.id);
  const publicRef = doc(db, 'studentPublic', student.id);

  const nextName = (updates.name ?? student.name).trim().slice(0, FIELD_LIMITS.NAME_MAX);
  const nextDept = (updates.department ?? student.department)
    .trim()
    .slice(0, FIELD_LIMITS.DEPARTMENT_MAX);
  const nextCourse = (updates.course ?? student.course ?? '')
    .trim()
    .slice(0, FIELD_LIMITS.COURSE_MAX);
  const nextYear = (updates.year ?? student.year).trim().slice(0, FIELD_LIMITS.YEAR_MAX);
  const existingPhone = (student.phone || '').trim();
  const existingEmail = (student.email || '').trim().toLowerCase();
  const nextPhone = ((updates.phone !== undefined ? updates.phone.trim() : '') || existingPhone).slice(
    0,
    FIELD_LIMITS.PHONE_MAX,
  );
  const nextEmail = (
    (updates.email !== undefined ? updates.email.trim().toLowerCase() : '') || existingEmail
  ).slice(0, FIELD_LIMITS.EMAIL_MAX);
  const nextTeamId = updates.teamId ?? student.teamId;

  if (nextName.length < 2) {
    throw new Error('Student name must be at least 2 characters.');
  }
  if (!nextDept || !nextYear) {
    throw new Error('Department and Class/Year are required.');
  }
  if (nextPhone && nextPhone.length < 7) {
    throw new Error('Phone number must be at least 7 characters when provided.');
  }
  if (nextEmail && (nextEmail.length < 3 || !nextEmail.includes('@'))) {
    throw new Error('Please enter a valid email address.');
  }

  const teamRef = doc(db, 'teams', nextTeamId);
  const teamSnap = await getDoc(teamRef);
  if (!teamSnap.exists()) {
    const seedTeam = DEFAULT_TEAMS_SEED.find((t) => t.id === nextTeamId);
    if (isAdminAction && seedTeam) {
      await setDoc(teamRef, {
        ...seedTeam,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      throw new Error(
        `Selected team "${nextTeamId}" does not exist in Firestore yet. Please initialize teams first.`,
      );
    }
  }

  const batch = writeBatch(db);

  if (isAdminAction) {
    const offInd = Math.max(
      0,
      Math.min(
        20,
        Math.round(
          Number(
            updates.overrideMaxOffStageIndividual ??
              student.overrideMaxOffStageIndividual ??
              updates.overrideMaxIndividual ??
              student.overrideMaxIndividual ??
              3,
          ),
        ) || 0,
      ),
    );
    const offGrp = Math.max(
      0,
      Math.min(
        10,
        Math.round(
          Number(
            updates.overrideMaxOffStageGroup ??
              student.overrideMaxOffStageGroup ??
              updates.overrideMaxGroup ??
              student.overrideMaxGroup ??
              1,
          ),
        ) || 0,
      ),
    );
    const onInd = Math.max(
      0,
      Math.min(
        20,
        Math.round(
          Number(
            updates.overrideMaxOnStageIndividual ??
              student.overrideMaxOnStageIndividual ??
              updates.overrideMaxIndividual ??
              student.overrideMaxIndividual ??
              3,
          ),
        ) || 0,
      ),
    );
    const onGrp = Math.max(
      0,
      Math.min(
        10,
        Math.round(
          Number(
            updates.overrideMaxOnStageGroup ??
              student.overrideMaxOnStageGroup ??
              updates.overrideMaxGroup ??
              student.overrideMaxGroup ??
              1,
          ),
        ) || 0,
      ),
    );

    batch.update(studentRef, {
      name: nextName,
      department: nextDept,
      ...(nextCourse ? { course: nextCourse } : {}),
      year: nextYear,
      ...(nextPhone ? { phone: nextPhone } : {}),
      ...(nextEmail ? { email: nextEmail } : {}),
      teamId: nextTeamId,
      overrideLimits: updates.overrideLimits ?? student.overrideLimits,
      overrideMaxIndividual: Math.max(
        0,
        Math.min(
          20,
          Math.round(Number(updates.overrideMaxIndividual ?? Math.max(offInd, onInd)) || 0),
        ),
      ),
      overrideMaxGroup: Math.max(
        0,
        Math.min(
          10,
          Math.round(Number(updates.overrideMaxGroup ?? Math.max(offGrp, onGrp)) || 0),
        ),
      ),
      overrideMaxOffStageIndividual: offInd,
      overrideMaxOffStageGroup: offGrp,
      overrideMaxOnStageIndividual: onInd,
      overrideMaxOnStageGroup: onGrp,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(studentRef, {
      name: nextName,
      department: nextDept,
      ...(nextCourse ? { course: nextCourse } : {}),
      year: nextYear,
      teamId: nextTeamId,
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(publicRef, {
    name: nextName,
    department: nextDept,
    ...(nextCourse ? { course: nextCourse } : {}),
    year: nextYear,
    teamId: nextTeamId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    if (isAdminAction) {
      await recordAuditLog({
        action: 'UPDATE_STUDENT',
        targetType: 'student',
        targetId: student.id,
        details: `Updated student ${nextName} (${student.id}).`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `students/${student.id}`);
  }
}

export async function deleteStudentRecord(studentId: string, studentName: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'students', studentId));
  batch.delete(doc(db, 'studentPublic', studentId));
  try {
    await batch.commit();
    await recordAuditLog({
      action: 'DELETE_STUDENT',
      targetType: 'student',
      targetId: studentId,
      details: `Deleted student ${studentName} (${studentId}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `students/${studentId}`);
  }
}

export async function saveTeamLeader(params: {
  uid: string;
  email: string;
  name: string;
  teamId: string;
}): Promise<TeamLeader> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Administrator sign-in required.');
  }
  const cleanUid = params.uid.trim();
  if (!cleanUid || !ID_PATTERN.test(cleanUid)) {
    throw new Error('A valid user UID is required to assign a Team Leader.');
  }
  const cleanEmail = params.email.trim().toLowerCase().slice(0, FIELD_LIMITS.EMAIL_MAX);
  const cleanName = params.name.trim().slice(0, FIELD_LIMITS.NAME_MAX);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('A valid Google email address is required.');
  }
  if (!cleanName) {
    throw new Error('Team Leader name is required.');
  }
  if (!params.teamId || !ID_PATTERN.test(params.teamId)) {
    throw new Error('Please select a valid team.');
  }

  const teamSnap = await getDoc(doc(db, 'teams', params.teamId));
  if (!teamSnap.exists()) {
    throw new Error('Selected team does not exist.');
  }

  const leaderRef = doc(db, 'teamLeaders', cleanUid);
  const existingSnap = await getDoc(leaderRef);
  const userRef = doc(db, 'users', cleanUid);
  const userSnap = await getDoc(userRef);

  const payload: TeamLeader = {
    uid: cleanUid,
    email: cleanEmail,
    name: cleanName,
    teamId: params.teamId,
  };

  try {
    const batch = writeBatch(db);
    if (existingSnap.exists()) {
      batch.update(leaderRef, {
        email: cleanEmail,
        name: cleanName,
        teamId: params.teamId,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(leaderRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (userSnap.exists()) {
      const existingUser = userSnap.data() as { role?: string };
      if (existingUser.role !== 'admin') {
        batch.update(userRef, {
          role: 'team-leader',
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    await recordAuditLog({
      action: existingSnap.exists() ? 'UPDATE_TEAM_LEADER' : 'ASSIGN_TEAM_LEADER',
      targetType: 'teamLeader',
      targetId: cleanUid,
      details: `Assigned ${cleanName} (${cleanEmail}) as Team Leader for ${params.teamId}.`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `teamLeaders/${cleanUid}`);
  }
}

export async function removeTeamLeader(uid: string, name: string): Promise<void> {
  const cleanUid = uid.trim();
  if (!cleanUid || !ID_PATTERN.test(cleanUid)) {
    throw new Error('Invalid Team Leader UID.');
  }

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'teamLeaders', cleanUid));
    const userRef = doc(db, 'users', cleanUid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const existingUser = userSnap.data() as { role?: string };
      if (existingUser.role === 'team-leader') {
        batch.update(userRef, {
          role: 'student',
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    await recordAuditLog({
      action: 'REMOVE_TEAM_LEADER',
      targetType: 'teamLeader',
      targetId: cleanUid,
      details: `Removed Team Leader access for ${name} (${cleanUid}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teamLeaders/${cleanUid}`);
  }
}

export async function saveStudentWithProgrammes(params: {
  editingStudent?: StudentPrivate | null;
  admissionNumber: string;
  name: string;
  department: string;
  course: string;
  year: string;
  teamId: string;
  selectedProgrammeIds: string[];
  groupNamesByProgrammeId?: Record<string, string>;
  confirmedRemovedProgrammeIds?: string[];
  overrideLimits?: boolean;
  overrideMaxOffStageIndividual?: number;
  overrideMaxOffStageGroup?: number;
  overrideMaxOnStageIndividual?: number;
  overrideMaxOnStageGroup?: number;
  isAdminAction?: boolean;
}): Promise<{
  student: StudentPrivate;
  addedCount: number;
  removedCount: number;
  keptCount: number;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('You must sign in with a verified Google account to manage students.');
  }

  // Authoritative role resolution against Firestore (never trust client-only props)
  let verifiedAdmin =
    (user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
  if (!verifiedAdmin) {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    verifiedAdmin = adminSnap.exists();
  }

  let leaderTeamId: string | null = null;
  if (!verifiedAdmin) {
    const leaderSnap = await getDoc(doc(db, 'teamLeaders', user.uid));
    if (!leaderSnap.exists()) {
      throw new Error(
        'Permission denied: Only Festival Administrators or authorized Team Leaders can manage students.',
      );
    }
    leaderTeamId = (leaderSnap.data() as TeamLeader).teamId;
  }

  const effectiveIsAdmin = verifiedAdmin;

  const normId = normalizeDocId(
    params.editingStudent ? params.editingStudent.admissionNumber : params.admissionNumber,
  );
  if (!normId || normId.length < 2 || !ID_PATTERN.test(normId)) {
    throw new Error('Admission number must contain at least 2 alphanumeric characters.');
  }

  const cleanName = params.name.trim().slice(0, FIELD_LIMITS.NAME_MAX);
  const cleanDept = params.department.trim().slice(0, FIELD_LIMITS.DEPARTMENT_MAX);
  const cleanCourse = params.course.trim().slice(0, FIELD_LIMITS.COURSE_MAX);
  const cleanYear = params.year.trim().slice(0, FIELD_LIMITS.YEAR_MAX);
  const targetTeamId = params.teamId.trim();

  if (cleanName.length < 2) {
    throw new Error('Student name must be at least 2 characters.');
  }
  if (!cleanDept) {
    throw new Error('Department is required.');
  }
  if (!cleanCourse) {
    throw new Error('Course is required.');
  }
  if (!cleanYear) {
    throw new Error('Year / Semester is required.');
  }
  if (!targetTeamId || !ID_PATTERN.test(targetTeamId)) {
    throw new Error('Please select a valid team.');
  }

  if (!effectiveIsAdmin) {
    if (leaderTeamId !== targetTeamId) {
      throw new Error(
        'Permission denied: Team Leaders can only manage students assigned to their own team.',
      );
    }
    if (params.editingStudent && params.editingStudent.teamId !== leaderTeamId) {
      throw new Error(
        'Permission denied: You cannot edit a student belonging to another team.',
      );
    }
  }

  const selectedProgrammeIds = Array.from(new Set(params.selectedProgrammeIds));
  const selectedSet = new Set(selectedProgrammeIds);
  const confirmedRemovalSet = new Set(params.confirmedRemovedProgrammeIds || []);

  // Ensure default team exists if Admin is saving into a seeded team
  const teamRef = doc(db, 'teams', targetTeamId);
  const preTeamSnap = await getDoc(teamRef);
  if (!preTeamSnap.exists()) {
    const seedTeam = DEFAULT_TEAMS_SEED.find((t) => t.id === targetTeamId);
    if (effectiveIsAdmin && seedTeam) {
      await setDoc(teamRef, {
        ...seedTeam,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      throw new Error(
        `Selected team "${targetTeamId}" does not exist in Firestore yet.`,
      );
    }
  }

  // Authoritative live fetches for validation
  const [progsSnap, settingsSnap, activeRegsSnap, studentRegsSnap] = await Promise.all([
    getDocs(query(collection(db, 'programmes'), limit(250))),
    getDoc(doc(db, 'settings', 'festival')),
    getDocs(
      query(
        collection(db, 'registrations'),
        where('status', 'in', ['confirmed', 'participated']),
        limit(500),
      ),
    ),
    getDocs(
      query(
        collection(db, 'registrations'),
        where('admissionNumber', '==', normId),
        limit(100),
      ),
    ),
  ]);

  const liveProgrammes = progsSnap.docs.map((d) => d.data() as Programme);
  const liveProgMap = new Map(liveProgrammes.map((p) => [p.id, p]));
  const liveSettings = settingsSnap.exists()
    ? (settingsSnap.data() as FestivalSettings)
    : DEFAULT_SETTINGS;

  const activeRegsAll = activeRegsSnap.docs.map((d) => d.data() as Registration);
  const existingStudentRegs = studentRegsSnap.docs.map((d) => d.data() as Registration);
  const currentlyActiveStudentRegs = existingStudentRegs.filter(
    (r) => r.status !== 'cancelled',
  );

  // Guard against silent removal of existing registrations during Edit
  const pendingRemovals = currentlyActiveStudentRegs.filter(
    (r) => !selectedSet.has(r.programmeId),
  );
  if (pendingRemovals.length > 0) {
    const unconfirmed = pendingRemovals.filter(
      (r) => !confirmedRemovalSet.has(r.programmeId),
    );
    if (unconfirmed.length > 0) {
      throw new Error(
        `Please confirm removal of existing programme registration(s): ${unconfirmed
          .map((r) => r.programmeName)
          .join(', ')}.`,
      );
    }
  }

  const offInd = effectiveIsAdmin
    ? Math.max(
        0,
        Math.min(
          20,
          Math.round(Number(params.overrideMaxOffStageIndividual ?? 3) || 0),
        ),
      )
    : 3;
  const offGrp = effectiveIsAdmin
    ? Math.max(
        0,
        Math.min(
          10,
          Math.round(Number(params.overrideMaxOffStageGroup ?? 1) || 0),
        ),
      )
    : 1;
  const onInd = effectiveIsAdmin
    ? Math.max(
        0,
        Math.min(
          20,
          Math.round(Number(params.overrideMaxOnStageIndividual ?? 3) || 0),
        ),
      )
    : 3;
  const onGrp = effectiveIsAdmin
    ? Math.max(
        0,
        Math.min(
          10,
          Math.round(Number(params.overrideMaxOnStageGroup ?? 1) || 0),
        ),
      )
    : 1;
  const maxInd = effectiveIsAdmin ? Math.max(offInd, onInd) : 3;
  const maxGrp = effectiveIsAdmin ? Math.max(offGrp, onGrp) : 1;

  const studentRef = doc(db, 'students', normId);
  const publicRef = doc(db, 'studentPublic', normId);

  const regIdsToTouch = Array.from(
    new Set([
      ...selectedProgrammeIds.map((pid) => `${pid}__${normId}`),
      ...pendingRemovals.map((r) => r.id),
    ]),
  );

  let addedCount = 0;
  let removedCount = 0;
  let keptCount = 0;
  let resultStudent: StudentPrivate | null = null;

  try {
    await runTransaction(db, async (tx) => {
      // 1. All reads MUST occur before writes in a Firestore transaction
      const [studentSnap, publicSnap, txTeamSnap] = await Promise.all([
        tx.get(studentRef),
        tx.get(publicRef),
        tx.get(teamRef),
      ]);

      const regRefs = regIdsToTouch.map((rid) => doc(db, 'registrations', rid));
      const regSnaps = await Promise.all(regRefs.map((ref) => tx.get(ref)));
      const regSnapMap = new Map<string, (typeof regSnaps)[number]>();
      regIdsToTouch.forEach((rid, idx) => regSnapMap.set(rid, regSnaps[idx]));

      if (!txTeamSnap.exists()) {
        throw new Error(`Team "${targetTeamId}" was not found.`);
      }

      if (!params.editingStudent) {
        if (studentSnap.exists() || publicSnap.exists()) {
          throw new Error(
            `Admission Number "${normId}" is already registered. Duplicate student records are not permitted.`,
          );
        }
      } else {
        if (!studentSnap.exists()) {
          throw new Error(`Student "${normId}" no longer exists.`);
        }
        const liveExistingStudent = studentSnap.data() as StudentPrivate;
        if (!effectiveIsAdmin && liveExistingStudent.teamId !== leaderTeamId) {
          throw new Error(
            'Permission denied: Team Leaders can only edit students in their assigned team.',
          );
        }
      }

      const existingData = studentSnap.exists()
        ? (studentSnap.data() as StudentPrivate)
        : null;

      const candidateStudentForValidation: Pick<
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
      > = {
        admissionNumber: normId,
        teamId: targetTeamId,
        overrideLimits: effectiveIsAdmin
          ? Boolean(params.overrideLimits ?? existingData?.overrideLimits ?? false)
          : Boolean(existingData?.overrideLimits ?? false),
        overrideMaxIndividual: effectiveIsAdmin
          ? maxInd
          : existingData?.overrideMaxIndividual ?? 3,
        overrideMaxGroup: effectiveIsAdmin
          ? maxGrp
          : existingData?.overrideMaxGroup ?? 1,
        overrideMaxOffStageIndividual: effectiveIsAdmin
          ? offInd
          : existingData?.overrideMaxOffStageIndividual,
        overrideMaxOffStageGroup: effectiveIsAdmin
          ? offGrp
          : existingData?.overrideMaxOffStageGroup,
        overrideMaxOnStageIndividual: effectiveIsAdmin
          ? onInd
          : existingData?.overrideMaxOnStageIndividual,
        overrideMaxOnStageGroup: effectiveIsAdmin
          ? onGrp
          : existingData?.overrideMaxOnStageGroup,
      };

      const validation = validateBatchProgrammeSelections({
        student: candidateStudentForValidation,
        selectedProgrammeIds,
        allProgrammes: liveProgrammes,
        existingRegistrations: activeRegsAll,
        settings: liveSettings,
        isAdminOverride: effectiveIsAdmin,
      });

      if (!validation.valid) {
        throw new Error(validation.reason || 'Programme selection limits exceeded.');
      }

      // 2. Write StudentPrivate & StudentPublic
      if (!params.editingStudent) {
        const privatePayload: StudentPrivate = effectiveIsAdmin
          ? {
              id: normId,
              admissionNumber: normId,
              name: cleanName,
              department: cleanDept,
              course: cleanCourse,
              year: cleanYear,
              teamId: targetTeamId,
              uid: '',
              overrideLimits: Boolean(params.overrideLimits),
              overrideMaxIndividual: maxInd,
              overrideMaxGroup: maxGrp,
              overrideMaxOffStageIndividual: offInd,
              overrideMaxOffStageGroup: offGrp,
              overrideMaxOnStageIndividual: onInd,
              overrideMaxOnStageGroup: onGrp,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }
          : {
              id: normId,
              admissionNumber: normId,
              name: cleanName,
              department: cleanDept,
              course: cleanCourse,
              year: cleanYear,
              teamId: targetTeamId,
              uid: '',
              overrideLimits: false,
              overrideMaxIndividual: 3,
              overrideMaxGroup: 1,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };

        const publicPayload = {
          id: normId,
          admissionNumber: normId,
          name: cleanName,
          department: cleanDept,
          course: cleanCourse,
          year: cleanYear,
          teamId: targetTeamId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        tx.set(studentRef, privatePayload);
        tx.set(publicRef, publicPayload);
        resultStudent = privatePayload;
      } else {
        if (effectiveIsAdmin) {
          tx.update(studentRef, {
            name: cleanName,
            department: cleanDept,
            course: cleanCourse,
            year: cleanYear,
            teamId: targetTeamId,
            overrideLimits: Boolean(params.overrideLimits),
            overrideMaxIndividual: maxInd,
            overrideMaxGroup: maxGrp,
            overrideMaxOffStageIndividual: offInd,
            overrideMaxOffStageGroup: offGrp,
            overrideMaxOnStageIndividual: onInd,
            overrideMaxOnStageGroup: onGrp,
            updatedAt: serverTimestamp(),
          });
          if (publicSnap.exists()) {
            tx.update(publicRef, {
              name: cleanName,
              department: cleanDept,
              course: cleanCourse,
              year: cleanYear,
              teamId: targetTeamId,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(publicRef, {
              id: normId,
              admissionNumber: normId,
              name: cleanName,
              department: cleanDept,
              course: cleanCourse,
              year: cleanYear,
              teamId: targetTeamId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          // Team Leader update respects strict affectedKeys() allowlist
          tx.update(studentRef, {
            name: cleanName,
            department: cleanDept,
            course: cleanCourse,
            year: cleanYear,
            updatedAt: serverTimestamp(),
          });
          if (publicSnap.exists()) {
            tx.update(publicRef, {
              name: cleanName,
              department: cleanDept,
              course: cleanCourse,
              year: cleanYear,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(publicRef, {
              id: normId,
              admissionNumber: normId,
              name: cleanName,
              department: cleanDept,
              course: cleanCourse,
              year: cleanYear,
              teamId: targetTeamId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
        resultStudent = {
          ...(existingData as StudentPrivate),
          name: cleanName,
          department: cleanDept,
          course: cleanCourse,
          year: cleanYear,
          teamId: targetTeamId,
          overrideLimits: candidateStudentForValidation.overrideLimits,
          overrideMaxIndividual: candidateStudentForValidation.overrideMaxIndividual,
          overrideMaxGroup: candidateStudentForValidation.overrideMaxGroup,
        };
      }

      // 3. Apply Selected Programme Registrations
      for (const pid of selectedProgrammeIds) {
        const prog = liveProgMap.get(pid);
        if (!prog) continue;
        const regId = `${prog.id}__${normId}`;
        const regRef = doc(db, 'registrations', regId);
        const regSnap = regSnapMap.get(regId);
        const stage = resolveStageCategory(prog);
        const groupName = (
          (prog.category === 'group' ? params.groupNamesByProgrammeId?.[prog.id] : '') || ''
        )
          .trim()
          .slice(0, 120);

        if (regSnap && regSnap.exists()) {
          const existingReg = regSnap.data() as Registration;
          if (existingReg.status === 'cancelled') {
            tx.update(regRef, {
              status: 'confirmed',
              stageCategory: stage,
              groupName,
              studentName: cleanName,
              department: cleanDept,
              ...(effectiveIsAdmin ? { teamId: targetTeamId } : {}),
              registeredByUid: user.uid,
              updatedAt: serverTimestamp(),
            });
            addedCount += 1;
          } else {
            keptCount += 1;
            const metadataChanged =
              existingReg.studentName !== cleanName ||
              existingReg.department !== cleanDept ||
              (effectiveIsAdmin && existingReg.teamId !== targetTeamId) ||
              (prog.category === 'group' && (existingReg.groupName || '') !== groupName) ||
              existingReg.stageCategory !== stage;
            if (metadataChanged) {
              tx.update(regRef, {
                studentName: cleanName,
                department: cleanDept,
                stageCategory: stage,
                groupName: prog.category === 'group' ? groupName : existingReg.groupName || '',
                ...(effectiveIsAdmin ? { teamId: targetTeamId } : {}),
                registeredByUid: user.uid,
                updatedAt: serverTimestamp(),
              });
            }
          }
        } else {
          const regPayload: Registration = {
            id: regId,
            studentId: normId,
            studentName: cleanName,
            admissionNumber: normId,
            department: cleanDept,
            teamId: targetTeamId,
            programmeId: prog.id,
            programmeName: prog.name,
            programmeCategory: prog.category,
            stageCategory: stage,
            groupName,
            status: 'confirmed',
            registeredByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          tx.set(regRef, regPayload);
          addedCount += 1;
        }
      }

      // 4. Delete ONLY explicitly confirmed removed registrations
      for (const rem of pendingRemovals) {
        const remSnap = regSnapMap.get(rem.id);
        if (remSnap && remSnap.exists()) {
          tx.delete(doc(db, 'registrations', rem.id));
          removedCount += 1;
        }
      }
    });

    if (effectiveIsAdmin) {
      await recordAuditLog({
        action: params.editingStudent ? 'UPDATE_STUDENT_AND_PROGRAMMES' : 'CREATE_STUDENT_AND_PROGRAMMES',
        targetType: 'student',
        targetId: normId,
        details: `${params.editingStudent ? 'Updated' : 'Created'} student ${cleanName} (${normId}) in team ${targetTeamId} (+${addedCount} added, -${removedCount} removed, ${keptCount} retained programme(s)).`,
      });
    }

    return {
      student: resultStudent!,
      addedCount,
      removedCount,
      keptCount,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Permission denied') ||
        error.message.includes('limit') ||
        error.message.includes('already registered') ||
        error.message.includes('closed') ||
        error.message.includes('capacity') ||
        error.message.includes('confirm removal') ||
        error.message.includes('assigned only'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `students/${normId}`);
  }
}

export async function saveProgramme(
  programme: Omit<Programme, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  const id = isNew ? slugifyId(programme.id || programme.name) : programme.id;
  const ref = doc(db, 'programmes', id);
  const stageCategory: StageCategory =
    programme.stageCategory === 'off-stage' ? 'off-stage' : 'on-stage';
  const cleanName = programme.name.trim().slice(0, FIELD_LIMITS.PROGRAMME_NAME_MAX);
  const nameKey = normalizeProgrammeKey(cleanName);

  try {
    const allProgsSnap = await getDocs(query(collection(db, 'programmes'), limit(250)));
    const duplicateByName = allProgsSnap.docs.find((d) => {
      if (!isNew && d.id === id) return false;
      const existingData = d.data() as Partial<Programme>;
      return normalizeProgrammeKey(existingData.name || '') === nameKey;
    });

    if (duplicateByName) {
      throw new Error(
        `Programme "${cleanName}" already exists (${(duplicateByName.data() as Partial<Programme>).name}). Duplicate programmes are not permitted.`,
      );
    }

    if (isNew) {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        throw new Error(`Programme ID "${id}" already exists. Choose a distinct name.`);
      }
      await setDoc(ref, {
        ...programme,
        id,
        stageCategory,
        name: cleanName,
        venue: programme.venue.trim().slice(0, FIELD_LIMITS.VENUE_MAX),
        rules: programme.rules.trim().slice(0, FIELD_LIMITS.RULES_MAX),
        maxParticipants: Math.max(1, Math.min(500, Math.round(programme.maxParticipants))),
        assignedTeamIds: (programme.assignedTeamIds || []).slice(0, 50),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        action: 'CREATE_PROGRAMME',
        targetType: 'programme',
        targetId: id,
        details: `Added ${stageCategory} ${programme.category} programme "${cleanName}".`,
      });
    } else {
      await updateDoc(ref, {
        name: cleanName,
        category: programme.category,
        stageCategory,
        artForm: programme.artForm.trim().slice(0, 80),
        maxParticipants: Math.max(1, Math.min(500, Math.round(programme.maxParticipants))),
        dateTime: programme.dateTime.trim().slice(0, 80),
        venue: programme.venue.trim().slice(0, FIELD_LIMITS.VENUE_MAX),
        rules: programme.rules.trim().slice(0, FIELD_LIMITS.RULES_MAX),
        registrationOpen: programme.registrationOpen,
        assignedTeamIds: (programme.assignedTeamIds || []).slice(0, 50),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        action: 'UPDATE_PROGRAMME',
        targetType: 'programme',
        targetId: id,
        details: `Updated ${stageCategory} (${programme.category}) programme "${cleanName}".`,
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) throw error;
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `programmes/${id}`);
  }
}

export async function syncOfficialFestivalProgrammes(): Promise<{
  added: number;
  skipped: number;
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin authentication required.');

  try {
    const existingSnap = await getDocs(query(collection(db, 'programmes'), limit(250)));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const existingNameKeys = new Set(
      existingSnap.docs.map((d) =>
        normalizeProgrammeKey((d.data() as Partial<Programme>).name || d.id),
      ),
    );

    const toInsert = OFFICIAL_ARTS_PROGRAMMES.filter((item) => {
      const nameKey = normalizeProgrammeKey(item.name);
      return !existingIds.has(item.id) && !existingNameKeys.has(nameKey);
    });

    if (toInsert.length === 0) {
      return { added: 0, skipped: OFFICIAL_ARTS_PROGRAMMES.length };
    }

    const batch = writeBatch(db);
    for (const item of toInsert) {
      batch.set(doc(db, 'programmes', item.id), {
        id: item.id,
        name: item.name,
        category: item.category,
        stageCategory: item.stageCategory,
        artForm: item.artForm,
        maxParticipants: item.maxParticipants,
        dateTime: item.dateTime,
        venue: item.venue,
        rules: item.rules,
        registrationOpen: item.registrationOpen,
        assignedTeamIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await recordAuditLog({
      action: 'SYNC_OFFICIAL_PROGRAMMES',
      targetType: 'programme',
      targetId: 'official-18',
      details: `Added ${toInsert.length} arts festival programme(s); skipped ${OFFICIAL_ARTS_PROGRAMMES.length - toInsert.length} existing programme(s).`,
    });

    return {
      added: toInsert.length,
      skipped: OFFICIAL_ARTS_PROGRAMMES.length - toInsert.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'programmes');
  }
}

export async function deleteProgramme(programmeId: string, programmeName: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'programmes', programmeId));
    await recordAuditLog({
      action: 'DELETE_PROGRAMME',
      targetType: 'programme',
      targetId: programmeId,
      details: `Deleted programme "${programmeName}".`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `programmes/${programmeId}`);
  }
}

export async function registerForProgramme(params: {
  student: StudentPrivate;
  programme: Programme;
  existingRegistrations: Registration[];
  settings: FestivalSettings;
  groupName?: string;
  isAdminOverride?: boolean;
}): Promise<void> {
  const { student, programme, existingRegistrations, settings, groupName, isAdminOverride } = params;
  const user = auth.currentUser;
  if (!user) throw new Error('You must sign in first to register for a programme.');

  // Authoritative live Firestore fetch so validation never depends solely on stale React state
  const [
    studentSnap,
    progSnap,
    settingsSnap,
    studentRegsSnap,
    progRegsSnap,
    allProgsSnap,
  ] = await Promise.all([
    getDoc(doc(db, 'students', student.id)).catch(() => null),
    getDoc(doc(db, 'programmes', programme.id)).catch(() => null),
    getDoc(doc(db, 'settings', 'festival')).catch(() => null),
    getDocs(
      query(
        collection(db, 'registrations'),
        where('admissionNumber', '==', student.admissionNumber),
        where('status', 'in', ['confirmed', 'participated']),
        limit(100),
      ),
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'registrations'),
        where('programmeId', '==', programme.id),
        where('status', 'in', ['confirmed', 'participated']),
        limit(500),
      ),
    ).catch(() => null),
    getDocs(query(collection(db, 'programmes'), limit(200))).catch(() => null),
  ]);

  const liveStudent =
    studentSnap && studentSnap.exists() ? (studentSnap.data() as StudentPrivate) : student;
  const liveProgramme =
    progSnap && progSnap.exists() ? (progSnap.data() as Programme) : programme;
  const liveSettings =
    settingsSnap && settingsSnap.exists() ? (settingsSnap.data() as FestivalSettings) : settings;
  const liveProgrammes =
    allProgsSnap && !allProgsSnap.empty
      ? allProgsSnap.docs.map((d) => d.data() as Programme)
      : [liveProgramme];

  const liveRegMap = new Map<string, Registration>();
  if (studentRegsSnap || progRegsSnap) {
    studentRegsSnap?.docs.forEach((d) => {
      const r = d.data() as Registration;
      liveRegMap.set(r.id, r);
    });
    progRegsSnap?.docs.forEach((d) => {
      const r = d.data() as Registration;
      liveRegMap.set(r.id, r);
    });
  } else {
    existingRegistrations.forEach((r) => liveRegMap.set(r.id, r));
  }

  const check = checkParticipationEligibility({
    student: liveStudent,
    programme: liveProgramme,
    existingRegistrations: Array.from(liveRegMap.values()),
    settings: liveSettings,
    programmes: liveProgrammes,
    isAdminOverride,
  });

  if (!check.allowed) {
    throw new Error(check.reason || 'Participation limit exceeded.');
  }

  const registrationId = `${liveProgramme.id}__${liveStudent.admissionNumber}`;
  const regRef = doc(db, 'registrations', registrationId);

  // Double-check live doc on Firestore to prevent race-condition duplicates
  const existingSnap = await getDoc(regRef);
  if (existingSnap.exists()) {
    const existingData = existingSnap.data() as Registration;
    if (existingData.status !== 'cancelled') {
      throw new Error(
        `${liveStudent.name} is already registered for "${liveProgramme.name}". Duplicate registrations are not permitted.`,
      );
    }
    try {
      await updateDoc(regRef, {
        status: 'confirmed',
        stageCategory: check.stage,
        groupName: (groupName || '').trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `registrations/${registrationId}`);
    }
  }

  const payload: Registration = {
    id: registrationId,
    studentId: liveStudent.id,
    studentName: liveStudent.name,
    admissionNumber: liveStudent.admissionNumber,
    department: liveStudent.department,
    teamId: liveStudent.teamId,
    programmeId: liveProgramme.id,
    programmeName: liveProgramme.name,
    programmeCategory: liveProgramme.category,
    stageCategory: check.stage,
    groupName: (groupName || '').trim().slice(0, 120),
    status: 'confirmed',
    registeredByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(regRef, payload);
    if (isAdminOverride) {
      await recordAuditLog({
        action: 'ADMIN_REGISTER_PARTICIPATION',
        targetType: 'registration',
        targetId: registrationId,
        details: `Admin enrolled ${liveStudent.name} (${liveStudent.admissionNumber}) in ${liveProgramme.name} (${check.stage}).`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `registrations/${registrationId}`);
  }
}

export async function updateRegistrationStatus(
  registrationId: string,
  status: RegistrationStatus,
  isAdminAction: boolean,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'registrations', registrationId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (isAdminAction) {
      await recordAuditLog({
        action: 'UPDATE_REGISTRATION_STATUS',
        targetType: 'registration',
        targetId: registrationId,
        details: `Updated registration ${registrationId} status to ${status}.`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `registrations/${registrationId}`);
  }
}

export async function deleteRegistration(registrationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'registrations', registrationId));
    await recordAuditLog({
      action: 'DELETE_REGISTRATION',
      targetType: 'registration',
      targetId: registrationId,
      details: `Removed registration ${registrationId}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `registrations/${registrationId}`);
  }
}

export async function createTeam(params: {
  name: string;
  tagline?: string;
  colorHex: string;
  logoUrl?: string;
  captainName?: string;
  facultyAdvisor?: string;
  description?: string;
  published: boolean;
}): Promise<Team> {
  const baseId = slugifyId(params.name).slice(0, 48);
  let teamId = baseId;
  let suffix = 2;
  while (true) {
    const existing = await getDoc(doc(db, 'teams', teamId));
    if (!existing.exists()) break;
    teamId = `${baseId}-${suffix}`;
    suffix += 1;
  }

  const payload: Team = {
    id: teamId,
    name: params.name.trim().slice(0, 80),
    tagline: (params.tagline || '').trim().slice(0, 160),
    colorHex: params.colorHex.trim().slice(0, 16) || '#4F46E5',
    logoUrl: (params.logoUrl || '').trim().slice(0, FIELD_LIMITS.LOGO_URL_MAX),
    captainName: (params.captainName || '').trim().slice(0, 100),
    facultyAdvisor: (params.facultyAdvisor || '').trim().slice(0, 100),
    description: (params.description || '').trim().slice(0, 500),
    published: Boolean(params.published),
    status: 'active',
  };

  try {
    await setDoc(doc(db, 'teams', teamId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'CREATE_TEAM',
      targetType: 'team',
      targetId: teamId,
      details: `Created team "${payload.name}" (${teamId}).`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `teams/${teamId}`);
  }
}

export async function updateTeamDetails(team: Team): Promise<void> {
  const safeStatus = team.status === 'archived' ? 'archived' : 'active';
  const safePublished = safeStatus === 'archived' ? false : Boolean(team.published);

  try {
    await updateDoc(doc(db, 'teams', team.id), {
      name: team.name.trim().slice(0, 80),
      tagline: (team.tagline || '').trim().slice(0, 160),
      colorHex: team.colorHex.trim().slice(0, 16),
      logoUrl: (team.logoUrl || '').trim().slice(0, FIELD_LIMITS.LOGO_URL_MAX),
      captainName: (team.captainName || '').trim().slice(0, 100),
      facultyAdvisor: (team.facultyAdvisor || '').trim().slice(0, 100),
      description: (team.description || '').trim().slice(0, 500),
      published: safePublished,
      status: safeStatus,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'UPDATE_TEAM',
      targetType: 'team',
      targetId: team.id,
      details: `Updated team "${team.name}" (${team.id}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teams/${team.id}`);
  }
}

export async function safeDeleteOrArchiveTeam(params: {
  team: Team;
  hasHistoricalRecords: boolean;
}): Promise<'archived' | 'deleted'> {
  const { team, hasHistoricalRecords } = params;
  const teamRef = doc(db, 'teams', team.id);
  try {
    if (hasHistoricalRecords) {
      await updateDoc(teamRef, {
        status: 'archived',
        published: false,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        action: 'ARCHIVE_TEAM',
        targetType: 'team',
        targetId: team.id,
        details: `Safely archived team "${team.name}" (${team.id}) while preserving all students, registrations, and results.`,
      });
      return 'archived';
    } else {
      await deleteDoc(teamRef);
      await recordAuditLog({
        action: 'DELETE_TEAM',
        targetType: 'team',
        targetId: team.id,
        details: `Permanently deleted empty team "${team.name}" (${team.id}).`,
      });
      return 'deleted';
    }
  } catch (error) {
    handleFirestoreError(
      error,
      hasHistoricalRecords ? OperationType.UPDATE : OperationType.DELETE,
      `teams/${team.id}`,
    );
  }
}

export async function restoreArchivedTeam(team: Team): Promise<void> {
  try {
    await updateDoc(doc(db, 'teams', team.id), {
      status: 'active',
      published: true,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'RESTORE_TEAM',
      targetType: 'team',
      targetId: team.id,
      details: `Restored and published team "${team.name}" (${team.id}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teams/${team.id}`);
  }
}

export async function assignStudentsToTeam(params: {
  students: StudentPrivate[];
  targetTeamId: string;
  targetTeamName: string;
}): Promise<number> {
  const { students, targetTeamId, targetTeamName } = params;
  const toMove = students.filter((s) => s.teamId !== targetTeamId);
  if (toMove.length === 0) return 0;

  try {
    // Firestore batch supports max 500 writes (2 writes per student => chunks of 200)
    for (let i = 0; i < toMove.length; i += 200) {
      const chunk = toMove.slice(i, i + 200);
      const batch = writeBatch(db);
      for (const stu of chunk) {
        batch.update(doc(db, 'students', stu.id), {
          teamId: targetTeamId,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'studentPublic', stu.id), {
          teamId: targetTeamId,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    await recordAuditLog({
      action: 'ASSIGN_STUDENTS_TO_TEAM',
      targetType: 'team',
      targetId: targetTeamId,
      details: `Assigned ${toMove.length} student(s) to team "${targetTeamName}".`,
    });
    return toMove.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teams/${targetTeamId}`);
  }
}

export async function assignProgrammesToTeam(params: {
  teamId: string;
  teamName: string;
  programmes: Programme[];
  assignedProgrammeIds: string[];
}): Promise<number> {
  const { teamId, teamName, programmes, assignedProgrammeIds } = params;
  const selectedSet = new Set(assignedProgrammeIds);
  const batch = writeBatch(db);
  let changes = 0;

  for (const prog of programmes) {
    const current = Array.isArray(prog.assignedTeamIds) ? prog.assignedTeamIds : [];
    const currentlyAssigned = current.includes(teamId);
    const shouldBeAssigned = selectedSet.has(prog.id);

    if (shouldBeAssigned && !currentlyAssigned) {
      batch.update(doc(db, 'programmes', prog.id), {
        assignedTeamIds: [...current, teamId].slice(0, 50),
        updatedAt: serverTimestamp(),
      });
      changes += 1;
    } else if (!shouldBeAssigned && currentlyAssigned) {
      batch.update(doc(db, 'programmes', prog.id), {
        assignedTeamIds: current.filter((id) => id !== teamId),
        updatedAt: serverTimestamp(),
      });
      changes += 1;
    }
  }

  if (changes === 0) return 0;

  try {
    await batch.commit();
    await recordAuditLog({
      action: 'ASSIGN_PROGRAMMES_TO_TEAM',
      targetType: 'team',
      targetId: teamId,
      details: `Updated programme assignments (${changes} change(s)) for team "${teamName}".`,
    });
    return changes;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `programmes`);
  }
}

export async function migrateLegacyBeaconZylithToCombined(): Promise<{
  migratedRecords: number;
  removedLegacyTeams: number;
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin authentication required.');

  const LEGACY_IDS = new Set(['beacon', 'zylith']);
  const COMBINED_ID = 'beacon-zylith';

  try {
    const [
      combinedSnap,
      beaconSnap,
      zylithSnap,
      studentsSnap,
      studentPublicSnap,
      regsSnap,
      resultsSnap,
      progsSnap,
      logsSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'teams', COMBINED_ID)),
      getDoc(doc(db, 'teams', 'beacon')),
      getDoc(doc(db, 'teams', 'zylith')),
      getDocs(query(collection(db, 'students'), limit(500))),
      getDocs(query(collection(db, 'studentPublic'), limit(500))),
      getDocs(query(collection(db, 'registrations'), limit(500))),
      getDocs(query(collection(db, 'results'), limit(200))),
      getDocs(query(collection(db, 'programmes'), limit(200))),
      getDocs(query(collection(db, 'teamPointLogs'), limit(500))),
    ]);

    const legacyTeamSnaps = [beaconSnap, zylithSnap].filter((s) => s.exists());
    const legacyStudents = studentsSnap.docs.filter((d) =>
      LEGACY_IDS.has((d.data() as StudentPrivate).teamId),
    );
    const legacyStudentPubs = studentPublicSnap.docs.filter((d) =>
      LEGACY_IDS.has((d.data() as { teamId?: string }).teamId || ''),
    );
    const legacyRegs = regsSnap.docs.filter((d) =>
      LEGACY_IDS.has((d.data() as Registration).teamId),
    );
    const legacyResults = resultsSnap.docs.filter((d) => {
      const r = d.data() as ProgrammeResult;
      return (
        LEGACY_IDS.has(r.firstTeamId || '') ||
        LEGACY_IDS.has(r.secondTeamId || '') ||
        LEGACY_IDS.has(r.thirdTeamId || '') ||
        LEGACY_IDS.has(r.specialAwardTeamId || '')
      );
    });
    const legacyProgs = progsSnap.docs.filter((d) => {
      const p = d.data() as Programme;
      return (
        Array.isArray(p.assignedTeamIds) &&
        p.assignedTeamIds.some((id) => LEGACY_IDS.has(id))
      );
    });
    const legacyLogs = logsSnap.docs.filter((d) =>
      LEGACY_IDS.has((d.data() as TeamPointLog).teamId),
    );

    const totalPendingWrites =
      legacyStudents.length +
      legacyStudentPubs.length +
      legacyRegs.length +
      legacyResults.length +
      legacyProgs.length +
      legacyLogs.length;

    if (legacyTeamSnaps.length === 0 && totalPendingWrites === 0) {
      return { migratedRecords: 0, removedLegacyTeams: 0 };
    }

    // Step 1: Ensure combined "Beacon & Zylith" team exists before referencing it in dependent collections
    if (!combinedSnap.exists()) {
      const fallbackSeed = DEFAULT_TEAMS_SEED.find((t) => t.id === COMBINED_ID)!;
      const beaconData = beaconSnap.exists() ? (beaconSnap.data() as Partial<Team>) : undefined;
      const zylithData = zylithSnap.exists() ? (zylithSnap.data() as Partial<Team>) : undefined;

      await setDoc(doc(db, 'teams', COMBINED_ID), {
        id: COMBINED_ID,
        name: 'Beacon & Zylith',
        tagline:
          beaconData?.tagline || zylithData?.tagline || fallbackSeed.tagline,
        colorHex:
          zylithData?.colorHex || beaconData?.colorHex || fallbackSeed.colorHex,
        logoUrl:
          beaconData?.logoUrl || zylithData?.logoUrl || fallbackSeed.logoUrl || '',
        captainName:
          beaconData?.captainName || zylithData?.captainName || fallbackSeed.captainName,
        facultyAdvisor:
          beaconData?.facultyAdvisor || zylithData?.facultyAdvisor || fallbackSeed.facultyAdvisor,
        description:
          beaconData?.description || zylithData?.description || fallbackSeed.description,
        published: true,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Step 2: Re-point all students, public profiles, registrations, results, programmes, and point logs
    type MigrationUpdateOp = {
      ref: ReturnType<typeof doc>;
      data: Record<string, unknown>;
    };
    const ops: MigrationUpdateOp[] = [];

    for (const d of legacyStudents) {
      ops.push({
        ref: d.ref,
        data: { teamId: COMBINED_ID, updatedAt: serverTimestamp() },
      });
    }
    for (const d of legacyStudentPubs) {
      ops.push({
        ref: d.ref,
        data: { teamId: COMBINED_ID, updatedAt: serverTimestamp() },
      });
    }
    for (const d of legacyRegs) {
      ops.push({
        ref: d.ref,
        data: { teamId: COMBINED_ID, updatedAt: serverTimestamp() },
      });
    }
    for (const d of legacyResults) {
      const r = d.data() as ProgrammeResult;
      ops.push({
        ref: d.ref,
        data: {
          firstTeamId: LEGACY_IDS.has(r.firstTeamId || '') ? COMBINED_ID : r.firstTeamId || '',
          secondTeamId: LEGACY_IDS.has(r.secondTeamId || '') ? COMBINED_ID : r.secondTeamId || '',
          thirdTeamId: LEGACY_IDS.has(r.thirdTeamId || '') ? COMBINED_ID : r.thirdTeamId || '',
          specialAwardTeamId: LEGACY_IDS.has(r.specialAwardTeamId || '')
            ? COMBINED_ID
            : r.specialAwardTeamId || '',
          updatedAt: serverTimestamp(),
        },
      });
    }
    for (const d of legacyProgs) {
      const p = d.data() as Programme;
      const mapped = Array.from(
        new Set(
          (p.assignedTeamIds || []).map((id) =>
            LEGACY_IDS.has(id) ? COMBINED_ID : id,
          ),
        ),
      ).slice(0, 50);
      ops.push({
        ref: d.ref,
        data: { assignedTeamIds: mapped, updatedAt: serverTimestamp() },
      });
    }
    for (const d of legacyLogs) {
      ops.push({
        ref: d.ref,
        data: { teamId: COMBINED_ID },
      });
    }

    for (let i = 0; i < ops.length; i += 400) {
      const chunk = ops.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const op of chunk) {
        batch.update(op.ref, op.data);
      }
      await batch.commit();
    }

    // Step 3: Remove old separate beacon and zylith team docs
    let removedLegacyTeams = 0;
    if (legacyTeamSnaps.length > 0) {
      const delBatch = writeBatch(db);
      for (const s of legacyTeamSnaps) {
        delBatch.delete(s.ref);
        removedLegacyTeams += 1;
      }
      await delBatch.commit();
    }

    await recordAuditLog({
      action: 'MIGRATE_BEACON_ZYLITH',
      targetType: 'team',
      targetId: COMBINED_ID,
      details: `Merged legacy Beacon/Zylith entries into "${COMBINED_ID}" (${ops.length} record update(s), ${removedLegacyTeams} legacy team doc(s) removed).`,
    });

    return { migratedRecords: ops.length, removedLegacyTeams };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'teams/beacon-zylith');
  }
}

export async function addTeamPointLog(params: {
  teamId: string;
  teamName: string;
  type: 'bonus' | 'deduction';
  points: number;
  reason: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const logId = `tpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const numericPoints = Math.max(1, Math.min(500, Number(params.points)));

  try {
    await setDoc(doc(db, 'teamPointLogs', logId), {
      id: logId,
      teamId: params.teamId,
      type: params.type,
      points: numericPoints,
      reason: params.reason.trim().slice(0, FIELD_LIMITS.REASON_MAX),
      actorUid: user.uid,
      actorEmail: (user.email || '').slice(0, FIELD_LIMITS.EMAIL_MAX),
      createdAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: params.type === 'bonus' ? 'TEAM_BONUS_POINTS' : 'TEAM_DEDUCT_POINTS',
      targetType: 'team',
      targetId: params.teamId,
      details: `${params.type === 'bonus' ? '+' : '-'}${numericPoints} pts for ${params.teamName}: ${params.reason}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `teamPointLogs/${logId}`);
  }
}

export async function deleteTeamPointLog(logId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'teamPointLogs', logId));
    await recordAuditLog({
      action: 'DELETE_TEAM_POINT_LOG',
      targetType: 'teamPointLog',
      targetId: logId,
      details: `Deleted point adjustment entry ${logId}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teamPointLogs/${logId}`);
  }
}

export async function saveProgrammeResult(
  result: Omit<ProgrammeResult, 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const ref = doc(db, 'results', result.programmeId);
  try {
    const snap = await getDoc(ref);
    const payload = {
      id: result.programmeId,
      programmeId: result.programmeId,
      programmeName: result.programmeName.slice(0, FIELD_LIMITS.PROGRAMME_NAME_MAX),
      programmeCategory: result.programmeCategory,
      published: Boolean(result.published),
      firstStudentId: (result.firstStudentId || '').slice(0, 64),
      firstName: (result.firstName || '').slice(0, FIELD_LIMITS.NAME_MAX),
      firstTeamId: (result.firstTeamId || '').slice(0, 64),
      firstMarks: Math.max(0, Math.min(100, Number(result.firstMarks) || 0)),
      secondStudentId: (result.secondStudentId || '').slice(0, 64),
      secondName: (result.secondName || '').slice(0, FIELD_LIMITS.NAME_MAX),
      secondTeamId: (result.secondTeamId || '').slice(0, 64),
      secondMarks: Math.max(0, Math.min(100, Number(result.secondMarks) || 0)),
      thirdStudentId: (result.thirdStudentId || '').slice(0, 64),
      thirdName: (result.thirdName || '').slice(0, FIELD_LIMITS.NAME_MAX),
      thirdTeamId: (result.thirdTeamId || '').slice(0, 64),
      thirdMarks: Math.max(0, Math.min(100, Number(result.thirdMarks) || 0)),
      specialAwardTitle: (result.specialAwardTitle || '').slice(0, 120),
      specialAwardName: (result.specialAwardName || '').slice(0, 120),
      specialAwardTeamId: (result.specialAwardTeamId || '').slice(0, 64),
      specialAwardMarks: Math.max(0, Math.min(100, Number(result.specialAwardMarks) || 0)),
      participationMarks: Math.max(0, Math.min(50, Number(result.participationMarks) || 0)),
      participantIds: (result.participantIds || []).slice(0, 150),
      updatedAt: serverTimestamp(),
    };

    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    await recordAuditLog({
      action: result.published ? 'PUBLISH_RESULT' : 'SAVE_RESULT',
      targetType: 'result',
      targetId: result.programmeId,
      details: `${result.published ? 'Published' : 'Saved draft'} result for "${result.programmeName}".`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `results/${result.programmeId}`);
  }
}

export async function toggleResultPublish(
  programmeId: string,
  programmeName: string,
  published: boolean,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'results', programmeId), {
      published,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: published ? 'PUBLISH_RESULT' : 'HIDE_RESULT',
      targetType: 'result',
      targetId: programmeId,
      details: `${published ? 'Published' : 'Unpublished'} result for "${programmeName}".`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `results/${programmeId}`);
  }
}

export async function saveFestivalSettings(settings: FestivalSettings): Promise<void> {
  const maxOffStageIndividual = Math.max(
    1,
    Math.min(
      20,
      Math.round(Number(settings.maxOffStageIndividual ?? settings.maxIndividualPerStudent ?? 3) || 3),
    ),
  );
  const maxOffStageGroup = Math.max(
    1,
    Math.min(
      10,
      Math.round(Number(settings.maxOffStageGroup ?? settings.maxGroupPerStudent ?? 1) || 1),
    ),
  );
  const maxOnStageIndividual = Math.max(
    1,
    Math.min(
      20,
      Math.round(Number(settings.maxOnStageIndividual ?? settings.maxIndividualPerStudent ?? 3) || 3),
    ),
  );
  const maxOnStageGroup = Math.max(
    1,
    Math.min(
      10,
      Math.round(Number(settings.maxOnStageGroup ?? settings.maxGroupPerStudent ?? 1) || 1),
    ),
  );

  try {
    await setDoc(doc(db, 'settings', 'festival'), {
      id: 'festival',
      collegeName: settings.collegeName.trim().slice(0, 160),
      festivalName: settings.festivalName.trim().slice(0, 160),
      academicYear: settings.academicYear.trim().slice(0, 40),
      tagline: (settings.tagline || '').trim().slice(0, 240),
      venue: (settings.venue || '').trim().slice(0, 160),
      dates: (settings.dates || '').trim().slice(0, 120),
      indFirstMarks: Math.max(0, Math.min(100, Number(settings.indFirstMarks) || 0)),
      indSecondMarks: Math.max(0, Math.min(100, Number(settings.indSecondMarks) || 0)),
      indThirdMarks: Math.max(0, Math.min(100, Number(settings.indThirdMarks) || 0)),
      grpFirstMarks: Math.max(0, Math.min(100, Number(settings.grpFirstMarks) || 0)),
      grpSecondMarks: Math.max(0, Math.min(100, Number(settings.grpSecondMarks) || 0)),
      grpThirdMarks: Math.max(0, Math.min(100, Number(settings.grpThirdMarks) || 0)),
      participationMarks: Math.max(0, Math.min(50, Number(settings.participationMarks) || 0)),
      maxIndividualPerStudent: Math.max(
        1,
        Math.min(20, Math.max(maxOffStageIndividual, maxOnStageIndividual)),
      ),
      maxGroupPerStudent: Math.max(
        1,
        Math.min(10, Math.max(maxOffStageGroup, maxOnStageGroup)),
      ),
      maxOffStageIndividual,
      maxOffStageGroup,
      maxOnStageIndividual,
      maxOnStageGroup,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'UPDATE_SETTINGS',
      targetType: 'settings',
      targetId: 'festival',
      details: `Updated festival settings, mark scheme, and Off-stage (${maxOffStageIndividual} Ind / ${maxOffStageGroup} Grp) & On-stage (${maxOnStageIndividual} Ind / ${maxOnStageGroup} Grp) participation limits.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/festival');
  }
}

export async function migrateLegacyStageCategories(): Promise<{
  updatedProgrammes: number;
  updatedRegistrations: number;
  updatedSettings: boolean;
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin authentication required.');

  try {
    const [progsSnap, regsSnap, settingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'programmes'), limit(200))),
      getDocs(query(collection(db, 'registrations'), limit(500))),
      getDoc(doc(db, 'settings', 'festival')),
    ]);

    const progMap = new Map<string, Programme>();
    progsSnap.docs.forEach((d) => {
      const data = d.data() as Programme;
      progMap.set(data.id || d.id, data);
    });

    const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

    let updatedProgrammes = 0;
    for (const d of progsSnap.docs) {
      const p = d.data() as Programme;
      if (p.stageCategory !== 'off-stage' && p.stageCategory !== 'on-stage') {
        const inferred = resolveStageCategory(p);
        progMap.set(p.id || d.id, { ...p, stageCategory: inferred });
        ops.push({
          ref: d.ref,
          data: { stageCategory: inferred, updatedAt: serverTimestamp() },
        });
        updatedProgrammes += 1;
      }
    }

    let updatedRegistrations = 0;
    for (const d of regsSnap.docs) {
      const r = d.data() as Registration;
      if (r.stageCategory !== 'off-stage' && r.stageCategory !== 'on-stage') {
        const inferred = resolveStageCategory(r, progMap);
        ops.push({
          ref: d.ref,
          data: { stageCategory: inferred, updatedAt: serverTimestamp() },
        });
        updatedRegistrations += 1;
      }
    }

    let updatedSettings = false;
    if (settingsSnap.exists()) {
      const s = settingsSnap.data() as FestivalSettings;
      if (
        typeof s.maxOffStageIndividual !== 'number' ||
        typeof s.maxOffStageGroup !== 'number' ||
        typeof s.maxOnStageIndividual !== 'number' ||
        typeof s.maxOnStageGroup !== 'number'
      ) {
        ops.push({
          ref: settingsSnap.ref,
          data: {
            maxOffStageIndividual: s.maxOffStageIndividual ?? s.maxIndividualPerStudent ?? 3,
            maxOffStageGroup: s.maxOffStageGroup ?? s.maxGroupPerStudent ?? 1,
            maxOnStageIndividual: s.maxOnStageIndividual ?? s.maxIndividualPerStudent ?? 3,
            maxOnStageGroup: s.maxOnStageGroup ?? s.maxGroupPerStudent ?? 1,
            updatedAt: serverTimestamp(),
          },
        });
        updatedSettings = true;
      }
    }

    for (let i = 0; i < ops.length; i += 400) {
      const chunk = ops.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const op of chunk) {
        batch.update(op.ref, op.data);
      }
      await batch.commit();
    }

    if (ops.length > 0) {
      await recordAuditLog({
        action: 'MIGRATE_STAGE_CATEGORIES',
        targetType: 'festival',
        targetId: 'stage_limits',
        details: `Backfilled stageCategory on ${updatedProgrammes} programme(s) and ${updatedRegistrations} registration(s)${updatedSettings ? ', and initialized separate Off-stage/On-stage limits in settings' : ''}.`,
      });
    }

    return { updatedProgrammes, updatedRegistrations, updatedSettings };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'programmes');
  }
}

export async function seedSampleFestivalData(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin authentication required.');

  // Check existing document IDs so seeding is idempotent and never breaks createdAt == existing().createdAt
  const [
    existingTeamsSnap,
    existingProgsSnap,
    existingStudentsSnap,
    existingRegsSnap,
    existingResultsSnap,
    existingLogsSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, 'teams'), limit(100))),
    getDocs(query(collection(db, 'programmes'), limit(200))),
    getDocs(query(collection(db, 'studentPublic'), limit(500))),
    getDocs(query(collection(db, 'registrations'), limit(500))),
    getDocs(query(collection(db, 'results'), limit(200))),
    getDocs(query(collection(db, 'teamPointLogs'), limit(200))),
  ]);

  const existingTeamIds = new Set(existingTeamsSnap.docs.map((d) => d.id));
  const existingProgIds = new Set(existingProgsSnap.docs.map((d) => d.id));
  const existingProgNameKeys = new Set(
    existingProgsSnap.docs.map((d) =>
      normalizeProgrammeKey((d.data() as Partial<Programme>).name || d.id),
    ),
  );
  const existingStudentIds = new Set(existingStudentsSnap.docs.map((d) => d.id));
  const existingRegIds = new Set(existingRegsSnap.docs.map((d) => d.id));
  const existingResultIds = new Set(existingResultsSnap.docs.map((d) => d.id));
  const existingLogIds = new Set(existingLogsSnap.docs.map((d) => d.id));

  // Stage 1: Settings, Teams, and Programmes (referenced by students, registrations, results)
  const stage1 = writeBatch(db);
  let stage1Count = 0;

  const settingsSnap = await getDoc(doc(db, 'settings', 'festival'));
  if (!settingsSnap.exists()) {
    stage1.set(doc(db, 'settings', 'festival'), {
      ...DEFAULT_SETTINGS,
      updatedAt: serverTimestamp(),
    });
    stage1Count += 1;
  }

  // 2. Five Official Teams
  for (const t of DEFAULT_TEAMS_SEED) {
    if (!existingTeamIds.has(t.id)) {
      stage1.set(doc(db, 'teams', t.id), {
        ...t,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      stage1Count += 1;
    }
  }

  // 3. Programmes (Official 18 + Stage/Showcase Items, duplicate-safe)
  const sampleProgrammes: Array<Omit<Programme, 'createdAt' | 'updatedAt'>> = [
    ...OFFICIAL_ARTS_PROGRAMMES.map((item) => ({
      ...item,
      assignedTeamIds: [] as string[],
    })),
    {
      id: 'classical-vocal',
      name: 'Classical Vocal Solo',
      category: 'individual',
      stageCategory: 'on-stage',
      artForm: 'Music',
      maxParticipants: 24,
      dateTime: 'Dec 18, 2026 · 10:00 AM',
      venue: 'Main Auditorium Stage A',
      rules: 'Maximum duration 7 minutes. Karaoke/pre-recorded tracks not allowed. Shruti box permitted.',
      registrationOpen: true,
      assignedTeamIds: [],
    },
    {
      id: 'bharatanatyam',
      name: 'Bharatanatyam',
      category: 'individual',
      stageCategory: 'on-stage',
      artForm: 'Dance',
      maxParticipants: 18,
      dateTime: 'Dec 18, 2026 · 02:00 PM',
      venue: 'Main Auditorium Stage A',
      rules: 'Traditional costume required. Duration 10 minutes including stage setup.',
      registrationOpen: true,
      assignedTeamIds: [],
    },
    {
      id: 'extempore-speech',
      name: 'English Extempore Speech',
      category: 'individual',
      stageCategory: 'off-stage',
      artForm: 'Literary',
      maxParticipants: 30,
      dateTime: 'Dec 19, 2026 · 09:30 AM',
      venue: 'Seminar Hall B',
      rules: 'Topic drawn 5 minutes prior to presentation. Speaking time 4 minutes.',
      registrationOpen: true,
      assignedTeamIds: [],
    },
    {
      id: 'pencil-sketching',
      name: 'Pencil Sketching & Portrait',
      category: 'individual',
      stageCategory: 'off-stage',
      artForm: 'Fine Arts',
      maxParticipants: 36,
      dateTime: 'Dec 19, 2026 · 11:00 AM',
      venue: 'Fine Arts Studio 2',
      rules: 'Drawing sheet provided on venue. Bring personal graphite pencils and erasers. 90 minutes.',
      registrationOpen: true,
      assignedTeamIds: [],
    },
    {
      id: 'collage-making',
      name: 'Collage Making (Group)',
      category: 'group',
      stageCategory: 'off-stage',
      artForm: 'Fine Arts',
      maxParticipants: 15,
      dateTime: 'Dec 19, 2026 · 03:00 PM',
      venue: 'Fine Arts Studio 1',
      rules: 'Up to 3 members per group. Magazines and adhesives must be brought by participants. 90 minutes.',
      registrationOpen: true,
      assignedTeamIds: [],
    },
    {
      id: 'mappilapattu',
      name: 'Mappilapattu Solo',
      category: 'individual',
      stageCategory: 'on-stage',
      artForm: 'Music',
      maxParticipants: 24,
      dateTime: 'Dec 19, 2026 · 02:30 PM',
      venue: 'Harmony Courtyard Stage',
      rules: 'Traditional rhythm & melody focus. Maximum 6 minutes.',
      registrationOpen: true,
      assignedTeamIds: [],
    },
    {
      id: 'oppana',
      name: 'Oppana (Group)',
      category: 'group',
      stageCategory: 'on-stage',
      artForm: 'Folk Dance',
      maxParticipants: 12,
      dateTime: 'Dec 20, 2026 · 10:30 AM',
      venue: 'Main Auditorium Stage A',
      rules: '7 to 10 performers per team. Maximum 10 minutes including entrance and exit.',
      registrationOpen: true,
      assignedTeamIds: [],
    },
    {
      id: 'mime-show',
      name: 'Mime Ensemble',
      category: 'group',
      stageCategory: 'on-stage',
      artForm: 'Theatre',
      maxParticipants: 12,
      dateTime: 'Dec 20, 2026 · 01:30 PM',
      venue: 'Main Auditorium Stage A',
      rules: '6 to 8 participants. Background music permitted without spoken dialogue. 8 minutes max.',
      registrationOpen: true,
      assignedTeamIds: [],
    },
    {
      id: 'group-song',
      name: 'Patriotic & Folk Group Song',
      category: 'group',
      stageCategory: 'on-stage',
      artForm: 'Music',
      maxParticipants: 12,
      dateTime: 'Dec 20, 2026 · 03:30 PM',
      venue: 'Harmony Courtyard Stage',
      rules: 'Up to 7 vocalists and 2 instrumentalists. Maximum 8 minutes.',
      registrationOpen: true,
      assignedTeamIds: [],
    },
  ];

  for (const p of sampleProgrammes) {
    const key = normalizeProgrammeKey(p.name);
    if (!existingProgIds.has(p.id) && !existingProgNameKeys.has(key)) {
      stage1.set(doc(db, 'programmes', p.id), {
        ...p,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      existingProgIds.add(p.id);
      existingProgNameKeys.add(key);
      stage1Count += 1;
    }
  }

  // 4. Sample Students across all 5 Teams
  const sampleStudents = [
    { admissionNumber: 'NCST26001', name: 'Muhammed Shihab', department: 'BSc Computer Science', year: '3rd Year', phone: '9847011221', email: 'shihab.demo@najath.edu', teamId: 'signet' },
    { admissionNumber: 'NCST26002', name: 'Amina Fathima', department: 'BA English', year: '2nd Year', phone: '9847011222', email: 'amina.demo@najath.edu', teamId: 'signet' },
    { admissionNumber: 'NCST26003', name: 'Rishan Ahmed', department: 'BCA', year: '3rd Year', phone: '9847011223', email: 'rishan.demo@najath.edu', teamId: 'beacon-zylith' },
    { admissionNumber: 'NCST26004', name: 'Fathima Nida', department: 'BCom Finance', year: '2nd Year', phone: '9847011224', email: 'nida.demo@najath.edu', teamId: 'infocom' },
    { admissionNumber: 'NCST26005', name: 'Arjun Menon', department: 'BBA', year: '3rd Year', phone: '9847011225', email: 'arjun.demo@najath.edu', teamId: 'compact' },
    { admissionNumber: 'NCST26006', name: 'Hana Mariyam', department: 'BSc Mathematics', year: '1st Year', phone: '9847011226', email: 'hana.demo@najath.edu', teamId: 'beacon-zylith' },
    { admissionNumber: 'NCST26007', name: 'Muhammed Suhail', department: 'BSc Physics', year: '2nd Year', phone: '9847011227', email: 'suhail.demo@najath.edu', teamId: 'actofyn' },
    { admissionNumber: 'NCST26008', name: 'Diya Krishnan', department: 'BA English', year: '3rd Year', phone: '9847011228', email: 'diya.demo@najath.edu', teamId: 'actofyn' },
    { admissionNumber: 'NCST26009', name: 'Zaid Rahman', department: 'BSc Computer Science', year: '1st Year', phone: '9847011229', email: 'zaid.demo@najath.edu', teamId: 'infocom' },
    { admissionNumber: 'NCST26010', name: 'Neha Fathima', department: 'BCom CA', year: '2nd Year', phone: '9847011230', email: 'neha.demo@najath.edu', teamId: 'compact' },
    { admissionNumber: 'NCST26011', name: 'Adil Kareem', department: 'BCA', year: '2nd Year', phone: '9847011231', email: 'adil.demo@najath.edu', teamId: 'beacon-zylith' },
    { admissionNumber: 'NCST26012', name: 'Safna Sherin', department: 'BSc Chemistry', year: '3rd Year', phone: '9847011232', email: 'safna.demo@najath.edu', teamId: 'beacon-zylith' },
  ];

  // Stage 2: Students (depends on Teams)
  const stage2 = writeBatch(db);
  let stage2Count = 0;
  for (const s of sampleStudents) {
    if (!existingStudentIds.has(s.admissionNumber)) {
      stage2.set(doc(db, 'students', s.admissionNumber), {
        id: s.admissionNumber,
        ...s,
        uid: '',
        overrideLimits: false,
        overrideMaxIndividual: 3,
        overrideMaxGroup: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      stage2.set(doc(db, 'studentPublic', s.admissionNumber), {
        id: s.admissionNumber,
        admissionNumber: s.admissionNumber,
        name: s.name,
        department: s.department,
        year: s.year,
        teamId: s.teamId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      stage2Count += 1;
    }
  }

  // Stage 3: Registrations, Results, and Team Point Logs (depends on Teams, Programmes, Students)
  const stage3 = writeBatch(db);
  let stage3Count = 0;

  // 5. Sample Registrations (respecting independent 3+1 Off-stage & 3+1 On-stage limits)
  const sampleRegs: Array<{ adm: string; progId: string; status: RegistrationStatus; groupName?: string }> = [
    { adm: 'NCST26001', progId: 'classical-vocal', status: 'participated' },
    { adm: 'NCST26001', progId: 'extempore-speech', status: 'participated' },
    { adm: 'NCST26001', progId: 'mappilapattu', status: 'confirmed' },
    { adm: 'NCST26001', progId: 'mime-show', status: 'participated', groupName: 'Signet Ensemble' },
    { adm: 'NCST26002', progId: 'bharatanatyam', status: 'participated' },
    { adm: 'NCST26002', progId: 'extempore-speech', status: 'participated' },
    { adm: 'NCST26003', progId: 'pencil-sketching', status: 'participated' },
    { adm: 'NCST26003', progId: 'classical-vocal', status: 'participated' },
    { adm: 'NCST26004', progId: 'extempore-speech', status: 'participated' },
    { adm: 'NCST26004', progId: 'oppana', status: 'participated', groupName: 'Infocom Rhythm' },
    { adm: 'NCST26005', progId: 'classical-vocal', status: 'participated' },
    { adm: 'NCST26005', progId: 'group-song', status: 'participated', groupName: 'Compact Harmony' },
    { adm: 'NCST26006', progId: 'bharatanatyam', status: 'participated' },
    { adm: 'NCST26006', progId: 'mappilapattu', status: 'participated' },
    { adm: 'NCST26007', progId: 'mime-show', status: 'participated', groupName: 'Actofyn Theatre' },
    { adm: 'NCST26008', progId: 'bharatanatyam', status: 'participated' },
    { adm: 'NCST26012', progId: 'pencil-sketching', status: 'participated' },
  ];

  const studentByAdm = new Map(sampleStudents.map((s) => [s.admissionNumber, s]));
  const progById = new Map(sampleProgrammes.map((p) => [p.id, p]));

  for (const r of sampleRegs) {
    const stu = studentByAdm.get(r.adm)!;
    const prog = progById.get(r.progId)!;
    const regId = `${prog.id}__${stu.admissionNumber}`;
    if (!existingRegIds.has(regId)) {
      stage3.set(doc(db, 'registrations', regId), {
        id: regId,
        studentId: stu.admissionNumber,
        studentName: stu.name,
        admissionNumber: stu.admissionNumber,
        department: stu.department,
        teamId: stu.teamId,
        programmeId: prog.id,
        programmeName: prog.name,
        programmeCategory: prog.category,
        stageCategory: prog.stageCategory || 'on-stage',
        groupName: r.groupName || '',
        status: r.status,
        registeredByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      stage3Count += 1;
    }
  }

  // 6. Sample Published Results
  const sampleResults: Array<Omit<ProgrammeResult, 'createdAt' | 'updatedAt'>> = [
    {
      id: 'classical-vocal',
      programmeId: 'classical-vocal',
      programmeName: 'Classical Vocal Solo',
      programmeCategory: 'individual',
      published: true,
      firstStudentId: 'NCST26001',
      firstName: 'Muhammed Shihab',
      firstTeamId: 'signet',
      firstMarks: 5,
      secondStudentId: 'NCST26005',
      secondName: 'Arjun Menon',
      secondTeamId: 'compact',
      secondMarks: 3,
      thirdStudentId: 'NCST26003',
      thirdName: 'Rishan Ahmed',
      thirdTeamId: 'beacon-zylith',
      thirdMarks: 1,
      specialAwardTitle: '',
      specialAwardName: '',
      specialAwardTeamId: '',
      specialAwardMarks: 0,
      participationMarks: 1,
      participantIds: ['NCST26001', 'NCST26005', 'NCST26003'],
    },
    {
      id: 'bharatanatyam',
      programmeId: 'bharatanatyam',
      programmeName: 'Bharatanatyam',
      programmeCategory: 'individual',
      published: true,
      firstStudentId: 'NCST26008',
      firstName: 'Diya Krishnan',
      firstTeamId: 'actofyn',
      firstMarks: 5,
      secondStudentId: 'NCST26002',
      secondName: 'Amina Fathima',
      secondTeamId: 'signet',
      secondMarks: 3,
      thirdStudentId: 'NCST26006',
      thirdName: 'Hana Mariyam',
      thirdTeamId: 'beacon-zylith',
      thirdMarks: 1,
      specialAwardTitle: 'Best Expressive Abhinaya',
      specialAwardName: 'Diya Krishnan',
      specialAwardTeamId: 'actofyn',
      specialAwardMarks: 2,
      participationMarks: 1,
      participantIds: ['NCST26008', 'NCST26002', 'NCST26006'],
    },
    {
      id: 'extempore-speech',
      programmeId: 'extempore-speech',
      programmeName: 'English Extempore Speech',
      programmeCategory: 'individual',
      published: true,
      firstStudentId: 'NCST26004',
      firstName: 'Fathima Nida',
      firstTeamId: 'infocom',
      firstMarks: 5,
      secondStudentId: 'NCST26001',
      secondName: 'Muhammed Shihab',
      secondTeamId: 'signet',
      secondMarks: 3,
      thirdStudentId: 'NCST26002',
      thirdName: 'Amina Fathima',
      thirdTeamId: 'signet',
      thirdMarks: 1,
      specialAwardTitle: '',
      specialAwardName: '',
      specialAwardTeamId: '',
      specialAwardMarks: 0,
      participationMarks: 1,
      participantIds: ['NCST26004', 'NCST26001', 'NCST26002'],
    },
    {
      id: 'mime-show',
      programmeId: 'mime-show',
      programmeName: 'Mime Ensemble',
      programmeCategory: 'group',
      published: true,
      firstStudentId: 'NCST26007',
      firstName: 'Actofyn Theatre',
      firstTeamId: 'actofyn',
      firstMarks: 10,
      secondStudentId: 'NCST26001',
      secondName: 'Signet Ensemble',
      secondTeamId: 'signet',
      secondMarks: 6,
      thirdStudentId: '',
      thirdName: '',
      thirdTeamId: '',
      thirdMarks: 0,
      specialAwardTitle: '',
      specialAwardName: '',
      specialAwardTeamId: '',
      specialAwardMarks: 0,
      participationMarks: 0,
      participantIds: ['NCST26007', 'NCST26001'],
    },
  ];

  for (const res of sampleResults) {
    if (!existingResultIds.has(res.id)) {
      stage3.set(doc(db, 'results', res.id), {
        ...res,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      stage3Count += 1;
    }
  }

  // 7. Sample Team Bonus Log
  if (!existingLogIds.has('tpt_seed_discipline')) {
    stage3.set(doc(db, 'teamPointLogs', 'tpt_seed_discipline'), {
      id: 'tpt_seed_discipline',
      teamId: 'beacon-zylith',
      type: 'bonus',
      points: 3,
      reason: 'Stage Discipline & Punctuality Commendation (Day 1)',
      actorUid: user.uid,
      actorEmail: (user.email || BOOTSTRAP_ADMIN_EMAIL).slice(0, FIELD_LIMITS.EMAIL_MAX),
      createdAt: serverTimestamp(),
    });
    stage3Count += 1;
  }

  try {
    if (stage1Count > 0) await stage1.commit();
    if (stage2Count > 0) await stage2.commit();
    if (stage3Count > 0) await stage3.commit();
    if (stage1Count + stage2Count + stage3Count > 0) {
      await recordAuditLog({
        action: 'SEED_SAMPLE_DATA',
        targetType: 'festival',
        targetId: 'festival',
        details: 'Initialized missing default teams, programmes, sample students, participations, and results.',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
  }
}
