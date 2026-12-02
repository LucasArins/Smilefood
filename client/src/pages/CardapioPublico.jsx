import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import Modal from '../components/Modal.jsx';
import { Sorriso } from '../components/Logo.jsx';
import { moeda, dataLonga, mascaraTelefone, soDigitos, linkWhatsApp } from '../util.js';

const guardar = (chave, valor) => {
  try {
    sessionStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* ignora */
  }
};
const recuperar = (chave, padrao) => {
  try {
    return JSON.parse(sessionStorage.getItem(chave)) ?? padrao;
  } catch {
    return padrao;
  }
};

// UC04 Consultar cardápio + UC05 Realizar pedido (Telas 1 e 2)
export default function CardapioPublico() {
  const { token } = useParams();
  const navegar = useNavigate();
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [carrinho, setCarrinho] = useState(() => recuperar(`carrinho:${token}`, []));
  const [itemAberto, setItemAberto] = useState(null);
  const [etapa, setEtapa] = useState('cardapio');

  const carregar = () =>
    api(`/publico/cardapio/${token}`, { publico: true }).then(setDados).catch((e) => setErro(e.message));

  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 60000); // atualiza esgotados e aberto/fechado
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => guardar(`carrinho:${token}`, carrinho), [carrinho, token]);

  // Remove do carrinho o que esgotou (UC05 9a)
  useEffect(() => {
    if (!dados) return;
    const disponiveis = new Set(
      dados.categorias.flatMap((c) => c.itens.filter((i) => !i.esgotado).map((i) => i.id_item))
    );
    setCarrinho((c) => c.filter((l) => disponiveis.has(l.id_item)));
  }, [dados]);

  const subtotal = carrinho.reduce((s, l) => s + l.preco * l.quantidade, 0);
  const qtd = carrinho.reduce((s, l) => s + l.quantidade, 0);

  if (erro)
    return (
      <div className="tela-aviso">
        <Sorriso tamanho={72} />
        <h1>Cardápio indisponível</h1>
        <p>{erro}</p>
      </div>
    );
  if (!dados) return <div className="tela-aviso">Carregando o cardápio…</div>;

  const podePedir = dados.aberto;

  const adicionar = (item, quantidade, observacao) => {
    setCarrinho((c) => {
      const chave = `${item.id_item}|${observacao.trim().toLowerCase()}`;
      const existe = c.find((l) => l.chave === chave);
      if (existe) return c.map((l) => (l.chave === chave ? { ...l, quantidade: l.quantidade + quantidade } : l));
      return [...c, { chave, id_item: item.id_item, nome: item.nome, preco: item.preco, quantidade, observacao: observacao.trim() }];
    });
    setItemAberto(null);
  };

  if (etapa === 'checkout')
    return (
      <Checkout
        dados={dados}
        token={token}
        carrinho={carrinho}
        setCarrinho={setCarrinho}
        subtotal={subtotal}
        voltar={() => setEtapa('cardapio')}
        aoEnviar={(link) => {
          setCarrinho([]);
          navegar(link);
        }}
      />
    );

  return (
    <div className="cliente">
      <header className="cliente-topo">
        <div className="cliente-topo-linha">
          <Sorriso tamanho={44} fundo="#fff" />
          <div>
            <h1>{dados.nome}</h1>
            <p>Cardápio de {dados.e_hoje ? 'hoje' : ''} {dataLonga(dados.data_cardapio)}</p>
          </div>
        </div>
        <EstadoLoja dados={dados} />
      </header>

      <nav className="cliente-categorias" aria-label="Categorias">
        {dados.categorias.map((c) => (
          <a key={c.id_categoria} href={`#cat-${c.id_categoria}`}>
            {c.nome}
          </a>
        ))}
      </nav>

      <main className="cliente-lista">
        {dados.categorias.length === 0 && <p className="vazio">Nenhum item no cardápio de hoje.</p>}
        {dados.categorias.map((c) => (
          <section key={c.id_categoria} id={`cat-${c.id_categoria}`}>
            <h2>{c.nome}</h2>
            {c.itens.map((i) => {
              const noCarrinho = carrinho.filter((l) => l.id_item === i.id_item).reduce((s, l) => s + l.quantidade, 0);
              return (
                <button
                  key={i.id_item}
                  className={`prato ${i.esgotado ? 'prato-esgotado' : ''}`}
                  disabled={i.esgotado || !podePedir}
                  onClick={() => setItemAberto(i)}
                >
                  <span className="prato-info">
                    <span className="prato-nome">
                      {i.nome}
                      {i.esgotado && <span className="selo selo-esgotado">Esgotado</span>}
                    </span>
                    {i.descricao && <span className="prato-desc">{i.descricao}</span>}
                    <span className="prato-preco">{moeda(i.preco)}</span>
                  </span>
                  {!i.esgotado && podePedir && (
                    <span className="prato-mais" aria-hidden="true">
                      {noCarrinho ? noCarrinho : '+'}
                    </span>
                  )}
                </button>
              );
            })}
          </section>
        ))}
        <p className="cliente-credito">
          Pedidos por <strong>SmileFood</strong>
        </p>
      </main>

      {qtd > 0 && podePedir && (
        <div className="barra-carrinho">
          <button className="btn btn-verde btn-grande" onClick={() => setEtapa('checkout')}>
            <span>Ver carrinho ({qtd})</span>
            <span>{moeda(subtotal)}</span>
          </button>
        </div>
      )}

      <ModalItem item={itemAberto} aoFechar={() => setItemAberto(null)} aoAdicionar={adicionar} />
    </div>
  );
}

