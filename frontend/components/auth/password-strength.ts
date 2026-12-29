export interface PasswordRuleResult {
  id: string;
  label: string;
  passed: boolean;
}

export interface PasswordStrengthState {
  rules: PasswordRuleResult[];
  passedCount: number;
  percent: 0 | 25 | 50 | 75 | 100;
  isValid: boolean;
}

const PASSWORD_RULES = [
  {
    id: "length",
    label: "Minimal 8 karakter",
    test: (value: string) => value.length >= 8,
  },
  {
    id: "uppercase",
    label: "Huruf besar (A–Z)",
    test: (value: string) => /[A-Z]/.test(value),
  },
  {
    id: "number",
    label: "Angka (0–9)",
    test: (value: string) => /[0-9]/.test(value),
  },
  {
    id: "special",
    label: "Simbol (!@#$%^&*)",
    test: (value: string) => /[^A-Za-z0-9]/.test(value),
  },
] as const;

export function evaluatePasswordStrength(password: string): PasswordStrengthState {
  const rules = PASSWORD_RULES.map((rule) => ({
    id: rule.id,
    label: rule.label,
    passed: rule.test(password),
  }));

  const passedCount = rules.filter((rule) => rule.passed).length;
  const percent = (passedCount * 25) as 0 | 25 | 50 | 75 | 100;

  return {
    rules,
    passedCount,
    percent,
    isValid: passedCount === rules.length,
  };
}
