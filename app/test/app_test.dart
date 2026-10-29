import 'dart:async';

import 'package:amppark/app.dart';
import 'package:amppark/config.dart';
import 'package:amppark/strings.dart';
import 'package:amppark/widgets/listen_button.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

final _config = AppConfig(apiBase: 'http://10.0.2.2:5000', devAuth: true, isRelease: false);

void main() {
  testWidgets('signed out shows the sign-in screen, signed in shows the shell', (tester) async {
    final auth = FakeAuthService();
    final api = apiWith(
      (r) async => r.url.path == '/api/me' ? jsonResponse(profileJson) : jsonResponse({'count': 0, 'listings': []}),
      auth,
    );
    await tester.pumpWidget(AmpParkApp(config: _config, auth: auth, api: api, location: FakeLocation()));
    await tester.pump();
    expect(find.text(Strings.signInWithGoogle), findsOneWidget);
    expect(find.byKey(const Key('home-shell')), findsNothing);

    auth.setSignedIn(true);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('home-shell')), findsOneWidget);
    expect(find.text(Strings.signInWithGoogle), findsNothing);
    expect(find.text(Strings.tabExplore), findsOneWidget);
  });

  testWidgets('the tabs switch', (tester) async {
    final auth = FakeAuthService()..setSignedIn(true);
    final api = apiWith((r) async {
      switch (r.url.path) {
        case '/api/me':
          return jsonResponse(profileJson);
        case '/api/hosts/listings':
          return jsonResponse({'listings': [listingJson('l1', 'Sri Ganesh Dhaba', hostId: 'u1')]});
        case '/api/hosts/bookings':
        case '/api/bookings/mine':
          return jsonResponse({'bookings': []});
        default:
          return jsonResponse({'count': 0, 'listings': []});
      }
    }, auth);
    await tester.pumpWidget(AmpParkApp(config: _config, auth: auth, api: api, location: FakeLocation()));
    await tester.pumpAndSettle();
    await tester.tap(find.text(Strings.tabHost));
    await tester.pumpAndSettle();
    expect(find.text(Strings.hostTitle), findsOneWidget);
    await tester.tap(find.text(Strings.tabBookings));
    await tester.pumpAndSettle();
    expect(find.text(Strings.bookingsTitle), findsOneWidget);
  });

  testWidgets('the speaker reaches the first screen and every page or sheet opened over it', (tester) async {
    final speaker = FakeSpeaker();
    final auth = FakeAuthService();
    final api = apiWith((r) async => jsonResponse({'count': 0, 'listings': []}), auth);
    await tester.pumpWidget(AmpParkApp(config: _config, auth: auth, api: api, location: FakeLocation(), speaker: speaker));
    await tester.pump();
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(speaker.spokenTexts, [Strings.signInSpoken]);

    // A bottom sheet sits under the navigator, so the scope must sit above it.
    final context = tester.element(find.byType(Scaffold).first);
    unawaited(showModalBottomSheet<void>(context: context, builder: (_) => const ListenButton(text: 'From a sheet')));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(ListenButton).last);
    await tester.pump();
    expect(speaker.spokenTexts.last, 'From a sheet');
  });

  testWidgets('without a speaker the app still runs and the Listen button does nothing', (tester) async {
    final auth = FakeAuthService();
    final api = apiWith((r) async => jsonResponse({'count': 0, 'listings': []}), auth);
    await tester.pumpWidget(AmpParkApp(config: _config, auth: auth, api: api, location: FakeLocation()));
    await tester.pump();
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(tester.takeException(), isNull);
  });

  testWidgets('an expired session returns to sign-in with the notice', (tester) async {
    final auth = FakeAuthService()..setSignedIn(true);
    final api = apiWith((r) async => jsonResponse({'error': 'unauthorized'}, 401), auth);
    await tester.pumpWidget(AmpParkApp(config: _config, auth: auth, api: api, location: FakeLocation()));
    await tester.pumpAndSettle();
    expect(find.text(Strings.signInWithGoogle), findsOneWidget);
    expect(find.text(Strings.errUnauthorized), findsOneWidget);
  });
}
