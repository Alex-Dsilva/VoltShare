import 'dart:async';
import 'dart:typed_data';

import 'package:amppark/api/models.dart';
import 'package:amppark/screens/host_onboarding.dart';
import 'package:amppark/strings.dart';
import 'package:amppark/util/photo_upload.dart';
import 'package:amppark/widgets/listen_button.dart';
import 'package:amppark/widgets/service_tile.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';

import '../support/backend.dart';
import '../support/fakes.dart';

const _pin = LatLng(12.58, 77.05);

/// Stands in for the map: one button that drops the pin.
Widget _pinPicker(BuildContext context, LatLng center, LatLng? pin, ValueChanged<LatLng> onChanged) => Column(
      children: [
        Text(pin == null ? 'no pin yet' : 'pin at ${pin.latitude}'),
        TextButton(key: const Key('place-pin'), onPressed: () => onChanged(_pin), child: const Text('place pin')),
      ],
    );

Future<PickedPhoto?> _takePhoto() async => (bytes: Uint8List(1000), contentType: 'image/jpeg');

Future<void> _pump(
  WidgetTester tester,
  FakeBackend backend, {
  FakeLocation? location,
  Future<PickedPhoto?> Function()? pickPhoto,
  void Function(Listing)? onDone,
  FakeSpeaker? speaker,
}) async {
  tester.view.physicalSize = const Size(900, 5000); // tall, so the whole page is on screen
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  await tester.pumpWidget(MaterialApp(
    home: withSpeaker(
      speaker ?? FakeSpeaker(),
      HostOnboardingScreen(
        api: backend.api,
        location: location ?? FakeLocation(_pin),
        pickPhoto: pickPhoto ?? _takePhoto,
        onDone: onDone ?? (_) {},
        pinPicker: _pinPicker,
      ),
    ),
  ));
  await tester.pumpAndSettle();
}

Future<void> _tapKey(WidgetTester tester, String key) async {
  await tester.tap(find.byKey(Key(key)));
  await tester.pumpAndSettle();
}

Future<void> _type(WidgetTester tester, String key, String text) async {
  await tester.enterText(find.byKey(Key(key)), text);
  await tester.pump();
}

bool _submitEnabled(WidgetTester tester) => tester.widget<FilledButton>(find.byKey(const Key('submit'))).onPressed != null;

Future<void> _tick(WidgetTester tester, Iterable<String> keys) async {
  for (final k in keys) {
    await tester.tap(find.byKey(Key(k)));
    await tester.pump();
  }
}

const _allBoxes = ['attest-socket', 'attest-mcb', 'attest-parking', 'attest-connection'];

/// Everything a place offering both services needs, except what the test wants to leave out.
Future<void> _fill(WidgetTester tester, {bool title = true, bool photo = true, bool upi = true, Iterable<String> boxes = _allBoxes}) async {
  if (title) await _type(tester, 'title-field', 'Sri Ganesh Dhaba');
  if (photo) await _tapKey(tester, 'take-photo');
  if (upi) await _type(tester, 'upi-field', 'ganesh@okaxis');
  await _tick(tester, boxes);
}

