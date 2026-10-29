import 'dart:async';

import 'package:amppark/screens/bookings.dart';
import 'package:amppark/strings.dart';
import 'package:amppark/util/upi.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';

import '../support/fakes.dart';

final _start = DateTime.utc(2026, 10, 30, 4, 30); // the booking fixture starts here (10:00 in IST)

class _Server {
  _Server(this.bookings);

  List<Map<String, dynamic>> bookings;
  int loads = 0;
  int checkIns = 0;
  int cancels = 0;
  bool failLoad = false;
  http.Response? cancelResponse;

  Future<http.Response> handle(http.Request r) async {
    final key = '${r.method} ${r.url.path}';
    if (key == 'GET /api/bookings/mine') {
      loads++;
      return failLoad ? http.Response('bad gateway', 502) : jsonResponse({'bookings': bookings});
    }
    if (key.endsWith('/check-in')) {
      checkIns++;
      return jsonResponse({'booking': bookings.first});
    }
    if (key.endsWith('/cancel')) {
      cancels++;
      return cancelResponse ?? jsonResponse({'booking': bookings.first});
    }
    return jsonResponse({'error': 'not_found'}, 404);
  }
}

class _Fixture {
  _Fixture(this.server);

  final _Server server;
  bool launchResult = true;
  Completer<void>? launchGate;
  final launched = <Uri>[];
  final copied = <String>[];
  final refresh = ValueNotifier<int>(0);

  Future<bool> launch(Uri uri) async {
    launched.add(uri);
    if (launchGate != null) await launchGate!.future;
    return launchResult;
  }

  Future<void> copy(String text) async => copied.add(text);
}

