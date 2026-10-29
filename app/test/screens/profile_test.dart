import 'dart:async';

import 'package:amppark/auth/session.dart';
import 'package:amppark/screens/profile.dart';
import 'package:amppark/strings.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../support/backend.dart';
import '../support/fakes.dart';

class _Setup {
  _Setup(this.backend, this.auth, this.session);

  final FakeBackend backend;
  final FakeAuthService auth;
  final Session session;
}

Future<_Setup> _pump(WidgetTester tester, {FakeBackend? backend, bool signedIn = true}) async {
  tester.view.physicalSize = const Size(900, 3000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  final b = backend ?? FakeBackend();
  final auth = FakeAuthService();
  if (signedIn) auth.setSignedIn(true);
  final api = b.api;
  final session = Session(auth, api);
  await session.start();
  await tester.pumpWidget(MaterialApp(home: Scaffold(body: ProfileScreen(session: session, api: api, auth: auth))));
  await tester.pumpAndSettle();
  return _Setup(b, auth, session);
}

Future<void> _enter(WidgetTester tester, String key, String text) async {
  await tester.enterText(find.byKey(Key(key)), text);
  await tester.pump();
}

bool _saveEnabled(WidgetTester tester) => tester.widget<FilledButton>(find.byKey(const Key('save-profile'))).onPressed != null;

Future<void> _openDelete(WidgetTester tester) async {
  await tester.ensureVisible(find.byKey(const Key('delete-account')));
  await tester.tap(find.byKey(const Key('delete-account')));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('shows the account email and the saved details', (tester) async {
    final backend = FakeBackend()..profile = {...profileJson, 'full_name': 'Asha Rao', 'upi_id': 'asha@okaxis'};
    await _pump(tester, backend: backend);
    expect(find.text('asha@example.com'), findsOneWidget);
    expect(find.widgetWithText(TextField, 'Asha Rao'), findsOneWidget);
    expect(find.widgetWithText(TextField, 'asha@okaxis'), findsOneWidget);
  });

  testWidgets('Save is off until something valid changes, then sends only what changed', (tester) async {
    final s = await _pump(tester);
    expect(_saveEnabled(tester), isFalse);

    await _enter(tester, 'name-field', 'Asha Rao');
    await _enter(tester, 'upi-field', 'asha@okaxis');
    expect(_saveEnabled(tester), isTrue);
    await tester.tap(find.byKey(const Key('save-profile')));
    await tester.pumpAndSettle();

    final put = s.backend.where('PUT', '/api/me').single;
    expect(put.body, contains('"full_name":"Asha Rao"'));
    expect(put.body, contains('"upi_id":"asha@okaxis"'));
    expect(put.body, isNot(contains('phone')));
    expect(s.session.profile?.fullName, 'Asha Rao');
    expect(find.text(Strings.profileSaved), findsOneWidget);
  });

  testWidgets('a bad UPI id, phone number or number plate blocks Save and says why', (tester) async {
    await _pump(tester);
    await _enter(tester, 'upi-field', 'nope');
    expect(find.text(Strings.upiError), findsOneWidget);
    expect(_saveEnabled(tester), isFalse);
    await _enter(tester, 'upi-field', '');

    await _enter(tester, 'phone-field', '12345');
    expect(find.text(Strings.phoneError), findsOneWidget);
    expect(_saveEnabled(tester), isFalse);
    await _enter(tester, 'phone-field', '');

    await _enter(tester, 'reg-field', 'HELLO');
    expect(find.text(Strings.regError), findsOneWidget);
    expect(_saveEnabled(tester), isFalse);
    await _enter(tester, 'reg-field', 'ka01ev1234');
    expect(_saveEnabled(tester), isTrue);
  });

  testWidgets('a rejected save keeps what was typed and shows the server\'s reason', (tester) async {
    final backend = FakeBackend()
      ..onUpdateMe = (r) => jsonResponse({'error': 'invalid_input', 'message': 'upi_id must look like name@bank'}, 400);
    await _pump(tester, backend: backend);
    await _enter(tester, 'name-field', 'Asha Rao');
    await tester.tap(find.byKey(const Key('save-profile')));
    await tester.pumpAndSettle();
    expect(find.text('upi_id must look like name@bank'), findsOneWidget);
    expect(find.widgetWithText(TextField, 'Asha Rao'), findsOneWidget, reason: 'the form keeps what was typed');
    expect(_saveEnabled(tester), isTrue, reason: 'the user can fix it and try again');
  });

  testWidgets('Sign out signs out', (tester) async {
    final s = await _pump(tester);
    await tester.ensureVisible(find.byKey(const Key('sign-out')));
    await tester.tap(find.byKey(const Key('sign-out')));
    await tester.pumpAndSettle();
    expect(s.auth.signOuts, 1);
  });

  testWidgets('the Terms, Privacy and Help links open the legal screens', (tester) async {
    await _pump(tester);
    for (final (key, title) in [
      ('open-terms', Strings.termsTitle),
      ('open-privacy', Strings.privacyTitle),
      ('open-grievance', Strings.grievanceTitle),
    ]) {
      await tester.ensureVisible(find.byKey(Key(key)));
      await tester.tap(find.byKey(Key(key)));
      await tester.pumpAndSettle();
      expect(find.text(title), findsOneWidget, reason: key);
      expect(find.textContaining(Strings.legalPlaceholder), findsOneWidget, reason: key);
      await tester.pageBack();
      await tester.pumpAndSettle();
    }
  });

  group('delete account', () {
    testWidgets('needs the typed word DELETE', (tester) async {
      final s = await _pump(tester);
      await _openDelete(tester);
      bool enabled() => tester.widget<TextButton>(find.byKey(const Key('confirm-delete'))).onPressed != null;
      expect(enabled(), isFalse);
      await _enter(tester, 'delete-word', 'delete');
      expect(enabled(), isFalse, reason: 'it must be exactly DELETE');
      await _enter(tester, 'delete-word', 'DELETE');
      expect(enabled(), isTrue);
      expect(s.backend.deleteMeCalls, 0);
    });

    testWidgets('deletes the server data, then the sign-in account, then signs out, once', (tester) async {
      final backend = FakeBackend()..deleteMeGate = Completer<void>();
      final s = await _pump(tester, backend: backend);
      await _openDelete(tester);
      await _enter(tester, 'delete-word', 'DELETE');
      await tester.tap(find.byKey(const Key('confirm-delete')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('confirm-delete')), warnIfMissed: false);
      await tester.pump();
      expect(backend.deleteMeCalls, 1);
      expect(s.auth.deletes, 0, reason: 'the sign-in account is only deleted after the server data');

      backend.deleteMeGate!.complete();
      await tester.pumpAndSettle();
      expect(backend.deleteMeCalls, 1);
      expect(s.auth.deletes, 1);
      expect(s.auth.signOuts, 1);
    });

    testWidgets('if the server refuses, the user stays signed in and sees the error', (tester) async {
      final backend = FakeBackend()..onDeleteMe = (r) => http.Response('{"error":"internal"}', 500, headers: {'content-type': 'application/json'});
      final s = await _pump(tester, backend: backend);
      await _openDelete(tester);
      await _enter(tester, 'delete-word', 'DELETE');
      await tester.tap(find.byKey(const Key('confirm-delete')));
      await tester.pumpAndSettle();
      expect(s.auth.deletes, 0);
      expect(s.auth.signOuts, 0);
      expect(s.session.signedIn, isTrue);
      expect(find.text(Strings.errGeneric), findsOneWidget);
    });

    testWidgets('if deleting the sign-in account needs a fresh sign-in, it asks again and retries once', (tester) async {
      final s = await _pump(tester);
      s.auth.reauthOnce = true;
      await _openDelete(tester);
      await _enter(tester, 'delete-word', 'DELETE');
      await tester.tap(find.byKey(const Key('confirm-delete')));
      await tester.pumpAndSettle();
      expect(s.backend.deleteMeCalls, 1);
      expect(s.auth.signIns, 1, reason: 'one fresh Google sign-in');
      expect(s.auth.deletes, 2, reason: 'the first attempt, then one retry');
      expect(s.auth.signOuts, 1);
    });
  });

  testWidgets('without a profile the screen offers a retry', (tester) async {
    final backend = FakeBackend();
    var fail = true;
    final auth = FakeAuthService()..setSignedIn(true);
    final api = apiWith((r) async => fail ? http.Response('bad', 502) : jsonResponse(backend.profile), auth);
    final session = Session(auth, api);
    await session.start();
    tester.view.physicalSize = const Size(900, 3000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: ProfileScreen(session: session, api: api, auth: auth))));
    await tester.pumpAndSettle();
    expect(find.text(Strings.profileLoadFailed), findsOneWidget);
    fail = false;
    await tester.tap(find.text(Strings.retry));
    await tester.pumpAndSettle();
    expect(find.text('asha@example.com'), findsOneWidget);
  });
}