Future<void> _chooseService(WidgetTester tester, String label) async {
  await tester.tap(find.text(label));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('what the place offers is chosen with three large icon tiles, one selected with a check', (tester) async {
    await _pump(tester, FakeBackend());
    expect(find.byType(ServiceTile), findsNWidgets(3));
    expect(find.descendant(of: find.widgetWithText(ServiceTile, Strings.serviceBoth), matching: find.byIcon(Icons.check_circle)), findsOneWidget);
    await _chooseService(tester, Strings.serviceCharging);
    expect(find.descendant(of: find.widgetWithText(ServiceTile, Strings.serviceCharging), matching: find.byIcon(Icons.check_circle)), findsOneWidget);
    expect(find.byIcon(Icons.check_circle), findsOneWidget);
  });

  testWidgets('the Listen button reads what to do on the page', (tester) async {
    final speaker = FakeSpeaker();
    await _pump(tester, FakeBackend(), speaker: speaker);
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(speaker.spokenTexts.single, contains('UPI ID'));
    expect(speaker.spokenTexts.single, contains(Strings.listMyPlace));
  });

  testWidgets('the page is one page: no steps, one button', (tester) async {
    await _pump(tester, FakeBackend());
    expect(find.byKey(const Key('next')), findsNothing);
    expect(find.byKey(const Key('back')), findsNothing);
    expect(find.byKey(const Key('submit')), findsOneWidget);
    for (final section in [Strings.stepWhere, Strings.stepWhat, Strings.stepPhoto, Strings.stepPaid, Strings.stepSafety]) {
      expect(find.text(section), findsOneWidget, reason: section);
    }
  });

  testWidgets('List my place stays off until everything is filled in', (tester) async {
    await _pump(tester, FakeBackend());
    expect(_submitEnabled(tester), isFalse);
    await _type(tester, 'title-field', 'Sri Ganesh Dhaba');
    expect(_submitEnabled(tester), isFalse);
    await _tapKey(tester, 'take-photo');
    expect(_submitEnabled(tester), isFalse);
    await _type(tester, 'upi-field', 'ganesh@okaxis');
    expect(_submitEnabled(tester), isFalse);
    await _tick(tester, _allBoxes);
    expect(_submitEnabled(tester), isTrue);
  });

  testWidgets('every safety box that applies is required', (tester) async {
    for (final left in _allBoxes) {
      await _pump(tester, FakeBackend());
      await _fill(tester, boxes: _allBoxes.where((b) => b != left));
      expect(_submitEnabled(tester), isFalse, reason: 'without $left');
      await _tick(tester, [left]);
      expect(_submitEnabled(tester), isTrue, reason: 'with $left');
      await tester.pumpWidget(const SizedBox());
    }
  });

  testWidgets('a parking-only place is asked only about its parking area', (tester) async {
    await _pump(tester, FakeBackend());
    await _chooseService(tester, Strings.serviceParking);
    expect(find.byKey(const Key('attest-socket')), findsNothing);
    expect(find.byKey(const Key('attest-mcb')), findsNothing);
    expect(find.byKey(const Key('attest-connection')), findsNothing);
    await _fill(tester, boxes: ['attest-parking']);
    expect(_submitEnabled(tester), isTrue);
  });

  testWidgets('a charging-only place is asked about the socket, the MCB and its connection, not parking', (tester) async {
    await _pump(tester, FakeBackend());
    await _chooseService(tester, Strings.serviceCharging);
    expect(find.byKey(const Key('attest-parking')), findsNothing);
    await _fill(tester, boxes: ['attest-socket', 'attest-mcb']);
    expect(_submitEnabled(tester), isFalse, reason: 'the connection box is still missing');
    await _tick(tester, ['attest-connection']);
    expect(_submitEnabled(tester), isTrue);
  });

  testWidgets('the safety boxes use the founder\'s wording', (tester) async {
    await _pump(tester, FakeBackend());
    expect(find.text('I have a heavy-duty 15A/16A socket with proper grounding/earthing.'), findsOneWidget);
    expect(find.text('My socket is connected to a dedicated MCB fuse breaker.'), findsOneWidget);
    expect(find.text('I have a safe outdoor or porch area for parking.'), findsOneWidget);
  });

  testWidgets('submit sends exact paise integers, the service and the attestations', (tester) async {
    final backend = FakeBackend();
    Listing? done;
    await _pump(tester, backend, onDone: (l) => done = l);
    await _fill(tester);
    await _tapKey(tester, 'submit');

    final body = backend.onboardBodies.single;
    expect(body['title'], 'Sri Ganesh Dhaba');
    expect(body['latitude'], 12.58);
    expect(body['longitude'], 77.05);
    expect(body['services_offered'], 'PARKING_AND_CHARGING');
    expect(body['charging_price_per_hr'], 4000);
    expect(body['parking_price_per_hr'], 2000);
    expect(body['photo_url'], 'https://cdn.test/uploads/u1/x.jpg');
    expect(body['upi_id'], 'ganesh@okaxis');
    expect(body['attest_safety'], isTrue);
    expect(body['attest_connection'], isTrue);
    expect(body.containsKey('phone'), isFalse);
    expect(body.containsKey('overnight_price_per_night'), isFalse);
    expect(done?.title, 'Sri Ganesh Dhaba');
  });

  testWidgets('a parking-only listing sends no charging price and no connection attestation', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend);
    await _chooseService(tester, Strings.serviceParking);
    await _type(tester, 'parking-field', '30');
    await _fill(tester, boxes: ['attest-parking']);
    await _tapKey(tester, 'submit');

    final body = backend.onboardBodies.single;
    expect(body['services_offered'], 'PARKING_ONLY');
    expect(body['parking_price_per_hr'], 3000);
    expect(body.containsKey('charging_price_per_hr'), isFalse);
    expect(body['attest_safety'], isTrue);
    expect(body['attest_connection'], isFalse);
  });

  testWidgets('switching to parking-only after ticking the charging boxes sends no connection attestation or pass', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend);
    await _type(tester, 'overnight-field', '250');
    await _fill(tester);
    await _chooseService(tester, Strings.serviceParking);
    await _tapKey(tester, 'submit');

    final body = backend.onboardBodies.single;
    expect(body['services_offered'], 'PARKING_ONLY');
    expect(body['attest_connection'], isFalse);
    expect(body['attest_safety'], isTrue);
    expect(body.containsKey('overnight_price_per_night'), isFalse);
  });

  testWidgets('a bad pass price stops mattering once the place no longer offers both', (tester) async {
    await _pump(tester, FakeBackend());
    await _type(tester, 'overnight-field', '99999');
    await _fill(tester);
    expect(_submitEnabled(tester), isFalse);
    await _chooseService(tester, Strings.serviceParking);
    expect(_submitEnabled(tester), isTrue);
  });

  testWidgets('a rupee amount with paise is converted exactly', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend);
    await _type(tester, 'charging-field', '33.33');
    await _fill(tester);
    await _tapKey(tester, 'submit');
    expect(backend.onboardBodies.single['charging_price_per_hr'], 3333);
  });

  testWidgets('an overnight pass price is sent in paise, within ₹150-₹300', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend);
    await _fill(tester);
    for (final bad in ['149', '301', '0', 'abc']) {
      await _type(tester, 'overnight-field', bad);
      expect(find.text(Strings.overnightLimit), findsOneWidget, reason: bad);
      expect(_submitEnabled(tester), isFalse, reason: bad);
    }
    for (final good in ['150', '300']) {
      await _type(tester, 'overnight-field', good);
      expect(_submitEnabled(tester), isTrue, reason: good);
    }
    await _type(tester, 'overnight-field', '250');
    await _tapKey(tester, 'submit');
    expect(backend.onboardBodies.single['overnight_price_per_night'], 25000);
  });

  testWidgets('the overnight pass is only offered to places with both services', (tester) async {
    await _pump(tester, FakeBackend());
    expect(find.byKey(const Key('overnight-field')), findsOneWidget);
    await _chooseService(tester, Strings.serviceParking);
    expect(find.byKey(const Key('overnight-field')), findsNothing);
    await _chooseService(tester, Strings.serviceCharging);
    expect(find.byKey(const Key('overnight-field')), findsNothing);
  });

  testWidgets('with location denied the host can still place the pin by tapping', (tester) async {
    await _pump(tester, FakeBackend(), location: FakeLocation(null));
    expect(find.text(Strings.pinHintNoLocation), findsOneWidget);
    await _fill(tester);
    expect(_submitEnabled(tester), isFalse, reason: 'no pin yet');
    await _tapKey(tester, 'place-pin');
    expect(_submitEnabled(tester), isTrue);
  });

  testWidgets('with a GPS fix the pin starts there', (tester) async {
    await _pump(tester, FakeBackend());
    expect(find.text(Strings.pinHintNoLocation), findsNothing);
    await _fill(tester);
    expect(_submitEnabled(tester), isTrue);
  });

  testWidgets('a title is required', (tester) async {
    await _pump(tester, FakeBackend());
    await _fill(tester, title: false);
    expect(_submitEnabled(tester), isFalse);
  });

  testWidgets('a camera that returns nothing shows a message and keeps submit off', (tester) async {
    await _pump(tester, FakeBackend(), pickPhoto: () async => null);
    await _fill(tester, photo: false);
    await _tapKey(tester, 'take-photo');
    expect(find.text(Strings.photoNeeded), findsOneWidget);
    expect(_submitEnabled(tester), isFalse);
  });

  testWidgets('a photo that is too large is refused before uploading', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend, pickPhoto: () async => (bytes: Uint8List(5000001), contentType: 'image/jpeg'));
    await _tapKey(tester, 'take-photo');
    expect(find.text(Strings.photoTooBig), findsOneWidget);
    expect(backend.presignBodies, isEmpty);
  });

  testWidgets('a failed upload shows why, and the host can retry', (tester) async {
    final backend = FakeBackend()..onPresign = (r) => jsonResponse({'error': 'uploads_not_configured'}, 503);
    await _pump(tester, backend);
    await _fill(tester, photo: false);
    await _tapKey(tester, 'take-photo');
    expect(find.text(Strings.errUploadsNotConfigured), findsOneWidget);
    expect(_submitEnabled(tester), isFalse);

    backend.onPresign = null;
    await _tapKey(tester, 'take-photo');
    expect(find.text(Strings.errUploadsNotConfigured), findsNothing);
    expect(_submitEnabled(tester), isTrue);
  });

  testWidgets('Suggest a price fills the charging price and clamps it to the limits', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend);
    String charging() => tester.widget<TextField>(find.byKey(const Key('charging-field'))).controller!.text;

    await _tapKey(tester, 'suggest-price');
    expect(charging(), '45');
    expect(backend.quoteBodies.single['baseRatePaise'], 4000);

    backend.quotePaise = 15000;
    await _tapKey(tester, 'suggest-price');
    expect(charging(), '120');

    backend.quotePaise = 1000;
    await _tapKey(tester, 'suggest-price');
    expect(charging(), '20');
  });

  testWidgets('prices outside the limits switch submit off, the limits themselves do not', (tester) async {
    await _pump(tester, FakeBackend());
    await _fill(tester);
    for (final bad in ['19', '121', '0', 'abc', '']) {
      await _type(tester, 'charging-field', bad);
      expect(_submitEnabled(tester), isFalse, reason: 'charging $bad');
    }
    for (final good in ['20', '120']) {
      await _type(tester, 'charging-field', good);
      expect(_submitEnabled(tester), isTrue, reason: 'charging $good');
    }
    await _type(tester, 'charging-field', '40');
    for (final bad in ['9', '81']) {
      await _type(tester, 'parking-field', bad);
      expect(_submitEnabled(tester), isFalse, reason: 'parking $bad');
    }
    for (final good in ['10', '80']) {
      await _type(tester, 'parking-field', good);
      expect(_submitEnabled(tester), isTrue, reason: 'parking $good');
    }
  });

  testWidgets('the UPI id and phone are checked', (tester) async {
    await _pump(tester, FakeBackend());
    await _fill(tester, upi: false);
    expect(_submitEnabled(tester), isFalse);
    await _type(tester, 'upi-field', 'nope');
    expect(find.text(Strings.upiError), findsOneWidget);
    expect(_submitEnabled(tester), isFalse);
    await _type(tester, 'upi-field', 'ganesh@okaxis');
    expect(_submitEnabled(tester), isTrue);
    await _type(tester, 'phone-field', '12345');
    expect(find.text(Strings.phoneError), findsOneWidget);
    expect(_submitEnabled(tester), isFalse);
    await _type(tester, 'phone-field', '9876543210');
    expect(_submitEnabled(tester), isTrue);
  });

  testWidgets('a phone number is sent when given', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend);
    await _fill(tester);
    await _type(tester, 'phone-field', '9876543210');
    await _tapKey(tester, 'submit');
    expect(backend.onboardBodies.single['phone'], '9876543210');
  });

  testWidgets('the page says what is still missing', (tester) async {
    await _pump(tester, FakeBackend());
    expect(find.textContaining(Strings.missingName), findsOneWidget);
    expect(find.textContaining(Strings.missingPhoto), findsOneWidget);
    expect(find.textContaining(Strings.missingUpi), findsOneWidget);
    expect(find.textContaining(Strings.missingSafety), findsOneWidget);
    await _fill(tester);
    expect(find.textContaining(Strings.missingName), findsNothing);
    expect(find.textContaining('Still needed'), findsNothing);
  });

  testWidgets('tapping submit twice sends one request', (tester) async {
    final backend = FakeBackend()..onboardGate = Completer<void>();
    await _pump(tester, backend);
    await _fill(tester);
    await tester.tap(find.byKey(const Key('submit')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('submit')), warnIfMissed: false);
    await tester.pump();
    expect(backend.onboardBodies, hasLength(1));
    backend.onboardGate!.complete();
    await tester.pumpAndSettle();
    expect(backend.onboardBodies, hasLength(1));
  });

  testWidgets('too_many_listings shows its text and the host can try again', (tester) async {
    final backend = FakeBackend()..onOnboard = (r) => jsonResponse({'error': 'too_many_listings'}, 409);
    await _pump(tester, backend);
    await _fill(tester);
    await _tapKey(tester, 'submit');
    expect(find.text(Strings.errTooManyListings), findsOneWidget);
    expect(_submitEnabled(tester), isTrue);
  });
}
