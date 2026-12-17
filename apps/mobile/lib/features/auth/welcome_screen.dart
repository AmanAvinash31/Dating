import 'package:flutter/material.dart';

import 'register_screen.dart';
import 'sign_in_screen.dart';

class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    const forest = Color(0xFF176B55);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Padding(
              padding: const EdgeInsets.all(28),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.favorite_rounded, color: forest, size: 42),
                  const SizedBox(height: 30),
                  Text('Meet with intention.', style: Theme.of(context).textTheme.headlineLarge?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -1.3)),
                  const SizedBox(height: 12),
                  Text('A more thoughtful way to build meaningful connections.', style: Theme.of(context).textTheme.bodyLarge?.copyWith(color: Colors.black54, height: 1.55)),
                  const SizedBox(height: 34),
                  FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: forest, minimumSize: const Size.fromHeight(54)),
                    onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const RegisterScreen())),
                    child: const Text('Create an account'),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton(
                    style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(54), foregroundColor: forest),
                    onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const SignInScreen())),
                    child: const Text('I already have an account'),
                  ),
                  const SizedBox(height: 20),
                  const Text('For adults aged 18 and over.', style: TextStyle(color: Colors.black45, fontSize: 12)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
