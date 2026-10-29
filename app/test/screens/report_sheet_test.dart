import 'dart:async';

import 'package:amppark/api/models.dart';
import 'package:amppark/screens/report_sheet.dart';
import 'package:amppark/strings.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/backend.dart';
import '../support/fakes.dart';

Future<void> _open(WidgetTester tester, FakeBackend backend) async {
  final api = backend.api;
  final listing = Listing.fromJson(listingJson('l1', 'Sri Ganesh Dhaba'));
  await tester.pumpWidget(MaterialApp(
    home: Scaffold(
      body: Builder(
        builder: (context) => Center(
          child: FilledButton(
            key: const Key('open'),
            onPressed: () => showReportSheet(context, api: api, listing: listing),
            child: const Text('open'),
          ),
        ),
      ),
    ),
  ));
  await tester.tap(find.byKey(const Key('open')));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('the sheet offers the four check-in answers', (tester) async {
    await _open(tester, FakeBackend());
    for (final label in [Strings.reportWorking, Strings.reportBusy, Strings.reportPowerCut, Strings.reportPhantom]) {
      expect(find.text(label), findsOneWidget, reason: label);
    }
  });

  const answers = {
    Strings.reportWorking: 'WORKING',
    Strings.reportBusy: 'OCCUPIED',
    Strings.reportPowerCut: 'POWER_CUT',
    Strings.reportPhantom: 'PHANTOM_STATION',
  };
  for (final entry in answers.entries) {
    testWidgets('"${entry.key}" sends ${entry.value}, thanks the driver and closes', (tester) async {
      final backend = FakeBackend();
      await _open(tester, backend);
      await tester.tap(find.text(entry.key));
      await tester.pumpAndSettle();
      expect(backend.reportBodies, [
        {'listingId': 'l1', 'reportType': entry.value},
      ]);
      expect(find.text(Strings.reportThanks), findsOneWidget);
      expect(find.text(Strings.reportPrompt), findsNothing, reason: 'the sheet closed');
    });
  }

  testWidgets('tapping twice sends one report', (tester) async {
    final backend = FakeBackend()..reportGate = Completer<void>();
    await _open(tester, backend);
    await tester.tap(find.text(Strings.reportWorking));
    await tester.pump();
    await tester.tap(find.text(Strings.reportWorking), warnIfMissed: false);
    await tester.pump();
    expect(backend.reportBodies, hasLength(1));
    backend.reportGate!.complete();
    await tester.pumpAndSettle();
    expect(backend.reportBodies, hasLength(1));
  });

  testWidgets('already_reported shows a friendly message and the sheet stays usable', (tester) async {
    final backend = FakeBackend();
    var calls = 0;
    backend.onReport = (r) {
      calls++;
      return calls == 1
          ? jsonResponse({'error': 'already_reported'}, 409)
          : jsonResponse({
              'report': {'id': 'r2', 'report_type': 'OCCUPIED', 'created_at': '2026-10-29T09:00:00.000Z'},
              'listing': {'id': 'l1', 'status': 'VERIFIED_WORKING', 'reliability_score': 0.9},
              'backupRouting': null,
            }, 201);
    };
    await _open(tester, backend);
    await tester.tap(find.text(Strings.reportWorking));
    await tester.pumpAndSettle();
    expect(find.text(Strings.errAlreadyReported), findsOneWidget);
    expect(find.text(Strings.reportPrompt), findsOneWidget, reason: 'still open');

    await tester.tap(find.text(Strings.reportBusy));
    await tester.pumpAndSettle();
    expect(calls, 2);
    expect(find.text(Strings.reportThanks), findsOneWidget);
  });

  testWidgets('a rate limit shows its text', (tester) async {
    final backend = FakeBackend()..onReport = (r) => jsonResponse({'error': 'rate_limited'}, 429);
    await _open(tester, backend);
    await tester.tap(find.text(Strings.reportWorking));
    await tester.pumpAndSettle();
    expect(find.text(Strings.errRateLimited), findsOneWidget);
  });

  testWidgets('a network failure shows the offline text', (tester) async {
    final backend = FakeBackend()..onReport = (r) => throw TimeoutException('slow');
    await _open(tester, backend);
    await tester.tap(find.text(Strings.reportWorking));
    await tester.pumpAndSettle();
    expect(find.text(Strings.errOffline), findsOneWidget);
  });
}
