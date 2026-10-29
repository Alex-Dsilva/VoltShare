import 'dart:async';

import 'package:amppark/api/models.dart';
import 'package:amppark/auth/session.dart';
import 'package:amppark/screens/booking_sheet.dart';
import 'package:amppark/strings.dart';
import 'package:amppark/util/service_icons.dart';
import 'package:amppark/widgets/listen_button.dart';
import 'package:amppark/widgets/service_tile.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/backend.dart';
import '../support/fakes.dart';

final _noon = DateTime(2026, 10, 30, 9, 20); // the sheet defaults to the next full hour: 10:00 local

Future<void> _pump(
  WidgetTester tester,
  FakeBackend backend, {
  Listing? listing,
  VoidCallback? onTerms,
  void Function(Booking)? onBooked,
  FakeSpeaker? speaker,
}) async {
  tester.view.physicalSize = const Size(900, 2600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  final api = backend.api;
  final auth = FakeAuthService()..setSignedIn(true);
  final session = Session(auth, api);
  await session.start();
  await tester.pumpWidget(MaterialApp(
    home: withSpeaker(
      speaker ?? FakeSpeaker(),
      Scaffold(
        body: BookingSheet(
          api: api,
          listing: listing ?? Listing.fromJson(listingJson('l1', 'Sri Ganesh Dhaba')),
          session: session,
          onBooked: onBooked ?? (_) {},
          onOpenTerms: onTerms ?? () {},
          now: () => _noon,
        ),
      ),
    ),
  ));
  await tester.pumpAndSettle();
}

FilledButton _confirm(WidgetTester tester) => tester.widget<FilledButton>(find.byKey(const Key('confirm')));

Future<void> _tickTerms(WidgetTester tester) async {
  await tester.tap(find.byKey(const Key('terms-check')));
  await tester.pump();
}

FakeBackend _backendWithPlate() => FakeBackend()..profile = {...profileJson, 'vehicle_reg': 'KA01EV1234'};

void main() {
  testWidgets('a parking-only listing offers only parking', (tester) async {
    final listing = Listing.fromJson(listingJson('l1', 'Bay', services: 'PARKING_ONLY', charging: 0, parking: 2000));
    await _pump(tester, _backendWithPlate(), listing: listing);
    expect(find.text(Strings.serviceParking), findsOneWidget);
    expect(find.text(Strings.serviceBoth), findsNothing);
    expect(find.text(Strings.serviceCharging), findsNothing);
  });

  testWidgets('a place with both services lets the driver choose', (tester) async {
    await _pump(tester, _backendWithPlate());
    expect(find.text(Strings.serviceBoth), findsOneWidget);
    expect(find.text(Strings.serviceCharging), findsOneWidget);
    expect(find.text(Strings.serviceParking), findsOneWidget);
  });

  testWidgets('confirm stays disabled until the plate is valid and the terms are ticked', (tester) async {
    await _pump(tester, FakeBackend());
    expect(_confirm(tester).onPressed, isNull);

    await tester.enterText(find.byKey(const Key('reg-field')), 'HELLO');
    await tester.pump();
    expect(find.text(Strings.regError), findsOneWidget);
    expect(_confirm(tester).onPressed, isNull);

    await tester.enterText(find.byKey(const Key('reg-field')), 'ka 01-ev1234');
    await tester.pump();
    expect(find.text(Strings.regError), findsNothing);
    expect(_confirm(tester).onPressed, isNull, reason: 'terms not ticked yet');

    await _tickTerms(tester);
    expect(_confirm(tester).onPressed, isNotNull);
  });

  testWidgets('confirm sends one booking in UTC with the chosen service and the normalised plate', (tester) async {
    final backend = _backendWithPlate();
    await _pump(tester, backend);
    await tester.tap(find.text(Strings.serviceParking));
    await tester.pump();
    await _tickTerms(tester);
    await tester.tap(find.byKey(const Key('confirm')));
    await tester.pumpAndSettle();

    expect(backend.bookCalls, 1);
    final body = backend.lastBookBody!;
    expect(body['listingId'], 'l1');
    expect(body['service_selected'], 'PARKING_ONLY');
    expect(body['duration_hours'], 1);
    expect(body['vehicle_reg'], 'KA01EV1234');
    expect(find.text(Strings.bookedTitle), findsOneWidget);
  });

  testWidgets('the start is the next full hour in local time, sent as the same instant in UTC', (tester) async {
    final backend = _backendWithPlate();
    await _pump(tester, backend);
    expect(find.textContaining('10:00'), findsOneWidget, reason: 'shown in the phone\'s local time');
    await _tickTerms(tester);
    await tester.tap(find.byKey(const Key('confirm')));
    await tester.pumpAndSettle();

    final sent = DateTime.parse(backend.lastBookBody!['start_at'] as String);
    expect(sent.isUtc, isTrue);
    expect(sent, DateTime(2026, 10, 30, 10).toUtc());
    expect((backend.lastBookBody!['start_at'] as String).endsWith('Z'), isTrue);
  });

  testWidgets('tapping confirm twice sends one request', (tester) async {
    final backend = _backendWithPlate()..bookGate = Completer<void>();
    await _pump(tester, backend);
    await _tickTerms(tester);
    await tester.tap(find.byKey(const Key('confirm')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('confirm')), warnIfMissed: false);
    await tester.pump();
    expect(backend.bookCalls, 1);
    backend.bookGate!.complete();
    await tester.pumpAndSettle();
    expect(backend.bookCalls, 1);
  });

  testWidgets('slot_taken shows its message and keeps the sheet open', (tester) async {
    final backend = _backendWithPlate()..onBook = (r) => jsonResponse({'error': 'slot_taken'}, 409);
    await _pump(tester, backend);
    await _tickTerms(tester);
    await tester.tap(find.byKey(const Key('confirm')));
    await tester.pumpAndSettle();
    expect(find.text(Strings.errSlotTaken), findsOneWidget);
    expect(find.text(Strings.bookedTitle), findsNothing);
    expect(_confirm(tester).onPressed, isNotNull, reason: 'the driver can pick another time and retry');
  });

  testWidgets('the amount shown after booking is the server\'s, not a recomputed one', (tester) async {
    final backend = _backendWithPlate()..bookAmountPaise = 9999;
    await _pump(tester, backend);
    await _tickTerms(tester);
    await tester.tap(find.byKey(const Key('confirm')));
    await tester.pumpAndSettle();
    expect(find.textContaining('₹99.99'), findsOneWidget);
    expect(find.textContaining('₹60.00'), findsNothing);
  });

  testWidgets('done hands the booking to the caller', (tester) async {
    Booking? got;
    await _pump(tester, _backendWithPlate(), onBooked: (b) => got = b);
    await _tickTerms(tester);
    await tester.tap(find.byKey(const Key('confirm')));
    await tester.pumpAndSettle();
    await tester.tap(find.text(Strings.done));
    expect(got?.id, 'bk-1234567890');
  });

  testWidgets('the profile pre-fills the plate and EV, and the estimate follows', (tester) async {
    final backend = FakeBackend()..profile = {...profileJson, 'vehicle_reg': 'KA01EV1234', 'ev_model': olaJson['modelName']};
    await _pump(tester, backend);
    expect(find.widgetWithText(TextField, 'KA01EV1234'), findsOneWidget);
    expect(find.text('+31 km · +26%'), findsOneWidget);
    expect(find.text(Strings.totalLine('₹60.00')), findsOneWidget);
  });

  testWidgets('without a chosen EV only the total is shown', (tester) async {
    await _pump(tester, _backendWithPlate());
    expect(find.text('Facility usage & short-term parking licence fee: ₹60.00'), findsOneWidget);
    expect(find.textContaining(' km'), findsNothing);
  });

  testWidgets('what the driver pays is a facility fee, never electricity, before and after booking', (tester) async {
    final backend = _backendWithPlate()..bookAmountPaise = 6000;
    await _pump(tester, backend);
    final electricity = find.textContaining(RegExp('electricity', caseSensitive: false));
    expect(find.textContaining('licence fee'), findsOneWidget);
    expect(electricity, findsNothing);
    await _tickTerms(tester);
    await tester.tap(find.byKey(const Key('confirm')));
    await tester.pumpAndSettle();
    expect(find.textContaining('licence fee'), findsOneWidget);
    expect(electricity, findsNothing);
  });

  testWidgets('the waiver banner is shown, word for word, above the Terms checkbox, and is not a checkbox', (tester) async {
    await _pump(tester, _backendWithPlate());
    expect(
      Strings.waiverBanner,
      'This is a peer-to-peer community listing. Hosts provide socket access “as-is”. '
      'The platform and host assume no liability for grid voltage drops or slow charging speeds.',
    );
    expect(find.text(Strings.waiverBanner), findsOneWidget);
    expect(tester.getTopLeft(find.text(Strings.waiverBanner)).dy, lessThan(tester.getTopLeft(find.byKey(const Key('terms-check'))).dy));
    expect(find.ancestor(of: find.text(Strings.waiverBanner), matching: find.byType(Checkbox)), findsNothing);
    expect(find.ancestor(of: find.text(Strings.waiverBanner), matching: find.byType(CheckboxListTile)), findsNothing);
    expect(_confirm(tester).onPressed, isNull, reason: 'reading the banner is not agreeing to the Terms');
  });

  testWidgets('a parking-only booking is not shown a waiver about sockets', (tester) async {
    final listing = Listing.fromJson(listingJson('l1', 'Bay', services: 'PARKING_ONLY', charging: 0, parking: 2000));
    await _pump(tester, _backendWithPlate(), listing: listing);
    expect(find.text(Strings.waiverBanner), findsNothing);
  });

  testWidgets('choosing parking only on a place with both hides the socket waiver, choosing both brings it back', (tester) async {
    await _pump(tester, _backendWithPlate());
    await tester.tap(find.text(Strings.serviceParking));
    await tester.pump();
    expect(find.text(Strings.waiverBanner), findsNothing);
    await tester.tap(find.text(Strings.serviceBoth));
    await tester.pump();
    expect(find.text(Strings.waiverBanner), findsOneWidget);
  });

  testWidgets('the service choice is large icon tiles, one selected with a check', (tester) async {
    await _pump(tester, _backendWithPlate());
    expect(find.byType(ServiceTile), findsNWidgets(3));
    expect(find.byIcon(serviceIcon(ServiceType.charging)), findsOneWidget);
    expect(find.byIcon(serviceIcon(ServiceType.parking)), findsOneWidget);
    expect(find.byIcon(Icons.check_circle), findsOneWidget);
    await tester.tap(find.text(Strings.serviceParking));
    await tester.pump();
    expect(find.descendant(of: find.widgetWithText(ServiceTile, Strings.serviceParking), matching: find.byIcon(Icons.check_circle)), findsOneWidget);
    expect(find.text(Strings.totalLine('₹25.00')), findsOneWidget);
  });

  testWidgets('with a pass there are four tiles, and the pass tile has the night icon', (tester) async {
    await _pump(tester, _backendWithPlate(), listing: Listing.fromJson(listingJson('l1', 'Sri Ganesh Dhaba', overnight: 25000)));
    expect(find.byType(ServiceTile), findsNWidgets(4));
    expect(find.byIcon(serviceIcon(ServiceType.overnight)), findsOneWidget);
  });

  testWidgets('a place offering one service shows its icon and name, not a choice', (tester) async {
    final listing = Listing.fromJson(listingJson('l1', 'Bay', services: 'PARKING_ONLY', charging: 0, parking: 2000));
    await _pump(tester, _backendWithPlate(), listing: listing);
    expect(find.byType(ServiceTile), findsNothing);
    expect(find.byIcon(serviceIcon(ServiceType.parking)), findsOneWidget);
    expect(find.text(Strings.serviceParking), findsOneWidget);
  });

  testWidgets('the chosen EV is shown with a scooter, rickshaw, car or truck icon', (tester) async {
    for (final (category, icon) in [
      ('2W Scooter / Bike', Icons.two_wheeler),
      ('3W Auto / Cargo', Icons.electric_rickshaw),
      ('4W Passenger Car', Icons.directions_car),
      ('Light Commercial Vehicle (LCV)', Icons.local_shipping),
    ]) {
      final backend = FakeBackend()
        ..vehicles = [{...olaJson, 'category': category}]
        ..profile = {...profileJson, 'vehicle_reg': 'KA01EV1234', 'ev_model': olaJson['modelName']};
      await _pump(tester, backend);
      expect(find.descendant(of: find.byKey(const Key('vehicle-field')), matching: find.byIcon(icon)), findsOneWidget, reason: category);
      await tester.pumpWidget(const SizedBox());
    }
  });

  testWidgets('the Listen button reads the place, its rates and the total, and follows the choice', (tester) async {
    final speaker = FakeSpeaker();
    await _pump(tester, _backendWithPlate(), speaker: speaker);
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(speaker.spokenTexts.single, contains('Sri Ganesh Dhaba'));
    expect(speaker.spokenTexts.single, contains('35 rupees per hour charging'));
    expect(speaker.spokenTexts.single, contains('licence fee: 60 rupees'));

    await tester.tap(find.text(Strings.serviceParking));
    await tester.pump();
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(speaker.spokenTexts.last, contains('licence fee: 25 rupees'));
  });

  testWidgets('the Terms link calls back', (tester) async {
    var opened = 0;
    await _pump(tester, _backendWithPlate(), onTerms: () => opened++);
    await tester.tap(find.text(Strings.viewTerms));
    expect(opened, 1);
  });

  testWidgets('a new plate is saved to the profile after booking', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend);
    await tester.enterText(find.byKey(const Key('reg-field')), 'ka01ev1234');
    await _tickTerms(tester);
    await tester.tap(find.byKey(const Key('confirm')));
    await tester.pumpAndSettle();
    final puts = backend.where('PUT', '/api/me').toList();
    expect(puts, hasLength(1));
    expect(puts.single.body, contains('KA01EV1234'));
  });

  testWidgets('a plate already on the profile is not saved again', (tester) async {
    final backend = _backendWithPlate();
    await _pump(tester, backend);
    await _tickTerms(tester);
    await tester.tap(find.byKey(const Key('confirm')));
    await tester.pumpAndSettle();
    expect(backend.where('PUT', '/api/me'), isEmpty);
  });

  testWidgets('the duration slider runs 1 to 6 hours in half-hour steps', (tester) async {
    await _pump(tester, _backendWithPlate());
    final slider = tester.widget<Slider>(find.byType(Slider));
    expect(slider.min, 1);
    expect(slider.max, 6);
    expect(slider.divisions, 10);
  });

  Listing passListing() => Listing.fromJson(listingJson('l1', 'Sri Ganesh Dhaba', overnight: 25000));

  testWidgets('a place without a pass does not offer the overnight pass', (tester) async {
    await _pump(tester, _backendWithPlate());
    expect(find.text(Strings.serviceOvernight), findsNothing);
  });

  testWidgets('a place with a pass offers it next to the hourly choices', (tester) async {
    await _pump(tester, _backendWithPlate(), listing: passListing());
    expect(find.text(Strings.serviceOvernight), findsOneWidget);
    expect(find.text(Strings.serviceBoth), findsOneWidget);
  });

  testWidgets('choosing the pass sets 8 to 12 hours, the next 8 pm and the flat total', (tester) async {
    await _pump(tester, _backendWithPlate(), listing: passListing());
    await tester.tap(find.text(Strings.serviceOvernight));
    await tester.pump();
    final slider = tester.widget<Slider>(find.byType(Slider));
    expect((slider.min, slider.max, slider.divisions, slider.value), (8.0, 12.0, 8, 10.0));
    expect(find.textContaining('8:00'), findsOneWidget, reason: 'the pass starts at the next 8 pm by default');
    expect(find.text(Strings.totalLine('₹250.00')), findsOneWidget);
  });

  testWidgets('booking the pass sends OVERNIGHT, the hours and the 8 pm start in UTC', (tester) async {
    final backend = _backendWithPlate()..bookAmountPaise = 25000;
    await _pump(tester, backend, listing: passListing());
    await tester.tap(find.text(Strings.serviceOvernight));
    await tester.pump();
    await _tickTerms(tester);
    await tester.tap(find.byKey(const Key('confirm')));
    await tester.pumpAndSettle();

    final body = backend.lastBookBody!;
    expect(body['service_selected'], 'OVERNIGHT');
    expect(body['duration_hours'], 10);
    expect(DateTime.parse(body['start_at'] as String), DateTime(2026, 10, 30, 20).toUtc());
    expect(find.textContaining('₹250.00'), findsOneWidget);
  });

  testWidgets('with an EV chosen the pass estimate uses the pass hours, capped at the battery', (tester) async {
    final backend = FakeBackend()..profile = {...profileJson, 'vehicle_reg': 'KA01EV1234', 'ev_model': olaJson['modelName']};
    await _pump(tester, backend, listing: passListing());
    await tester.tap(find.text(Strings.serviceOvernight));
    await tester.pump();
    expect(find.text('+119 km · +100%'), findsOneWidget);
    expect(find.text(Strings.totalLine('₹250.00')), findsOneWidget);
  });

  testWidgets('switching back from the pass restores the hourly range and start', (tester) async {
    await _pump(tester, _backendWithPlate(), listing: passListing());
    await tester.tap(find.text(Strings.serviceOvernight));
    await tester.pump();
    await tester.tap(find.text(Strings.serviceBoth));
    await tester.pump();
    final slider = tester.widget<Slider>(find.byType(Slider));
    expect((slider.min, slider.max, slider.divisions, slider.value), (1.0, 6.0, 10, 1.0));
    expect(find.textContaining('10:00'), findsOneWidget);
    expect(find.text(Strings.totalLine('₹60.00')), findsOneWidget);
  });
}
