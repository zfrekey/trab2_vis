// O store coordena brush, seleção e modo de cor sem acoplar as views entre si.
// Estado compartilhado: anos do brush, ator e setor selecionados e a cor da linha do tempo.
const state = {
  years: [1957, 2026],
  actor: null,
  sector: null,
  colorBy: "actor",
};
const listeners = new Set();

// Devolve uma cópia, para ninguém mudar o estado sem passar pelo setState.
export function getState() {
  return { ...state };
}

// Atualiza o estado e avisa todas as views inscritas.
export function setState(patch) {
  Object.assign(state, patch);
  for (const listener of listeners) listener(getState());
}

// Registra uma função que roda a cada mudança. Devolve outra função para cancelar.
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
