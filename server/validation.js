export const SLOTS = Object.freeze({
  fasting: 'Morning (fasting)',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner'
});
export function today() { return new Date().toISOString().slice(0,10); }
export function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return false;
  const parsed = new Date(date + 'T00:00:00Z');
  return !Number.isNaN(+parsed) && parsed.toISOString().slice(0,10) === date;
}
export function validateReading(input = {}, now = today()) {
  const {date, slot, value} = input ?? {};
  if (!validDate(date)) return 'Please select a valid date.';
  if (date > now) return 'Date cannot be in the future.';
  if (!Object.hasOwn(SLOTS, slot ?? '')) return 'Please select a valid time slot.';
  if (value === undefined || value === null || value === '') return 'Please enter a glucose value.';
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 40 || value > 600) return 'Value must be a whole number between 40 and 600 mg/dL.';
  return null;
}
export function reportRanges(date) {
  if (!validDate(date)) throw new Error('Invalid date');
  const first = date.slice(0,7) + '-01';
  const previousEnd = new Date(first + 'T00:00:00Z');
  previousEnd.setUTCDate(0);
  const end = previousEnd.toISOString().slice(0,10);
  return {daily:[date,date],monthToDate:[first,date],monthly:[end.slice(0,7)+'-01',end]};
}
export function validateCredentials({name,email,password} = {}, signingUp = true) {
  if (signingUp && (typeof name !== 'string' || !name.trim() || name.trim().length > 100)) return 'Enter a name (1–100 characters).';
  if (typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.';
  if (typeof password !== 'string' || !password || (signingUp && (password.length < 8 || Buffer.byteLength(password,'utf8') > 72))) return signingUp ? 'Password must have at least 8 characters and at most 72 bytes.' : 'Enter your password.';
  return null;
}
