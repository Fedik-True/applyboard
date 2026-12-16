import type { Application, Day, NextStep } from "../types";
import { addDays } from "./dates";

/*
 * Planned steps as calendar events (RFC 5545), so the phone can ring before an interview even
 * when the app is closed.
 */

export interface CalendarStep {
  app: Pick<Application, "id" | "company" | "role" | "location" | "contact" | "url">;
  step: NextStep;
}

const escape = (text: string) => text.replace(/[;,\\]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");
const compact = (day: Day) => day.replace(/-/g, "");

/** A line may hold 75 bytes; longer ones continue on the next line after a space. Never splits a character. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let out = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      out += "\r\n ";
      bytes = 1;
    }
    out += char;
    bytes += size;
  }
  return out;
}

function event({ app, step }: CalendarStep, now: Date): string[] {
  const title = `${step.what} · ${app.company}`;
  const description = [app.role, app.contact, app.url].filter(Boolean).join("\n");
  const start = compact(step.date);
  let when: string[];
  if (step.time) {
    const [hours, minutes] = step.time.split(":");
    // no time zone on purpose: 10:00 means 10:00 on the clock where you are
    when = [`DTSTART:${start}T${hours}${minutes}00`, "DURATION:PT1H"];
  } else {
    when = [`DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${compact(addDays(step.date, 1))}`];
  }
  return [
    "BEGIN:VEVENT",
    // the same card always gives the same event, so exporting again updates it instead of adding a copy
    `UID:${app.id}@applyboard`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    ...when,
    `SUMMARY:${escape(title)}`,
    ...(app.location ? [`LOCATION:${escape(app.location)}`] : []),
    `DESCRIPTION:${escape(description)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escape(title)}`,
    // an hour ahead, or at nine in the morning for something without a time
    step.time ? "TRIGGER:-PT1H" : "TRIGGER:PT9H",
    "END:VALARM",
    "END:VEVENT",
  ];
}

export function toIcs(steps: CalendarStep[], now: Date = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//applyboard//applyboard//EN",
    "CALSCALE:GREGORIAN",
    ...steps.flatMap((s) => event(s, now)),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Every step from today on. */
export function plannedSteps(apps: Application[], now: Day): CalendarStep[] {
  return apps.flatMap((app) => (app.nextStep && app.nextStep.date >= now ? [{ app, step: app.nextStep }] : []));
}
