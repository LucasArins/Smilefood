const fmtMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const moeda = (v) => fmtMoeda.format(Number(v) || 0);

/** "2026-09-24 11:42:00" ou "2026-09-24T11:42:00" -> Date local */
export function paraData(t) {
  if (!t) return null;
  return new Date(String(t).replace(' ', 'T').slice(0, 19));
}

export const hora = (t) => {
  const d = paraData(t);
  return d ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
};

export const dataCurta = (t) => {
  const d = paraData(String(t).length === 10 ? `${t}T12:00:00` : t);
  return d ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
};

export const dataLonga = (t) => {
  const d = paraData(String(t).length === 10 ? `${t}T12:00:00` : t);
  return d ? d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }) : '';
};

export const numeroPedido = (id) => `#${String(id).padStart(4, '0')}`;

export const soDigitos = (t) => String(t || '').replace(/\D/g, '');

export function mascaraTelefone(v) {
  const d = soDigitos(v).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export const linkWhatsApp = (telefone, texto) => {
  let d = soDigitos(telefone);
  if (d.length <= 11) d = `55${d}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
};

/** Nome do status de acordo com o tipo (na retirada, "Saiu para entrega" vira "Pronto para retirada") */
export function nomeStatus(status, tipo) {
  if (status === 'Saiu para entrega' && tipo === 'RETIRADA') return 'Pronto para retirada';
  return status;
}

/** Texto do botão que avança o pedido */
export function proximaAcao(status, tipo) {
  switch (status) {
    case 'Recebido':
      return 'Iniciar preparo';
    case 'Em preparo':
      return tipo === 'RETIRADA' ? 'Pronto para retirada' : 'Saiu para entrega';
    case 'Saiu para entrega':
      return tipo === 'RETIRADA' ? 'Marcar retirado' : 'Marcar entregue';
    default:
      return null;
  }
}

export function tocarAlerta() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.18, 0.36].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = [880, 1175, 1568][i];
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.18);
    });
    setTimeout(() => ctx.close(), 800);
  } catch {
    /* sem áudio */
  }
}
