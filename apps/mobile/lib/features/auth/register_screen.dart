import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import '../../core/api_client.dart';

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _api = ApiClient.instance;
  DateTime? _dateOfBirth;
  bool _submitting = false;
  bool _acceptedAdultTerms = false;
  bool _obscurePassword = true;
  String? _error;
  bool _submitted = false;
  bool _resending = false;
  String? _resendMessage;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  String _dateString(DateTime value) =>
      '${value.year.toString().padLeft(4, '0')}-${value.month.toString().padLeft(2, '0')}-${value.day.toString().padLeft(2, '0')}';

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: DateTime(now.year - 25, now.month, now.day),
      firstDate: DateTime(now.year - 120),
      lastDate: now,
      helpText: 'Your date of birth',
    );
    if (picked != null) setState(() => _dateOfBirth = picked);
  }

  Future<void> _resendVerification() async {
    setState(() { _resending = true; _resendMessage = null; });
    try {
      await _api.dio.post(
        '/auth/resend-verification',
        data: {'email': _email.text.trim()},
      );
      if (mounted) setState(() => _resendMessage = 'If your account still needs verification, a new email will be sent when delivery is configured.');
    } on DioException {
      if (mounted) setState(() => _resendMessage = 'We could not process the request. Please try again later.');
    } finally {
      if (mounted) setState(() => _resending = false);
    }
  }

  Future<void> _register() async {
    FocusScope.of(context).unfocus();
    if (!_formKey.currentState!.validate()) return;
    if (_dateOfBirth == null) {
      setState(() => _error = 'Select your date of birth to continue.');
      return;
    }
    if (!_acceptedAdultTerms) {
      setState(() => _error = 'Please confirm that you are 18 or older.');
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await _api.dio.post(
        '/auth/register',
        data: {
          'email': _email.text.trim(),
          'password': _password.text,
          'dateOfBirth': _dateString(_dateOfBirth!),
        },
      );
      if (!mounted) return;
      setState(() => _submitted = true);
    } on DioException catch (error) {
      final data = error.response?.data;
      final message = data is Map<String, dynamic>
          ? data['message']?.toString()
          : null;
      setState(() => _error = message ?? 'We could not create your account. Please try again.');
    } catch (_) {
      setState(() => _error = 'Something went wrong. Please try again.');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    const forest = Color(0xFF176B55);
    return Scaffold(
      appBar: AppBar(backgroundColor: Colors.transparent),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(26, 10, 26, 36),
              child: _submitted
                  ? _VerificationPending(\n                      email: _email.text.trim(),\n                      onResend: _resendVerification,\n                      resending: _resending,\n                      resendMessage: _resendMessage,\n                    )
                  : Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(Icons.favorite_rounded, color: forest, size: 34),
                          const SizedBox(height: 26),
                          Text(
                            'Start with something real.',
                            style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: -1.1,
                                ),
                          ),
                          const SizedBox(height: 10),
                          Text(
                            'Create your account. Your profile and discovery preferences come next.',
                            style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                                  color: Colors.black54,
                                  height: 1.5,
                                ),
                          ),
                          const SizedBox(height: 30),
                          TextFormField(
                            controller: _email,
                            keyboardType: TextInputType.emailAddress,
                            autofillHints: const [AutofillHints.email],
                            decoration: const InputDecoration(
                              labelText: 'Email address',
                              prefixIcon: Icon(Icons.mail_outline),
                              border: OutlineInputBorder(),
                            ),
                            validator: (value) {
                              final email = value?.trim() ?? '';
                              if (email.isEmpty || !email.contains('@') || !email.contains('.')) {
                                return 'Enter a valid email address.';
                              }
                              return null;
                            },
                          ),
                          const SizedBox(height: 16),
                          TextFormField(
                            controller: _password,
                            obscureText: _obscurePassword,
                            autofillHints: const [AutofillHints.newPassword],
                            decoration: InputDecoration(
                              labelText: 'Password',
                              helperText: 'At least 12 characters, with upper/lowercase, number and symbol.',
                              prefixIcon: const Icon(Icons.lock_outline),
                              suffixIcon: IconButton(
                                onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                                icon: Icon(_obscurePassword ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                              ),
                              border: const OutlineInputBorder(),
                            ),
                            validator: (value) {
                              final password = value ?? '';
                              if (password.length < 12 ||
                                  !RegExp(r'[A-Z]').hasMatch(password) ||
                                  !RegExp(r'[a-z]').hasMatch(password) ||
                                  !RegExp(r'[0-9]').hasMatch(password) ||
                                  !RegExp(r'[^A-Za-z0-9]').hasMatch(password)) {
                                return 'Use a stronger password that meets all requirements.';
                              }
                              return null;
                            },
                          ),
                          const SizedBox(height: 16),
                          OutlinedButton.icon(
                            onPressed: _pickDate,
                            icon: const Icon(Icons.calendar_month_outlined),
                            label: Text(_dateOfBirth == null
                                ? 'Select date of birth'
                                : 'Date of birth · ${_dateString(_dateOfBirth!)}',),
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size.fromHeight(52),
                              alignment: Alignment.centerLeft,
                            ),
                          ),
                          const SizedBox(height: 10),
                          CheckboxListTile(
                            contentPadding: EdgeInsets.zero,
                            value: _acceptedAdultTerms,
                            onChanged: (value) => setState(() => _acceptedAdultTerms = value ?? false),
                            controlAffinity: ListTileControlAffinity.leading,
                            title: const Text('I confirm that I am at least 18 years old.'),
                            subtitle: const Text('Your date of birth is checked by the server.'),
                          ),
                          if (_error != null) ...[
                            const SizedBox(height: 8),
                            Text(_error!, style: const TextStyle(color: Colors.red, height: 1.4)),
                          ],
                          const SizedBox(height: 18),
                          FilledButton(
                            onPressed: _submitting ? null : _register,
                            style: FilledButton.styleFrom(
                              backgroundColor: forest,
                              minimumSize: const Size.fromHeight(54),
                            ),
                            child: _submitting
                                ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                                : const Text('Create account'),
                          ),
                          const SizedBox(height: 18),
                          const Center(
                            child: Text(
                              'A safer dating experience starts with honest information.',
                              textAlign: TextAlign.center,
                              style: TextStyle(color: Colors.black54, fontSize: 12, height: 1.5),
                            ),
                          ),
                        ],
                      ),
                    ),
            ),
          ),
        ),
      ),
    );
  }
}

class _VerificationPending extends StatelessWidget {
  const _VerificationPending({
    required this.email,
    required this.onResend,
    required this.resending,
    required this.resendMessage,
  });

  final String email;
  final VoidCallback onResend;
  final bool resending;
  final String? resendMessage;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Icon(Icons.mark_email_read_outlined, size: 48, color: Color(0xFF176B55)),
        const SizedBox(height: 24),
        Text('Check your inbox.', style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 12),
        Text('We received the registration request for $email. Follow the verification link in your email before signing in.'),
        const SizedBox(height: 18),
        const Text('If email delivery is not configured on the server, account verification cannot complete yet.'),
        const SizedBox(height: 18),
        OutlinedButton(
          onPressed: resending ? null : onResend,
          child: resending
              ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2))
              : const Text('Resend verification email'),
        ),
        if (resendMessage != null) ...[
          const SizedBox(height: 10),
          Text(resendMessage!, style: const TextStyle(color: Color(0xFF176B55))),
        ],
      ],
    );
  }
}
