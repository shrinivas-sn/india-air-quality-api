export const SITE_NAME = 'India Air Quality API';
export const DEFAULT_SITE_URL = 'https://india-air-quality-api.vercel.app';
export const CONTACT_NOTE = 'CPCB CAAQMS data sourced from data.gov.in under GODL-India';
export const DISPLAY_UPDATED = '03 Dec 2026';

export const AQI_CATEGORIES = [
  { name: 'Good', range: '0-50', color: '#146C43', bg: '#E6F4EC', fg: '#0F5132' },
  { name: 'Satisfactory', range: '51-100', color: '#3D6B12', bg: '#EAF4DF', fg: '#2E520C' },
  { name: 'Moderately polluted', range: '101-200', color: '#9A5B00', bg: '#FEF3DC', fg: '#7A4600' },
  { name: 'Poor', range: '201-300', color: '#C2410C', bg: '#FFEDD5', fg: '#9A3412' },
  { name: 'Very poor', range: '301-400', color: '#B91C1C', bg: '#FEE2E2', fg: '#991B1B' },
  { name: 'Severe', range: '401-500', color: '#6B1229', bg: '#FBE8ED', fg: '#5C0F23' },
];
