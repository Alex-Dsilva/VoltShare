import 'dart:async';
import 'dart:convert';

import 'package:amppark/screens/host_home.dart';
import 'package:amppark/strings.dart';
import 'package:amppark/util/money.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';
import 'package:latlong2/latlong.dart';

import '../support/fakes.dart';

final _now = DateTime(2026, 10, 30, 15, 0);

Map<String, dynamic> _hostBooking({
  String id = 'b1',
  String status = 'CONFIRMED',
  int amount = 6000,
  String? paidAt,
  String reg = 'KA01EV1234',
}) =>
    {
      'id': id,
      'listing_id': 'l1',
      'listing_title': 'Sri Ganesh Dhaba',
      'start_at': '2026-10-30T04:30:00.000Z',
      'end_at': '2026-10-30T05:30:00.000Z',
      'service_selected': 'PARKING_AND_CHARGING',
      'vehicle_reg': reg,
      'amount_paise': amount,
      'status': status,
      'paid_confirmed_at': paidAt,
    };

class _HostServer {
  _HostServer({List<Map<String, dynamic>>? listings, List<Map<String, dynamic>>? bookings})
      : listings = listings ?? [listingJson('l1', 'Sri Ganesh Dhaba')],
        bookings = bookings ?? [_hostBooking()];

  List<Map<String, dynamic>> listings;
  List<Map<String, dynamic>> bookings;
  final patches = <Map<String, dynamic>>[];
  int pings = 0;
  int paidCalls = 0;
  int cancels = 0;
  int loads = 0;
  bool failBookings = false;
  Completer<void>? paidGate;

  Future<http.Response> handle(http.Request r) async {
    final key = '${r.method} ${r.url.path}';
    if (key == 'GET /api/hosts/listings') {
      loads++;
      return jsonResponse({'listings': listings});
    }
    if (key == 'GET /api/hosts/bookings') {
      return failBookings ? http.Response('bad gateway', 502) : jsonResponse({'bookings': bookings});
    }
    if (key.startsWith('PATCH /api/hosts/listings/')) {
      final body = jsonDecode(r.body) as Map<String, dynamic>;
      patches.add(body);
      listings = [
        for (final l in listings) {...l, ...body},
      ];
      return jsonResponse({'listing': listings.first});
    }
    if (key == 'POST /api/hosts/ping') {
      pings++;
      listings = [
        for (final l in listings) {...l, 'last_pinged_at': '2026-10-30T09:00:00.000Z'},
      ];
      return jsonResponse({'listing': listings.first});
    }
    if (key.endsWith('/paid')) {
      paidCalls++;
      if (paidGate != null) await paidGate!.future;
      bookings = [
        for (final b in bookings) {...b, 'paid_confirmed_at': '2026-10-30T09:30:00.000Z'},
      ];
      return jsonResponse({'booking': bookings.first});
    }
    if (key.endsWith('/cancel')) {
      cancels++;
      bookings = [
        for (final b in bookings) {...b, 'status': 'CANCELLED'},
      ];
      return jsonResponse({'booking': {'id': 'b1', 'status': 'CANCELLED'}});
    }
    return jsonResponse({'error': 'not_found'}, 404);
  }
}

Widget _pinPicker(BuildContext context, LatLng center, LatLng? pin, ValueChanged<LatLng> onChanged) =>
    const SizedBox(key: Key('fake-map'));

