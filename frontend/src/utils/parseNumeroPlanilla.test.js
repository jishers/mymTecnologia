import { describe, it, expect } from 'vitest';
import { parseNumeroPlanilla } from './parseNumeroPlanilla.js';

describe('parseNumeroPlanilla', () => {
  it('interpreta miles con punto (CO)', () => {
    expect(parseNumeroPlanilla('15.000')).toBe(15000);
    expect(parseNumeroPlanilla('1.500.000')).toBe(1500000);
  });
  it('mantiene números de Excel', () => {
    expect(parseNumeroPlanilla(15000)).toBe(15000);
  });
  it('coma decimal', () => {
    expect(parseNumeroPlanilla('87,5')).toBeCloseTo(87.5);
    expect(parseNumeroPlanilla('1.234,56')).toBeCloseTo(1234.56);
  });
  it('decimal con punto', () => {
    expect(parseNumeroPlanilla('15.5')).toBeCloseTo(15.5);
  });
});
