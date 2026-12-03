import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { dataCurta } from '../../util.js';

// Clientes de todas as marmitarias e exclusão de dados (LGPD)
export default function Clientes() {
  const [busca, setBusca] = useState('');
  const [lista, setLista] = useState([]);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const carregar = () =>
    api(`/admin/clientes?busca=${encodeURIComponent(busca)}`, { admin: true })
      .then(setLista)
      .catch((e) => setErro(e.message));
  useEffect(() => {
    const t = setTimeout(carregar, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca]);

  const excluir = async (c) => {
    if (!window.confirm(`Apagar os dados pessoais de ${c.nome}? Nome, telefone e endereços somem; os pedidos continuam nos relatórios sem identificação.`))
      return;
    try {
      await api(`/admin/clientes/${c.id_cliente}`, { metodo: 'DELETE', admin: true });
      setAviso('Dados pessoais removidos.');
      carregar();
    } catch (e) {
      setErro(e.message);
    }
  };

  return (
    <div>
      <header className="pagina-topo">
        <div>
          <h1>Clientes</h1>
          <p className="texto-suave">Quem já pediu em alguma marmitaria. Um pedido de exclusão (LGPD) é atendido aqui.</p>
        </div>
        <input
          className="campo-inline busca"
          placeholder="Buscar por nome ou telefone"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          aria-label="Buscar cliente"
        />
      </header>
      {erro && <p className="alerta">{erro}</p>}
      {aviso && <p className="sucesso">{aviso}</p>}
      <div className="tabela-rolagem">
        <table className="tabela">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Telefone</th>
              <th>Pedidos</th>
              <th>Último pedido</th>
              <th>Marmitarias</th>
              <th>LGPD</th>
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id_cliente} className={c.telefone === '-' ? 'linha-cancelada' : ''}>
                <td>{c.nome}</td>
                <td>{c.telefone}</td>
                <td>{c.pedidos}</td>
                <td>{c.ultimo_pedido ? dataCurta(c.ultimo_pedido) : '-'}</td>
                <td>{c.marmitarias || '-'}</td>
                <td>{c.consentimento_lgpd ? `Aceitou em ${dataCurta(c.data_consentimento)}` : 'Sem aceite'}</td>
                <td className="acoes-tabela">
                  {c.telefone !== '-' && (
                    <button className="btn btn-perigo-claro btn-mini" onClick={() => excluir(c)}>
                      Apagar dados
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {lista.length === 0 && <p className="vazio">Nenhum cliente encontrado.</p>}
      </div>
    </div>
  );
}
