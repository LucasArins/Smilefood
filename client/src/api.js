const CHAVE = 'smilefood_sessao';

export function lerSessao() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE)) || null;
  } catch {
    return null;
  }
}

export function salvarSessao(sessao) {
  try {
    if (sessao) localStorage.setItem(CHAVE, JSON.stringify(sessao));
    else localStorage.removeItem(CHAVE);
  } catch {
    /* navegador sem storage */
  }
}

export async function api(caminho, { metodo = 'GET', corpo, publico = false } = {}) {
  const headers = {};
  if (corpo !== undefined) headers['Content-Type'] = 'application/json';
  const sessao = lerSessao();
  if (!publico && sessao?.token) headers.Authorization = `Bearer ${sessao.token}`;

  let resp;
  try {
    resp = await fetch(`/api${caminho}`, {
      method: metodo,
      headers,
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new Error('Sem conexão com o servidor. Confira sua internet.');
  }
  if (resp.status === 401 && !publico && sessao) {
    salvarSessao(null);
    window.location.href = '/entrar';
  }
  if (resp.status === 204) return null;
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(dados.erro || 'Não foi possível concluir. Tente de novo.');
  return dados;
}
