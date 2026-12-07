"use client";
import { hapticTrigger } from 'ios-haptics';

/**
 * Vibración en iPhone al tocar un botón clave (agregar al carrito, guardar).
 *
 * Safari no tiene la vibración de Android (`navigator.vibrate`, lib/haptics.ts).
 * La librería ios-haptics usa el único camino que hay: un interruptor nativo
 * invisible que el iPhone hace vibrar al cambiar (Safari 17.4 en adelante).
 * En cualquier otro navegador no agrega nada.
 *
 * Va adentro del botón, que tiene que ser `relative`. Es un elemento vacío que
 * React no vuelve a tocar: ahí adentro la librería pone su interruptor.
 * El `onClick` del botón no puede llamar a `preventDefault()`: cancelaría
 * también el interruptor y no vibra.
 */
export function HapticLayer() {
  return <span ref={hapticTrigger} aria-hidden className="absolute inset-0 rounded-[inherit]" />;
}
