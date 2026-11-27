export const centsToDecimalString = (cents: number): string => (cents / 100).toFixed(2);

export const decimalStringToCents = (value: string | number): number => Math.round(Number(value) * 100);
