import { describe, it, expect } from 'vitest';
import { parseInstallmentsPromo } from '@/lib/homeContent';

describe('promo de 3 cuotas: la promo y su popup se prenden por separado', () => {
  it('el valor viejo, que solo trae la promo, deja el popup prendido', () => {
    expect(parseInstallmentsPromo({ active: true })).toEqual({ active: true, popup: true });
    expect(parseInstallmentsPromo({ active: false })).toEqual({ active: false, popup: true });
  });

  it('la promo puede seguir activa con el popup apagado', () => {
    expect(parseInstallmentsPromo({ active: true, popup: false })).toEqual({ active: true, popup: false });
    expect(parseInstallmentsPromo({ active: false, popup: false })).toEqual({ active: false, popup: false });
  });

  it('sin dato o con un dato roto, la promo queda apagada', () => {
    expect(parseInstallmentsPromo(null)).toEqual({ active: false, popup: true });
    expect(parseInstallmentsPromo(undefined)).toEqual({ active: false, popup: true });
    expect(parseInstallmentsPromo({ active: 'sí' })).toEqual({ active: false, popup: true });
  });
});
