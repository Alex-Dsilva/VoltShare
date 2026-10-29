import 'dart:async';

import 'package:amppark/screens/sign_in.dart';
import 'package:amppark/strings.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/fakes.dart';

Widget _screen(FakeAuthService auth, {bool dev = false, String? notice}) =>
    MaterialApp(home: SignInScreen(auth: auth, showDevSignIn: dev, notice: notice));

void main() {
  testWidgets('tapping the Google button twice signs in once', (tester) async {
    final auth = FakeAuthService()..signInGate = Completer<void>();
    await tester.pumpWidget(_screen(auth));
    await tester.tap(find.text(Strings.signInWithGoogle));
    await tester.pump();
    await tester.tap(find.text(Strings.signInWithGoogle));
    await tester.pump();
    expect(auth.signIns, 1);
    auth.signInGate!.complete();
    await tester.pumpAndSettle();
  });

  testWidgets('the dev sign-in button appears only when asked for', (tester) async {
    await tester.pumpWidget(_screen(FakeAuthService()));
    expect(find.text(Strings.continueAsDev), findsNothing);
    await tester.pumpWidget(_screen(FakeAuthService(), dev: true));
    expect(find.text(Strings.continueAsDev), findsOneWidget);
  });

  testWidgets('the dev button signs in', (tester) async {
    final auth = FakeAuthService();
    await tester.pumpWidget(_screen(auth, dev: true));
    await tester.tap(find.text(Strings.continueAsDev));
    await tester.pumpAndSettle();
    expect(auth.signIns, 1);
  });

  testWidgets('shows the notice it was given', (tester) async {
    await tester.pumpWidget(_screen(FakeAuthService(), notice: Strings.errUnauthorized));
    expect(find.text(Strings.errUnauthorized), findsOneWidget);
  });

  testWidgets('a failed sign-in shows a message and the button works again', (tester) async {
    final auth = FakeAuthService()..signInError = Exception('boom');
    await tester.pumpWidget(_screen(auth));
    await tester.tap(find.text(Strings.signInWithGoogle));
    await tester.pumpAndSettle();
    expect(find.text(Strings.errGeneric), findsOneWidget);

    auth.signInError = null;
    await tester.tap(find.text(Strings.signInWithGoogle));
    await tester.pumpAndSettle();
    expect(auth.signIns, 2);
  });
}