Future<void> _pump(WidgetTester tester, _HostServer server, {ValueNotifier<int>? refresh}) async {
  tester.view.physicalSize = const Size(900, 3000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  await tester.pumpWidget(MaterialApp(
    home: Scaffold(
      body: HostHomeScreen(
        api: apiWith(server.handle, FakeAuthService()),
        location: FakeLocation(const LatLng(12.58, 77.05)),
        pickPhoto: () async => null,
        now: () => _now,
        refresh: refresh,
        pinPicker: _pinPicker,
      ),
    ),
  ));
  await tester.pumpAndSettle();
}

Future<void> _openEdit(WidgetTester tester) async {
  await tester.tap(find.byKey(const Key('edit-prices-l1')));
  await tester.pumpAndSettle();
}

Future<void> _enter(WidgetTester tester, String key, String text) async {
  await tester.enterText(find.byKey(Key(key)), text);
  await tester.pump();
}

bool _saveEnabled(WidgetTester tester) => tester.widget<FilledButton>(find.byKey(const Key('save-prices'))).onPressed != null;

void main() {
  testWidgets('shows the place, its rates and the earnings summary', (tester) async {
    final server = _HostServer(bookings: [
      _hostBooking(id: 'b1', amount: 6000, paidAt: DateTime(2026, 10, 30, 9, 30).toUtc().toIso8601String()), // 09:30 local, _now's date
      _hostBooking(id: 'b2', amount: 2500),
    ]);
    await _pump(tester, server);
    expect(find.text('Sri Ganesh Dhaba'), findsWidgets);
    expect(find.text('₹35.00/hr charging + ₹25.00/hr parking'), findsOneWidget);
    expect(find.text(rupees(6000)), findsOneWidget, reason: 'received today');
    expect(find.text(rupees(2500)), findsOneWidget, reason: 'waiting for payment');
  });

  testWidgets('the Available switch updates the place once and shows the new state', (tester) async {
    final server = _HostServer();
    await _pump(tester, server);
    expect(tester.widget<Switch>(find.byType(Switch)).value, isTrue);
    await tester.tap(find.byType(Switch));
    await tester.pumpAndSettle();
    expect(server.patches, [
      {'available': false},
    ]);
    expect(tester.widget<Switch>(find.byType(Switch)).value, isFalse);
  });

  testWidgets('Ping now pings once and shows the new time', (tester) async {
    final server = _HostServer();
    await _pump(tester, server);
    await tester.tap(find.byKey(const Key('ping-l1')));
    await tester.pumpAndSettle();
    expect(server.pings, 1);
    final shown = DateFormat('d MMM, h:mm a').format(DateTime.utc(2026, 10, 30, 9).toLocal());
    expect(find.text(Strings.lastChecked(shown)), findsOneWidget);
  });

  testWidgets('a charging price outside ₹20-₹120 shows the banner and sends nothing', (tester) async {
    final server = _HostServer();
    await _pump(tester, server);
    await _openEdit(tester);
    for (final bad in ['19', '121', '0', '']) {
      await _enter(tester, 'edit-charging', bad);
      expect(find.text(Strings.chargingLimit), findsOneWidget, reason: 'charging $bad');
      expect(_saveEnabled(tester), isFalse, reason: 'charging $bad');
    }
    expect(server.patches, isEmpty);
  });

  testWidgets('a parking price outside ₹10-₹80 shows the banner and sends nothing', (tester) async {
    final server = _HostServer();
    await _pump(tester, server);
    await _openEdit(tester);
    for (final bad in ['9', '81']) {
      await _enter(tester, 'edit-parking', bad);
      expect(find.text(Strings.parkingLimit), findsOneWidget, reason: 'parking $bad');
      expect(_saveEnabled(tester), isFalse, reason: 'parking $bad');
    }
    expect(server.patches, isEmpty);
  });

  testWidgets('the limits themselves are accepted and only changed prices are sent', (tester) async {
    final server = _HostServer();
    await _pump(tester, server);
    await _openEdit(tester);
    await _enter(tester, 'edit-charging', '20');
    expect(_saveEnabled(tester), isTrue);
    await tester.tap(find.byKey(const Key('save-prices')));
    await tester.pumpAndSettle();
    expect(server.patches.last, {'charging_price_per_hr': 2000});

    await _openEdit(tester);
    await _enter(tester, 'edit-charging', '120');
    await _enter(tester, 'edit-parking', '80');
    await tester.tap(find.byKey(const Key('save-prices')));
    await tester.pumpAndSettle();
    expect(server.patches.last, {'charging_price_per_hr': 12000, 'parking_price_per_hr': 8000});
  });

  testWidgets('Mark received calls the API once even when double tapped, then shows Received', (tester) async {
    final server = _HostServer()..paidGate = Completer<void>();
    await _pump(tester, server);
    await tester.tap(find.byKey(const Key('received-b1')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('received-b1')), warnIfMissed: false);
    await tester.pump();
    expect(server.paidCalls, 1);
    server.paidGate!.complete();
    await tester.pumpAndSettle();
    expect(server.paidCalls, 1);
    expect(find.text(Strings.received), findsOneWidget);
    expect(find.byKey(const Key('received-b1')), findsNothing);
  });

  testWidgets('shows only the vehicle number of the driver', (tester) async {
    await _pump(tester, _HostServer());
    expect(find.text(Strings.vehicleLine('KA01EV1234')), findsOneWidget);
  });

  testWidgets('cancelling a booking asks first and then reloads', (tester) async {
    final server = _HostServer();
    await _pump(tester, server);
    await tester.tap(find.byKey(const Key('host-cancel-b1')));
    await tester.pumpAndSettle();
    await tester.tap(find.text(Strings.keepBooking));
    await tester.pumpAndSettle();
    expect(server.cancels, 0);

    await tester.tap(find.byKey(const Key('host-cancel-b1')));
    await tester.pumpAndSettle();
    await tester.tap(find.text(Strings.yesCancel));
    await tester.pumpAndSettle();
    expect(server.cancels, 1);
    expect(find.text(Strings.statusCancelled), findsOneWidget);
  });

  testWidgets('a host with no places is sent to onboarding', (tester) async {
    await _pump(tester, _HostServer(listings: [], bookings: []));
    expect(find.text(Strings.onboardTitle), findsOneWidget);
    expect(find.byKey(const Key('title-field')), findsOneWidget);
  });

  testWidgets('List another place opens onboarding', (tester) async {
    await _pump(tester, _HostServer());
    await tester.ensureVisible(find.byKey(const Key('list-another')));
    await tester.tap(find.byKey(const Key('list-another')));
    await tester.pumpAndSettle();
    expect(find.text(Strings.onboardTitle), findsOneWidget);
  });

  testWidgets('a failed load shows retry, and retry loads again', (tester) async {
    final server = _HostServer()..failBookings = true;
    await _pump(tester, server);
    expect(find.text(Strings.errGeneric), findsOneWidget);
    server.failBookings = false;
    await tester.tap(find.text(Strings.retry));
    await tester.pumpAndSettle();
    expect(find.text('Sri Ganesh Dhaba'), findsWidgets);
    expect(find.text(Strings.errGeneric), findsNothing);
  });

  testWidgets('a failed refresh does not throw away a half-filled listing form', (tester) async {
    final refresh = ValueNotifier<int>(0);
    final server = _HostServer(listings: [], bookings: []);
    await _pump(tester, server, refresh: refresh);
    await tester.enterText(find.byKey(const Key('title-field')), 'Half typed');
    await tester.pump();

    server.failBookings = true;
    refresh.value++; // the host left the tab and came back, and the network is bad
    await tester.pumpAndSettle();

    expect(find.widgetWithText(TextField, 'Half typed'), findsOneWidget);
    expect(find.text(Strings.errGeneric), findsOneWidget, reason: 'the failure is still shown, in a snackbar');
    expect(find.text(Strings.retry), findsNothing);
  });

  testWidgets('a failed refresh keeps the places on screen and says why', (tester) async {
    final refresh = ValueNotifier<int>(0);
    final server = _HostServer();
    await _pump(tester, server, refresh: refresh);
    server.failBookings = true;
    refresh.value++;
    await tester.pumpAndSettle();
    expect(find.text('Sri Ganesh Dhaba'), findsWidgets);
    expect(find.text(Strings.errGeneric), findsOneWidget);
  });

  testWidgets('reloads when asked to refresh', (tester) async {
    final refresh = ValueNotifier<int>(0);
    final server = _HostServer();
    await _pump(tester, server, refresh: refresh);
    expect(server.loads, 1);
    refresh.value++;
    await tester.pumpAndSettle();
    expect(server.loads, 2);
  });

  testWidgets('the host can set, change and switch off the overnight pass within ₹150-₹300', (tester) async {
    final server = _HostServer(listings: [listingJson('l1', 'Sri Ganesh Dhaba', overnight: 25000)]);
    await _pump(tester, server);
    await _openEdit(tester);
    expect(tester.widget<TextField>(find.byKey(const Key('edit-overnight'))).controller!.text, '250');

    for (final bad in ['149', '301', '14999']) {
      await _enter(tester, 'edit-overnight', bad);
      expect(find.text(Strings.overnightLimit), findsOneWidget, reason: bad);
      expect(_saveEnabled(tester), isFalse, reason: bad);
    }
    await _enter(tester, 'edit-overnight', '150');
    await tester.tap(find.byKey(const Key('save-prices')));
    await tester.pumpAndSettle();
    expect(server.patches.last, {'overnight_price_per_night': 15000});

    await _openEdit(tester);
    await _enter(tester, 'edit-overnight', '');
    expect(find.text(Strings.overnightLimit), findsNothing, reason: 'empty means off');
    await tester.tap(find.byKey(const Key('save-prices')));
    await tester.pumpAndSettle();
    expect(server.patches.last, {'overnight_price_per_night': 0});
  });

  testWidgets('a place without a pass can add one, and leaving it empty changes nothing', (tester) async {
    final server = _HostServer();
    await _pump(tester, server);
    await _openEdit(tester);
    expect(tester.widget<TextField>(find.byKey(const Key('edit-overnight'))).controller!.text, isEmpty);
    expect(_saveEnabled(tester), isFalse);
    await _enter(tester, 'edit-overnight', '200');
    await tester.tap(find.byKey(const Key('save-prices')));
    await tester.pumpAndSettle();
    expect(server.patches.last, {'overnight_price_per_night': 20000});
  });

  testWidgets('a parking-only place has no overnight pass field', (tester) async {
    final server = _HostServer(listings: [listingJson('l1', 'Bay', services: 'PARKING_ONLY', charging: 0, parking: 2000)]);
    await _pump(tester, server);
    await _openEdit(tester);
    expect(find.byKey(const Key('edit-overnight')), findsNothing);
  });
}
