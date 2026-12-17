/** A calendar file for phones that don't use Google Calendar: noon every day, with an alert. */
export async function GET(req: Request) {
  const url = new URL(req.url).origin;
  const d = new Date(Date.now() + 864e5).toISOString().slice(0, 10).replaceAll("-", "");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//One Kick//EN", "BEGIN:VEVENT", "UID:daily@onekick", `DTSTAMP:${d}T000000Z`, `DTSTART:${d}T120000`, `DTEND:${d}T120500`, "RRULE:FREQ=DAILY", "SUMMARY:Take today's One Kick", `URL:${url}`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Take today's One Kick", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  return new Response(ics, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="onekick.ics"' } });
}
