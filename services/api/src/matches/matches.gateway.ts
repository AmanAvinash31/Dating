import { ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { MatchesService } from './matches.service';

@WebSocketGateway({
  namespace: '/chat',
  cors: { origin: (process.env.CORS_ORIGINS ?? 'http://localhost:3001').split(',').map((v) => v.trim()), credentials: true },
})
export class MatchesGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(private readonly jwt: JwtService, private readonly matches: MatchesService) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token ??
        client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');
      if (typeof token !== 'string' || !token) throw new Error('Missing token');
      const claims = await this.jwt.verifyAsync<{ sub: string; exp?: number }>(token);
      if (!claims.sub || !(await this.matches.canConnect(claims.sub))) {
        throw new Error('Inactive account');
      }
      if (!claims.exp || claims.exp * 1000 <= Date.now()) throw new Error('Expired token');
      client.data.userId = claims.sub;
      client.data.expiryTimer = setTimeout(
        () => client.disconnect(true),
        claims.exp * 1000 - Date.now(),
      );
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    const timer = client.data.expiryTimer as NodeJS.Timeout | undefined;
    if (timer) clearTimeout(timer);
  }

  @SubscribeMessage('match:join')
  async joinMatch(@ConnectedSocket() client: Socket, @MessageBody() payload: { matchId?: string }) {
    const userId = client.data.userId as string | undefined;
    if (!userId || typeof payload?.matchId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.matchId)) {
      return { ok: false };
    }
    const allowed = await this.matches.canAccess(payload.matchId, userId);
    if (!allowed) return { ok: false };
    await client.join(payload.matchId);
    return { ok: true, matchId: payload.matchId };
  }

  publishMessage(matchId: string, message: unknown) {
    this.server.to(matchId).emit('chat:message', message);
  }
}
