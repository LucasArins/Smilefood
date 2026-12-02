import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './styles.css';

import AdminLayout from './components/AdminLayout.jsx';
import Inicio from './pages/Inicio.jsx';
import Entrar from './pages/Entrar.jsx';
import Cadastro from './pages/Cadastro.jsx';
import CardapioPublico from './pages/CardapioPublico.jsx';
import Loja from './pages/Loja.jsx';
import Acompanhar from './pages/Acompanhar.jsx';
import Painel from './pages/Painel.jsx';
import CardapioDia from './pages/CardapioDia.jsx';
import Itens from './pages/Itens.jsx';
import Relatorios from './pages/Relatorios.jsx';
import Configuracoes from './pages/Configuracoes.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/cadastro" element={<Cadastro />} />

        {/* Cliente: sem login */}
        <Route path="/c/:token" element={<CardapioPublico />} />
        <Route path="/loja/:id" element={<Loja />} />
        <Route path="/acompanhar/:id/:assinatura" element={<Acompanhar />} />

        {/* Proprietário */}
        <Route element={<AdminLayout />}>
          <Route path="/painel" element={<Painel />} />
          <Route path="/cardapio-do-dia" element={<CardapioDia />} />
          <Route path="/cardapio" element={<Itens />} />
          <Route path="/relatorios" element={<Relatorios />} />
          <Route path="/configuracoes" element={<Configuracoes />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
