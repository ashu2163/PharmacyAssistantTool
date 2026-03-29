/** Calendar-day comparison in local timezone for shelf-life display. */
export function isExpired(expiryDate: Date | string): boolean {
  const e = new Date(expiryDate);
  const today = new Date();
  e.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return e < today;
}

/** Not yet expired, but within the next N calendar days. */
export function isExpiringSoon(
  expiryDate: Date | string,
  withinDays = 30,
): boolean {
  if (isExpired(expiryDate)) return false;
  const e = new Date(expiryDate);
  e.setHours(0, 0, 0, 0);
  const limit = new Date();
  limit.setHours(0, 0, 0, 0);
  limit.setDate(limit.getDate() + withinDays);
  return e <= limit;
}
