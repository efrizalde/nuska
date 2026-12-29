const units = [["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]] as const;

/** Two largest units of the time left, or null once the deadline has passed. */
export function timeLeft(milliseconds: number): string | null {
  if (milliseconds <= 0) return null;
  let seconds = Math.ceil(milliseconds / 1000);
  const first = units.findIndex(([, size]) => seconds >= size);
  return units.slice(first, first + 2).flatMap(([name, size]) => {
    const count = Math.floor(seconds / size);
    seconds %= size;
    return count ? [`${count} ${name}${count === 1 ? "" : "s"}`] : [];
  }).join(" ");
}