function EstadoLoja({ dados }) {
  const tempo =
    dados.tempo_entrega_min && dados.tempo_entrega_max
      ? `entrega ${dados.tempo_entrega_min}–${dados.tempo_entrega_max} min`
      : null;
  if (!dados.e_hoje)
    return <p className="estado estado-fechado">Este cardápio não é de hoje. Peça o link atualizado.</p>;
  if (!dados.aberto)
    return (
      <p className="estado estado-fechado">
        Fechado agora. Pedidos das {dados.hora_abertura} às {dados.hora_limite_pedidos}.
      </p>
    );
  return (
    <p className="estado estado-aberto">
      <span className="ponto" aria-hidden="true" /> Aberto, pedidos até {dados.hora_limite_pedidos}
      {tempo && <>, {tempo}</>}
    </p>
  );
}

function ModalItem({ item, aoFechar, aoAdicionar }) {
  const [qtd, setQtd] = useState(1);
  const [obs, setObs] = useState('');
  useEffect(() => {
    setQtd(1);
    setObs('');
  }, [item]);
  if (!item) return null;
  return (
    <Modal titulo={item.nome} aberto={!!item} aoFechar={aoFechar} largura={460}>
      {item.descricao && <p className="texto-suave">{item.descricao}</p>}
      <label className="campo">
        <span>Alguma observação?</span>
        <input
          value={obs}
          maxLength={200}
          placeholder="Ex.: sem cebola, pouco arroz"
          onChange={(e) => setObs(e.target.value)}
        />
      </label>
      <div className="linha-acao">
        <div className="contador" role="group" aria-label="Quantidade">
          <button onClick={() => setQtd((q) => Math.max(1, q - 1))} aria-label="Diminuir">
            −
          </button>
          <span aria-live="polite">{qtd}</span>
          <button onClick={() => setQtd((q) => Math.min(99, q + 1))} aria-label="Aumentar">
            +
          </button>
        </div>
        <button className="btn btn-verde btn-cresce" onClick={() => aoAdicionar(item, qtd, obs)}>
          Adicionar {moeda(item.preco * qtd)}
        </button>
      </div>
    </Modal>
  );
}

