/**
 * Un toque corto de vibración en momentos que importan (agregar al carrito).
 * Se dispara en el mismo instante que la animación para que se sientan como
 * una sola cosa. Esto es para Android; en iPhone Safari no existe, y la
 * vibración la da `<HapticLayer />` (components/HapticLayer.tsx) dentro del botón.
 */
export function haptic(ms = 10) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* sin vibración disponible */
  }
}
