export function formatTimestamp(date: Date): string {
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const day = String(date.getDate()).padStart(2, '0');
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const hoursStr = String(hours).padStart(2, '0');
  return `${day} ${month} ${year} ${hoursStr}:${minutes}:${seconds} ${ampm}`;
}

export function addMinutesToTimestamp(timestamp: string, minutes: number): string {
  const parsed = parseTimestamp(timestamp);
  if (!parsed) return timestamp;
  const newDate = new Date(parsed.getTime() + minutes * 60000);
  return formatTimestamp(newDate);
}

export function parseTimestamp(str: string): Date | null {
  const months: Record<string, number> = {
    Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
  };
  const regex = /^(\d{2}) ([A-Za-z]{3}) (\d{4}) (\d{2}):(\d{2}):(\d{2}) (AM|PM)$/;
  const match = str.trim().match(regex);
  if (!match) return null;
  const [, day, monthStr, year, hours, minutes, seconds, ampm] = match;
  const month = months[monthStr];
  if (month === undefined) return null;
  let h = parseInt(hours, 10);
  if (ampm === 'PM' && h !== 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return new Date(
    parseInt(year, 10),
    month,
    parseInt(day, 10),
    h,
    parseInt(minutes, 10),
    parseInt(seconds, 10),
  );
}

export function getDateFolder(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
