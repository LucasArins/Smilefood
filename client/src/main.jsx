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
import PlataformaLayout from './components/PlataformaLayout.jsx';
import AdminVisao from './pages/admin/Visao.jsx';
import AdminMarmitarias from './pages/admin/Marmitarias.jsx';
import AdminPedidos from './pages/admin/Pedidos.jsx';
import AdminClientes from './pages/admin/Clientes.jsx';
import AdminAdministradores from './pages/admin/Administradores.jsx';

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

        {/* Administrador da plataforma */}
        <Route element={<PlataformaLayout />}>
          <Route path="/admin" element={<AdminVisao />} />
          <Route path="/admin/marmitarias" element={<AdminMarmitarias />} />
          <Route path="/admin/pedidos" element={<AdminPedidos />} />
          <Route path="/admin/clientes" element={<AdminClientes />} />
          <Route path="/admin/administradores" element={<AdminAdministradores />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
