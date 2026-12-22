import { describe, expect, it } from 'vitest';
import { FAQ, GUARANTEES, faqJsonLd } from '@/lib/trust';
import { DEFAULT_HOW_TO_BUY_CONTENT, installmentsText } from '@/lib/homeContent';
import { sizeLabel, sizeName } from '@/lib/utils';

const answer = (promoOn: boolean, id: string) => {
  const i = FAQ.findIndex((f) => f.id === id);
  return faqJsonLd(promoOn).mainEntity[i].acceptedAnswer.text;
};

describe('textos que dependen de la promo de 3 cuotas', () => {
  it('con la promo activa, la respuesta de pagos no habla de recargo en 3 cuotas', () => {
    const text = answer(true, 'pagos');
    expect(text).toContain('3 cuotas sin interés');
    expect(text).not.toContain('10%');
    // 6 cuotas llevan recargo siempre: no se puede esconder
    expect(text).toContain('6 cuotas con 20% de recargo');
  });

  it('sin la promo, no promete cuotas sin interés en ningún lado', () => {
    for (const f of FAQ) expect(answer(false, f.id)).not.toMatch(/sin inter[ée]s/i);
    for (const g of GUARANTEES) expect(`${g.title} ${g.text}`).not.toMatch(/sin inter[ée]s/i);
    expect(answer(false, 'pagos')).toContain('3 cuotas con 10%');
  });

  it('el resto de las preguntas dice lo mismo con y sin promo', () => {
    for (const f of FAQ.filter((q) => q.id !== 'pagos')) expect(answer(true, f.id)).toBe(answer(false, f.id));
  });

  it('ajusta el texto de «Cómo comprar», venga como venga del panel', () => {
    expect(installmentsText('Transferencia, efectivo o 3 cuotas con tarjeta.', true)).toBe('Transferencia, efectivo o 3 cuotas sin interés con tarjeta.');
    expect(installmentsText('Transferencia, efectivo o 3 cuotas sin interés con tarjeta.', true)).toBe('Transferencia, efectivo o 3 cuotas sin interés con tarjeta.');
    expect(installmentsText(DEFAULT_HOW_TO_BUY_CONTENT.steps[1].desc, false)).toBe('Transferencia, efectivo o 3 cuotas con tarjeta.');
    expect(installmentsText('Enviamos a todo el país.', true)).toBe('Enviamos a todo el país.');
  });
});

describe('nombre del talle en pantalla', () => {
  it('«UNICO» se lee «Único» y dentro de una frase va en minúscula', () => {
    expect(sizeName('UNICO')).toBe('Único');
    expect(sizeName(' único ')).toBe('Único');
    expect(sizeName('One Size')).toBe('Único');
    expect(sizeLabel('UNICO')).toBe('Talle único');
  });

  it('los demás talles quedan como los cargó el dueño', () => {
    for (const s of ['M', 'XL', '10.5', '42', 'XL FIT L']) expect(sizeName(s)).toBe(s);
    expect(sizeLabel('10.5')).toBe('Talle 10.5');
  });
});
