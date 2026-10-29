import 'package:amppark/auth/session.dart';
import 'package:amppark/strings.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../support/fakes.dart';

void main() {
  test('session loads the profile after sign-in', () async {
    final auth = FakeAuthService();
    final session = Session(auth, apiWith((r) async => jsonResponse(profileJson), auth));
    await session.start();
    expect(session.signedIn, isFalse);
    expect(session.profile, isNull);

    auth.setSignedIn(true);
    await pumpEventQueue();
    expect(session.signedIn, isTrue);
    expect(session.profile!.id, 'u1');
  });

  test('session loads the profile at start when already signed in', () async {
    final auth = FakeAuthService()..setSignedIn(true);
    final session = Session(auth, apiWith((r) async => jsonResponse(profileJson), auth));
    await session.start();
    expect(session.profile!.email, 'asha@example.com');
  });

  test('session clears the profile on sign-out', () async {
    final auth = FakeAuthService()..setSignedIn(true);
    final session = Session(auth, apiWith((r) async => jsonResponse(profileJson), auth));
    await session.start();
    await session.signOut();
    await pumpEventQueue();
    expect(session.signedIn, isFalse);
    expect(session.profile, isNull);
  });

  test('a 401 signs the user out and sets the session-expired notice', () async {
    final auth = FakeAuthService()..setSignedIn(true);
    final session = Session(auth, apiWith((r) async => jsonResponse({'error': 'unauthorized'}, 401), auth));
    await session.start();
    await pumpEventQueue();
    expect(auth.signOuts, 1);
    expect(session.signedIn, isFalse);
    expect(session.notice, Strings.errUnauthorized);
  });

  test('signing in again clears the notice', () async {
    final auth = FakeAuthService()..setSignedIn(true);
    var unauthorized = true;
    final session = Session(
      auth,
      apiWith((r) async => unauthorized ? jsonResponse({'error': 'unauthorized'}, 401) : jsonResponse(profileJson), auth),
    );
    await session.start();
    await pumpEventQueue();
    expect(session.notice, isNotNull);

    unauthorized = false;
    auth.setSignedIn(true);
    await pumpEventQueue();
    expect(session.notice, isNull);
    expect(session.profile, isNotNull);
  });

  test('a network failure while loading the profile keeps the user signed in', () async {
    final auth = FakeAuthService()..setSignedIn(true);
    final session = Session(auth, apiWith((r) async => throw http.ClientException('offline'), auth));
    await session.start();
    expect(session.signedIn, isTrue);
    expect(session.profile, isNull);
    expect(auth.signOuts, 0);
  });
}
