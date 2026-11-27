import { describe, expect, it } from 'vitest';
import { isValidCpf, maskCpf } from '../utils/cpf';
import { formatMoney } from '../utils/format';

describe('utils', () => {
  it('aplica máscara de CPF enquanto digita', () => {
    expect(maskCpf('110')).toBe('110');
    expect(maskCpf('1103234')).toBe('110.323.4');
    expect(maskCpf('11032341882999')).toBe('110.323.418-82');
  });

  it('valida CPF', () => {
    expect(isValidCpf('110.323.418-82')).toBe(true);
    expect(isValidCpf('000.000.000-00')).toBe(false);
    expect(isValidCpf('110.323.418-80')).toBe(false);
  });

  it('formata valores em reais', () => {
    expect(formatMoney(19800).replace(/\s/g, ' ')).toBe('R$ 198,00');
  });
});
