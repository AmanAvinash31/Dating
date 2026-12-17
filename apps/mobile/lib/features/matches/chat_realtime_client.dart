import 'dart:async';

import 'package:socket_io_client/socket_io_client.dart' as io;

class ChatRealtimeClient {
  io.Socket? _socket;
  bool _refreshingAuth = false;
  bool _disposed = false;

  void connect({
    required String matchId,
    required String accessToken,
    required Future<String?> Function() refreshAccessToken,
    required void Function(Map<String, dynamic> message) onMessage,
  }) {
    _disposed = false;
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
    socket.onConnectError((_) {
      unawaited(_refreshAndReconnect(socket, refreshAccessToken));
    });
    socket.on('disconnect', (reason) {
      if (reason == 'io server disconnect') {
        unawaited(_refreshAndReconnect(socket, refreshAccessToken));
      }
    });
    socket.on('chat:message', (data) {
      if (data is Map && !_disposed) {
        onMessage(Map<String, dynamic>.from(data));
      }
    });
    socket.connect();
  }

  Future<void> _refreshAndReconnect(
    io.Socket socket,
    Future<String?> Function() refreshAccessToken,
  ) async {
    if (_refreshingAuth || _disposed || _socket != socket) return;
    _refreshingAuth = true;
    try {
      final refreshed = await refreshAccessToken();
      if (refreshed != null && !_disposed && _socket == socket) {
        socket.auth = {'token': refreshed};
        socket.connect();
      }
    } finally {
      _refreshingAuth = false;
    }
  }

  void dispose() {
    _disposed = true;
    _socket?.disconnect();
    _socket?.dispose();
    _socket = null;
  }
}
