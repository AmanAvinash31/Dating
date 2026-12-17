import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import 'chat_realtime_client.dart';

class ChatScreen extends StatefulWidget {
  const ChatScreen({
    super.key,
    required this.accessToken,
    required this.matchId,
    required this.otherUserId,
    required this.displayName,
  });

  final String accessToken;
  final String matchId;
  final String otherUserId;
  final String displayName;

  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  final _composer = TextEditingController();
  final _scroll = ScrollController();
  List<Map<String, dynamic>> _messages = [];
  bool _loading = true;
  bool _sending = false;
  bool _loadingOlder = false;
  String? _nextBefore;
  String? _nextBeforeId;
  String? _error;
  late final ChatRealtimeClient _realtime;

  Options get _authOptions => Options(headers: {'Authorization': 'Bearer ${widget.accessToken}'});

  @override
  void initState() {
    super.initState();
    _realtime = ChatRealtimeClient();
    unawaited(_initializeChat());
  }

  Future<void> _initializeChat() async {
    await _loadMessages();
    if (!mounted) return;
    final token = ApiClient.instance.accessToken ?? widget.accessToken;
    _realtime.connect(
      matchId: widget.matchId,
      accessToken: token,
      refreshAccessToken: ApiClient.instance.refreshSession,
      onMessage: (message) {
        if (!mounted) return;
        final exists = _messages.any((item) => item['id'] == message['id']);
        if (!exists) {
          setState(() => _messages.add(message));
          _scrollToBottom();
        }
      },
    );
  }

  @override
  void dispose() {
    _composer.dispose();
    _scroll.dispose();
    _realtime.dispose();
    super.dispose();
  }

