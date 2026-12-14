import {
  normalizeBdPhone,
  sanitizePhoneInput,
  validateAddress,
  validateEmail,
  validateFullName,
  validateLogin,
  validateLoginId,
  validateNewPassword,
  validateRegistration,
} from './customer-validation.util';

describe('normalizeBdPhone', () => {
  it('accepts local and international forms and stores 01XXXXXXXXX', () => {
    expect(normalizeBdPhone('01712345678')).toBe('01712345678');
    expect(normalizeBdPhone('+8801712345678')).toBe('01712345678');
    expect(normalizeBdPhone('8801712345678')).toBe('01712345678');
    expect(normalizeBdPhone('017-1234 5678')).toBe('01712345678');
    expect(normalizeBdPhone('০১৭১২৩৪৫৬৭৮')).toBe('01712345678');
  });

  it('rejects numbers that are not Bangladeshi mobiles', () => {
    expect(normalizeBdPhone('01212345678')).toBeNull(); // 012 is not a mobile prefix
    expect(normalizeBdPhone('0171234567')).toBeNull(); // too short
    expect(normalizeBdPhone('017123456789')).toBeNull(); // too long
    expect(normalizeBdPhone('abc')).toBeNull();
  });
});

describe('sanitizePhoneInput', () => {
  it('keeps digits only and caps the length', () => {
    expect(sanitizePhoneInput('017a1234-5678999')).toBe('01712345678');
    expect(sanitizePhoneInput('+880 1712 345678')).toBe('+8801712345678');
    expect(sanitizePhoneInput('০১৭১২-৩৪৫৬৭৮')).toBe('01712345678');
  });
});

describe('field validators', () => {
  it('checks names', () => {
    expect(validateFullName('Rahim Uddin')).toBeNull();
    expect(validateFullName("O'Neil-Khan")).toBeNull();
    expect(validateFullName('রহিম উদ্দিন')).toBeNull();
    expect(validateFullName('')).toMatch(/enter your full name/);
    expect(validateFullName('A')).toMatch(/at least 2/);
    expect(validateFullName('Rahim123')).toMatch(/letters/);
    expect(validateFullName('-Rahim')).toMatch(/letters/);
    expect(validateFullName('Mohammad Abdullah Al Mamun Chowdhury')).toBeNull();
    expect(validateFullName('A'.repeat(51))).toMatch(/50/);
  });

  it('checks emails, optional unless required', () => {
    expect(validateEmail('')).toBeNull();
    expect(validateEmail('', { required: true })).not.toBeNull();
    expect(validateEmail('name@mail.co')).toBeNull();
    expect(validateEmail('name@mail')).not.toBeNull();
    expect(validateEmail('name@@mail.com')).not.toBeNull();
    expect(validateEmail('name@mail.c')).not.toBeNull();
  });

  it('asks for a detailed address', () => {
    expect(validateAddress('Road 5, Mirpur 10, Dhaka')).toBeNull();
    expect(validateAddress('Dhaka')).toMatch(/more detail/);
    expect(validateAddress('   ')).toMatch(/enter your delivery address/);
  });

  it('requires a reasonably strong new password', () => {
    expect(validateNewPassword('melo1234')).toBeNull();
    expect(validateNewPassword('short1')).toMatch(/at least 8/);
    expect(validateNewPassword('onlyletters')).toMatch(/letter and one number/);
    expect(validateNewPassword('12345678')).toMatch(/letter and one number/);
    expect(validateNewPassword(' melo1234')).toMatch(/space/);
    expect(validateNewPassword('a1'.repeat(33))).toMatch(/64/);
  });

  it('accepts a phone or an email as the sign-in id', () => {
    expect(validateLoginId('01712345678')).toBeNull();
    expect(validateLoginId('customer@melo.com')).toBeNull();
    expect(validateLoginId('0171')).not.toBeNull();
    expect(validateLoginId('')).not.toBeNull();
  });
});

describe('form validation', () => {
  it('reports every problem in a registration at once', () => {
    const errors = validateRegistration({ fullName: '', phone: '123', password: 'abc', email: 'x', address: '' });
    expect(Object.keys(errors).sort()).toEqual(['address', 'email', 'fullName', 'password', 'phone']);
  });

  it('passes a valid registration', () => {
    expect(
      validateRegistration({
        fullName: 'Rahim Uddin',
        phone: '01712345678',
        password: 'secret123',
        address: 'Road 5, Mirpur 10, Dhaka',
      })
    ).toEqual({});
  });

  it('does not apply new-password rules at sign-in, so older accounts still work', () => {
    expect(validateLogin({ identifier: '01712345678', password: 'abc' })).toEqual({});
    expect(validateLogin({ identifier: '01712345678', password: '' })).toHaveProperty('password');
  });
});
