/** Shared form validation used by both server routes and client components. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function emailProblem(email: string): string | null {
  if (!email.trim()) return "Enter your email address.";
  if (!EMAIL_PATTERN.test(email.trim())) return "Enter a valid email address.";
  return null;
}

/** Ghana mobile numbers only: 0XXXXXXXXX or +233XXXXXXXXX. */
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  if (/^\+233\d{9}$/.test(digits)) return `0${digits.slice(4)}`;
  if (/^0\d{9}$/.test(digits)) return digits;
  if (/^233\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  return null;
}

export function nameProblem(name: string): string | null {
  if (name.trim().length < 3) return "Enter your full name.";
  if (!/\s/.test(name.trim())) return "Enter both your first and last name.";
  if (name.trim().length > 120) return "Use a shorter name.";
  return null;
}

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Use at least 8 characters.";
  if (!/[a-zA-Z]/.test(password)) return "Include at least one letter.";
  if (!/[0-9]/.test(password)) return "Include at least one number.";
  return null;
}

/** Display helper: 0244123456 -> 024 412 3456 */
export function formatPhone(phone: string): string {
  return phone.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");
}
