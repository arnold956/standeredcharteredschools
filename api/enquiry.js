const nodemailer = require("nodemailer");

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 5;
const requests = new Map();

function reply(res, status, body) {
  res.status(status).json(body);
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return reply(res, 405, { error: "Method not allowed." });
  }

  const origin = req.headers.origin;
  const allowed = new Set([
    "https://charteredschoolsusa.org",
    "https://www.charteredschoolsusa.org"
  ]);
  if (origin && !allowed.has(origin)) {
    return reply(res, 403, { error: "This website is not allowed to submit enquiries." });
  }

  const ip = (req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
  const now = Date.now();
  const recent = (requests.get(ip) || []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) {
    return reply(res, 429, { error: "Too many enquiries. Please try again in a few minutes." });
  }
  recent.push(now);
  requests.set(ip, recent);

  const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
  const { fullName, email, audience, subject, message, website } = body;

  // Honeypot: silently accept automated submissions without sending email.
  if (website) return reply(res, 200, { ok: true });

  const clean = (value, max) => String(value || "").trim().slice(0, max);
  const name = clean(fullName, 120);
  const sender = clean(email, 254);
  const category = clean(audience, 100);
  const topic = clean(subject, 180) || "General enquiry";
  const details = clean(message, 5000);

  if (!name || !details || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender) || !category) {
    return reply(res, 400, { error: "Please complete all required fields with a valid email address." });
  }

  const user = process.env.ZOHO_EMAIL;
  const password = process.env.ZOHO_APP_PASSWORD;
  const host = process.env.ZOHO_SMTP_HOST || "smtp.zoho.com";
  const recipient = process.env.ENQUIRY_TO || "info@charteredschoolsusa.org";
  if (!user || !password) {
    return reply(res, 503, { error: "The enquiry email service is not configured yet. Please email info@charteredschoolsusa.org directly." });
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: 465,
      secure: true,
      auth: { user, pass: password },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000
    });

    await transporter.sendMail({
      from: { name: "Chartered Schools USA Website", address: user },
      to: recipient,
      replyTo: { name, address: sender },
      subject: "Website enquiry: " + topic,
      text: [
        "New enquiry from Chartered Schools USA",
        "",
        "Name: " + name,
        "Email: " + sender,
        "Enquirer type: " + category,
        "Area of interest: " + topic,
        "",
        "Message:",
        details
      ].join("\n")
    });
    return reply(res, 200, { ok: true, message: "Thank you. Your enquiry has been sent to our team." });
  } catch (error) {
    console.error("Zoho enquiry delivery failed:", error && error.message);
    return reply(res, 502, { error: "We could not send your enquiry right now. Please email info@charteredschoolsusa.org directly." });
  }
};
