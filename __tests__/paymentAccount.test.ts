import { describe, expect, it, vi } from 'vitest';
import { aliasLabel, DEFAULT_PAYMENT_ACCOUNT, loadPaymentAccount, parsePaymentAccount, paymentAccountErrors, validAlias } from '@/lib/paymentAccount';

describe('parsePaymentAccount', () => {
  it('sin nada guardado vale la cuenta de siempre', () => {
    expect(parsePaymentAccount(undefined)).toEqual(DEFAULT_PAYMENT_ACCOUNT);
  });
  it('usa lo guardado; dólares y cripto se pueden dejar vacíos, el alias y el titular no', () => {
    expect(parsePaymentAccount({ aliasArs: ' nuevo.alias ', holder: 'Otra Persona', aliasUsd: '', cryptoWallet: '' })).toEqual({
      aliasArs: 'nuevo.alias', holder: 'Otra Persona', aliasUsd: '', cryptoWallet: '',
    });
    expect(parsePaymentAccount({ aliasArs: '', holder: '' })).toMatchObject({ aliasArs: DEFAULT_PAYMENT_ACCOUNT.aliasArs, holder: DEFAULT_PAYMENT_ACCOUNT.holder });
  });
});

describe('validación', () => {
  it('acepta alias bancarios y CBU/CVU', () => {
    for (const ok of ['tkicks.sj', 'TKICKS.TIENDA', 'mi-alias.123', '0000003100012345678901']) expect(validAlias(ok)).toBe(true);
    for (const bad of ['', 'corto', 'con espacio', 'alias.demasiado.largo.x', 'peñón.alias', '@tkicks.sj', '000000310001234567890']) expect(validAlias(bad)).toBe(false);
    expect(aliasLabel('0000003100012345678901')).toBe('CBU / CVU');
    expect(aliasLabel('tkicks.sj')).toBe('Alias');
  });
  it('marca cada campo con su error', () => {
    expect(paymentAccountErrors(DEFAULT_PAYMENT_ACCOUNT)).toEqual({});
    expect(Object.keys(paymentAccountErrors({ aliasArs: '', holder: '', aliasUsd: 'x', cryptoWallet: '0x12' }))).toEqual(['aliasArs', 'holder', 'aliasUsd', 'cryptoWallet']);
    expect(paymentAccountErrors({ ...DEFAULT_PAYMENT_ACCOUNT, aliasUsd: '', cryptoWallet: '' })).toEqual({});
  });
});

describe('loadPaymentAccount', () => {
  const db = (...replies: any[]) => {
    const maybeSingle = vi.fn(async () => replies.shift());
    return { client: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }) } as any, maybeSingle };
  };
  it('reintenta una vez', async () => {
    const { client } = db({ error: { message: 'corte' } }, { data: { value: { aliasArs: 'nuevo.alias' } }, error: null });
    expect((await loadPaymentAccount(client))?.aliasArs).toBe('nuevo.alias');
  });
  it('si la base no responde no devuelve la cuenta vieja', async () => {
    const { client, maybeSingle } = db({ error: { message: 'corte' } }, { error: { message: 'corte' } });
    expect(await loadPaymentAccount(client)).toBeNull();
    expect(maybeSingle).toHaveBeenCalledTimes(2);
  });
});
