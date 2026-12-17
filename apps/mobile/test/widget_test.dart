import 'package:dating_mobile/features/auth/register_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('registration screen explains account setup', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(home: RegisterScreen()),
    );

    expect(find.text('Start with something real.'), findsOneWidget);
    expect(find.text('Create account'), findsOneWidget);
    expect(find.text('I confirm that I am at least 18 years old.'), findsOneWidget);
  });
}
