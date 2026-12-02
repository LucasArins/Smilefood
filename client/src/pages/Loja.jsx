import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Sorriso } from '../components/Logo.jsx';
import { linkWhatsApp } from '../util.js';

// Link fixo da marmitaria (/loja/1): abre sempre o cardápio publicado de hoje
export default function Loja() {
  const { id } = useParams();
  const [loja, setLoja] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    api(`/publico/loja/${id}`, { publico: true }).then(setLoja).catch((e) => setErro(e.message));
  }, [id]);

  if (loja?.token_hoje) return <Navigate to={`/c/${loja.token_hoje}`} replace />;

  return (
    <div className="tela-aviso">
      <Sorriso tamanho={72} />
      {erro && <p>{erro}</p>}
      {!erro && !loja && <p>Abrindo o cardápio…</p>}
      {loja && (
        <>
          <h1>{loja.nome}</h1>
          <p>O cardápio de hoje ainda não foi publicado. Volte mais tarde ou chame no WhatsApp.</p>
          <a className="btn btn-verde" href={linkWhatsApp(loja.telefone_whatsapp, 'Oi! Qual é o cardápio de hoje?')}>
            Falar no WhatsApp
          </a>
        </>
      )}
    </div>
  );
}
