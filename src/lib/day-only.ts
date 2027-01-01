// Client-safe wording for events that have a date but no start time (see src/lib/all-day.ts).
export const dayOnlyLabel = (e: { timeNotGiven?: boolean }) => (e.timeNotGiven ? "Time not given" : "All day");