  Future<void> _loadMessages() async {
    try {
      final response = await ApiClient.instance.dio.get(
        '/matches/${widget.matchId}/messages',
        queryParameters: {'limit': 100},
        options: _authOptions,
      );
      final items = (response.data['items'] as List? ?? [])
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .toList();
      if (!mounted) return;
      setState(() {
        _messages = items;
        final cursor = response.data['nextCursor'];
        _nextBefore = cursor is Map ? cursor['before']?.toString() : null;
        _nextBeforeId = cursor is Map ? cursor['beforeId']?.toString() : null;
        _error = null;
      });
    } on DioException catch (error) {
      final data = error.response?.data;
      if (mounted) setState(() => _error = data is Map ? data['message']?.toString() : 'Could not load messages.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadOlderMessages() async {
    if (_loadingOlder || _nextBefore == null || _nextBeforeId == null) return;
    setState(() => _loadingOlder = true);
    final oldMaxExtent = _scroll.hasClients ? _scroll.position.maxScrollExtent : 0.0;
    try {
      final response = await ApiClient.instance.dio.get(
        '/matches/${widget.matchId}/messages',
        queryParameters: {
          'limit': 100,
          'before': _nextBefore,
          'beforeId': _nextBeforeId,
        },
        options: _authOptions,
      );
      final items = (response.data['items'] as List? ?? [])
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .toList();
      final cursor = response.data['nextCursor'];
      if (!mounted) return;
      setState(() {
        final existingIds = _messages.map((message) => message['id']).toSet();
        final newItems = items.where(
          (incoming) => !existingIds.contains(incoming['id']),
        );
        _messages.insertAll(0, newItems);
        _nextBefore = cursor is Map ? cursor['before']?.toString() : null;
        _nextBeforeId = cursor is Map ? cursor['beforeId']?.toString() : null;
      });
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_scroll.hasClients) {
          final addedExtent = _scroll.position.maxScrollExtent - oldMaxExtent;
          _scroll.jumpTo(_scroll.position.pixels + addedExtent);
        }
      });
    } on DioException {
      if (mounted) setState(() => _error = 'Could not load older messages.');
    } finally {
      if (mounted) setState(() => _loadingOlder = false);
    }
  }

  Future<void> _send() async {
    final body = _composer.text.trim();
    if (body.isEmpty || _sending) return;
    setState(() { _sending = true; _error = null; });
    try {
      final response = await ApiClient.instance.dio.post(
        '/matches/${widget.matchId}/messages',
        options: _authOptions,
        data: {'body': body},
      );
      if (!mounted) return;
      final sentMessage = Map<String, dynamic>.from(response.data as Map);
      setState(() {
        if (!_messages.any((item) => item['id'] == sentMessage['id'])) {
          _messages.add(sentMessage);
        }
        _composer.clear();
      });
      _scrollToBottom();
    } on DioException catch (error) {
      final data = error.response?.data;
      setState(() => _error = data is Map ? data['message']?.toString() : 'Message could not be sent.');
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) {
        _scroll.animateTo(
          _scroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _reportMessage(String messageId) async {
    const reasons = ['harassment', 'scam', 'spam', 'sexual_content', 'threat', 'other'];
    final reason = await showDialog<String>(
      context: context,
      builder: (context) => SimpleDialog(
        title: const Text('Report this message'),
        children: reasons
            .map(
              (reason) => SimpleDialogOption(
                onPressed: () => Navigator.of(context).pop(reason),
                child: Text(reason.replaceAll('_', ' ')),
              ),
            )
            .toList(),
      ),
    );
    if (reason == null) return;
    try {
      await ApiClient.instance.dio.post(
        '/safety/message-reports',
        options: _authOptions,
        data: {'messageId': messageId, 'reason': reason},
      );
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Report submitted for review.')));
    } on DioException {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not submit report. Please try again.')));
    }
  }

  Future<void> _reportUser() async {
    const categories = [
      'harassment',
      'scam',
      'fake_profile',
      'underage',
      'sexual_content',
      'spam',
      'other',
    ];
    final category = await showDialog<String>(
      context: context,
      builder: (context) => SimpleDialog(
        title: const Text('Report this member'),
        children: categories
            .map(
              (value) => SimpleDialogOption(
                onPressed: () => Navigator.of(context).pop(value),
                child: Text(value.replaceAll('_', ' ')),
              ),
            )
            .toList(),
      ),
    );
    if (category == null) return;
    try {
      await ApiClient.instance.dio.post(
        '/safety/user-reports',
        options: _authOptions,
        data: {'userId': widget.otherUserId, 'category': category},
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Your report has been submitted for review.')),
        );
      }
    } on DioException {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not submit the report. Please try again.')),
        );
      }
    }
  }

  Future<void> _safetyAction(String action) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(
          action == 'block' ? 'Block this member?' : 'End this match?',
        ),
        content: Text(
          action == 'block'
              ? 'They will no longer be able to contact you or appear in discovery.'
              : 'This connection and its chat will become unavailable.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(context).pop(true), child: Text(action == 'block' ? 'Block member' : 'End match')),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      if (action == 'block') {
        await ApiClient.instance.dio.post(
          '/safety/blocks',
          options: _authOptions,
          data: {'userId': widget.otherUserId},
        );
      } else {
        await ApiClient.instance.dio.delete('/matches/${widget.matchId}', options: _authOptions);
      }
      if (mounted) Navigator.of(context).pop();
    } on DioException {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('The action could not be completed.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    const forest = Color(0xFF176B55);
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.displayName),
        actions: [
          IconButton(onPressed: _loadMessages, icon: const Icon(Icons.refresh), tooltip: 'Refresh messages'),
          PopupMenuButton<String>(
            onSelected: (action) {
              if (action == 'report') {
                unawaited(_reportUser());
              } else {
                unawaited(_safetyAction(action));
              }
            },
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'report', child: Text('Report member')),
              PopupMenuItem(value: 'block', child: Text('Block member')),
              PopupMenuItem(value: 'unmatch', child: Text('End match')),
            ],
          ),
        ],
      ),
      body: Column(
        children: [
          if (_nextBefore != null)
            TextButton.icon(
              onPressed: _loadingOlder ? null : _loadOlderMessages,
              icon: _loadingOlder
                  ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.history_rounded),
              label: const Text('Load older messages'),
            ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _messages.isEmpty
                    ? const Center(child: Text('Say hello and start the conversation.', style: TextStyle(color: Colors.black54)))
                    : ListView.builder(
                        controller: _scroll,
                        padding: const EdgeInsets.fromLTRB(16, 18, 16, 20),
                        itemCount: _messages.length,
                        itemBuilder: (context, index) {
                          final message = _messages[index];
                          final mine = message['senderUserId'] == null
                              ? false
                              : message['senderUserId'].toString() != widget.otherUserId;
                          final bubble = Align(
                            alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                            child: Container(
                              constraints: const BoxConstraints(maxWidth: 300),
                              margin: const EdgeInsets.only(bottom: 10),
                              padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 11),
                              decoration: BoxDecoration(
                                color: mine ? forest : Colors.white,
                                borderRadius: BorderRadius.only(
                                  topLeft: const Radius.circular(18),
                                  topRight: const Radius.circular(18),
                                  bottomLeft: Radius.circular(mine ? 18 : 4),
                                  bottomRight: Radius.circular(mine ? 4 : 18),
                                ),
                                border: mine ? null : Border.all(color: Colors.black12),
                              ),
                              child: Text(
                                message['body']?.toString() ?? '',
                                style: TextStyle(color: mine ? Colors.white : const Color(0xFF182522), height: 1.35),
                              ),
                            ),
                          );
                          if (mine) return bubble;
                          return GestureDetector(
                            onLongPress: () => _reportMessage(message['id'].toString()),
                            child: bubble,
                          );
                        },
                      ),
          ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
              child: Text(_error!, style: const TextStyle(color: Colors.red)),
            ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _composer,
                      minLines: 1,
                      maxLines: 4,
                      maxLength: 2000,
                      textCapitalization: TextCapitalization.sentences,
                      decoration: InputDecoration(
                        hintText: 'Write a message…',
                        counterText: '',
                        filled: true,
                        fillColor: Colors.white,
                        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(24), borderSide: BorderSide.none),
                      ),
                      onSubmitted: (_) => _send(),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    onPressed: _sending ? null : _send,
                    icon: _sending
                        ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : const Icon(Icons.send_rounded),
                    style: IconButton.styleFrom(backgroundColor: forest, foregroundColor: Colors.white),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
