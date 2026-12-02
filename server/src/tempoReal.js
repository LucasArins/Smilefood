import { Server } from 'socket.io';
import { verificarToken, conferirAssinatura } from './auth.js';

let io = null;

/**
 * Atualização em tempo real (RF10 / RNF05) via WebSocket.
 * - Painel da cozinha entra na sala "estab:<id>" (precisa do token de login).
 * - Tela de acompanhamento do cliente entra na sala "pedido:<id>" (precisa da assinatura do link).
 */
export function iniciarTempoReal(httpServer) {
  io = new Server(httpServer, { cors: { origin: true } });
  io.on('connection', (socket) => {
    const { token, pedido, assinatura } = socket.handshake.auth || {};
    if (token) {
      try {
        const u = verificarToken(token);
        socket.join(`estab:${u.id_estabelecimento}`);
      } catch {
        /* token inválido: ignora */
      }
    }
    if (pedido && conferirAssinatura(pedido, assinatura)) {
      socket.join(`pedido:${pedido}`);
    }
  });
  return io;
}

export function avisarPainel(idEstabelecimento, evento, dados) {
  io?.to(`estab:${idEstabelecimento}`).emit(evento, dados);
}

export function avisarCliente(idPedido, evento, dados) {
  io?.to(`pedido:${idPedido}`).emit(evento, dados);
}
