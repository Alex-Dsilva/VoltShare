import 'dart:async';
import 'dart:typed_data';

import 'package:amppark/api/models.dart';
import 'package:amppark/screens/host_onboarding.dart';
import 'package:amppark/strings.dart';
import 'package:amppark/util/photo_upload.dart';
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
}) async {
  tester.view.physicalSize = const Size(900, 2600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  await tester.pumpWidget(MaterialApp(
    home: HostOnboardingScreen(
      api: backend.api,
      location: location ?? FakeLocation(_pin),
      pickPhoto: pickPhoto ?? _takePhoto,
      onDone: onDone ?? (_) {},
      pinPicker: _pinPicker,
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

bool _enabled(WidgetTester tester, String key) {
  final w = tester.widget(find.byKey(Key(key)));
  return switch (w) {
    FilledButton b => b.onPressed != null,
    OutlinedButton b => b.onPressed != null,
    _ => throw StateError('not a button: $key'),
  };
}

/// Step 1 (Where): a title, and the pin (already placed when the GPS gave a fix).
Future<void> _where(WidgetTester tester, {bool placePin = false}) async {
  await _type(tester, 'title-field', 'Sri Ganesh Dhaba');
  if (placePin) await _tapKey(tester, 'place-pin');
}

/// Walks to the last step with the default prices.
Future<void> _toConfirm(WidgetTester tester, {Future<void> Function()? onPriceStep}) async {
  await _where(tester);
  await _tapKey(tester, 'next');
  if (onPriceStep != null) await onPriceStep();
  await _tapKey(tester, 'next');
  await _tapKey(tester, 'take-photo');
  await _tapKey(tester, 'next');
  await _type(tester, 'upi-field', 'ganesh@okaxis');
  await _tapKey(tester, 'next');
}

Future<void> _tickBoth(WidgetTester tester) async {
  await tester.tap(find.byKey(const Key('attest-connection')));
  await tester.tap(find.byKey(const Key('attest-safety')));
  await tester.pump();
}

void main() {
  testWidgets('cannot submit until both attestations are ticked', (tester) async {
    await _pump(tester, FakeBackend());
    await _toConfirm(tester);
    expect(_enabled(tester, 'submit'), isFalse);
    await tester.tap(find.byKey(const Key('attest-connection')));
    await tester.pump();
    expect(_enabled(tester, 'submit'), isFalse);
    await tester.tap(find.byKey(const Key('attest-safety')));
    await tester.pump();
    expect(_enabled(tester, 'submit'), isTrue);
  });

  testWidgets('submit sends exact paise integers and the chosen service', (tester) async {
    final backend = FakeBackend();
    Listing? done;
    await _pump(tester, backend, onDone: (l) => done = l);
    await _toConfirm(tester);
    await _tickBoth(tester);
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
    expect(body['attest_connection'], isTrue);
    expect(body['attest_safety'], isTrue);
    expect(body.containsKey('phone'), isFalse);
    expect(done?.title, 'Sri Ganesh Dhaba');
  });

  testWidgets('a parking-only listing sends no charging price', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend);
    await _toConfirm(tester, onPriceStep: () async {
      await tester.tap(find.text(Strings.serviceParking));
      await tester.pump();
      await _type(tester, 'parking-field', '30');
    });
    await _tickBoth(tester);
    await _tapKey(tester, 'submit');

    final body = backend.onboardBodies.single;
    expect(body['services_offered'], 'PARKING_ONLY');
    expect(body['parking_price_per_hr'], 3000);
    expect(body.containsKey('charging_price_per_hr'), isFalse);
  });

  testWidgets('a rupee amount with paise is converted exactly', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend);
    await _toConfirm(tester, onPriceStep: () async {
      await _type(tester, 'charging-field', '33.33');
    });
    await _tickBoth(tester);
    await _tapKey(tester, 'submit');
    expect(backend.onboardBodies.single['charging_price_per_hr'], 3333);
  });

  testWidgets('with location denied the host can still place the pin by tapping', (tester) async {
    await _pump(tester, FakeBackend(), location: FakeLocation(null));
    expect(find.text(Strings.pinHintNoLocation), findsOneWidget);
    await _where(tester);
    expect(_enabled(tester, 'next'), isFalse, reason: 'no pin yet');

    await _tapKey(tester, 'place-pin');
    expect(_enabled(tester, 'next'), isTrue);
  });

  testWidgets('with a GPS fix the pin starts there', (tester) async {
    await _pump(tester, FakeBackend());
    await _where(tester);
    expect(_enabled(tester, 'next'), isTrue);
    expect(find.text(Strings.pinHintNoLocation), findsNothing);
  });

  testWidgets('a title is required', (tester) async {
    await _pump(tester, FakeBackend());
    expect(_enabled(tester, 'next'), isFalse);
  });

  testWidgets('a camera that returns nothing keeps the Photo step blocked, with a message', (tester) async {
    await _pump(tester, FakeBackend(), pickPhoto: () async => null);
    await _where(tester);
    await _tapKey(tester, 'next');
    await _tapKey(tester, 'next');
    await _tapKey(tester, 'take-photo');
    expect(find.text(Strings.photoNeeded), findsOneWidget);
    expect(_enabled(tester, 'next'), isFalse);
  });

  testWidgets('a photo that is too large is refused before uploading', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend, pickPhoto: () async => (bytes: Uint8List(5000001), contentType: 'image/jpeg'));
    await _where(tester);
    await _tapKey(tester, 'next');
    await _tapKey(tester, 'next');
    await _tapKey(tester, 'take-photo');
    expect(find.text(Strings.photoTooBig), findsOneWidget);
    expect(backend.presignBodies, isEmpty);
  });

  testWidgets('a failed upload shows why, and the host can retry', (tester) async {
    final backend = FakeBackend()..onPresign = (r) => jsonResponse({'error': 'uploads_not_configured'}, 503);
    await _pump(tester, backend);
    await _where(tester);
    await _tapKey(tester, 'next');
    await _tapKey(tester, 'next');
    await _tapKey(tester, 'take-photo');
    expect(find.text(Strings.errUploadsNotConfigured), findsOneWidget);
    expect(_enabled(tester, 'next'), isFalse);

    backend.onPresign = null;
    await _tapKey(tester, 'take-photo');
    expect(find.text(Strings.errUploadsNotConfigured), findsNothing);
    expect(_enabled(tester, 'next'), isTrue);
  });

  testWidgets('Suggest a price fills the charging price and clamps it to the limits', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend);
    await _where(tester);
    await _tapKey(tester, 'next');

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

  testWidgets('prices outside the limits block Next, the limits themselves do not', (tester) async {
    await _pump(tester, FakeBackend());
    await _where(tester);
    await _tapKey(tester, 'next');

    for (final bad in ['19', '121', '0', 'abc', '']) {
      await _type(tester, 'charging-field', bad);
      expect(_enabled(tester, 'next'), isFalse, reason: 'charging $bad');
    }
    for (final good in ['20', '120']) {
      await _type(tester, 'charging-field', good);
      expect(_enabled(tester, 'next'), isTrue, reason: 'charging $good');
    }
    await _type(tester, 'charging-field', '40');
    for (final bad in ['9', '81']) {
      await _type(tester, 'parking-field', bad);
      expect(_enabled(tester, 'next'), isFalse, reason: 'parking $bad');
    }
    for (final good in ['10', '80']) {
      await _type(tester, 'parking-field', good);
      expect(_enabled(tester, 'next'), isTrue, reason: 'parking $good');
    }
  });

  testWidgets('the UPI id and phone are checked before Next', (tester) async {
    await _pump(tester, FakeBackend());
    await _where(tester);
    await _tapKey(tester, 'next');
    await _tapKey(tester, 'next');
    await _tapKey(tester, 'take-photo');
    await _tapKey(tester, 'next');

    expect(_enabled(tester, 'next'), isFalse);
    await _type(tester, 'upi-field', 'nope');
    expect(_enabled(tester, 'next'), isFalse);
    await _type(tester, 'upi-field', 'ganesh@okaxis');
    expect(_enabled(tester, 'next'), isTrue);
    await _type(tester, 'phone-field', '12345');
    expect(_enabled(tester, 'next'), isFalse);
    await _type(tester, 'phone-field', '9876543210');
    expect(_enabled(tester, 'next'), isTrue);
  });

  testWidgets('a phone number is sent when given', (tester) async {
    final backend = FakeBackend();
    await _pump(tester, backend);
    await _where(tester);
    await _tapKey(tester, 'next');
    await _tapKey(tester, 'next');
    await _tapKey(tester, 'take-photo');
    await _tapKey(tester, 'next');
    await _type(tester, 'upi-field', 'ganesh@okaxis');
    await _type(tester, 'phone-field', '9876543210');
    await _tapKey(tester, 'next');
    await _tickBoth(tester);
    await _tapKey(tester, 'submit');
    expect(backend.onboardBodies.single['phone'], '9876543210');
  });

  testWidgets('going back keeps what was typed', (tester) async {
    await _pump(tester, FakeBackend());
    await _where(tester);
    await _tapKey(tester, 'next');
    await _tapKey(tester, 'back');
    expect(find.widgetWithText(TextField, 'Sri Ganesh Dhaba'), findsOneWidget);
  });

  testWidgets('tapping submit twice sends one request', (tester) async {
    final backend = FakeBackend()..onboardGate = Completer<void>();
    await _pump(tester, backend);
    await _toConfirm(tester);
    await _tickBoth(tester);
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
    await _toConfirm(tester);
    await _tickBoth(tester);
    await _tapKey(tester, 'submit');
    expect(find.text(Strings.errTooManyListings), findsOneWidget);
    expect(_enabled(tester, 'submit'), isTrue);
  });
}
