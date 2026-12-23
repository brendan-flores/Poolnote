/**
 * Transactional signup-OTP email adapter.
 *
 * Defaults to a Resend-compatible JSON POST (POST {api}/emails with a
 * Bearer API key and { from, to, subject, text } payload). To swap
 * providers, edit ONLY this file — route handlers call
 * sendSignupOtpEmail() and nothing else.
 *
 * Never logs the OTP code or the API key.
 */

export class SignupEmailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SignupEmailError";
  }
}

const DEFAULT_API_URL = "https://api.resend.com/emails";

export async function sendSignupOtpEmail(args: {
  to: string;
  code: string;
  expiresMinutes: number;
}): Promise<void> {
  if (typeof window !== "undefined") {
    throw new SignupEmailError("sendSignupOtpEmail is server-only.");
  }
  const apiKey = process.env.SIGNUP_EMAIL_API_KEY;
  const from = process.env.SIGNUP_EMAIL_FROM;
  if (!apiKey || !from) {
    throw new SignupEmailError("Signup email is not configured.");
  }
  const url = process.env.SIGNUP_EMAIL_API_URL ?? DEFAULT_API_URL;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [args.to],
        subject: "Your Poolnote verification code",
        text: `Your Poolnote verification code is ${args.code}. It expires in ${args.expiresMinutes} minutes. If you didn't request this, you can ignore this email.`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new SignupEmailError("Email provider request failed.");
  }

  if (!res.ok) {
    throw new SignupEmailError(`Email provider returned HTTP ${res.status}.`);
  }
}
