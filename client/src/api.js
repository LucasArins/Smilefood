const CHAVE = 'smilefood_sessao';
const CHAVE_ADMIN = 'smilefood_admin';

function ler(chave) {
  try {
    return JSON.parse(localStorage.getItem(chave)) || null;
  } catch {
    return null;
  }
}
function gravar(chave, valor) {
  try {
    if (valor) localStorage.setItem(chave, JSON.stringify(valor));
    else localStorage.removeItem(chave);
  } catch {
    /* navegador sem storage */
  }
}

/** Sessão do dono da marmitaria (ou do admin "entrando como" a marmitaria). */
export const lerSessao = () => ler(CHAVE);
export const salvarSessao = (s) => gravar(CHAVE, s);

/** Sessão do administrador da plataforma. */
export const lerSessaoAdmin = () => ler(CHAVE_ADMIN);
export const salvarSessaoAdmin = (s) => gravar(CHAVE_ADMIN, s);

export async function api(caminho, { metodo = 'GET', corpo, publico = false, admin = false } = {}) {
  const headers = {};
  if (corpo !== undefined) headers['Content-Type'] = 'application/json';
  const sessao = admin ? lerSessaoAdmin() : lerSessao();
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
    if (admin) salvarSessaoAdmin(null);
    else salvarSessao(null);
    window.location.href = '/entrar';
  }
  if (resp.status === 204) return null;
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(dados.erro || 'Não foi possível concluir. Tente de novo.');
  return dados;
}
