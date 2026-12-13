import 'package:amppark/api/models.dart';
import 'package:amppark/auth/session.dart';
import 'package:amppark/range/range_store.dart';
import 'package:amppark/screens/charging_session.dart';
import 'package:amppark/screens/drive.dart';
import 'package:amppark/screens/pay_sheet.dart';
import 'package:amppark/strings.dart';
import 'package:amppark/util/location.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../support/backend.dart';
import '../support/fakes.dart';

Future<Session> _session(FakeBackend backend) async {
  final s = Session(FakeAuthService()..setSignedIn(true), backend.api);
  await s.start();
  return s;
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('Range: a drive that uses battery faster than rated pulls the estimate down, then is saved and shared', (tester) async {
    tester.view.physicalSize = const Size(900, 2600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    final backend = FakeBackend()..profile = {...profileJson, 'ev_model': olaJson['modelName']};
    final location = FakeLocation();
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(body: DriveScreen(api: backend.api, session: await _session(backend), location: location)),
    ));
    await tester.pumpAndSettle();

    // Ola rated 135 km, normal mode, 80% → 108 km before any driving.
    expect(find.text('108'), findsOneWidget);
    await tester.tap(find.byKey(const Key('start-drive')));
    await tester.pump();

    // 15 km north, a fix every km and minute; the dashboard drops 80% → 56%.
    final t0 = DateTime(2026, 12, 2, 9);
    for (var km = 0; km <= 15; km++) {
      location.fixes.add(GpsFix(at: LatLng(12.9 + km * 0.009, 77.5), accuracyM: 5, speedMps: 16, headingDeg: 0, time: t0.add(Duration(minutes: km))));
      await tester.pump();
    }
    for (var i = 0; i < 24; i++) {
      await tester.tap(find.byKey(const Key('soc-minus')));
      await tester.pump();
    }
    expect(find.text('56%'), findsOneWidget);
    final range = int.parse(tester.widget<Text>(find.byKey(const Key('real-range'))).data!);
    expect(range, lessThan(45), reason: '15 km on 24% is 0.63 km per 1%; 56% should be well under the rated 76 km');
    expect(find.text(Strings.basisThisDrive), findsOneWidget);

    await tester.tap(find.byKey(const Key('end-drive')));
    await tester.pumpAndSettle();
    await tester.tap(find.text(Strings.shareYes));
    await tester.pumpAndSettle();
    expect(backend.tripBodies.single['drive_mode'], 'NORMAL');
    expect(backend.tripBodies.single['soc_used_percent'], 24);
    expect(backend.tripBodies.single['distance_km'] as num, closeTo(15, 0.3));
    final store = await RangeStore.open();
    expect(store.trips(olaJson['modelName']! as String), hasLength(1));
    expect(find.text(Strings.recentDrives), findsOneWidget);
  });

  testWidgets('Pay: the sheet opens UPI with the amount, and "I\'ve paid" tells the server', (tester) async {
    final backend = FakeBackend();
    final launched = <Uri>[];
    Booking? result;
    await tester.pumpWidget(MaterialApp(
      home: Builder(
        builder: (context) => TextButton(
          onPressed: () async => result = await showPaySheet(
            context,
            api: backend.api,
            booking: Booking.fromJson(bookingJson()),
            launch: (u) async {
              launched.add(u);
              return true;
            },
            copy: (_) async {},
          ),
          child: const Text('open'),
        ),
      ),
    ));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.text('₹60.00'), findsOneWidget);
    await tester.tap(find.byKey(const Key('sheet-pay')));
    await tester.pumpAndSettle();
    expect(launched.single.toString(), startsWith('upi://pay?pa=ganesh@okaxis'));
    await tester.ensureVisible(find.byKey(const Key('driver-paid')));
    await tester.tap(find.byKey(const Key('driver-paid')));
    await tester.pumpAndSettle();
    expect(backend.where('POST', '/api/bookings/bk-1234567890/driver-paid'), hasLength(1));
    expect(result, isNotNull);
  });

  testWidgets('Charging: counts down to the end and the host is one tap away', (tester) async {
    final backend = FakeBackend();
    final b = Booking.fromJson({...bookingJson(), 'status': 'CHECKED_IN'});
    final launched = <Uri>[];
    await tester.pumpWidget(MaterialApp(
      home: ChargingSessionScreen(
        api: backend.api,
        session: await _session(backend),
        booking: b,
        launch: (u) async {
          launched.add(u);
          return true;
        },
        now: () => b.startAt.add(const Duration(minutes: 30)),
      ),
    ));
    await tester.pump();
    expect(find.text('30:00'), findsOneWidget);
    expect(find.text(Strings.timeLeft), findsOneWidget);
    await tester.ensureVisible(find.byKey(const Key('call-host')));
    await tester.tap(find.byKey(const Key('call-host')));
    await tester.pump();
    expect(launched.single.toString(), 'tel:+919876543210');
    await tester.pumpWidget(const SizedBox()); // stop the 1 s ticker
  });
}
