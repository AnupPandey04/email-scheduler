// Accept one address, never a comma-separated list of recipients.
export function isEmail(value: string): boolean {
  return value.length <= 255 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
}
