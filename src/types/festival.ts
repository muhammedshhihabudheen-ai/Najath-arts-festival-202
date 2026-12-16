export type ProgrammeCategory = 'individual' | 'group';
export type StageCategory = 'off-stage' | 'on-stage';
export type RegistrationStatus = 'confirmed' | 'participated' | 'cancelled';
export type UserRole = 'student' | 'team-leader' | 'admin';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const FIELD_LIMITS = {
  NAME_MAX: 120,
  ADMISSION_MAX: 40,
  DEPARTMENT_MAX: 100,
  COURSE_MAX: 100,
  YEAR_MAX: 40,
  PHONE_MAX: 24,
  EMAIL_MAX: 200,
  PROGRAMME_NAME_MAX: 140,
  VENUE_MAX: 120,
  RULES_MAX: 2000,
  REASON_MAX: 240,
  DETAILS_MAX: 500,
  LOGO_URL_MAX: 500,
} as const;

export type TeamStatus = 'active' | 'archived';

export const DEFAULT_TEAMS_SEED = [
  {
    id: 'signet',
    name: 'Signet',
    tagline: 'Precision, Expression & Stagecraft',
    colorHex: '#E11D48',
    logoUrl: '',
    captainName: 'Amina Fathima',
    facultyAdvisor: 'Prof. Rashida K.',
    description: 'House of vibrant stage artistry, classical traditions, and literary excellence.',
    published: true,
    status: 'active' as TeamStatus,
  },
  {
    id: 'actofyn',
    name: 'Actofyn',
    tagline: 'Rhythm, Drama & Kinetic Grace',
    colorHex: '#EA580C',
    logoUrl: '',
    captainName: 'Muhammed Suhail',
    facultyAdvisor: 'Prof. Deepak Nair',
    description: 'Driven by theatrical brilliance, choreography, and high-energy ensemble performances.',
    published: true,
    status: 'active' as TeamStatus,
  },
  {
    id: 'infocom',
    name: 'Infocom',
    tagline: 'Ideas, Oratory & Visual Craft',
    colorHex: '#0284C7',
    logoUrl: '',
    captainName: 'Fathima Nida',
    facultyAdvisor: 'Prof. Shafeeq Rahman',
    description: 'Blending sharp debate, digital storytelling, and fine arts innovation.',
    published: true,
    status: 'active' as TeamStatus,
  },
  {
    id: 'compact',
    name: 'Compact',
    tagline: 'Harmony, Discipline & Creative Synergy',
    colorHex: '#059669',
    logoUrl: '',
    captainName: 'Arjun Menon',
    facultyAdvisor: 'Prof. Lakshmi Menon',
    description: 'Renowned for tight musical ensembles, folk arts, and poetic mastery.',
    published: true,
    status: 'active' as TeamStatus,
  },
  {
    id: 'beacon-zylith',
    name: 'Beacon & Zylith',
    tagline: 'Illuminate, Resonate & Create Together',
    colorHex: '#7C3AED',
    logoUrl: '',
    captainName: 'Hana Mariyam',
    facultyAdvisor: 'Prof. Abdul Latheef',
    description: 'United house of expressive vocals, classical & contemporary theatre, acoustic fusion, and fine arts.',
    published: true,
    status: 'active' as TeamStatus,
  },
] as const;

export interface OfficialProgrammeSeed {
  id: string;
  name: string;
  category: ProgrammeCategory;
  stageCategory: StageCategory;
  artForm: string;
  maxParticipants: number;
  dateTime: string;
  venue: string;
  rules: string;
  registrationOpen: boolean;
}

