import { describe, expect, it } from 'vitest';
import { personalIn } from './personal.js';

describe('personalIn', () => {
  it('finds an email address once it is whole', () => {
    expect(personalIn('My email is sam@example.com.')).toBe('email');
    expect(personalIn('My email is sam@exa')).toBeNull();
    expect(personalIn('Mention @sam in the app')).toBeNull();
  });

  it('finds a wallet address, with or without spaces, and an IBAN', () => {
    expect(personalIn('Sent from NQ07 0000 0000 0000 0000 0000 0000 0000 0000')).toBe('wallet');
    expect(personalIn('to NQ0700000000000000000000000000000000')).toBe('wallet');
    expect(personalIn('Paid from NL91 ABNA 0417 1643 00')).toBe('wallet');
  });

  it('finds a phone number', () => {
    expect(personalIn('Call me on +31 6 12345678')).toBe('phone');
    expect(personalIn('call 06-12345678 please')).toBe('phone');
    expect(personalIn('My number: 0612345678')).toBe('phone');
  });

  it('finds an order or account number', () => {
    expect(personalIn('I paid order #4821 but it still says unpaid')).toBe('number');
    expect(personalIn('Invoice no. INV-20931 is wrong')).toBe('number');
    expect(personalIn('reference 12345678 failed')).toBe('number');
    expect(personalIn('It charged me twice: 98127734')).toBe('number');
  });

  it('leaves ordinary feedback alone', () => {
    for (const text of [
      'Dark mode please',
      'Crashes on version 1.4.2 since yesterday',
      'It costs 12.50 instead of 10.00',
      'Since 2026 the list is slow on 3 of my 4 phones',
      'The send button is cut off on small phones.',
      'Order the list by date',
      'Prices showed in the wrong currency on 03-12-2026',
      'It stopped on 03-12-2026 10:30 and again at 11:15',
      'XR12 when this lags',
      'Version 0.6.0 broke it',
    ]) {
      expect(personalIn(text), text).toBeNull();
    }
  });
});
