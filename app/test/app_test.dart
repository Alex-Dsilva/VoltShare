import 'package:amppark/app.dart';
import 'package:amppark/config.dart';
import 'package:amppark/strings.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

final _config = AppConfig(apiBase: 'http://10.0.2.2:5000', devAuth: true, isRelease: false);

void main() {
  testWidgets('signed out shows the sign-in screen, signed in shows the shell', (tester) async {
    final auth = FakeAuthService();
    final api = apiWith((r) async => jsonResponse(profileJson), auth);
    await tester.pumpWidget(AmpParkApp(config: _config, auth: auth, api: api));
    await tester.pump();
    expect(find.text(Strings.signInWithGoogle), findsOneWidget);
    expect(find.byKey(const Key('home-shell')), findsNothing);

    auth.setSignedIn(true);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('home-shell')), findsOneWidget);
    expect(find.text(Strings.signInWithGoogle), findsNothing);
  });

  testWidgets('an expired session returns to sign-in with the notice', (tester) async {
    final auth = FakeAuthService()..setSignedIn(true);
    final api = apiWith((r) async => jsonResponse({'error': 'unauthorized'}, 401), auth);
    await tester.pumpWidget(AmpParkApp(config: _config, auth: auth, api: api));
    await tester.pumpAndSettle();
    expect(find.text(Strings.signInWithGoogle), findsOneWidget);
    expect(find.text(Strings.errUnauthorized), findsOneWidget);
  });
}
