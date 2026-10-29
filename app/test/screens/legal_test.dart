import 'package:amppark/screens/legal.dart';
import 'package:amppark/strings.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  // Task 11 (release) removes these checks once lawyer-reviewed text replaces the placeholders.
  test('every legal body starts with the placeholder warning', () {
    for (final body in [Strings.termsBody, Strings.privacyBody, Strings.grievanceBody]) {
      expect(body, startsWith(Strings.legalPlaceholder));
    }
    expect(Strings.legalPlaceholder, 'PLACEHOLDER - NOT LEGAL ADVICE - REPLACE BEFORE LAUNCH');
  });

  testWidgets('the legal screen shows its title and text', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: LegalScreen(title: Strings.termsTitle, body: Strings.termsBody)));
    expect(find.text(Strings.termsTitle), findsOneWidget);
    expect(find.textContaining(Strings.legalPlaceholder), findsOneWidget);
  });
}
