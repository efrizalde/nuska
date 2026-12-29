import { describe, expect, it } from "vitest";
import { timeLeft } from "../../src/lib/time-left";

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

describe("time left before expiry", () => {
  it.each([
    [30 * DAY, "30 days"],
    [6 * DAY + 4 * HOUR + 59 * MINUTE, "6 days 4 hours"],
    [DAY + 5 * MINUTE, "1 day"],
    [DAY, "1 day"],
    [DAY - SECOND, "23 hours 59 minutes"],
    [HOUR + MINUTE, "1 hour 1 minute"],
    [HOUR - SECOND, "59 minutes 59 seconds"],
    [MINUTE, "1 minute"],
    [SECOND, "1 second"],
    [1, "1 second"],
  ])("formats %i ms", (value, expected) => expect(timeLeft(value)).toBe(expected));

  it("ends exactly at the deadline, matching the server's expiry check", () => {
    expect(timeLeft(0)).toBeNull();
    expect(timeLeft(-DAY)).toBeNull();
  });
});
