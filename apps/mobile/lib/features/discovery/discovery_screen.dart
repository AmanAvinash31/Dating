import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../matches/matches_screen.dart';
import '../auth/welcome_screen.dart';

class DiscoveryScreen extends StatefulWidget {
  const DiscoveryScreen({super.key, required this.accessToken});

  final String accessToken;

  @override
  State<DiscoveryScreen> createState() => _DiscoveryScreenState();
}

class _DiscoveryScreenState extends State<DiscoveryScreen> {
  final List<Map<String, dynamic>> _profiles = [];
  bool _loading = true;
  bool _acting = false;
  bool _hasMore = true;
  String? _cursor;
  String? _error;

  Options get _authOptions => Options(
        headers: {'Authorization': 'Bearer ${widget.accessToken}'},
      );

  @override
  void initState() {
    super.initState();
    _loadProfiles();
  }

  Future<void> _confirmSignOut() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Sign out?'),
        content: const Text('You can sign in again whenever you are ready.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Sign out'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    await ApiClient.instance.logout();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const WelcomeScreen()),
      (_) => false,
    );
  }

  Future<void> _loadProfiles() async {
    if (!_hasMore || _acting) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final response = await ApiClient.instance.dio.get(
        '/discovery',
        queryParameters: {
          'limit': 20,
          if (_cursor != null) 'cursor': _cursor,
        },
        options: _authOptions,
      );
      final data = response.data as Map;
      final items = (data['items'] as List? ?? [])
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .toList();
      setState(() {
        _profiles.addAll(items);
        _cursor = data['nextCursor']?.toString();
        _hasMore = _cursor != null;
      });
    } on DioException catch (error) {
      final data = error.response?.data;
      final detail = data is Map ? data['message']?.toString() : null;
      setState(() => _error = detail ?? 'Could not load discovery right now.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _reportProfile() async {
    if (_profiles.isEmpty || _acting) return;
    const reasons = [
      'harassment',
      'scam',
      'fake_profile',
      'underage',
      'sexual_content',
      'spam',
      'other',
    ];
    final reason = await showDialog<String>(
      context: context,
      builder: (context) => SimpleDialog(
        title: const Text('Report this profile'),
        children: reasons
            .map(
              (value) => SimpleDialogOption(
                onPressed: () => Navigator.of(context).pop(value),
                child: Text(value.replaceAll('_', ' ')),
              ),
            )
            .toList(),
      ),
    );
    if (reason == null || !mounted) return;
    try {
      await ApiClient.instance.dio.post(
        '/safety/user-reports',
        options: _authOptions,
        data: {'userId': _profiles.first['userId'], 'category': reason},
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Report submitted for the safety team to review.')),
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

  Future<void> _swipe(String action) async {
    if (_profiles.isEmpty || _acting) return;
    final profile = _profiles.first;
    setState(() {
      _acting = true;
      _error = null;
    });
    try {
      final response = await ApiClient.instance.dio.post(
        '/discovery/swipes',
        options: _authOptions,
        data: {'targetUserId': profile['userId'], 'action': action},
      );
      final result = response.data as Map;
      setState(() => _profiles.removeAt(0));
      if (result['matched'] == true && mounted) {
        await showDialog<void>(
          context: context,
          builder: (context) => AlertDialog(
            icon: const Icon(Icons.favorite, color: Color(0xFF176B55), size: 36),
            title: const Text("It's a match!"),
            content: const Text('You both liked each other. Your new connection is ready in Matches.'),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(context).pop(),
                child: const Text('Continue discovering'),
              ),
            ],
          ),
        );
      }
    } on DioException catch (error) {
      final data = error.response?.data;
      final detail = data is Map ? data['message']?.toString() : null;
      setState(() => _error = detail ?? 'That action could not be saved. Please retry.');
    } finally {
      if (mounted) {
        setState(() => _acting = false);
        if (_profiles.length < 4 && _hasMore) unawaited(_loadProfiles());
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    const forest = Color(0xFF176B55);
    final profile = _profiles.isEmpty ? null : _profiles.first;
    final photos = (profile?['photos'] as List? ?? [])
        .whereType<Map>()
        .map((photo) => Map<String, dynamic>.from(photo))
        .where((photo) => photo['url'] is String)
        .toList();
    final imageUrl = photos.isEmpty ? null : photos.first['url'] as String;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Discover'),
        actions: [
          IconButton(
            tooltip: 'Your connections',
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => MatchesScreen(accessToken: widget.accessToken)),
            ),
            icon: const Icon(Icons.chat_bubble_outline_rounded),
          ),
          IconButton(
            tooltip: 'Sign out',
            onPressed: _acting ? null : _confirmSignOut,
            icon: const Icon(Icons.logout_rounded),
          ),
          IconButton(
            tooltip: 'Refresh discovery',
            onPressed: _loading || _acting ? null : () {
              setState(() {
                _profiles.clear();
                _cursor = null;
                _hasMore = true;
              });
              _loadProfiles();
            },
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 520),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
            child: _loading && profile == null
                ? const Center(child: CircularProgressIndicator())
                : profile == null
                    ? _emptyState()
                    : Column(
                        children: [
                          Expanded(
                            child: GestureDetector(
                              onHorizontalDragEnd: _acting ? null : (details) {
                                final velocity = details.primaryVelocity ?? 0;
                                if (velocity > 250) _swipe('like');
                                if (velocity < -250) _swipe('pass');
                              },
                              child: Card(
                                elevation: 2,
                                clipBehavior: Clip.antiAlias,
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(26)),
                                child: Stack(
                                  fit: StackFit.expand,
                                  children: [
                                    if (imageUrl != null)
                                      Image.network(
                                        imageUrl,
                                        fit: BoxFit.cover,
                                        errorBuilder: (_, __, ___) => _photoPlaceholder(),
                                      )
                                    else
                                      _photoPlaceholder(),
                                    const DecoratedBox(
                                      decoration: BoxDecoration(
                                        gradient: LinearGradient(
                                          begin: Alignment.topCenter,
                                          end: Alignment.bottomCenter,
                                          colors: [Colors.transparent, Color(0xCC000000)],
                                          stops: [0.45, 1],
                                        ),
                                      ),
                                    ),
                                    Positioned(
                                      left: 22,
                                      right: 22,
                                      bottom: 24,
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            '${profile['displayName'] ?? 'Member'}${profile['age'] == null ? '' : ', ${profile['age']}'}',
                                            style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800),
                                          ),
                                          if ((profile['genderIdentity'] ?? '').toString().isNotEmpty) ...[
                                            const SizedBox(height: 4),
                                            Text(profile['genderIdentity'].toString(), style: const TextStyle(color: Colors.white70)),
                                          ],
                                          if ((profile['bio'] ?? '').toString().isNotEmpty) ...[
                                            const SizedBox(height: 12),
                                            Text(profile['bio'].toString(), maxLines: 4, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 15, height: 1.4)),
                                          ],
                                          if (photos.length > 1) ...[
                                            const SizedBox(height: 10),
                                            Text('${photos.length} approved photos', style: const TextStyle(color: Colors.white70, fontSize: 12)),
                                          ],
                                        ],
                                      ),
                                    ),
                                    Positioned(
                                      top: 10,
                                      right: 10,
                                      child: Material(
                                        color: Colors.black45,
                                        shape: const CircleBorder(),
                                        child: PopupMenuButton<String>(
                                          tooltip: 'Report profile',
                                          icon: const Icon(Icons.more_horiz, color: Colors.white),
                                          onSelected: (_) => _reportProfile(),
                                          itemBuilder: (_) => const [
                                            PopupMenuItem(
                                              value: 'report',
                                              child: Text('Report this profile'),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                    if (_acting)
                                      const Positioned(
                                        top: 18,
                                        right: 18,
                                        child: CircularProgressIndicator(color: Colors.white),
                                      ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                          if (_error != null) ...[
                            const SizedBox(height: 10),
                            Text(_error!, style: const TextStyle(color: Colors.red)),
                          ],
                          const SizedBox(height: 14),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              _ActionButton(
                                icon: Icons.close_rounded,
                                label: 'Pass',
                                color: Colors.black54,
                                onPressed: _acting ? null : () => _swipe('pass'),
                              ),
                              const SizedBox(width: 28),
                              _ActionButton(
                                icon: Icons.favorite_rounded,
                                label: 'Like',
                                color: forest,
                                onPressed: _acting ? null : () => _swipe('like'),
                                primary: true,
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          const Text('Swipe right to like · Swipe left to pass', style: TextStyle(color: Colors.black45, fontSize: 12)),
                        ],
                      ),
          ),
        ),
      ),
    );
  }

  Widget _photoPlaceholder() => Container(
        color: const Color(0xFFE7EDE8),
        child: const Center(
          child: Icon(Icons.person_outline_rounded, size: 92, color: Color(0xFF8A9C91)),
        ),
      );

  Widget _emptyState() {
    if (_error != null) {
      final ageGate = _error!.toLowerCase().contains('age verification');
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                ageGate ? Icons.verified_user_outlined : Icons.cloud_off_outlined,
                size: 52,
                color: const Color(0xFF176B55),
              ),
              const SizedBox(height: 16),
              Text(
                ageGate ? 'Age verification required' : 'Discovery is unavailable',
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 10),
              Text(
                ageGate
                    ? 'To protect everyone on the platform, independent age verification must be completed before discovering or matching. The verification provider is not connected yet.'
                    : _error!,
                textAlign: TextAlign.center,
                style: const TextStyle(color: Colors.black54, height: 1.5),
              ),
              const SizedBox(height: 18),
              OutlinedButton(
                onPressed: _loading ? null : _loadProfiles,
                child: const Text('Check again'),
              ),
            ],
          ),
        ),
      );
    }
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.explore_outlined, size: 54, color: Color(0xFF176B55)),
          const SizedBox(height: 16),
          Text(
            'You’re all caught up.',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
          ),
          const SizedBox(height: 8),
          const Text('There are no more profiles to show right now.', textAlign: TextAlign.center, style: TextStyle(color: Colors.black54)),
          const SizedBox(height: 18),
          OutlinedButton(
            onPressed: () {
              setState(() {
                _profiles.clear();
                _cursor = null;
                _hasMore = true;
              });
              unawaited(_loadProfiles());
            },
            child: const Text('Check again'),
          ),
        ],
      ),
    );
  }
}

class _ActionButton extends StatelessWidget {
  const _ActionButton({
    required this.icon,
    required this.label,
    required this.color,
    required this.onPressed,
    this.primary = false,
  });

  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback? onPressed;
  final bool primary;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        IconButton.filled(
          onPressed: onPressed,
          icon: Icon(icon),
          iconSize: 28,
          style: IconButton.styleFrom(
            backgroundColor: primary ? color : Colors.white,
            foregroundColor: primary ? Colors.white : color,
            side: BorderSide(color: color.withValues(alpha: 0.18)),
            fixedSize: const Size(62, 62),
          ),
        ),
        const SizedBox(height: 4),
        Text(label, style: TextStyle(color: color, fontWeight: FontWeight.w600)),
      ],
    );
  }
}
