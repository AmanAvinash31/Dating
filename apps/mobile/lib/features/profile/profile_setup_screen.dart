import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import 'preferences_screen.dart';
import 'profile_photos_screen.dart';

class ProfileSetupScreen extends StatefulWidget {
  const ProfileSetupScreen({super.key, required this.accessToken});

  final String accessToken;

  @override
  State<ProfileSetupScreen> createState() => _ProfileSetupScreenState();
}

class _ProfileSetupScreenState extends State<ProfileSetupScreen> {
  final _name = TextEditingController();
  final _bio = TextEditingController();
  final _gender = TextEditingController();
  String _visibility = 'discoverable';
  String _ageAssuranceStatus = 'not_started';
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String? _notice;

  Options get _authOptions => Options(headers: {'Authorization': 'Bearer ${widget.accessToken}'});

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  @override
  void dispose() {
    _name.dispose();
    _bio.dispose();
    _gender.dispose();
    super.dispose();
  }

  Future<void> _loadProfile() async {
    try {
      final response = await ApiClient.instance.dio.get('/profiles/me', options: _authOptions);
      final data = response.data as Map;
      _name.text = data['display_name']?.toString() ?? '';
      _bio.text = data['bio']?.toString() ?? '';
      _gender.text = data['gender_identity']?.toString() ?? '';
      _visibility = data['visibility']?.toString() ?? 'discoverable';
      _ageAssuranceStatus = data['ageAssuranceStatus']?.toString() ?? 'not_started';
    } on DioException catch (error) {
      if (error.response?.statusCode != 404) {
        _error = 'Unable to load your profile. Please try again.';
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _saveProfile() async {
    if (_name.text.trim().isEmpty) {
      setState(() => _error = 'Add a display name to continue.');
      return;
    }
    setState(() { _saving = true; _error = null; _notice = null; });
    try {
      await ApiClient.instance.dio.put(
        '/profiles/me',
        options: _authOptions,
        data: {
          'displayName': _name.text.trim(),
          'bio': _bio.text.trim(),
          if (_gender.text.trim().isNotEmpty) 'genderIdentity': _gender.text.trim(),
          'visibility': _visibility,
        },
      );
      setState(() => _notice = 'Your profile has been saved.');
    } on DioException catch (error) {
      final data = error.response?.data;
      final message = data is Map ? data['message']?.toString() : null;
      setState(() => _error = message ?? 'Could not save your profile.');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    return Scaffold(
      appBar: AppBar(title: const Text('Your profile')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 500),
          child: ListView(
            padding: const EdgeInsets.all(24),
            children: [
              Text('A little about you.', style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              const Text('Your profile can be updated at any time. Keep personal contact details private.'),
              const SizedBox(height: 24),
              if (_ageAssuranceStatus != 'verified')
                Card(
                  color: const Color(0xFFFFF5E8),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Icon(Icons.verified_user_outlined, color: Color(0xFF9A5A16)),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Age assurance required',
                                style: TextStyle(fontWeight: FontWeight.w800),
                              ),
                              const SizedBox(height: 5),
                              Text(
                                'You can finish your profile and preferences now. Discovery and matching stay locked until an approved age-assurance process verifies your age. Provider integration is not available yet.',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              if (_ageAssuranceStatus != 'verified') const SizedBox(height: 12),
              TextField(controller: _name, maxLength: 60, decoration: const InputDecoration(labelText: 'Display name', border: OutlineInputBorder())),
              const SizedBox(height: 14),
              TextField(controller: _bio, maxLength: 1000, maxLines: 4, decoration: const InputDecoration(labelText: 'About me', alignLabelWithHint: true, border: OutlineInputBorder())),
              const SizedBox(height: 14),
              TextField(controller: _gender, maxLength: 40, decoration: const InputDecoration(labelText: 'Gender identity (optional)', border: OutlineInputBorder())),
              const SizedBox(height: 14),
              DropdownButtonFormField<String>(
                initialValue: _visibility,
                decoration: const InputDecoration(labelText: 'Profile visibility', border: OutlineInputBorder()),
                items: const [
                  DropdownMenuItem(value: 'discoverable', child: Text('Visible in discovery')),
                  DropdownMenuItem(value: 'hidden', child: Text('Hidden from discovery')),
                ],
                onChanged: (value) => setState(() => _visibility = value ?? 'discoverable'),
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
                onPressed: _saving ? null : _saveProfile,
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFF176B55), minimumSize: const Size.fromHeight(54)),
                child: _saving ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('Save profile'),
              ),
              const SizedBox(height: 10),
              OutlinedButton(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => PreferencesScreen(accessToken: widget.accessToken)),
                ),
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                child: const Text('Continue to discovery preferences'),
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => ProfilePhotosScreen(accessToken: widget.accessToken)),
                ),
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                icon: const Icon(Icons.add_a_photo_outlined),
                label: const Text('Add profile photos'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
