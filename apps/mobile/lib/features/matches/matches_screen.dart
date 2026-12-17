import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import 'chat_screen.dart';

class MatchesScreen extends StatefulWidget {
  const MatchesScreen({super.key, required this.accessToken});

  final String accessToken;

  @override
  State<MatchesScreen> createState() => _MatchesScreenState();
}

class _MatchesScreenState extends State<MatchesScreen> {
  List<Map<String, dynamic>> _matches = [];
  bool _loading = true;
  String? _error;

  Options get _authOptions => Options(headers: {'Authorization': 'Bearer ${widget.accessToken}'});

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final response = await ApiClient.instance.dio.get('/matches', options: _authOptions);
      final items = (response.data['items'] as List? ?? [])
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .toList();
      setState(() => _matches = items);
    } on DioException catch (error) {
      final data = error.response?.data;
      setState(() => _error = data is Map ? data['message']?.toString() : 'Could not load matches.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Your connections'),
        actions: [IconButton(onPressed: _loading ? null : _load, icon: const Icon(Icons.refresh))],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!, textAlign: TextAlign.center))
              : _matches.isEmpty
                  ? const Center(
                      child: Padding(
                        padding: EdgeInsets.all(32),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.favorite_border_rounded, size: 54, color: Color(0xFF176B55)),
                            SizedBox(height: 16),
                            Text('Your matches will appear here.', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
                            SizedBox(height: 8),
                            Text('When two people like each other, a new connection begins.', textAlign: TextAlign.center, style: TextStyle(color: Colors.black54)),
                          ],
                        ),
                      ),
                    )
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView.separated(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        itemCount: _matches.length,
                        separatorBuilder: (_, __) => const Divider(height: 1, indent: 76),
                        itemBuilder: (context, index) {
                          final match = _matches[index];
                          final name = match['displayName']?.toString() ?? 'Member';
                          final lastMessage = match['lastMessage']?.toString();
                          return ListTile(
                            contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                            leading: CircleAvatar(
                              radius: 26,
                              backgroundColor: const Color(0xFFE5EEE8),
                              child: Text(name.isEmpty ? '?' : name[0].toUpperCase(), style: const TextStyle(color: Color(0xFF176B55), fontWeight: FontWeight.w700)),
                            ),
                            title: Text(name, style: const TextStyle(fontWeight: FontWeight.w700)),
                            subtitle: Text(lastMessage?.isNotEmpty == true ? lastMessage! : 'You matched. Say hello.', maxLines: 1, overflow: TextOverflow.ellipsis),
                            trailing: const Icon(Icons.chevron_right),
                            onTap: () async {
                              await Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (_) => ChatScreen(
                                    accessToken: widget.accessToken,
                                    matchId: match['id'].toString(),
                                    otherUserId: match['otherUserId'].toString(),
                                    displayName: name,
                                  ),
                                ),
                              );
                              if (mounted) await _load();
                            },
                          );
                        },
                      ),
                    ),
    );
  }
}