export const OFFICIAL_ARTS_PROGRAMMES: readonly OfficialProgrammeSeed[] = [
  // Individual Programmes (16)
  {
    id: 'water-colouring',
    name: 'Water Colouring',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Fine Arts',
    maxParticipants: 30,
    dateTime: 'Dec 18, 2026 · 09:30 AM',
    venue: 'Fine Arts Studio 1',
    rules: 'Drawing sheet provided at the venue. Participants must bring their own water colours and brushes. Duration: 90 minutes.',
    registrationOpen: true,
  },
  {
    id: 'pencil-drawing',
    name: 'Pencil Drawing',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Fine Arts',
    maxParticipants: 36,
    dateTime: 'Dec 18, 2026 · 11:30 AM',
    venue: 'Fine Arts Studio 2',
    rules: 'Theme announced on spot. Only graphite pencils and erasers permitted. Drawing paper provided. Duration: 90 minutes.',
    registrationOpen: true,
  },
  {
    id: 'story-writing-english',
    name: 'Story Writing English',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Literary',
    maxParticipants: 40,
    dateTime: 'Dec 18, 2026 · 02:00 PM',
    venue: 'Academic Block Hall 1',
    rules: 'Original short story in English based on the prompt given at the start. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'story-writing-malayalam',
    name: 'Story Writing Malayalam',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Literary',
    maxParticipants: 40,
    dateTime: 'Dec 18, 2026 · 02:00 PM',
    venue: 'Academic Block Hall 2',
    rules: 'Original short story in Malayalam based on the prompt given at the start. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'story-writing-arabic',
    name: 'Story Writing Arabic',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Literary',
    maxParticipants: 40,
    dateTime: 'Dec 18, 2026 · 02:00 PM',
    venue: 'Academic Block Hall 3',
    rules: 'Original short story in Arabic based on the prompt given at the start. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'essay-writing-english',
    name: 'Essay Writing English',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Literary',
    maxParticipants: 40,
    dateTime: 'Dec 19, 2026 · 09:30 AM',
    venue: 'Academic Block Hall 1',
    rules: 'Topic announced at the start of the session. Word limit 800–1000 words. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'essay-writing-malayalam',
    name: 'Essay Writing Malayalam',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Literary',
    maxParticipants: 40,
    dateTime: 'Dec 19, 2026 · 09:30 AM',
    venue: 'Academic Block Hall 2',
    rules: 'Topic announced at the start of the session in Malayalam. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'essay-writing-arabic',
    name: 'Essay Writing Arabic',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Literary',
    maxParticipants: 40,
    dateTime: 'Dec 19, 2026 · 09:30 AM',
    venue: 'Academic Block Hall 3',
    rules: 'Topic announced at the start of the session in Arabic. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'poem-writing-english',
    name: 'Poem Writing English',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Literary',
    maxParticipants: 40,
    dateTime: 'Dec 19, 2026 · 11:30 AM',
    venue: 'Academic Block Hall 1',
    rules: 'Original poem composition in English on the spot theme. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'poem-writing-malayalam',
    name: 'Poem Writing Malayalam',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Literary',
    maxParticipants: 40,
    dateTime: 'Dec 19, 2026 · 11:30 AM',
    venue: 'Academic Block Hall 2',
    rules: 'Original poem composition in Malayalam on the spot theme. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'poem-writing-arabic',
    name: 'Poem Writing Arabic',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Literary',
    maxParticipants: 40,
    dateTime: 'Dec 19, 2026 · 11:30 AM',
    venue: 'Academic Block Hall 3',
    rules: 'Original poem composition in Arabic on the spot theme. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'poster-making',
    name: 'Poster Making',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Fine Arts',
    maxParticipants: 30,
    dateTime: 'Dec 19, 2026 · 01:30 PM',
    venue: 'Fine Arts Studio 1',
    rules: 'Theme announced at start. Chart paper provided; bring colours and stationery. Duration: 90 minutes.',
    registrationOpen: true,
  },
  {
    id: 'cartoon',
    name: 'Cartoon',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Fine Arts',
    maxParticipants: 30,
    dateTime: 'Dec 19, 2026 · 03:30 PM',
    venue: 'Fine Arts Studio 2',
    rules: 'Original satirical or humorous cartoon on the given theme. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'arabic-calligraphy',
    name: 'Arabic Calligraphy',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Calligraphy',
    maxParticipants: 30,
    dateTime: 'Dec 20, 2026 · 09:30 AM',
    venue: 'Seminar Hall A',
    rules: 'Traditional or modern Arabic script composition on the provided sheet. Bring calligraphy pens and ink. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'english-calligraphy',
    name: 'English Calligraphy',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Calligraphy',
    maxParticipants: 30,
    dateTime: 'Dec 20, 2026 · 11:00 AM',
    venue: 'Seminar Hall A',
    rules: 'Artistic English lettering on the provided text. Bring calligraphy nibs, pens, and ink. Duration: 60 minutes.',
    registrationOpen: true,
  },
  {
    id: 'photography',
    name: 'Photography',
    category: 'individual',
    stageCategory: 'off-stage',
    artForm: 'Photography',
    maxParticipants: 30,
    dateTime: 'Dec 20, 2026 · 10:00 AM',
    venue: 'Campus Grounds & Media Lab',
    rules: 'On-campus spot photography on the announced theme. Unedited original JPEG submission within 2 hours.',
    registrationOpen: true,
  },
  // Group Programmes (2)
  {
    id: 'debate',
    name: 'Debate',
    category: 'group',
    stageCategory: 'on-stage',
    artForm: 'Literary & Oratory',
    maxParticipants: 15,
    dateTime: 'Dec 20, 2026 · 01:30 PM',
    venue: 'Seminar Hall B',
    rules: '2 speakers per team (1 for, 1 against). Motion announced 30 minutes prior. 4 minutes per speaker plus rebuttal.',
    registrationOpen: true,
  },
  {
    id: 'quiz',
    name: 'Quiz',
    category: 'group',
    stageCategory: 'on-stage',
    artForm: 'Literary & General',
    maxParticipants: 15,
    dateTime: 'Dec 20, 2026 · 03:00 PM',
    venue: 'Main Auditorium Stage B',
    rules: 'Teams of 2 participants. Preliminary written round followed by live stage finals.',
    registrationOpen: true,
  },
] as const;

