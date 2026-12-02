import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, lerSessao } from '../api.js';
import { moeda, dataLonga } from '../util.js';

// UC03 - Montar cardápio do dia (Tela 5)
export default function CardapioDia() {
  const [dados, setDados] = useState(null);
  const [marcados, setMarcados] = useState(new Set());
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const idEstab = lerSessao()?.usuario?.id_estabelecimento;

  const carregar = () =>
    api('/cardapio-dia/hoje')
      .then((d) => {
        setDados(d);
        setMarcados(new Set(d.itens.filter((i) => i.no_cardapio).map((i) => i.id_item)));
      })
      .catch((e) => setErro(e.message));

  useEffect(() => {
    carregar();
  }, []);

  if (!dados) return <p className="pagina-carregando">{erro || 'Carregando…'}</p>;

  const link = dados.cardapio?.publicado ? `${window.location.origin}/c/${dados.cardapio.token_link}` : null;
  const linkFixo = `${window.location.origin}/loja/${idEstab}`;

  const alternar = (id) => {
    const novo = new Set(marcados);
    novo.has(id) ? novo.delete(id) : novo.add(id);
    setMarcados(novo);
  };

  const esgotar = async (item) => {
    try {
      await api(`/cardapio/itens/${item.id_item}`, { metodo: 'PATCH', corpo: { esgotado: !item.esgotado } });
      setDados({ ...dados, itens: dados.itens.map((i) => (i.id_item === item.id_item ? { ...i, esgotado: !i.esgotado } : i)) });
    } catch (e) {
      setErro(e.message);
    }
  };

  const salvar = async (publicar) => {
    setErro('');
    setAviso('');
    setSalvando(true);
    try {
      const r = await api('/cardapio-dia/hoje', { metodo: 'PUT', corpo: { itens: [...marcados], publicar } });
      setDados({ ...dados, cardapio: r.cardapio });
      if (publicar) {
        const url = `${window.location.origin}/c/${r.cardapio.token_link}`;
        await navigator.clipboard?.writeText(url).catch(() => {});
        setAviso('Cardápio publicado. Link copiado.');
      } else setAviso('Cardápio salvo.');
    } catch (e) {
      setErro(e.message);
    }
    setSalvando(false);
  };

  const despublicar = async () => {
    await api('/cardapio-dia/hoje/despublicar', { metodo: 'POST' });
    setDados({ ...dados, cardapio: { ...dados.cardapio, publicado: false } });
    setAviso('O cardápio saiu do ar.');
  };

  const categorias = [...new Set(dados.itens.map((i) => i.categoria))];
  const textoWhats = link ? `Bom dia! O cardápio de hoje já está no ar 🍱\nFaça seu pedido por aqui: ${link}` : '';

  return (
    <div className="pagina-estreita">
      <header className="pagina-topo">
        <div>
          <h1>Cardápio do dia</h1>
          <p className="texto-suave">{dataLonga(dados.data)}</p>
        </div>
        {dados.cardapio?.publicado && <span className="selo selo-verde">No ar</span>}
      </header>

      {link && (
        <section className="bloco bloco-link">
          <p>Link de hoje para os clientes:</p>
          <code>{link}</code>
          <div className="linha-acao">
            <button className="btn btn-claro" onClick={() => navigator.clipboard?.writeText(link).then(() => setAviso('Link copiado.'))}>
              Copiar link
            </button>
            <a className="btn btn-verde" href={`https://wa.me/?text=${encodeURIComponent(textoWhats)}`} target="_blank" rel="noreferrer">
              Enviar no WhatsApp
            </a>
            <a className="btn-link" href={link} target="_blank" rel="noreferrer">
              Ver como cliente
            </a>
          </div>
          <p className="texto-suave">
            Link fixo para colocar na bio do Instagram (abre sempre o cardápio do dia): <code>{linkFixo}</code>
          </p>
        </section>
      )}

      {dados.itens.length === 0 ? (
        <div className="vazio-grande">
          <p>Você ainda não cadastrou nenhum item.</p>
          <Link className="btn btn-verde" to="/cardapio">
            Cadastrar itens
          </Link>
        </div>
      ) : (
        categorias.map((cat) => (
          <section key={cat} className="bloco">
            <h2>{cat}</h2>
            {dados.itens
              .filter((i) => i.categoria === cat)
              .map((i) => (
                <div key={i.id_item} className={`linha-dia ${marcados.has(i.id_item) ? '' : 'fora'}`}>
                  <label className="chave">
                    <input type="checkbox" checked={marcados.has(i.id_item)} onChange={() => alternar(i.id_item)} />
                    <span className="chave-trilho" aria-hidden="true" />
                    <span className="linha-dia-texto">
                      <strong>{i.nome}</strong>
                      <span className="texto-suave">
                        {moeda(i.preco)}
                        {!marcados.has(i.id_item) && ', fora do cardápio hoje'}
                        {i.media_dia_semana ? `, costuma vender ${i.media_dia_semana} neste dia da semana` : ''}
                      </span>
                    </span>
                  </label>
                  {marcados.has(i.id_item) && (
                    <button className={`btn btn-mini ${i.esgotado ? 'btn-perigo-claro' : 'btn-claro'}`} onClick={() => esgotar(i)}>
                      {i.esgotado ? 'Esgotado' : 'Marcar esgotado'}
                    </button>
                  )}
                </div>
              ))}
          </section>
        ))
      )}

      {erro && <p className="alerta">{erro}</p>}
      {aviso && (
        <p className="sucesso" role="status">
          {aviso}
        </p>
      )}

      {dados.itens.length > 0 && (
        <div className="rodape-acoes">
          <button className="btn btn-claro" disabled={salvando} onClick={() => salvar(false)}>
            Salvar
          </button>
          <button className="btn btn-verde btn-cresce" disabled={salvando || marcados.size === 0} onClick={() => salvar(true)}>
            {dados.cardapio?.publicado ? 'Salvar e copiar link' : 'Publicar e copiar link'}
          </button>
          {dados.cardapio?.publicado && (
            <button className="btn-link" onClick={despublicar}>
              Tirar do ar
            </button>
          )}
        </div>
      )}
    </div>
  );
}
