export type PasswordCheck = {
  id: string;
  label: string;
  pass: boolean;
};

export type PasswordValidation = {
  valid: boolean;
  errors: string[];
  checks: PasswordCheck[];
};

const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "12345678",
  "123456789",
  "qwerty12",
  "qwerty123",
  "admin123",
  "welcome1",
  "letmein1",
  "pfe12345",
  "etudiant",
]);

const WEAK_WORDS = [
  "password",
  "welcome",
  "admin",
  "student",
  "teacher",
  "login",
  "qwerty",
  "azerty",
  "abcdef",
  "iloveyou",
  "monkey",
  "dragon",
  "master",
  "sunshine",
  "princess",
  "football",
  "baseball",
];

const KEYBOARD_SEQUENCES = [
  "qwerty",
  "qwertz",
  "azerty",
  "asdfgh",
  "zxcvbn",
  "1234567890",
  "0987654321",
];

const SYMBOL_RE = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/;

function norm(s: string) {
  return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function hasSequentialRun(value: string, minLen = 4): boolean {
  const s = value.toLowerCase();
  for (let i = 0; i <= s.length - minLen; i++) {
    const chunk = s.slice(i, i + minLen);
    if (/^\d+$/.test(chunk)) {
      const nums = chunk.split("").map(Number);
      const asc = nums.every((n, j) => j === 0 || n - nums[j - 1] === 1);
      const desc = nums.every((n, j) => j === 0 || nums[j - 1] - n === 1);
      if (asc || desc) return true;
    } else if (/^[a-z]+$/.test(chunk)) {
      const ords = chunk.split("").map((c) => c.charCodeAt(0));
      const asc = ords.every((n, j) => j === 0 || n - ords[j - 1] === 1);
      const desc = ords.every((n, j) => j === 0 || ords[j - 1] - n === 1);
      if (asc || desc) return true;
    }
  }
  return false;
}

function containsWeakWord(pwdLower: string): boolean {
  if (COMMON_PASSWORDS.has(pwdLower)) return true;
  return WEAK_WORDS.some((w) => w.length >= 4 && pwdLower.includes(w));
}

function containsKeyboardSequence(pwdLower: string): boolean {
  return KEYBOARD_SEQUENCES.some((seq) => pwdLower.includes(seq));
}

function containsPersonalHint(pwd: string, hints: { name?: string; email?: string }): boolean {
  const pwdLower = norm(pwd);
  const name = norm(hints.name || "");
  if (name.length >= 3 && pwdLower.includes(name.replace(/\s+/g, ""))) return true;
  for (const part of name.split(/\s+/).filter((p) => p.length >= 3)) {
    if (pwdLower.includes(part)) return true;
  }
  const emailLocal = norm((hints.email || "").split("@")[0] || "");
  if (emailLocal.length >= 3 && pwdLower.includes(emailLocal)) return true;
  return false;
}

function looksLikeBirthday(pwd: string): boolean {
  if (/(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/.test(pwd)) return true;
  if (/(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])(19|20)\d{2}/.test(pwd)) return true;
  if (/^(19|20)\d{2}$/.test(pwd)) return true;
  return false;
}

export function validatePasswordPolicy(
  password: string,
  hints: { name?: string; email?: string } = {}
): PasswordValidation {
  const pwd = password || "";
  const pwdLower = norm(pwd);

  const checks: PasswordCheck[] = [
    { id: "length", label: "At least 8 characters", pass: pwd.length >= 8 },
    { id: "upper", label: "One uppercase letter (A–Z)", pass: /[A-Z]/.test(pwd) },
    { id: "lower", label: "One lowercase letter (a–z)", pass: /[a-z]/.test(pwd) },
    { id: "number", label: "One number (0–9)", pass: /\d/.test(pwd) },
    { id: "symbol", label: "One special character (! @ # $ & …)", pass: SYMBOL_RE.test(pwd) },
  ];

  const predictable =
    containsWeakWord(pwdLower) ||
    containsKeyboardSequence(pwdLower) ||
    hasSequentialRun(pwd) ||
    looksLikeBirthday(pwd) ||
    containsPersonalHint(pwd, hints);

  checks.push({
    id: "unpredictable",
    label: "Not a common word, name, birthday, or sequence (1234, qwerty…)",
    pass: !predictable,
  });

  const errors = checks.filter((c) => !c.pass).map((c) => c.label);
  return { valid: errors.length === 0, errors, checks };
}

export function passwordStrengthScore(checks: PasswordCheck[]): number {
  const core = checks.filter((c) => c.id !== "unpredictable");
  const passed = core.filter((c) => c.pass).length;
  const unpredictable = checks.find((c) => c.id === "unpredictable")?.pass;
  let score = Math.round((passed / core.length) * 4);
  if (unpredictable && score < 4) score += 1;
  return Math.min(score, 4);
}