export interface Team {
  id: string;
  name: string;
  tagline?: string;
  colorHex: string;
  logoUrl?: string;
  captainName?: string;
  facultyAdvisor?: string;
  description?: string;
  published: boolean;
  status: TeamStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentPrivate {
  id: string;
  admissionNumber: string;
  name: string;
  department: string;
  course?: string;
  year: string;
  phone?: string;
  email?: string;
  teamId: string;
  uid?: string;
  overrideLimits: boolean;
  overrideMaxIndividual: number;
  overrideMaxGroup: number;
  overrideMaxOffStageIndividual?: number;
  overrideMaxOffStageGroup?: number;
  overrideMaxOnStageIndividual?: number;
  overrideMaxOnStageGroup?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentPublic {
  id: string;
  admissionNumber: string;
  name: string;
  department: string;
  course?: string;
  year: string;
  teamId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Programme {
  id: string;
  name: string;
  category: ProgrammeCategory;
  stageCategory?: StageCategory;
  artForm: string;
  maxParticipants: number;
  dateTime: string;
  venue: string;
  rules: string;
  registrationOpen: boolean;
  assignedTeamIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Registration {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  department: string;
  teamId: string;
  programmeId: string;
  programmeName: string;
  programmeCategory: ProgrammeCategory;
  stageCategory?: StageCategory;
  groupName?: string;
  status: RegistrationStatus;
  registeredByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProgrammeResult {
  id: string;
  programmeId: string;
  programmeName: string;
  programmeCategory: ProgrammeCategory;
  published: boolean;
  firstStudentId?: string;
  firstName?: string;
  firstTeamId?: string;
  firstMarks: number;
  secondStudentId?: string;
  secondName?: string;
  secondTeamId?: string;
  secondMarks: number;
  thirdStudentId?: string;
  thirdName?: string;
  thirdTeamId?: string;
  thirdMarks: number;
  specialAwardTitle?: string;
  specialAwardName?: string;
  specialAwardTeamId?: string;
  specialAwardMarks: number;
  participationMarks: number;
  participantIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamPointLog {
  id: string;
  teamId: string;
  type: 'bonus' | 'deduction';
  points: number;
  reason: string;
  actorUid: string;
  actorEmail: string;
  createdAt?: unknown;
}

export interface FestivalSettings {
  id: string;
  collegeName: string;
  festivalName: string;
  academicYear: string;
  tagline?: string;
  venue?: string;
  dates?: string;
  indFirstMarks: number;
  indSecondMarks: number;
  indThirdMarks: number;
  grpFirstMarks: number;
  grpSecondMarks: number;
  grpThirdMarks: number;
  participationMarks: number;
  maxIndividualPerStudent: number;
  maxGroupPerStudent: number;
  maxOffStageIndividual?: number;
  maxOffStageGroup?: number;
  maxOnStageIndividual?: number;
  maxOnStageGroup?: number;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  actorUid: string;
  actorEmail: string;
  createdAt?: unknown;
}

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  admissionNumber?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamLeader {
  uid: string;
  email: string;
  name: string;
  teamId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamStanding {
  team: Team;
  firstPrizePoints: number;
  secondPrizePoints: number;
  thirdPrizePoints: number;
  specialAndParticipationPoints: number;
  bonusPoints: number;
  deductedPoints: number;
  totalPoints: number;
  firstCount: number;
  secondCount: number;
  thirdCount: number;
  memberCount: number;
  participationCount: number;
  rank: number;
}

export interface IndividualChampion {
  student: StudentPublic;
  teamName: string;
  teamColor: string;
  totalPoints: number;
  firstCount: number;
  secondCount: number;
  thirdCount: number;
  resultsSummary: Array<{
    programmeId: string;
    programmeName: string;
    position: '1st' | '2nd' | '3rd' | 'Participation';
    marks: number;
  }>;
  rank: number;
}

export const DEFAULT_SETTINGS: FestivalSettings = {
  id: 'festival',
  collegeName: 'Najath College of Science and Technology',
  festivalName: 'Annual Arts Festival',
  academicYear: '2026–27',
  tagline: 'Celebrating Creativity, Rhythm, Literature & Stagecraft Across Five Houses',
  venue: 'Najath Main Auditorium & Campus Stages',
  dates: 'December 18 – 20, 2026',
  indFirstMarks: 5,
  indSecondMarks: 3,
  indThirdMarks: 1,
  grpFirstMarks: 10,
  grpSecondMarks: 6,
  grpThirdMarks: 3,
  participationMarks: 1,
  maxIndividualPerStudent: 3,
  maxGroupPerStudent: 1,
  maxOffStageIndividual: 3,
  maxOffStageGroup: 1,
  maxOnStageIndividual: 3,
  maxOnStageGroup: 1,
};
