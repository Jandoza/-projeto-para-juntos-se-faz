import { describe, expect, it } from 'vitest';
import { isValidCpf, onlyDigits } from '../src/utils/cpf';
import { maskCpf } from '../src/modules/payments/payments.service';

describe('cpf', () => {
  it('aceita CPF válido com e sem máscara', () => {
    expect(isValidCpf('110.323.418-82')).toBe(true);
    expect(isValidCpf('11032341882')).toBe(true);
  });

  it('rejeita dígito verificador errado, tamanho errado e sequência repetida', () => {
    expect(isValidCpf('110.323.418-83')).toBe(false);
    expect(isValidCpf('1103234188')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('')).toBe(false);
  });

  it('remove formatação e mascara para armazenamento', () => {
    expect(onlyDigits('110.323.418-82')).toBe('11032341882');
    expect(maskCpf('11032341882')).toBe('***.323.418-**');
  });
});
