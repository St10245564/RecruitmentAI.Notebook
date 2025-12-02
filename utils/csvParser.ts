import { RecruitmentData } from '../types';

export const parseCSV = (csvText: string): RecruitmentData[] => {
  const lines = csvText.trim().split('\n');
  if (lines.length < 2) return [];

  // Detect delimiter based on the first line (header)
  const firstLine = lines[0];
  const separator = firstLine.includes(';') ? ';' : ',';

  const headers = firstLine.split(separator).map(h => h.trim().replace(/^"|"$/g, ''));
  
  const result: RecruitmentData[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    const values = line.split(separator);
    
    // Allow for some leniency in trailing separators or slight malformed lines
    if (values.length < headers.length) continue;

    const obj: any = {};
    headers.forEach((header, index) => {
      let val = (values[index] || '').trim().replace(/^"|"$/g, '');
      // Try to parse numbers
      if (!isNaN(Number(val)) && val !== '') {
        obj[header] = Number(val);
      } else {
        obj[header] = val;
      }
    });
    
    result.push(obj as RecruitmentData);
  }
  
  return result;
};

// Fallback data generator in case CORS blocks the Google Drive fetch
export const generateMockData = (count: number = 50): RecruitmentData[] => {
  const data: RecruitmentData[] = [];
  const genders = ['Male', 'Female', 'Non-binary'];
  const educations = ['Bachelor', 'Master', 'PhD', 'High School'];
  const strategies = [1, 2, 3];

  for (let i = 0; i < count; i++) {
    const hired = Math.random() > 0.7 ? 1 : 0;
    data.push({
      id: `CAND-${1000 + i}`,
      Age: Math.floor(Math.random() * (60 - 22) + 22),
      Gender: Math.random() > 0.5 ? 1 : 0, // Matching the 0/1 gender from new script logic often
      EducationLevel: Math.floor(Math.random() * 4) + 1,
      ExperienceYears: Math.floor(Math.random() * 15),
      InterviewScore: Math.floor(Math.random() * 100),
      SkillScore: Math.floor(Math.random() * 100),
      RecruitmentStrategy: strategies[Math.floor(Math.random() * strategies.length)],
      HiringDecision: hired,
      HiringStatus: hired ? 'Hired' : 'Rejected'
    } as any);
  }
  return data;
};