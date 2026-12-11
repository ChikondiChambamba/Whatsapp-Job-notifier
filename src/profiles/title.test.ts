import { describe, expect, it } from 'vitest';
import { extractTitle } from './title.js';

describe('extractTitle', () => {
  it('reads a POSITION line', () => {
    const text = 'VACANCY ANNOUNCEMENT @ CHOICE PRODUCTS LIMITED\nPOSITION: ASSISTANT ACCOUNTANT\nLocation: Mzuzu';
    expect(extractTitle(text)).toEqual({ title: 'ASSISTANT ACCOUNTANT', labelled: true });
  });

  it('reads a POSITION line after the location', () => {
    const text = 'VACANCY ANNOUNCEMENT @ WOLREC\nLOCATION: Mulanje\nPOSITION: DISTRICT COORDINATORS (2 POSITIONS)';
    expect(extractTitle(text).title).toBe('DISTRICT COORDINATORS (2 POSITIONS)');
  });

  it('ignores WhatsApp formatting around labels', () => {
    const text = '*DRIVER (6 POSITIONS) - UNICEF*\n_Advertised by Yeo_\n_POSITION_: *Driver (6 Positions)*';
    expect(extractTitle(text)).toEqual({ title: 'Driver (6 Positions)', labelled: true });
  });

  it('uses the headline without the company when there is no label', () => {
    expect(extractTitle('*LOGISTICS MIS SPECIALIST AT ABT GLOBAL*\n*Location: Lilongwe*').title).toBe(
      'LOGISTICS MIS SPECIALIST',
    );
    expect(extractTitle('*MARKETING OFFICER - KELSON AIR CONDITIONING AND TECHNOLOGIES*\nmore').title).toBe(
      'MARKETING OFFICER',
    );
    expect(extractTitle('*DRIVER @ XYZ CIVIL ENGINEERING LTD*').title).toBe('DRIVER');
  });

  it('skips generic announcement lines', () => {
    const text = 'VACANCY ANNOUNCEMENT@\nADMASH CONSULTING SERVICES\nSome description';
    expect(extractTitle(text).title).toBe('ADMASH CONSULTING SERVICES');
  });

  it('reads "career opportunity:" and "we are hiring:" labels', () => {
    expect(extractTitle('📢 CAREER OPPORTUNITY: GRADUATE QUANTITY SURVEYOR\nmore').title).toBe(
      'GRADUATE QUANTITY SURVEYOR',
    );
    expect(extractTitle("We're hiring: Junior Web Developer").title).toBe('Junior Web Developer');
  });

  it('keeps hyphenated words in titles', () => {
    expect(extractTitle('Front-end developer needed urgently').title).toBe('Front-end developer needed urgently');
  });

  it('treats a one-line post as its own title', () => {
    expect(extractTitle('We are hiring a backend developer. Send your CV.')).toEqual({
      title: 'We are hiring a backend developer. Send your CV.',
      labelled: false,
    });
  });
});
