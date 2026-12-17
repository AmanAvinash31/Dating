import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../discovery/discovery_screen.dart';

class PreferencesScreen extends StatefulWidget {
  const PreferencesScreen({super.key, required this.accessToken});

  final String accessToken;

  @override
  State<PreferencesScreen> createState() => _PreferencesScreenState();
}

class _PreferencesScreenState extends State<PreferencesScreen> {
  static const _options = <String, String>{
    'woman': 'Women',
    'man': 'Men',
    'non_binary': 'Non-binary',
    'other': 'Other identities',
  };

  RangeValues _ages = const RangeValues(21, 45);
  double _distance = 50;
  final Set<String> _interests = {};
  bool _showMe = true;
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String? _notice;

  Options get _authOptions => Options(headers: {'Authorization': 'Bearer ${widget.accessToken}'});

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final response = await ApiClient.instance.dio.get('/profiles/me/preferences', options: _authOptions);
      final data = response.data as Map;
      final minAge = (data['min_age'] as num?)?.toDouble() ?? 18;
      final maxAge = (data['max_age'] as num?)?.toDouble() ?? 99;
      final boundedMinAge = minAge.clamp(18.0, 99.0).toDouble();
      final boundedMaxAge = maxAge.clamp(boundedMinAge, 99.0).toDouble();
      _ages = RangeValues(boundedMinAge, boundedMaxAge);
      _distance = ((data['max_distance_km'] as num?) ?? 50).toDouble().clamp(1.0, 500.0).toDouble();
      _showMe = data['show_me'] as bool? ?? true;
      final selected = data['interested_in'];
      if (selected is List) {
        _interests
          ..clear()
          ..addAll(selected.map((value) => value.toString()).where(_options.containsKey));
      }
    } on DioException {
      _error = 'Could not load preferences. You can still set them and try saving.';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    setState(() { _saving = true; _error = null; _notice = null; });
    try {
      await ApiClient.instance.dio.put(
        '/profiles/me/preferences',
        options: _authOptions,
        data: {
          'minAge': _ages.start.round(),
          'maxAge': _ages.end.round(),
          'maxDistanceKm': _distance.round(),
          'interestedIn': _interests.toList(),
          'showMe': _showMe,
        },
      );
      setState(() => _notice = 'Your discovery preferences have been saved.');
    } on DioException catch (error) {
      final data = error.response?.data;
      final message = data is Map ? data['message']?.toString() : null;
      setState(() => _error = message ?? 'Could not save preferences.');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    return Scaffold(
      appBar: AppBar(title: const Text('Discovery preferences')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 520),
          child: ListView(
            padding: const EdgeInsets.all(24),
            children: [
              Text('Make discovery yours.', style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              const Text('These settings are applied in both directions. Other members must also fit your preferences.'),
              const SizedBox(height: 28),
              Text('Age range · ${_ages.start.round()}–${_ages.end.round()}', style: const TextStyle(fontWeight: FontWeight.w700)),
              RangeSlider(
                values: _ages,
                min: 18,
                max: 99,
                divisions: 81,
                labels: RangeLabels(_ages.start.round().toString(), _ages.end.round().toString()),
                onChanged: (value) => setState(() => _ages = value),
              ),
              const SizedBox(height: 18),
              Text('Maximum distance · ${_distance.round()} km', style: const TextStyle(fontWeight: FontWeight.w700)),
              Slider(
                value: _distance,
                min: 1,
                max: 500,
                divisions: 99,
                label: '${_distance.round()} km',
                onChanged: (value) => setState(() => _distance = value),
              ),
              const SizedBox(height: 18),
              const Text('Gender identities you are interested in', style: TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 4),
              const Text('Leave all options unselected to include all identities.', style: TextStyle(color: Colors.black54, fontSize: 12)),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 4,
                children: _options.entries.map(
                  (entry) => FilterChip(
                    label: Text(entry.value),
                    selected: _interests.contains(entry.key),
                    onSelected: (selected) => setState(() {
                      if (selected) {
                        _interests.add(entry.key);
                      } else {
                        _interests.remove(entry.key);
                      }
                    }),
                  ),
                ).toList(),
              ),
              const SizedBox(height: 18),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _showMe,
                onChanged: (value) => setState(() => _showMe = value),
                title: const Text('Show my profile in discovery'),
                subtitle: const Text('Turn this off to temporarily hide your profile.'),
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(_error!, style: const TextStyle(color: Colors.red)),
              ],
              if (_notice != null) ...[
                const SizedBox(height: 12),
                Text(_notice!, style: const TextStyle(color: Color(0xFF176B55))),
              ],
              const SizedBox(height: 22),
              FilledButton(
                onPressed: _saving ? null : _save,
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFF176B55), minimumSize: const Size.fromHeight(54)),
                child: _saving ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('Save preferences'),
              ),
              if (_notice != null) ...[
                const SizedBox(height: 10),
                OutlinedButton(
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => DiscoveryScreen(accessToken: widget.accessToken)),
                  ),
                  style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                  child: const Text('Start discovering'),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
