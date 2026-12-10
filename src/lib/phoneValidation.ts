export interface PhoneValidationResult {
  valid: boolean;
  error: string | null;
  digitCount: number;
}

const INDIAN_PHONE_REGEX = /^\+91[0-9]{10}$/;

/**
 * Enforces +91 prefix and strictly caps subscriber digits at 10 numeric digits.
 * Never allows more than 10 digits after +91.
 */
export function sanitizeIndianPhoneInput(rawValue: string): string {
  const trimmed = rawValue.replace(/\s+/g, '');
  if (!trimmed) return '+91';

  let digitsPart = '';
  if (trimmed.startsWith('+91')) {
    digitsPart = trimmed.slice(3).replace(/[^0-9]/g, '');
  } else if (trimmed.startsWith('91') && trimmed.length > 10) {
    digitsPart = trimmed.slice(2).replace(/[^0-9]/g, '');
  } else if (trimmed.startsWith('+')) {
    const rest = trimmed.slice(1).replace(/[^0-9]/g, '');
    digitsPart = rest.startsWith('91') ? rest.slice(2) : rest;
  } else {
    digitsPart = trimmed.replace(/[^0-9]/g, '');
  }

  return `+91${digitsPart.slice(0, 10)}`;
}

export function validateIndianPhoneNumber(value: string): PhoneValidationResult {
  if (!value || value.trim().length === 0) {
    return {
      valid: false,
      error: 'Phone number is required. Enter +91 followed by 10 numeric digits.',
      digitCount: 0,
    };
  }

  if (!value.startsWith('+91')) {
    return {
      valid: false,
      error: 'Phone number must start with the country code +91.',
      digitCount: 0,
    };
  }

  const subscriberPart = value.slice(3);

  if (/[^0-9]/.test(subscriberPart)) {
    const digitsOnly = subscriberPart.replace(/[^0-9]/g, '');
    return {
      valid: false,
      error:
        'Only numeric digits (0–9) are allowed after +91. No alphabets, spaces, or special characters.',
      digitCount: digitsOnly.length,
    };
  }

  if (subscriberPart.length < 10) {
    return {
      valid: false,
      error: `Enter exactly 10 digits after +91 (${subscriberPart.length}/10 digits entered).`,
      digitCount: subscriberPart.length,
    };
  }

  if (subscriberPart.length > 10) {
    return {
      valid: false,
      error: `Phone number cannot have more than 10 digits after +91 (${subscriberPart.length}/10 digits entered).`,
      digitCount: subscriberPart.length,
    };
  }

  if (!INDIAN_PHONE_REGEX.test(value)) {
    return {
      valid: false,
      error: 'Phone number must start with +91 followed by exactly 10 numeric digits.',
      digitCount: subscriberPart.length,
    };
  }

  return {
    valid: true,
    error: null,
    digitCount: 10,
  };
}

export function normalizeLegacyIndianPhone(value: string): string {
  const compact = value.trim().replace(/[\s-]+/g, '');
  if (INDIAN_PHONE_REGEX.test(compact)) {
    return compact;
  }
  return value;
}
