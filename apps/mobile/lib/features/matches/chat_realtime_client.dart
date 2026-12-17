import 'package:socket_io_client/socket_io_client.dart' as io;

import '../../core/api_client.dart';

class ChatRealtimeClient {
  io.Socket? _socket;
  bool _refreshingAuth = false;

  void connect({
    required String matchId,
    required String accessToken,
    required Future<String?> Function() refreshAccessToken,
    required void Function(Map<String, dynamic> message) onMessage,
  }) {
    final api = Uri.parse(
      const String.fromEnvironment(
        'API_BASE_URL',
        defaultValue: 'http://10.0.2.2:3000/v1',
      ),
    );
    final origin = '${api.scheme}://${api.authority}';
    final socket = io.io(
      '$origin/chat',
      io.OptionBuilder()
          .setTransports(['websocket'])
          .disableAutoConnect()
          .setAuth({'token': accessToken})
          .build(),
    );
    _socket = socket;
    socket.onConnect((_) {
      _refreshingAuth = false;
      socket.emit('match:join', {'matchId': matchId});
    });
    socket.onConnectError((_) async {
      if (_refreshingAuth) return;
      _refreshingAuth = true;
      final refreshed = await refreshAccessToken();
      if (refreshed == null || _socket != socket) {
        _refreshingAuth = false;
        return;
      }
      socket.auth = {'token': refreshed};
      socket.connect();
    });
    socket.on('chat:message', (data) {
      if (data is Map) {
        onMessage(Map<String, dynamic>.from(data));
      }
    });
    socket.connect();
  }

  void dispose() {
    _socket?.disconnect();
    _socket?.dispose();
    _socket = null;
  }
}
