import 'package:amppark/api/models.dart';
import 'package:amppark/auth/session.dart';
import 'package:amppark/screens/station.dart';
import 'package:amppark/strings.dart';
import 'package:amppark/util/service_icons.dart';
import 'package:amppark/widgets/listen_button.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/backend.dart';
import '../support/fakes.dart';

Future<void> _pump(
  WidgetTester tester,
  FakeBackend backend, {
  Map<String, dynamic>? json,
  void Function(Booking)? onBooked,
  FakeSpeaker? speaker,
}) async {
  tester.view.physicalSize = const Size(900, 2600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  final listingMap = json ?? listingJson('l1', 'Sri Ganesh Dhaba');
  backend.listing ??= {...listingMap, 'attest_safety': true, 'landmark': 'Opp. KMF dairy'};
  final api = backend.api;
  final auth = FakeAuthService()..setSignedIn(true);
  final session = Session(auth, api);
  await session.start();
  await tester.pumpWidget(MaterialApp(
    home: withSpeaker(
      speaker ?? FakeSpeaker(),
      StationScreen(
        api: api,
        listing: Listing.fromJson(listingMap),
        session: session,
        onOpenTerms: () {},
        onBooked: onBooked ?? (_) {},
      ),
    ),
  ));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('the Listen button reads the place, its rates and its reliability', (tester) async {
    final speaker = FakeSpeaker();
    await _pump(tester, FakeBackend(), speaker: speaker);
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    final said = speaker.spokenTexts.single;
    expect(said, contains('Sri Ganesh Dhaba'));
    expect(said, contains('35 rupees per hour charging'));
    expect(said, contains('25 rupees per hour parking'));
    expect(said, contains('reliable'));
  });

  testWidgets('the rates are shown next to the icon of what the place offers', (tester) async {
    final json = listingJson('l1', 'Bay', services: 'PARKING_ONLY', charging: 0, parking: 2000);
    await _pump(tester, FakeBackend()..listing = json, json: json);
    expect(find.byIcon(serviceIcon(ServiceType.parking)), findsOneWidget);
  });

  testWidgets('shows the place, its rates and what the host confirmed', (tester) async {
    await _pump(tester, FakeBackend());
    expect(find.text('Sri Ganesh Dhaba'), findsWidgets);
    expect(find.text('₹35.00/hr charging + ₹25.00/hr parking'), findsOneWidget);
    expect(find.text(Strings.hostConfirmedSafety), findsOneWidget);
    expect(find.text('Opp. KMF dairy'), findsOneWidget);
  });

  testWidgets('does not claim safety checks the host never confirmed', (tester) async {
    final backend = FakeBackend()..listing = listingJson('l1', 'Seeded place');
    await _pump(tester, backend);
    expect(find.text(Strings.hostConfirmedSafety), findsNothing);
  });

  testWidgets('lists the recent reports', (tester) async {
    final backend = FakeBackend()
      ..reports = [
        {'report_type': 'WORKING', 'comment': 'all good', 'created_at': '2026-10-29T09:00:00.000Z'},
        {'report_type': 'POWER_CUT', 'comment': null, 'created_at': '2026-10-28T09:00:00.000Z'},
      ];
    await _pump(tester, backend);
    expect(find.text(Strings.reportWorking), findsOneWidget);
    expect(find.text('all good'), findsOneWidget);
    expect(find.text(Strings.reportPowerCut), findsOneWidget);
  });

  testWidgets('says so when there are no reports', (tester) async {
    await _pump(tester, FakeBackend());
    expect(find.text(Strings.noReports), findsOneWidget);
  });

  testWidgets('the host cannot book their own place', (tester) async {
    await _pump(tester, FakeBackend(), json: listingJson('l1', 'Mine', hostId: 'u1'));
    expect(find.byKey(const Key('book-button')), findsNothing);
    expect(find.text(Strings.yourOwnPlace), findsOneWidget);
  });

  testWidgets('a driver can report a place, the host cannot report their own', (tester) async {
    await _pump(tester, FakeBackend());
    await tester.tap(find.byKey(const Key('report-button')));
    await tester.pumpAndSettle();
    expect(find.text(Strings.reportPrompt), findsOneWidget);
  });

  testWidgets('the host has no Report button on their own place', (tester) async {
    await _pump(tester, FakeBackend(), json: listingJson('l1', 'Mine', hostId: 'u1'));
    expect(find.byKey(const Key('report-button')), findsNothing);
  });

  testWidgets('a place that is not taking bookings disables Book', (tester) async {
    final json = {...listingJson('l1', 'Closed'), 'available': false};
    await _pump(tester, FakeBackend(), json: json);
    expect(tester.widget<FilledButton>(find.byKey(const Key('book-button'))).onPressed, isNull);
    expect(find.text(Strings.notTakingBookings), findsOneWidget);
  });

  testWidgets('Book opens the booking sheet', (tester) async {
    await _pump(tester, FakeBackend());
    await tester.tap(find.byKey(const Key('book-button')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('confirm')), findsOneWidget);
  });

  testWidgets('if the detail cannot be loaded the listing from the list still shows', (tester) async {
    final backend = FakeBackend(); // no listing set: GET /api/listings/l1 -> 404
    tester.view.physicalSize = const Size(900, 2600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    final api = backend.api;
    final auth = FakeAuthService()..setSignedIn(true);
    final session = Session(auth, api);
    await session.start();
    await tester.pumpWidget(MaterialApp(
      home: StationScreen(
        api: api,
        listing: Listing.fromJson(listingJson('l1', 'Sri Ganesh Dhaba')),
        session: session,
        onOpenTerms: () {},
        onBooked: (_) {},
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Sri Ganesh Dhaba'), findsWidgets);
    expect(find.text(Strings.errNotFound), findsOneWidget);
  });
}
