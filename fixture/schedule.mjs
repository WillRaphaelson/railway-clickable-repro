export function listHandoffs(entries, date, zone, variant) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return entries.filter(({ at }) => {
    const calendarDate = variant === "bug"
      ? at.slice(0, 10)
      : formatter.format(new Date(at));
    return calendarDate === date;
  });
}

export function reportOutcome(repro, variant, zone = repro.zone, date = repro.date) {
  const entries = listHandoffs(repro.entries, date, zone, variant);
  const present = entries.some(({ id }) => id === repro.expectedId);
  return { entries, present, zone };
}
