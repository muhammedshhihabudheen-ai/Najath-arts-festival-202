import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  FestivalSettings,
  IndividualChampion,
  ProgrammeResult,
  Team,
  TeamStanding,
} from '../types/festival';

export function exportTabulationToPDF(params: {
  settings: FestivalSettings;
  teamStandings: TeamStanding[];
  results: ProgrammeResult[];
  champions: IndividualChampion[];
  teams: Team[];
}): void {
  const { settings, teamStandings, results, champions, teams } = params;
  const teamName = (id?: string) =>
    teams.find((t) => t.id === id)?.name || id || '—';

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(settings.collegeName, 40, 44);

  doc.setFontSize(12);
  doc.setTextColor(79, 70, 229);
  doc.text(
    `${settings.festivalName} (${settings.academicYear}) — Official Tabulation`,
    40,
    64,
  );

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated on ${new Date().toLocaleString()}`, 40, 80);

  // Section A: Team-wise Tabulation
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Team-Wise Standings', 40, 106);

  autoTable(doc, {
    startY: 114,
    head: [
      ['Rank', 'Team', '1st Pts', '2nd Pts', '3rd Pts', 'Other', 'Bonus', 'Deduct', 'Total'],
    ],
    body: teamStandings.map((t) => [
      `#${t.rank}`,
      t.team.name,
      t.firstPrizePoints,
      t.secondPrizePoints,
      t.thirdPrizePoints,
      t.specialAndParticipationPoints,
      t.bonusPoints,
      t.deductedPoints,
      t.totalPoints,
    ]),
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [30, 41, 59] },
  });

  const afterTeamsY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 260) + 24;

  // Section B: Programme-wise Tabulation
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Programme-Wise Results & Marks', 40, afterTeamsY);

  autoTable(doc, {
    startY: afterTeamsY + 8,
    head: [['Programme', 'Cat.', '1st Position', '2nd Position', '3rd Position', 'Status']],
    body: results.map((r) => [
      r.programmeName,
      r.programmeCategory === 'individual' ? 'Ind.' : 'Grp.',
      r.firstName
        ? `${r.firstName} (${teamName(r.firstTeamId)}) · ${r.firstMarks}`
        : '—',
      r.secondName
        ? `${r.secondName} (${teamName(r.secondTeamId)}) · ${r.secondMarks}`
        : '—',
      r.thirdName
        ? `${r.thirdName} (${teamName(r.thirdTeamId)}) · ${r.thirdMarks}`
        : '—',
      r.published ? 'Published' : 'Draft',
    ]),
    styles: { fontSize: 8, cellPadding: 5 },
    headStyles: { fillColor: [79, 70, 229] },
  });

  const afterProgrammesY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 480) + 24;

  if (afterProgrammesY > 720) {
    doc.addPage();
    doc.setFontSize(11);
    doc.text('3. Individual Championship Standings', 40, 44);
    autoTable(doc, {
      startY: 54,
      head: [['Rank', 'Student', 'Admission No.', 'Team', '1st', '2nd', '3rd', 'Points']],
      body: champions.slice(0, 25).map((c) => [
        `#${c.rank}`,
        c.student.name,
        c.student.admissionNumber,
        c.teamName,
        c.firstCount,
        c.secondCount,
        c.thirdCount,
        c.totalPoints,
      ]),
      styles: { fontSize: 8.5, cellPadding: 5 },
      headStyles: { fillColor: [5, 150, 105] },
    });
  } else {
    doc.setFontSize(11);
    doc.text('3. Individual Championship Standings', 40, afterProgrammesY);
    autoTable(doc, {
      startY: afterProgrammesY + 8,
      head: [['Rank', 'Student', 'Admission No.', 'Team', '1st', '2nd', '3rd', 'Points']],
      body: champions.slice(0, 25).map((c) => [
        `#${c.rank}`,
        c.student.name,
        c.student.admissionNumber,
        c.teamName,
        c.firstCount,
        c.secondCount,
        c.thirdCount,
        c.totalPoints,
      ]),
      styles: { fontSize: 8.5, cellPadding: 5 },
      headStyles: { fillColor: [5, 150, 105] },
    });
  }

  doc.save('najath-arts-festival-tabulation.pdf');
}

export function exportTabulationToExcel(params: {
  teamStandings: TeamStanding[];
  results: ProgrammeResult[];
  champions: IndividualChampion[];
  teams: Team[];
}): void {
  const { teamStandings, results, champions, teams } = params;
  const teamName = (id?: string) =>
    teams.find((t) => t.id === id)?.name || id || '—';

  const workbook = XLSX.utils.book_new();

  const teamRows = teamStandings.map((t) => ({
    Rank: t.rank,
    Team: t.team.name,
    '1st Prize Points': t.firstPrizePoints,
    '2nd Prize Points': t.secondPrizePoints,
    '3rd Prize Points': t.thirdPrizePoints,
    'Special & Participation Points': t.specialAndParticipationPoints,
    'Bonus Points': t.bonusPoints,
    'Deducted Points': t.deductedPoints,
    'Total Points': t.totalPoints,
    Members: t.memberCount,
    Participations: t.participationCount,
  }));
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(teamRows),
    'Team Tabulation',
  );

  const programmeRows = results.map((r) => ({
    Programme: r.programmeName,
    Category: r.programmeCategory,
    '1st Position': r.firstName || '—',
    '1st Team': teamName(r.firstTeamId),
    '1st Marks': r.firstMarks,
    '2nd Position': r.secondName || '—',
    '2nd Team': teamName(r.secondTeamId),
    '2nd Marks': r.secondMarks,
    '3rd Position': r.thirdName || '—',
    '3rd Team': teamName(r.thirdTeamId),
    '3rd Marks': r.thirdMarks,
    'Special Award': r.specialAwardName
      ? `${r.specialAwardTitle || 'Special'}: ${r.specialAwardName}`
      : '—',
    'Special Marks': r.specialAwardMarks,
    Status: r.published ? 'Published' : 'Draft',
  }));
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(programmeRows),
    'Programme Tabulation',
  );

  const individualRows = champions.map((c) => ({
    Rank: c.rank,
    Student: c.student.name,
    'Admission Number': c.student.admissionNumber,
    Department: c.student.department,
    Team: c.teamName,
    '1st Prizes': c.firstCount,
    '2nd Prizes': c.secondCount,
    '3rd Prizes': c.thirdCount,
    'Total Points': c.totalPoints,
    'Results Breakdown': c.resultsSummary
      .map((item) => `${item.programmeName} (${item.position}: ${item.marks})`)
      .join('; '),
  }));
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(individualRows),
    'Individual Tabulation',
  );

  XLSX.writeFile(workbook, 'najath-arts-festival-tabulation.xlsx');
}
