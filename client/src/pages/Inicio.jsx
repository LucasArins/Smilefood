import { Link } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import { lerSessao } from '../api.js';

const PRATOS = [
  { nome: 'Frango grelhado', desc: 'Arroz, feijão, salada e fritas', preco: 'R$ 19,00' },
  { nome: 'Bife acebolado', desc: 'Arroz, feijão, farofa e salada', preco: 'R$ 22,00' },
  { nome: 'Strogonoff', desc: 'Arroz, batata palha e salada', preco: 'R$ 20,00' },
];

export default function Inicio() {
  const logado = !!lerSessao()?.token;
  return (
    <div className="inicio">
      <header className="inicio-topo">
        <Logo />
        <nav>
          {logado ? (
            <Link className="btn btn-escuro" to="/painel">
              Abrir painel
            </Link>
          ) : (
            <>
              <Link className="btn-link" to="/entrar">
                Entrar
              </Link>
              <Link className="btn btn-escuro" to="/cadastro">
                Criar conta grátis
              </Link>
            </>
          )}
        </nav>
      </header>

      <section className="heroi">
        <div className="heroi-texto">
          <h1>Sua marmita pedida pelo link.</h1>
          <p>
            Mande o cardápio do dia no WhatsApp. O cliente escolhe, paga como quiser e o pedido chega organizado na
            cozinha. Sem aplicativo para instalar e sem comissão por pedido.
          </p>
          <div className="heroi-acoes">
            <Link className="btn btn-escuro btn-grande-centro" to="/cadastro">
              Criar minha marmitaria
            </Link>
            <Link className="btn btn-claro btn-grande-centro" to="/loja/1">
              Ver um cardápio de exemplo
            </Link>
          </div>
        </div>

        <div className="celular" aria-hidden="true">
          <div className="celular-tela">
            <div className="mini-topo">
              <strong>Marmitaria da Rosana</strong>
              <span>Aberto, pedidos até 13:30</span>
            </div>
            {PRATOS.map((p) => (
              <div className="mini-prato" key={p.nome}>
                <div>
                  <strong>{p.nome}</strong>
                  <span>{p.desc}</span>
                  <em>{p.preco}</em>
                </div>
                <b>+</b>
              </div>
            ))}
            <div className="mini-prato esgotado">
              <div>
                <strong>Feijoada</strong>
                <span>Esgotado hoje</span>
              </div>
            </div>
            <div className="mini-carrinho">
              <span>Ver carrinho (2)</span>
              <span>R$ 41,00</span>
            </div>
          </div>
        </div>
      </section>

      <section className="inicio-passos">
        <h2>Como funciona no dia a dia</h2>
        <ol>
          <li>
            <h3>De manhã, monte o cardápio</h3>
            <p>Ligue os pratos de hoje, toque em publicar e cole o link no grupo do WhatsApp.</p>
          </li>
          <li>
            <h3>O cliente pede sozinho</h3>
            <p>Escolhe a marmita, escreve “sem cebola”, diz se é entrega ou retirada e como vai pagar.</p>
          </li>
          <li>
            <h3>A cozinha vê tudo na hora</h3>
            <p>O pedido aparece no painel com um aviso sonoro. Cada mudança de status chega no celular do cliente.</p>
          </li>
          <li>
            <h3>No fim do dia, as contas</h3>
            <p>Faturamento, ticket médio, pratos que mais saíram e quanto entrou em Pix, dinheiro e cartão.</p>
          </li>
        </ol>
      </section>

      <footer className="inicio-rodape">
        <Logo tamanho={28} />
        <p>Projeto de Sistemas de Informação, UNIVILLE 2026. Lucas Arins, Kaue Gomes, Gabriel Fernandes, Nikolas Eduardo e Mateus.</p>
      </footer>
    </div>
  );
}
