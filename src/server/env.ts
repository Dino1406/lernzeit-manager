export const env = {
  timeZone: process.env.APP_TIMEZONE || "Europe/Berlin",
  allowedDomains: (process.env.ALLOWED_EMAIL_DOMAINS ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
  cronSecret: process.env.CRON_SECRET ?? "",
};