Future<void> _pump(WidgetTester tester, _Fixture f, {DateTime? now}) async {
  tester.view.physicalSize = const Size(900, 2600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  await tester.pumpWidget(MaterialApp(
    home: Scaffold(
      body: BookingsScreen(
        api: apiWith(f.server.handle, FakeAuthService()),
        launch: f.launch,
        copy: f.copy,
        now: () => now ?? _start.subtract(const Duration(hours: 2)),
        refresh: f.refresh,
      ),
    ),
  ));
  await tester.pumpAndSettle();
}

_Fixture _live({String status = 'CONFIRMED', String? paidAt, int amount = 6000}) =>
    _Fixture(_Server([bookingJson(status: status, paidConfirmedAt: paidAt, amountPaise: amount)]));


void main() {
  testWidgets('a host with no UPI ID does not break the list: the card says so and offers no Pay or Copy button', (tester) async {
    final noUpi = {'method': 'UPI_DIRECT', 'payee_vpa': null, 'payee_name': null, 'amount_paise': 6000, 'note': 'AMPPARK-000001'};
    final f = _Fixture(_Server([
      bookingJson(id: 'bk-0000000001', title: 'No UPI place', payment: noUpi),
      bookingJson(id: 'bk-0000000002', title: 'Fine place'),
    ]));
    await _pump(tester, f);
    expect(find.text('No UPI place'), findsOneWidget);
    expect(find.text('Fine place'), findsOneWidget);
    expect(find.text(Strings.hostNoUpi), findsOneWidget);
    expect(find.byKey(const Key('pay-host')), findsOneWidget, reason: 'only the booking whose host has a UPI ID');
    expect(find.byKey(const Key('copy-upi')), findsOneWidget);
    expect(find.text(Strings.errGeneric), findsNothing);
  });

  testWidgets('shows the booking with the server\'s amount, service and host phone', (tester) async {
    await _pump(tester, _live(amount: 9999));
    expect(find.text('Sri Ganesh Dhaba'), findsOneWidget);
    expect(find.textContaining('₹99.99'), findsOneWidget);
    expect(find.text(Strings.statusConfirmed), findsOneWidget);
    expect(find.text(Strings.hostPhoneLabel('9876543210')), findsOneWidget);
  });

  testWidgets('times are shown in the phone\'s local time', (tester) async {
    await _pump(tester, _live());
    final expected = DateFormat('EEE d MMM, h:mm a').format(_start.toLocal());
    expect(find.textContaining(expected), findsOneWidget);
  });

  testWidgets('Pay host opens the UPI link once even when double tapped', (tester) async {
    final f = _live()..launchGate = Completer<void>();
    await _pump(tester, f);
    await tester.tap(find.byKey(const Key('pay-host')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('pay-host')), warnIfMissed: false);
    await tester.pump();
    expect(f.launched, hasLength(1));
    expect(
      f.launched.single.toString(),
      upiUri(vpa: 'ganesh@okaxis', name: 'Sri Ganesh', amountPaise: 6000, note: 'AMPPARK-567890'),
    );
    f.launchGate!.complete();
    await tester.pumpAndSettle();
    expect(f.launched, hasLength(1));
  });

  testWidgets('if no UPI app opens the UPI id is copied and the driver is told', (tester) async {
    final f = _live()..launchResult = false;
    await _pump(tester, f);
    await tester.tap(find.byKey(const Key('pay-host')));
    await tester.pumpAndSettle();
    expect(f.copied, ['ganesh@okaxis']);
    expect(find.text(Strings.upiNotOpened('ganesh@okaxis')), findsOneWidget);
  });

  testWidgets('Copy UPI ID copies it', (tester) async {
    final f = _live();
    await _pump(tester, f);
    await tester.tap(find.byKey(const Key('copy-upi')));
    await tester.pumpAndSettle();
    expect(f.copied, ['ganesh@okaxis']);
    expect(find.text(Strings.upiCopied('ganesh@okaxis')), findsOneWidget);
  });

  testWidgets('check-in is enabled only from 30 minutes before the start to 15 minutes after', (tester) async {
    Future<bool> enabledAt(Duration fromStart) async {
      await _pump(tester, _live(), now: _start.add(fromStart));
      return tester.widget<FilledButton>(find.byKey(const Key('check-in'))).onPressed != null;
    }

    expect(await enabledAt(const Duration(hours: -2)), isFalse);
    expect(await enabledAt(const Duration(minutes: -31)), isFalse);
    expect(await enabledAt(const Duration(minutes: -29)), isTrue);
    expect(await enabledAt(Duration.zero), isTrue);
    expect(await enabledAt(const Duration(minutes: 14)), isTrue);
    expect(await enabledAt(const Duration(minutes: 16)), isFalse);
  });

  testWidgets('I\'m here checks in once and reloads', (tester) async {
    final f = _live();
    await _pump(tester, f, now: _start);
    await tester.tap(find.byKey(const Key('check-in')));
    await tester.pumpAndSettle();
    expect(f.server.checkIns, 1);
    expect(f.server.loads, 2);
  });

  testWidgets('a cancelled booking shows no payment actions', (tester) async {
    await _pump(tester, _live(status: 'CANCELLED'));
    expect(find.byKey(const Key('pay-host')), findsNothing);
    expect(find.byKey(const Key('copy-upi')), findsNothing);
    expect(find.byKey(const Key('cancel-booking')), findsNothing);
    expect(find.text(Strings.statusCancelled), findsOneWidget);
  });

  testWidgets('a no-show shows no payment actions', (tester) async {
    await _pump(tester, _live(status: 'NO_SHOW'));
    expect(find.byKey(const Key('pay-host')), findsNothing);
    expect(find.text(Strings.statusNoShow), findsOneWidget);
  });

  testWidgets('a booking the host confirmed as paid hides Pay and Cancel', (tester) async {
    await _pump(tester, _live(paidAt: '2026-10-30T05:00:00.000Z'));
    expect(find.text(Strings.hostConfirmedPayment), findsOneWidget);
    expect(find.byKey(const Key('pay-host')), findsNothing);
    expect(find.byKey(const Key('cancel-booking')), findsNothing);
  });

  testWidgets('cancel asks first, then cancels', (tester) async {
    final f = _live();
    await _pump(tester, f);
    await tester.tap(find.byKey(const Key('cancel-booking')));
    await tester.pumpAndSettle();
    await tester.tap(find.text(Strings.keepBooking));
    await tester.pumpAndSettle();
    expect(f.server.cancels, 0);

    await tester.tap(find.byKey(const Key('cancel-booking')));
    await tester.pumpAndSettle();
    await tester.tap(find.text(Strings.yesCancel));
    await tester.pumpAndSettle();
    expect(f.server.cancels, 1);
    expect(f.server.loads, 2, reason: 'the list is reloaded after cancelling');
  });

  testWidgets('a driver cancelling just after the host confirmed payment sees why it failed', (tester) async {
    final f = _live();
    f.server.cancelResponse = jsonResponse({'error': 'cannot_cancel'}, 409);
    await _pump(tester, f);
    await tester.tap(find.byKey(const Key('cancel-booking')));
    await tester.pumpAndSettle();
    await tester.tap(find.text(Strings.yesCancel));
    await tester.pumpAndSettle();
    expect(find.text(Strings.errCannotCancel), findsOneWidget);
  });

  testWidgets('groups upcoming and past bookings', (tester) async {
    final f = _Fixture(_Server([
      bookingJson(id: 'bk-upcoming-1', title: 'Upcoming place'),
      bookingJson(id: 'bk-past-0001', title: 'Past place', status: 'COMPLETED', start: DateTime.utc(2026, 10, 1, 4)),
    ]));
    await _pump(tester, f);
    expect(find.text(Strings.upcoming), findsOneWidget);
    expect(find.text(Strings.past), findsOneWidget);
    final upcomingY = tester.getTopLeft(find.text('Upcoming place')).dy;
    final pastY = tester.getTopLeft(find.text('Past place')).dy;
    expect(upcomingY, lessThan(pastY));
  });

  testWidgets('an empty list says what to do', (tester) async {
    await _pump(tester, _Fixture(_Server([])));
    expect(find.text(Strings.noBookings), findsOneWidget);
  });

  testWidgets('a load failure shows retry, and retry loads again', (tester) async {
    final f = _live();
    f.server.failLoad = true;
    await _pump(tester, f);
    expect(find.text(Strings.errGeneric), findsOneWidget);
    f.server.failLoad = false;
    await tester.tap(find.text(Strings.retry));
    await tester.pumpAndSettle();
    expect(find.text('Sri Ganesh Dhaba'), findsOneWidget);
  });

  testWidgets('reloads when asked to refresh', (tester) async {
    final f = _live();
    await _pump(tester, f);
    expect(f.server.loads, 1);
    f.refresh.value++;
    await tester.pumpAndSettle();
    expect(f.server.loads, 2);
  });

  testWidgets('an overnight booking is labelled as the pass', (tester) async {
    final f = _Fixture(_Server([bookingJson(service: 'OVERNIGHT', amountPaise: 25000)]));
    await _pump(tester, f);
    expect(find.textContaining(Strings.serviceOvernight), findsOneWidget);
    expect(find.textContaining('₹250.00'), findsOneWidget);
  });
}