function Checkout({ dados, token, carrinho, setCarrinho, subtotal, voltar, aoEnviar }) {
  const salvo = recuperar('cliente_smilefood', {});
  const [tipo, setTipo] = useState(dados.bairros.length ? 'ENTREGA' : 'RETIRADA');
  const [telefone, setTelefone] = useState(salvo.telefone || '');
  const [nome, setNome] = useState(salvo.nome || '');
  const [endereco, setEndereco] = useState(salvo.endereco || '');
  const [idBairro, setIdBairro] = useState(salvo.id_bairro || '');
  const [pagamento, setPagamento] = useState('');
  const [troco, setTroco] = useState('');
  const [consentimento, setConsentimento] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  const bairro = dados.bairros.find((b) => String(b.id_bairro) === String(idBairro));
  const taxa = tipo === 'ENTREGA' && bairro ? bairro.taxa_entrega : 0;
  const total = subtotal + taxa;
  const faltaMinimo = tipo === 'ENTREGA' ? Math.max(0, dados.valor_minimo_entrega - subtotal) : 0;
  const formaDinheiro = dados.formas_pagamento.find((f) => f.nome === 'Dinheiro');

  const buscarCliente = async () => {
    if (soDigitos(telefone).length < 10) return;
    const c = await api(`/publico/cardapio/${token}/cliente?telefone=${soDigitos(telefone)}`, { publico: true }).catch(
      () => null
    );
    if (c) {
      if (!nome) setNome(c.nome);
      if (!endereco && c.endereco) setEndereco(c.endereco);
      if (!idBairro && c.id_bairro) setIdBairro(String(c.id_bairro));
    }
  };

  const mudarQtd = (chave, delta) =>
    setCarrinho((c) =>
      c.map((l) => (l.chave === chave ? { ...l, quantidade: l.quantidade + delta } : l)).filter((l) => l.quantidade > 0)
    );

  const enviar = async (e) => {
    e.preventDefault();
    setErro('');
    if (!pagamento) return setErro('Escolha a forma de pagamento.');
    if (!consentimento) return setErro('Para enviar, aceite o uso dos seus dados para este pedido.');
    setEnviando(true);
    try {
      const r = await api(`/publico/cardapio/${token}/pedidos`, {
        metodo: 'POST',
        publico: true,
        corpo: {
          consentimento,
          cliente: { nome, telefone },
          tipo_atendimento: tipo,
          id_bairro: tipo === 'ENTREGA' ? idBairro : null,
          endereco: tipo === 'ENTREGA' ? endereco : null,
          id_forma_pagamento: pagamento,
          troco_para: String(pagamento) === String(formaDinheiro?.id_forma_pagamento) ? troco : null,
          itens: carrinho.map(({ id_item, quantidade, observacao }) => ({ id_item, quantidade, observacao })),
        },
      });
      guardar('cliente_smilefood', { telefone, nome, endereco, id_bairro: idBairro });
      aoEnviar(r.link_acompanhamento);
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  };

  if (carrinho.length === 0)
    return (
      <div className="tela-aviso">
        <h1>Seu carrinho está vazio</h1>
        <button className="btn btn-verde" onClick={voltar}>
          Voltar ao cardápio
        </button>
      </div>
    );

  return (
    <div className="cliente">
      <header className="cliente-barra">
        <button className="btn-icone" onClick={voltar} aria-label="Voltar ao cardápio">
          ←
        </button>
        <h1>Finalizar pedido</h1>
      </header>

      <form className="checkout" onSubmit={enviar}>
        <section className="bloco">
          <h2>Seu pedido</h2>
          {carrinho.map((l) => (
            <div className="linha-carrinho" key={l.chave}>
              <div>
                <strong>{l.nome}</strong>
                {l.observacao && <span className="obs">{l.observacao}</span>}
                <span className="texto-suave">{moeda(l.preco * l.quantidade)}</span>
              </div>
              <div className="contador contador-peq" role="group" aria-label={`Quantidade de ${l.nome}`}>
                <button type="button" onClick={() => mudarQtd(l.chave, -1)} aria-label="Diminuir">
                  −
                </button>
                <span>{l.quantidade}</span>
                <button type="button" onClick={() => mudarQtd(l.chave, 1)} aria-label="Aumentar">
                  +
                </button>
              </div>
            </div>
          ))}
          <button type="button" className="btn-link" onClick={voltar}>
            Adicionar mais itens
          </button>
        </section>

        <section className="bloco">
          <div className="alternador" role="radiogroup" aria-label="Como quer receber">
            {['ENTREGA', 'RETIRADA'].map((t) => (
              <button
                type="button"
                key={t}
                role="radio"
                aria-checked={tipo === t}
                className={tipo === t ? 'ativo' : ''}
                disabled={t === 'ENTREGA' && dados.bairros.length === 0}
                onClick={() => setTipo(t)}
              >
                {t === 'ENTREGA' ? 'Entrega' : 'Retirada'}
              </button>
            ))}
          </div>

          <label className="campo">
            <span>Telefone (WhatsApp)</span>
            <input
              inputMode="tel"
              autoComplete="tel"
              required
              value={telefone}
              placeholder="(47) 99999-9999"
              onChange={(e) => setTelefone(mascaraTelefone(e.target.value))}
              onBlur={buscarCliente}
            />
          </label>
          <label className="campo">
            <span>Nome</span>
            <input autoComplete="name" required maxLength={100} value={nome} onChange={(e) => setNome(e.target.value)} />
          </label>

          {tipo === 'ENTREGA' && (
            <>
              <label className="campo">
                <span>Bairro</span>
                <select required value={idBairro} onChange={(e) => setIdBairro(e.target.value)}>
                  <option value="">Escolha o bairro</option>
                  {dados.bairros.map((b) => (
                    <option key={b.id_bairro} value={b.id_bairro}>
                      {b.nome}, taxa {moeda(b.taxa_entrega)}
                    </option>
                  ))}
                </select>
                <small>Seu bairro não está na lista? Escolha retirada.</small>
              </label>
              <label className="campo">
                <span>Endereço</span>
                <input
                  autoComplete="street-address"
                  required
                  maxLength={200}
                  value={endereco}
                  placeholder="Rua, número e complemento"
                  onChange={(e) => setEndereco(e.target.value)}
                />
              </label>
            </>
          )}
        </section>

        <section className="bloco">
          <h2>Pagamento</h2>
          <div className="opcoes">
            {dados.formas_pagamento.map((f) => (
              <label key={f.id_forma_pagamento} className={`opcao ${String(pagamento) === String(f.id_forma_pagamento) ? 'ativo' : ''}`}>
                <input
                  type="radio"
                  name="pagamento"
                  value={f.id_forma_pagamento}
                  checked={String(pagamento) === String(f.id_forma_pagamento)}
                  onChange={(e) => setPagamento(e.target.value)}
                />
                {f.nome}
              </label>
            ))}
          </div>
          {String(pagamento) === String(formaDinheiro?.id_forma_pagamento) && (
            <label className="campo">
              <span>Troco para quanto? (deixe vazio se não precisa)</span>
              <input inputMode="decimal" value={troco} placeholder="Ex.: 50" onChange={(e) => setTroco(e.target.value)} />
            </label>
          )}
        </section>

        <section className="bloco totais">
          <div>
            <span>Subtotal</span>
            <span>{moeda(subtotal)}</span>
          </div>
          {tipo === 'ENTREGA' && (
            <div>
              <span>Entrega{bairro ? ` (${bairro.nome})` : ''}</span>
              <span>{bairro ? moeda(taxa) : 'escolha o bairro'}</span>
            </div>
          )}
          <div className="total">
            <span>Total</span>
            <span>{moeda(total)}</span>
          </div>
          {faltaMinimo > 0 && (
            <p className="alerta">
              O pedido mínimo para entrega é {moeda(dados.valor_minimo_entrega)}. Faltam {moeda(faltaMinimo)}.
            </p>
          )}
        </section>

        <label className="consentimento">
          <input type="checkbox" checked={consentimento} onChange={(e) => setConsentimento(e.target.checked)} />
          <span>
            Autorizo {dados.nome} a guardar meu nome, telefone e endereço para este e os próximos pedidos (LGPD). Posso
            pedir a exclusão a qualquer momento.
          </span>
        </label>

        {erro && (
          <p className="alerta" role="alert">
            {erro}
          </p>
        )}

        <div className="barra-carrinho barra-fixa-form">
          <button className="btn btn-verde btn-grande" disabled={enviando || faltaMinimo > 0}>
            <span>{enviando ? 'Enviando…' : 'Enviar pedido'}</span>
            <span>{moeda(total)}</span>
          </button>
        </div>
        <p className="texto-suave centro">
          Dúvidas?{' '}
          <a href={linkWhatsApp(dados.telefone_whatsapp, 'Oi! Tenho uma dúvida sobre o cardápio.')}>
            Fale com a marmitaria no WhatsApp
          </a>
        </p>
      </form>
    </div>
  );
}
