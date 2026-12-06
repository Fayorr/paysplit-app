import type { ExpectedPayday } from "@paysplit/contracts/salary-preferences";

const nigeriaCalendar = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function paydayInMonth(year: number, monthIndex: number, dayOfMonth: number) {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return Date.UTC(year, monthIndex, Math.min(dayOfMonth, lastDay));
}

export function projectPayday(dayOfMonth: number, now: Date): ExpectedPayday {
  const parts = nigeriaCalendar.formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const monthIndex = Number(parts.find((part) => part.type === "month")?.value) - 1;
  const day = Number(parts.find((part) => part.type === "day")?.value);
  const today = Date.UTC(year, monthIndex, day);
  const currentPayday = paydayInMonth(year, monthIndex, dayOfMonth);
  const nextPayday = today <= currentPayday ? currentPayday : paydayInMonth(year, monthIndex + 1, dayOfMonth);

  return {
    dayOfMonth,
    nextDate: new Date(nextPayday).toISOString().slice(0, 10),
    currentMonthPaydayReached: today >= currentPayday,
  };
}
