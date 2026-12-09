/**
 * Resting opacity for the on-page floating controls (the round translate button, the
 * selection icon, and the input-translation button). They stay clickable; only the paint
 * fades, and focus, hover, press, drag, and an open menu bring them back to full opacity.
 */
export const SAKUTTO_FAB_REST_OPACITY = 0.6;

export const FLOATING_CONTROL_OPACITY_CSS = `
:host { --sakutto-fab-rest-opacity: ${String(SAKUTTO_FAB_REST_OPACITY)}; }
button {
  opacity: var(--sakutto-fab-rest-opacity);
  transition: opacity 150ms ease;
}
button:hover,
button:focus,
button:focus-visible,
button:focus-within,
button:active,
button.is-pressed,
button.is-dragging,
button.is-open,
:host(:hover) button,
:host(:focus-within) button {
  opacity: 1;
}
@media (prefers-reduced-motion: reduce) {
  button { transition: none; }
}
`;
